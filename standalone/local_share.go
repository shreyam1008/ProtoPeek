package standalone

import (
	"context"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/shreyam1008/ProtoPeek/internal/localshare"
)

// LocalShareService is supplied only by a host that owns the listener's lifecycle.
// Constructing a handler does not enable file reception or network discovery.
type LocalShareService interface {
	Start(string, string, int) error
	Stop()
	Snapshot() localshare.Snapshot
	Discover() error
	Connect(context.Context, string, string) (localshare.Peer, error)
	Decide(string, bool) error
	Cancel(string) error
	Send(context.Context, string, string, int64, io.Reader) error
}

func registerLocalShareHandlers(mux *http.ServeMux, service LocalShareService) {
	controls := newAdmissionLimiter(4)
	sends := newAdmissionLimiter(4)
	watches := newAdmissionLimiter(8)
	// HTTP/1 cannot detect a disconnected browser while its request body
	// is unread during approval. Let that tab withdraw its own pending send.
	// At most four keys exist, only for the duration of admitted requests.
	var browserSends sync.Map // opaque request key -> context.CancelFunc
	for _, action := range []string{"snapshot", "watch", "start", "stop", "discover", "connect", "decide", "cancel", "send"} {
		mux.HandleFunc("/api/local-share/"+action, func(w http.ResponseWriter, r *http.Request) {
			// A network-facing transfer listener never exposes these host controls.
			if !validateLoopbackAdmittedPOST(w, r) {
				return
			}
			w.Header().Set("Cache-Control", "no-store")
			if service == nil {
				http.Error(w, "Local transfer is disabled for this host. Use the safe local ProtoPeek launcher.", http.StatusServiceUnavailable)
				return
			}
			handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if action == "send" {
					ctx := r.Context()
					if key := r.Header.Get("X-ProtoPeek-Send"); key != "" {
						if len(key) != 36 {
							http.Error(w, "Invalid send key", http.StatusBadRequest)
							return
						}
						var cancel context.CancelFunc
						ctx, cancel = context.WithCancel(ctx)
						defer cancel()
						if _, exists := browserSends.LoadOrStore(key, cancel); exists {
							http.Error(w, "Send already active", http.StatusConflict)
							return
						}
						defer browserSends.Delete(key)
					}
					// The normal console read timeout must not cut off large files or
					// the wait for receiver acceptance. Cancellation still closes the body.
					_ = http.NewResponseController(w).SetReadDeadline(time.Time{})
					defer r.Body.Close()
					body := &localShareBody{ReadCloser: r.Body, controller: http.NewResponseController(w)}
					err := service.Send(ctx, r.URL.Query().Get("peer"), r.URL.Query().Get("name"), r.ContentLength, body)
					if err != nil {
						http.Error(w, err.Error(), http.StatusConflict)
						return
					}
					writeTransferJSON(w, 200, map[string]bool{"sent": true})
					return
				}
				var input struct {
					Name        string `json:"name"`
					Directory   string `json:"directory"`
					Address     string `json:"address"`
					Fingerprint string `json:"fingerprint"`
					ID          string `json:"id"`
					SendKey     string `json:"sendKey"`
					Accept      bool   `json:"accept"`
					After       uint64 `json:"after"`
				}
				if !decodeStrictTransferJSON(w, r, 8192, &input) {
					return
				}
				var err error
				switch action {
				case "watch":
					// Keep waits separate from admission for Stop, Accept and sends.
					// Embedders without notifications continue using plain snapshots.
					watcher, ok := service.(interface{ Watch(context.Context, uint64) })
					if !ok || input.After == 0 {
						http.Error(w, "A current local transfer revision is required", http.StatusBadRequest)
						return
					}
					ctx, cancel := context.WithTimeout(r.Context(), 25*time.Second)
					defer cancel()
					watcher.Watch(ctx, input.After)
					if r.Context().Err() != nil {
						return
					}
				case "start":
					err = service.Start(input.Name, input.Directory, localshare.DefaultPort)
				case "stop":
					service.Stop()
				case "discover":
					err = service.Discover()
				case "connect":
					_, err = service.Connect(r.Context(), input.Address, input.Fingerprint)
				case "decide":
					err = service.Decide(input.ID, input.Accept)
				case "cancel":
					if input.SendKey != "" {
						if input.ID != "" || len(input.SendKey) != 36 {
							http.Error(w, "Use one send key or a job ID", http.StatusBadRequest)
							return
						}
						if cancel, ok := browserSends.Load(input.SendKey); ok {
							cancel.(context.CancelFunc)()
						}
						w.WriteHeader(http.StatusNoContent)
						return
					}
					err = service.Cancel(input.ID)
				}
				if err != nil {
					http.Error(w, err.Error(), http.StatusConflict)
					return
				}
				state := service.Snapshot()
				// Suggest an existing folder only to the local console. Opening
				// this view must never create a directory or start discovery.
				if !state.Running && state.Directory == "" {
					if home, err := os.UserHomeDir(); err == nil && filepath.IsAbs(home) {
						downloads := filepath.Join(home, "Downloads")
						if info, err := os.Stat(downloads); err == nil && info.IsDir() {
							state.Directory = downloads
						}
					}
				}
				writeTransferJSON(w, 200, state)
			})
			if action == "send" {
				sends.serveHTTP("send file", w, r, handler)
			} else if action == "watch" {
				watches.serveHTTP("watch local transfer", w, r, handler)
			} else {
				controls.serveHTTP("local transfer", w, r, handler)
			}
		})
	}
}

// net/http's Body.Close waits for a concurrent Read. A socket deadline must
// unblock that read first when cancellation comes from the job controls.
type localShareBody struct {
	io.ReadCloser
	controller *http.ResponseController
	mu         sync.Mutex
	closed     bool
}

func (body *localShareBody) Read(p []byte) (int, error) {
	body.mu.Lock()
	if body.closed {
		body.mu.Unlock()
		return 0, io.ErrClosedPipe
	}
	_ = body.controller.SetReadDeadline(time.Now().Add(30 * time.Second))
	body.mu.Unlock()
	return body.ReadCloser.Read(p)
}

func (body *localShareBody) Close() error {
	body.mu.Lock()
	body.closed = true
	_ = body.controller.SetReadDeadline(time.Now())
	body.mu.Unlock()
	return body.ReadCloser.Close()
}
