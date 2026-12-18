package standalone

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"errors"
	"io/fs"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"

	"github.com/shreyam1008/ProtoPeek/internal/managedtools"
	"github.com/shreyam1008/ProtoPeek/internal/media"
)

func TestCaptureBundleIsLocalSelfContainedAndOnDemand(t *testing.T) {
	mux := http.NewServeMux()
	registerMediaHandlers(mux, nil, func() (*media.Service, error) {
		t.Fatal("getting the browser helper opened the queue")
		return nil, nil
	}, nil)
	for _, tc := range []struct {
		method, peer, site string
		want               int
	}{
		{"GET", "192.0.2.1:2000", "", 403},
		{"GET", "127.0.0.1:2000", "cross-site", 403},
		{"POST", "127.0.0.1:2000", "same-origin", 405},
		{"GET", "127.0.0.1:2000", "same-origin", 200},
	} {
		req := httptest.NewRequest(tc.method, "/api/media/browser.zip", nil)
		req.RemoteAddr = tc.peer
		req.Header.Set("Sec-Fetch-Site", tc.site)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, req)
		if w.Code != tc.want {
			t.Fatalf("%+v: status %d", tc, w.Code)
		}
		if tc.want != http.StatusOK {
			continue
		}
		if w.Header().Get("Content-Type") != "application/zip" || !strings.Contains(w.Header().Get("Content-Disposition"), "protopeek-capture.zip") {
			t.Fatal(w.Header())
		}
		bundle, err := zip.NewReader(bytes.NewReader(w.Body.Bytes()), int64(w.Body.Len()))
		if err != nil || len(bundle.File) != 8 {
			t.Fatalf("unexpected bundle: %v", err)
		}
		for _, name := range []string{"manifest.json", "popup.html", "popup.js", "devtools.html", "devtools.js", "panel.html", "panel.js", "project.js"} {
			data, err := fs.ReadFile(bundle, name)
			if err != nil || len(data) == 0 {
				t.Fatalf("%s: %v", name, err)
			}
			if name == "manifest.json" {
				var m map[string]json.RawMessage
				var permissions []string
				if json.Unmarshal(data, &m) != nil || json.Unmarshal(m["permissions"], &permissions) != nil ||
					!slices.Equal(permissions, []string{"activeTab", "scripting"}) || m["host_permissions"] != nil ||
					m["background"] != nil || m["content_scripts"] != nil {
					t.Fatalf("unexpected access: %s", data)
				}
			}
		}
	}
}

func TestMediaToolViewOmitsJobDetails(t *testing.T) {
	mux := http.NewServeMux()
	registerMediaHandlers(mux, nil, nil, func(withTools bool) (media.Snapshot, error) {
		return media.Snapshot{Directory: "private-location", Jobs: []media.Job{{ID: "private-job"}}, Tools: []media.Tool{{Name: "yt-dlp"}}}, nil
	})
	req := httptest.NewRequest("GET", "/api/media/snapshot?view=tools", nil)
	req.RemoteAddr = "127.0.0.1:2000"
	w := httptest.NewRecorder()
	mux.ServeHTTP(w, req)
	if w.Code != 200 || strings.Contains(w.Body.String(), "private-") || !strings.Contains(w.Body.String(), "yt-dlp") {
		t.Fatalf("unexpected tool response: %d %s", w.Code, w.Body.String())
	}
}

