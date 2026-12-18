package standalone

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"io/fs"
	"mime"
	"net/http"
	"os"
	"path"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/jhump/protoreflect/desc"
	"github.com/jhump/protoreflect/dynamic/grpcdynamic"
	"google.golang.org/grpc"

	"github.com/shreyam1008/ProtoPeek"
	"github.com/shreyam1008/ProtoPeek/internal/certnames"
	appassets "github.com/shreyam1008/ProtoPeek/internal/resources/app"
	"github.com/shreyam1008/ProtoPeek/internal/targetguard"
	"github.com/shreyam1008/ProtoPeek/internal/webobserve"
)

// Keep console types deterministic even on scratch. Registering these globally
// would load the host's entire MIME database at process startup.
func assetContentType(name string) string {
	ext := path.Ext(name)
	switch strings.ToLower(ext) {
	case ".css":
		return "text/css; charset=utf-8"
	case ".js":
		return "application/javascript"
	case ".svg":
		return "image/svg+xml"
	case ".html":
		return "text/html; charset=utf-8"
	case ".json":
		return "application/json"
	default:
		return mime.TypeByExtension(ext)
	}
}

const csrfCookieName = "_protopeek_csrf_token"

const csrfHeaderName = "x-protopeek-csrf-token"

const (
	maxWorkspaceConnectBodyBytes             = 256 << 10
	maxConcurrentDomainCandidateLookups      = 2
	maxConcurrentWebsiteSecurityObservations = 2
)

func isSPADeepLink(requestPath string) bool {
	switch requestPath {
	case "/desktop", "/files/local", "/protocols", "/protocols/grpc", "/protocols/http", "/protocols/events", "/protocols/capnp", "/network/packets", "/network/ports", "/network/nmap", "/network/tailnet", "/downloader", "/this-pc", "/tunnels", "/extensions", "/agents", "/network/route", "/security", "/settings",
		"/grpc", "/http", "/downloads", "/routes", "/network", "/network/path", "/network/local", "/network/map", "/network/history", "/network/diagnostics", "/extensions/netbird", "/extensions/publish", "/roadmap", "/updates":
		return true
	default:
		return false
	}
}

// Handler returns an HTTP handler that provides a fully-functional gRPC web
// UI, including the main index (with the HTML form), all needed CSS and JS
// assets, and the handlers that provide schema metadata and perform RPC
// invocations. The HTML index, CSS, and JS files can be customized and
// augmented with opts.
//
// All RPC invocations are sent to the given channel. The given target is shown
// in the header of the web UI, to show the user where their requests are being
// sent. The given methods enumerate all supported RPC methods, and the given
// files enumerate all known protobuf (for enumerating all supported message
// types, to support the use of google.protobuf.Any messages).
//
// The returned handler expects to serve resources from "/". If it will instead
// be handling a sub-path (e.g. handling "/rpc-ui/") then use http.StripPrefix.
func Handler(ch grpcdynamic.Channel, target string, methods []*desc.MethodDescriptor, files []*desc.FileDescriptor, opts ...HandlerOption) http.Handler {
	uiOpts := &handlerOptions{
		gRPCurlOptions: nil,
		version:        "dev",
		basePath:       "/",
		targetDefaults: WorkspaceTargetConfig{
			SchemaSource: defaultWorkspaceSchemaSource,
		},
	}
	for _, o := range opts {
		o.apply(uiOpts)
	}

	displayTarget := target
	if uiOpts.launcherMode && strings.TrimSpace(displayTarget) == "" {
		displayTarget = "Choose a gRPC target"
	}

	bootstrapJSON, err := buildBootstrap(displayTarget, methods, uiOpts)
	if err != nil {
		panic(err)
	}
	protoCatalogJSON, err := buildProtoCatalog(files)
	if err != nil {
		panic(err)
	}

	staticFS := appassets.Files()
	indexContents, err := fs.ReadFile(staticFS, "index.html")
	if err != nil {
		panic(err)
	}
	// The shell can show the running version without fetching protocol metadata
	// or probing package managers on startup.
	versionTag := `<meta name="protopeek-version" content="` + html.EscapeString(uiOpts.version) + `">`
	indexContents = bytes.Replace(indexContents, []byte("</head>"), []byte(versionTag+"</head>"), 1)
	indexContents = injectHeadResources(indexContents, uiOpts.tmplResources)
	indexResource := newResource("/", indexContents, "text/html; charset=utf-8", false)
	indexResource.MustRevalidate = true
	staticServer := http.FileServer(http.FS(staticFS))

	var mux http.ServeMux
	agent := registerAgentLink(&mux, uiOpts.version, uiOpts.basePath)
	agent.downloads, agent.observeMedia = uiOpts.transferService, uiOpts.mediaObserver
	registerUpdates(&mux, uiOpts.version)

	// Add optional resources to mux
	for _, res := range uiOpts.addlServedResources() {
		handle(&mux, res)
	}

	mux.HandleFunc("/api/bootstrap", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		// Home only needs the explicit launcher target. Keep service descriptors,
		// default metadata and certificate paths in the protocol workbench.
		if r.URL.Query().Get("view") == "home" {
			_ = json.NewEncoder(w).Encode(struct {
				InitialScanTarget string `json:"initialScanTarget,omitempty"`
			}{uiOpts.initialScanTarget})
			return
		}
		_, _ = w.Write(bootstrapJSON)
	})
	mux.HandleFunc("/api/protos", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			w.Header().Set("Allow", http.MethodGet)
			http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write(protoCatalogJSON)
	})

	invokeOpts := grpcui.InvokeOptions{
		ExtraMetadata:   uiOpts.extraMetadata,
		PreserveHeaders: uiOpts.preserveHeaders,
		EmitDefaults:    uiOpts.emitDefaults,
		Verbosity:       uiOpts.invokeVerbosity,
		MaxDuration:     uiOpts.invokeMaxDuration,
	}
	healthHandlers := newHealthHandlerSet(uiOpts.extraMetadata, uiOpts.preserveHeaders)
	grpcInvokeAdmission := newGRPCInvokeAdmission()
	httpRelayAdmission := newAdmissionLimiter(maxConcurrentHTTPRelays)
	routeLookupAdmission := newAdmissionLimiter(maxConcurrentRouteLookups)
	pathTraceAdmission := newAdmissionLimiter(maxConcurrentPathTraces)
	domainCandidatesAdmission := newAdmissionLimiter(maxConcurrentDomainCandidateLookups)
	websiteObservationAdmission := newAdmissionLimiter(maxConcurrentWebsiteSecurityObservations)
	domainCandidatesClient, err := certnames.NewClient(certnames.Options{})
	if err != nil {
		panic(err)
	}
	websiteObserver, err := webobserve.New(webobserve.Options{Policy: targetguard.PublicOnly})
	if err != nil {
		panic(err)
	}
	registerDesktopFolders(&mux, uiOpts.desktopFolders)
	registerTransferHandlers(&mux, uiOpts.transferService, uiOpts.mediaObserver)
	registerExtensions(&mux, uiOpts.transferService)
	registerManagedExtensions(&mux, uiOpts.mediaService, uiOpts.mediaServiceFactory != nil)
	registerLocalShareHandlers(&mux, uiOpts.localShareService)
	registerMediaHandlers(&mux, uiOpts.mediaService, uiOpts.mediaServiceFactory, uiOpts.mediaObserver)
	registerThisPCHandlers(&mux, uiOpts.thisPCService)
	registerTunnelHandlers(&mux, uiOpts.tunnelService)
	if uiOpts.networkDiagnostics {
		registerDiagnosticsHandlers(&mux)
	}
	registerNetBird(&mux, uiOpts.netbirdService)
	if uiOpts.publishSessionService != nil {
		registerPublishSessionHandlers(&mux, uiOpts.publishSessionService)
	}
	domainCandidatesOperation := DomainCandidatesOperationHandler(domainCandidatesClient)
	mux.HandleFunc("/api/domain/candidates", func(w http.ResponseWriter, r *http.Request) {
		setDomainCandidatesHeaders(w)
		if !validateAdmittedPOST(w, r) {
			return
		}
		domainCandidatesAdmission.serveHTTP("certificate-name lookup", w, r, domainCandidatesOperation)
	})
	websiteObservationOperation := WebsiteObservationOperationHandler(websiteObserver)
	websitePathsOperation := WebsitePathsOperationHandler(websiteObserver)
	mux.HandleFunc("/api/security/paths", func(w http.ResponseWriter, r *http.Request) {
		setWebsiteObservationHeaders(w)
		if !validateAdmittedPOST(w, r) {
			return
		}
		websiteObservationAdmission.serveHTTP("website path checks", w, r, websitePathsOperation)
	})
	mux.HandleFunc("/api/security/web", func(w http.ResponseWriter, r *http.Request) {
		setWebsiteObservationHeaders(w)
		if !validateAdmittedPOST(w, r) {
			return
		}
		websiteObservationAdmission.serveHTTP("website observation", w, r, websiteObservationOperation)
	})
	mux.Handle("/api/health/check", healthHandlers.checkHandler(directHealthConnection(ch)))
	mux.Handle("/api/health/watch", healthHandlers.watchHandler(directHealthConnection(ch)))
	rpcInvokeHandler := http.StripPrefix("/invoke", grpcui.RPCInvokeHandlerWithOptions(ch, methods, invokeOpts))
	mux.HandleFunc("/invoke/", func(w http.ResponseWriter, r *http.Request) {
		if !validateAdmittedPOST(w, r) {
			return
		}
		grpcInvokeAdmission.serveHTTP("gRPC invocation", w, r, rpcInvokeHandler)
	})

	rpcMetadataHandler := grpcui.RPCMetadataHandler(methods, files)
	mux.Handle("/metadata", rpcMetadataHandler)

	mux.HandleFunc("/examples", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Add("Content-Type", "application/json")
		w.WriteHeader(200)
		if len(uiOpts.examples) > 0 {
			w.Write(uiOpts.examples)
		} else {
			w.Write([]byte("[]"))
		}
	})

	scanHandler := ScanHandler()
	mux.HandleFunc("/api/scan", func(w http.ResponseWriter, r *http.Request) {
		if !validCSRF(r) {
			http.Error(w, "incorrect CSRF token", http.StatusUnauthorized)
			return
		}
		scanHandler.ServeHTTP(w, r)
	})
	httpRequestHandler := HTTPRequestHandler()
	registerEventStreams(&mux)
	registerPortScanner(&mux)
	registerIPAttribution(&mux)
	mux.HandleFunc("/api/http/request", func(w http.ResponseWriter, r *http.Request) {
		if !validateAdmittedPOST(w, r) {
			return
		}
		httpRelayAdmission.serveHTTP("HTTP relay", w, r, httpRequestHandler)
	})
	routeLookupHandler := uiOpts.routeLookupHandler
	if routeLookupHandler == nil {
		routeLookupHandler = RouteLookupHandler()
	}
	mux.HandleFunc("/api/route/lookup", func(w http.ResponseWriter, r *http.Request) {
		if !validateAdmittedPOST(w, r) {
			return
		}
		routeLookupAdmission.serveHTTP("route lookup", w, r, routeLookupHandler)
	})
	pathService := defaultPathService()
	pathCapabilitiesEndpoint := uiOpts.pathCapabilitiesHandler
	if pathCapabilitiesEndpoint == nil {
		pathCapabilitiesEndpoint = pathCapabilitiesHandler(pathService)
	}
	mux.Handle("/api/path/capabilities", pathCapabilitiesEndpoint)
	pathTraceEndpoint := uiOpts.pathTraceHandler
	if pathTraceEndpoint == nil {
		pathTraceEndpoint = pathTraceHandler(pathService)
	}
	mux.HandleFunc("/api/path/trace", func(w http.ResponseWriter, r *http.Request) {
		if !validateAdmittedPOST(w, r) {
			return
		}
		pathTraceAdmission.serveHTTP("path trace", w, r, pathTraceEndpoint)
	})
	mux.Handle("/api/network/capabilities", NetworkDiscoveryCapabilitiesHandler())
	registerNmapScanner(&mux)
	registerCapnpWorkbench(&mux)
	registerPacketWorkbench(&mux)
	registerTailnet(&mux)
	networkDiscoveryEndpoint := NetworkDiscoveryHandler()
	mux.HandleFunc("/api/network/discover", func(w http.ResponseWriter, r *http.Request) {
		if !validateAdmittedPOST(w, r) {
			return
		}
		networkDiscoveryEndpoint.ServeHTTP(w, r)
	})
	mux.HandleFunc("/api/nmap/import", func(w http.ResponseWriter, r *http.Request) {
		if !validCSRF(r) {
			http.Error(w, "incorrect CSRF token", http.StatusUnauthorized)
			return
		}
		NmapImportHandler().ServeHTTP(w, r)
	})

	if uiOpts.workspaceManager != nil {
		mux.Handle("/api/workspace/health/check", healthHandlers.checkHandler(workspaceHealthConnection(uiOpts.workspaceManager)))
		mux.Handle("/api/workspace/health/watch", healthHandlers.watchHandler(workspaceHealthConnection(uiOpts.workspaceManager)))
		mux.HandleFunc("/api/workspace/connect", func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodPost {
				w.Header().Set("Allow", http.MethodPost)
				http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
				return
			}
			if !validCSRF(r) {
				http.Error(w, "incorrect CSRF token", http.StatusUnauthorized)
				return
			}

			var session *workspaceSession
			mediaType, _, mediaTypeErr := mime.ParseMediaType(r.Header.Get("Content-Type"))
			if mediaTypeErr == nil && strings.EqualFold(mediaType, "multipart/form-data") {
				r.Body = http.MaxBytesReader(w, r.Body, maxWorkspaceUploadBodyBytes)
				if r.ContentLength > maxWorkspaceUploadBodyBytes {
					http.Error(w, "multipart upload exceeds the 20 MiB envelope limit", http.StatusRequestEntityTooLarge)
					return
				}
				reader, err := r.MultipartReader()
				if err != nil {
					http.Error(w, "Invalid multipart upload", http.StatusBadRequest)
					return
				}
				session, err = uiOpts.workspaceManager.connectUploadedProtoFolder(r.Context(), reader)
				if err != nil {
					var maxBytesErr *http.MaxBytesError
					var uploadLimitErr *workspaceUploadLimitError
					var schemaLimitErr *workspaceSchemaLimitError
					var busyErr *workspaceUploadBusyError
					if errors.As(err, &maxBytesErr) || errors.As(err, &uploadLimitErr) || errors.As(err, &schemaLimitErr) {
						http.Error(w, err.Error(), http.StatusRequestEntityTooLarge)
						return
					}
					if errors.As(err, &busyErr) {
						w.Header().Set("Retry-After", "1")
						http.Error(w, err.Error(), http.StatusServiceUnavailable)
						return
					}
					http.Error(w, err.Error(), http.StatusBadRequest)
					return
				}
			} else {
				var payload struct {
					Target WorkspaceTargetConfig `json:"target"`
				}
				if !decodeJSONRequest(w, r, maxWorkspaceConnectBodyBytes, &payload) {
					return
				}
				var err error
				session, err = uiOpts.workspaceManager.Connect(r.Context(), payload.Target)
				if err != nil {
					var busyErr *workspaceSchemaBusyError
					if errors.As(err, &busyErr) {
						w.Header().Set("Retry-After", "1")
						http.Error(w, err.Error(), http.StatusServiceUnavailable)
						return
					}
					var limitErr *workspaceSchemaLimitError
					if errors.As(err, &limitErr) {
						http.Error(w, err.Error(), http.StatusRequestEntityTooLarge)
						return
					}
					http.Error(w, err.Error(), http.StatusBadRequest)
					return
				}
			}

			if r.Context().Err() != nil {
				uiOpts.workspaceManager.Disconnect(session.id)
				return
			}
			w.Header().Set("Content-Type", "application/json")
			if err := json.NewEncoder(w).Encode(struct {
				SessionID string          `json:"sessionId"`
				Bootstrap json.RawMessage `json:"bootstrap"`
			}{
				SessionID: session.id,
				Bootstrap: json.RawMessage(session.bootstrapJSON),
			}); err != nil {
				uiOpts.workspaceManager.Disconnect(session.id)
			}
		})

		mux.HandleFunc("/api/workspace/session", func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodDelete {
				w.Header().Set("Allow", http.MethodDelete)
				http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
				return
			}
			if !validCSRF(r) {
				http.Error(w, "incorrect CSRF token", http.StatusUnauthorized)
				return
			}
			sessionID := strings.TrimSpace(r.URL.Query().Get("session_id"))
			if sessionID == "" || !uiOpts.workspaceManager.Disconnect(sessionID) {
				http.Error(w, "Unknown workspace session", http.StatusNotFound)
				return
			}
			w.WriteHeader(http.StatusNoContent)
		})

		mux.HandleFunc("/api/workspace/metadata", func(w http.ResponseWriter, r *http.Request) {
			session := uiOpts.workspaceManager.sessionFromRequest(r)
			if session == nil {
				http.Error(w, "Unknown workspace session", http.StatusNotFound)
				return
			}
			grpcui.RPCMetadataHandler(session.methods, session.files).ServeHTTP(w, r)
		})

		mux.HandleFunc("/api/workspace/protos", func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodGet {
				w.Header().Set("Allow", http.MethodGet)
				http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
				return
			}
			session := uiOpts.workspaceManager.sessionFromRequest(r)
			if session == nil {
				http.Error(w, "Unknown workspace session", http.StatusNotFound)
				return
			}
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write(session.protoCatalogJSON)
		})

		mux.HandleFunc("/api/workspace/invoke/", func(w http.ResponseWriter, r *http.Request) {
			if !validateAdmittedPOST(w, r) {
				return
			}
			session := uiOpts.workspaceManager.sessionFromRequest(r)
			if session == nil {
				http.Error(w, "Unknown workspace session", http.StatusNotFound)
				return
			}
			invokeHandler := http.StripPrefix("/api/workspace/invoke", grpcui.RPCInvokeHandlerWithOptions(session.cc, session.methods, invokeOpts))
			grpcInvokeAdmission.serveHTTP("gRPC invocation", w, r, invokeHandler)
		})
	}

	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/" {
			if r.Method != http.MethodGet && r.Method != http.MethodHead {
				http.NotFound(w, r)
				return
			}
			indexResource.ServeHTTP(w, r)
			return
		}
		if isSPADeepLink(r.URL.Path) {
			if r.Method != http.MethodGet && r.Method != http.MethodHead {
				http.NotFound(w, r)
				return
			}
			// Resolve back to the mounted shell root even for nested routes.
			// The path is already stripped, so this also preserves an embedder's prefix.
			root := strings.Repeat("../", strings.Count(strings.TrimPrefix(r.URL.Path, "/"), "/"))
			if root == "" {
				root = "./"
			}
			w.Header().Set("Location", root+"#"+r.URL.Path)
			w.WriteHeader(http.StatusTemporaryRedirect)
			return
		}

		cleanPath := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		if cleanPath == "." || cleanPath == "" {
			http.NotFound(w, r)
			return
		}
		file, err := staticFS.Open(cleanPath)
		if err != nil {
			http.NotFound(w, r)
			return
		}
		defer file.Close()

		// Regular embed.FS files are seekable and have no modification time.
		// Leave directory handling and canonical redirects to FileServer.
		content, ok := file.(io.ReadSeeker)
		if !ok || path.Base(cleanPath) == "index.html" || strings.HasSuffix(r.URL.Path, "/") {
			staticServer.ServeHTTP(w, r)
			return
		}
		if _, set := w.Header()["Content-Type"]; !set {
			if ct := assetContentType(cleanPath); ct != "" {
				w.Header().Set("Content-Type", ct)
			}
		}
		if appassets.Packed && (path.Ext(cleanPath) == ".js" || path.Ext(cleanPath) == ".css") {
			content, err = consoleRepresentation(w, r, content)
			if err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			if content == nil {
				http.Error(w, "No acceptable encoding", http.StatusNotAcceptable)
				return
			}
		}
		if (r.Method == http.MethodGet || r.Method == http.MethodHead) && hashedConsoleAsset.MatchString(cleanPath) {
			w.Header().Set("Cache-Control", "private, max-age=31536000, immutable")
		}
		http.ServeContent(w, r, cleanPath, time.Time{}, content)
	})

	// make sure we always have a csrf token cookie
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, err := r.Cookie(csrfCookieName); err != nil {
			tokenBytes := make([]byte, 32)
			if _, err := rand.Read(tokenBytes); err != nil {
				http.Error(w, "failed to create CSRF token", http.StatusInternalServerError)
				return
			}
			c := &http.Cookie{
				Name:     csrfCookieName,
				Value:    base64.RawURLEncoding.EncodeToString(tokenBytes),
				Path:     "/",
				SameSite: http.SameSiteStrictMode,
			}
			http.SetCookie(w, c)
		}

		mux.ServeHTTP(w, r)
	})
}