func TestMediaLibraryRemovalRefreshesHelpersWithoutQueueHistory(t *testing.T) {
	root := t.TempDir()
	t.Setenv("PATH", root)
	history := `[{"id":"private-history","status":"failed","request":{"url":"https://example.org/private"}}]`
	if err := os.WriteFile(filepath.Join(root, "jobs.json"), []byte(history), 0600); err != nil {
		t.Fatal(err)
	}
	service, err := media.NewAt(root)
	if err != nil {
		t.Fatal(err)
	}
	defer service.Close()
	before := service.Snapshot()
	var version string
	for _, tool := range before.Tools {
		if tool.Name == "deno" && tool.CanInstall {
			version = tool.Version
		}
	}
	if version == "" {
		t.Skip("no managed Deno package on this host")
	}
	// Interrupted removal after deleting the last pinned file.
	dir := filepath.Join(root, "tools", "deno", version)
	if err := os.MkdirAll(dir, 0700); err != nil {
		t.Fatal(err)
	}
	handler := Handler(nil, "", nil, nil, WithMediaService(service))
	cookie := handlerCSRFCookie(t, handler)
	request := httptest.NewRequest(http.MethodPost, "/api/media/remove?view=library", strings.NewReader(`{"engine":"deno"}`))
	request.RemoteAddr = "127.0.0.1:1234"
	request.Header.Set("Content-Type", "application/json")
	request.AddCookie(cookie)
	request.Header.Set(csrfHeaderName, cookie.Value)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	var result managedtools.Inventory
	body := response.Body.String()
	if response.Code != http.StatusOK || json.Unmarshal([]byte(body), &result) != nil || len(result.Tools) != 4 ||
		strings.Contains(body, `"jobs":`) || strings.Contains(body, `"directory":`) || strings.Contains(body, "private-history") {
		t.Fatalf("unexpected library response: %d %s", response.Code, body)
	}
	tools := map[string]managedtools.Tool{}
	for _, tool := range result.Tools {
		tools[tool.ID] = tool
	}
	if !tools["deno"].CanInstall || tools["deno"].CanRemove || !slices.Contains(tools["yt-dlp"].Helpers, "deno") {
		t.Fatalf("stale helpers: %s", body)
	}
	if jobs := service.Snapshot().Jobs; len(jobs) != 1 || jobs[0].ID != "private-history" {
		t.Fatalf("unexpected queue: %+v", jobs)
	}
}

func TestMediaInstallExplainsUnsafeExistingFiles(t *testing.T) {
	root := t.TempDir()
	s, err := media.NewAt(root)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	var version string
	for _, tool := range s.Snapshot().Tools {
		if tool.Name == "deno" && tool.CanInstall {
			version = tool.Version
		}
	}
	if version == "" {
		t.Skip("no managed Deno package on this host")
	}
	dir := filepath.Join(root, "tools", "deno", version)
	if err := os.MkdirAll(dir, 0700); err != nil {
		t.Fatal(err)
	}
	marker := filepath.Join(dir, "user-file")
	if err := os.WriteFile(marker, []byte("keep"), 0600); err != nil {
		t.Fatal(err)
	}
	handler := Handler(nil, "", nil, nil, WithMediaService(s))
	cookie := handlerCSRFCookie(t, handler)
	request := httptest.NewRequest(http.MethodPost, "/api/media/install", strings.NewReader(`{"engine":"deno"}`))
	request.RemoteAddr = "127.0.0.1:1234"
	request.Header.Set("Content-Type", "application/json")
	request.AddCookie(cookie)
	request.Header.Set(csrfHeaderName, cookie.Value)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusConflict || !strings.Contains(response.Body.String(), "no files were replaced") || !strings.Contains(response.Body.String(), dir) || !strings.Contains(response.Body.String(), "move it to a safe location") {
		t.Fatalf("status %d: %s", response.Code, response.Body.String())
	}
	if b, err := os.ReadFile(marker); err != nil || string(b) != "keep" {
		t.Fatalf("user file changed: %q %v", b, err)
	}
}