func validCSRF(r *http.Request) bool {
	c, _ := r.Cookie(csrfCookieName)
	h := r.Header.Get(csrfHeaderName)
	return c != nil && c.Value != "" && c.Value == h
}

func injectHeadResources(indexContents []byte, addlResources []*resource) []byte {
	if len(addlResources) == 0 {
		return indexContents
	}

	var builder strings.Builder
	for _, res := range addlResources {
		tag := res.AsHTMLTag()
		if tag != "" {
			builder.WriteString("    ")
			builder.WriteString(tag)
			builder.WriteString("\n")
		}
	}
	if builder.Len() == 0 {
		return indexContents
	}

	return bytes.Replace(indexContents, []byte("</head>"), []byte(builder.String()+"  </head>"), 1)
}

type resource struct {
	Path           string
	Len            int
	Open           func(string) (io.ReadCloser, error)
	ContentType    string
	ETag           string
	Public         bool
	MustRevalidate bool
}

func newResource(uriPath string, data []byte, contentType string, public bool) *resource {
	if contentType == "" {
		contentType = assetContentType(uriPath)
	}
	return &resource{
		Path: uriPath,
		Open: func(_ string) (io.ReadCloser, error) {
			return io.NopCloser(bytes.NewReader(data)), nil
		},
		Len:         len(data),
		ContentType: contentType,
		ETag:        computeETag(data),
		Public:      public,
	}
}

func newDeferredResource(uriPath string, open func() (io.ReadCloser, error), contentType string) *resource {
	if contentType == "" {
		contentType = assetContentType(uriPath)
	}
	return &resource{
		Path: uriPath,
		Open: func(_ string) (io.ReadCloser, error) {
			return open()
		},
		ContentType: contentType,
	}
}

func newDeferredResourceFolder(uriPath string, open func(string) (io.ReadCloser, error)) *resource {
	return &resource{
		Path: uriPath + "/",
		Open: func(filename string) (io.ReadCloser, error) {
			return open(filename)
		},
	}
}

func handle(mux *http.ServeMux, res *resource) {
	mux.Handle(res.Path, res)
	if withoutSlash := strings.TrimSuffix(res.Path, "/"); withoutSlash != res.Path {
		// if res.Path is a folder, return a 404 if the base directory is
		// requested (default behavior is a redirect to URI with trailing slash)
		mux.Handle(withoutSlash, http.NotFoundHandler())
	}
}

func (res *resource) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	name, err := filepath.Rel(res.Path, r.URL.Path)
	var reader io.ReadCloser
	if err == nil {
		reader, err = res.Open(name)
	}
	if err != nil {
		if os.IsNotExist(err) {
			http.NotFound(w, r)
		} else {
			http.Error(w, fmt.Sprintf("failed to open file %q: %v", r.URL.Path, err), http.StatusInternalServerError)
		}
		return
	}
	defer func() {
		_ = reader.Close()
	}()

	etag := r.Header.Get("If-None-Match")
	if etag != "" && etag == res.ETag {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	ct := res.ContentType
	if ct == "" {
		ct = assetContentType(r.URL.Path)
	}
	if ct != "" {
		w.Header().Set("Content-Type", ct)
	}
	var cacheSuffix string
	if res.MustRevalidate {
		cacheSuffix = "must-revalidate"
	} else {
		cacheSuffix = "max-age=3600"
	}
	if res.Public {
		w.Header().Set("Cache-Control", "public, "+cacheSuffix)
	} else {
		w.Header().Set("Cache-Control", "private, "+cacheSuffix)
	}
	if res.ETag != "" {
		w.Header().Set("ETag", res.ETag)
	}
	if res.Len > 0 {
		w.Header().Set("Content-Length", strconv.Itoa(res.Len))
	}
	if r.Method == http.MethodHead {
		return
	}
	_, _ = io.Copy(w, reader)
}