func TestMediaRepairAndRemovalExplainPreservingUnverifiedFiles(t *testing.T) {
	root := t.TempDir()
	s, err := media.NewAt(root)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	var version string
	for _, tool := range s.Snapshot().Tools {
		if tool.Name == "gallery-dl" && tool.CanInstall {
			version = tool.Version
		}
	}
	if version == "" {
		t.Skip("no managed gallery-dl package on this host")
	}
	dir := filepath.Join(root, "tools", "gallery-dl", version)
	if err := os.MkdirAll(dir, 0700); err != nil {
		t.Fatal(err)
	}
	binary := "gallery-dl"
	if runtime.GOOS == "windows" {
		binary += ".exe"
	}
	receipt := filepath.Join(dir, binary+".verified")
	if err := os.WriteFile(receipt, []byte("changed"), 0600); err != nil {
		t.Fatal(err)
	}
	handler := Handler(nil, "", nil, nil, WithMediaService(s))
	cookie := handlerCSRFCookie(t, handler)
	for _, action := range []string{"install", "remove"} {
		request := httptest.NewRequest(http.MethodPost, "/api/media/"+action, strings.NewReader(`{"engine":"gallery-dl"}`))
		request.RemoteAddr = "127.0.0.1:1234"
		request.Header.Set("Content-Type", "application/json")
		request.AddCookie(cookie)
		request.Header.Set(csrfHeaderName, cookie.Value)
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		if response.Code != http.StatusConflict || !strings.Contains(response.Body.String(), dir) || !strings.Contains(response.Body.String(), "move it to a safe location") {
			t.Fatalf("%s: status %d: %s", action, response.Code, response.Body.String())
		}
		if got, err := os.ReadFile(receipt); err != nil || string(got) != "changed" {
			t.Fatalf("%s changed unverified file: %q %v", action, got, err)
		}
	}
}