// AsHTMLTag returns an HTML string corresponding to a tag that would load this resource (by inspecting ContentType).
// Only supports "text/javascript" and "text/css" for ContentType.
// Returns empty string if we do not support the ContentType.
func (res *resource) AsHTMLTag() string {
	if strings.HasPrefix(res.ContentType, "text/javascript") {
		return fmt.Sprintf("<script src=\"%s\"></script>", strings.TrimLeft(res.Path, "/"))
	} else if strings.HasPrefix(res.ContentType, "text/css") {
		return fmt.Sprintf("<link rel=\"stylesheet\" href=\"%s\">", strings.TrimLeft(res.Path, "/"))
	}

	// Fallthrough as a no-op
	return ""
}

func computeETag(contents []byte) string {
	hasher := sha256.New()
	hasher.Write(contents)
	return base64.RawURLEncoding.EncodeToString(hasher.Sum(nil))
}

// HandlerViaReflection tries to query the provided connection for all services
// and methods supported by the server, and constructs a handler to serve the UI.
//
// The handler has the same properties as the one returned by Handler.
func HandlerViaReflection(ctx context.Context, cc grpc.ClientConnInterface, target string, opts ...HandlerOption) (http.Handler, error) {
	m, err := grpcui.AllMethodsViaReflection(ctx, cc)
	if err != nil {
		return nil, err
	}

	f, err := grpcui.AllFilesViaReflection(ctx, cc)
	if err != nil {
		return nil, err
	}

	return Handler(cc, target, m, f, opts...), nil
}