func TestMediaMutationsRemainLocalAndCSRFProtected(t *testing.T) {
	s, err := media.NewAt(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	handler := Handler(nil, "", nil, nil, WithMediaService(s))
	cookie := handlerCSRFCookie(t, handler)
	for _, route := range []string{"install", "remove", "inspect", "add", "action"} {
		for _, tc := range []struct {
			peer string
			csrf bool
			want int
		}{{"127.0.0.1:1234", false, 401}, {"203.0.113.1:1234", true, 403}} {
			body := &failOnReadBody{}
			r := httptest.NewRequest(http.MethodPost, "/api/media/"+route, body)
			r.RemoteAddr = tc.peer
			r.Header.Set("Content-Type", "application/json")
			if tc.csrf {
				r.AddCookie(cookie)
				r.Header.Set(csrfHeaderName, cookie.Value)
			}
			w := httptest.NewRecorder()
			handler.ServeHTTP(w, r)
			if w.Code != tc.want || body.read {
				t.Fatalf("%s: status=%d body read=%v", route, w.Code, body.read)
			}
		}
	}
}

func TestUnavailableMediaDoesNotPreventConsole(t *testing.T) {
	handler := Handler(nil, "", nil, nil)
	w := httptest.NewRecorder()
	r := httptest.NewRequest(http.MethodGet, "/api/media/snapshot", nil)
	r.RemoteAddr = "127.0.0.1:1234"
	handler.ServeHTTP(w, r)
	if w.Code != http.StatusServiceUnavailable {
		t.Fatalf("got %d", w.Code)
	}
}

func TestMediaFactoryOnlyRunsAfterRequestAdmission(t *testing.T) {
	calls := 0
	handler := Handler(nil, "", nil, nil, WithMediaServiceFactory(func() (*media.Service, error) {
		calls++
		return nil, errors.New("media queue is in use by another instance")
	}))
	if calls != 0 {
		t.Fatal("handler construction initialized media")
	}
	cookie := handlerCSRFCookie(t, handler)
	for _, route := range []string{"snapshot", "install", "remove", "inspect", "add", "action"} {
		for _, input := range []struct {
			name, method, peer, forwarding string
			csrf                           bool
			want                           int
		}{
			{"wrong-method", http.MethodDelete, "127.0.0.1:1234", "", true, http.StatusMethodNotAllowed},
			{"remote", http.MethodPost, "203.0.113.1:1234", "", true, http.StatusForbidden},
			{"forwarded", http.MethodPost, "127.0.0.1:1234", "127.0.0.1", true, http.StatusForbidden},
			{"csrf", http.MethodPost, "127.0.0.1:1234", "", false, http.StatusUnauthorized},
		} {
			if route == "snapshot" {
				if input.name == "csrf" {
					continue // Read-only snapshots do not require a CSRF header.
				}
				if input.name != "wrong-method" {
					input.method = http.MethodGet
				}
			}
			body := &failOnReadBody{}
			request := httptest.NewRequest(input.method, "/api/media/"+route, body)
			request.RemoteAddr = input.peer
			request.Header.Set("X-Forwarded-For", input.forwarding)
			if input.csrf {
				request.AddCookie(cookie)
				request.Header.Set(csrfHeaderName, cookie.Value)
			}
			response := httptest.NewRecorder()
			handler.ServeHTTP(response, request)
			if response.Code != input.want || calls != 0 || body.read {
				t.Fatalf("%s/%s: status=%d, factory calls=%d, body read=%v", route, input.name, response.Code, calls, body.read)
			}
		}
	}
	for _, route := range []string{"install", "remove", "inspect", "add", "action"} {
		request := httptest.NewRequest(http.MethodPost, "/api/media/"+route, strings.NewReader("{"))
		request.RemoteAddr = "127.0.0.1:1234"
		request.Header.Set("Content-Type", "application/json")
		request.AddCookie(cookie)
		request.Header.Set(csrfHeaderName, cookie.Value)
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		if response.Code != http.StatusBadRequest || calls != 0 {
			t.Fatalf("malformed %s started media: status=%d, calls=%d", route, response.Code, calls)
		}
	}
	request := httptest.NewRequest(http.MethodGet, "/api/media/snapshot", nil)
	request.RemoteAddr = "127.0.0.1:1234"
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusServiceUnavailable || calls != 1 ||
		!strings.Contains(response.Body.String(), "queue is in use by another instance") || strings.Contains(response.Body.String(), "remote mode") {
		t.Fatalf("untruthful factory failure: %d, %d, %s", response.Code, calls, response.Body.String())
	}
}

func TestMediaEmbeddingOptionRemainsCompatibleAndLastOptionWins(t *testing.T) {
	service, err := media.NewAt(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer service.Close()
	factoryCalls := 0
	factory := func() (*media.Service, error) { factoryCalls++; return nil, errors.New("factory unavailable") }
	for _, input := range []struct {
		options []HandlerOption
		want    int
	}{
		{[]HandlerOption{WithMediaServiceFactory(factory), WithMediaService(service)}, http.StatusOK},
		{[]HandlerOption{WithMediaService(service), WithMediaServiceFactory(factory)}, http.StatusServiceUnavailable},
	} {
		handler := Handler(nil, "", nil, nil, input.options...)
		request := httptest.NewRequest(http.MethodGet, "/api/media/snapshot", nil)
		request.RemoteAddr = "127.0.0.1:1234"
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		if response.Code != input.want {
			t.Fatalf("embedding returned %d, want %d", response.Code, input.want)
		}
	}
	if factoryCalls != 1 {
		t.Fatalf("unexpected factory calls: %d", factoryCalls)
	}
}

func TestCrossSiteMediaSnapshotCannotInitializeQueue(t *testing.T) {
	calls := 0
	handler := Handler(nil, "", nil, nil, WithMediaServiceFactory(func() (*media.Service, error) {
		calls++
		return nil, errors.New("fixture queue unavailable")
	}))
	for _, input := range []struct {
		site  string
		want  int
		calls int
	}{
		{"cross-site", http.StatusForbidden, 0},
		{"same-site", http.StatusForbidden, 0},
		{"unexpected", http.StatusForbidden, 0},
		{"same-origin", http.StatusServiceUnavailable, 1},
		{"", http.StatusServiceUnavailable, 2}, // Native clients do not send Fetch Metadata.
		{"none", http.StatusServiceUnavailable, 3},
	} {
		request := httptest.NewRequest(http.MethodGet, "/api/media/snapshot", nil)
		request.RemoteAddr = "127.0.0.1:1234"
		if input.site != "" {
			request.Header.Set("Sec-Fetch-Site", input.site)
		}
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		if response.Code != input.want || calls != input.calls {
			t.Fatalf("site %q: status=%d, factory calls=%d", input.site, response.Code, calls)
		}
	}
}
