package standalone

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/shreyam1008/ProtoPeek/internal/communitytools"
	"github.com/shreyam1008/ProtoPeek/internal/extensionstore"
	"github.com/shreyam1008/ProtoPeek/internal/managedtools"
	"github.com/shreyam1008/ProtoPeek/internal/media"
	"github.com/shreyam1008/ProtoPeek/internal/transfer"
)

func TestLibraryReflectsMediaCapabilityWithoutOpeningQueue(t *testing.T) {
	root := t.TempDir()
	for _, key := range []string{"HOME", "XDG_CACHE_HOME", "XDG_CONFIG_HOME", "APPDATA", "LOCALAPPDATA", "PATH"} {
		t.Setenv(key, root)
	}
	for _, enabled := range []bool{true, false} {
		var options []HandlerOption
		if enabled {
			options = append(options, WithMediaServiceFactory(func() (*media.Service, error) {
				t.Fatal("library opened the queue")
				return nil, nil
			}))
		}
		handler := Handler(nil, "", nil, nil, options...)
		req := httptest.NewRequest(http.MethodGet, "/api/extensions/managed?view=library", nil)
		req.RemoteAddr = "127.0.0.1:1234"
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, req)
		var result struct {
			managedtools.Inventory
			Platform string `json:"platform"`
		}
		if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil || result.SchemaVersion != 1 || result.Platform == "" || strings.Contains(w.Body.String(), `"jobs":`) || strings.Contains(w.Body.String(), `"directory":`) {
			t.Fatalf("invalid library response: %s", w.Body)
		}
		seen := map[string]bool{}
		for _, tool := range result.Tools {
			if tool.SourceURL != "" || tool.Path != "" || tool.RecoveryPath != "" {
				t.Fatalf("unexpected details in library row: %+v", tool)
			}
			if seen[tool.ID] || !extensionstore.IsKnown(tool.ID) {
				t.Fatalf("unexpected tool %q", tool.ID)
			}
			seen[tool.ID] = true
			if extensionstore.IsMedia(tool.ID) {
				if enabled == strings.Contains(tool.Message, "disabled") || !enabled && (tool.CanInstall || tool.CanRemove || tool.Status != "unavailable") {
					t.Fatalf("media enabled=%v: %+v", enabled, tool)
				}
			}
		}
		if len(seen) != 6+len(communitytools.IDs()) || !seen["kubectl"] {
			t.Fatalf("incomplete library: %v", seen)
		}
	}
	if entries, err := os.ReadDir(root); err != nil || len(entries) != 0 {
		t.Fatalf("reading library changed storage: %v %v", entries, err)
	}
}

func TestManagedExtensionInventoryReadAndGuards(t *testing.T) {
	mux := http.NewServeMux()
	registerManagedExtensions(mux, nil, false)
	for _, tc := range []struct {
		query, peer, site string
		want              int
	}{
		{"", "127.0.0.1:1234", "same-origin", 200},
		{"?view=library", "127.0.0.1:1234", "same-origin", 200},
		{"?view=library&id=jq", "127.0.0.1:1234", "", 400},
		{"?view=library", "127.0.0.1:1234", "cross-site", 403},
		{"?view=library", "192.0.2.1:1234", "", 403},
		{"?id=cloudflared", "127.0.0.1:1234", "", 200},
		{"?id=yt-dlp", "127.0.0.1:1234", "", 200},
		{"?id=gallery-dl", "127.0.0.1:1234", "", 200},
		{"?id=deno", "127.0.0.1:1234", "", 200},
		{"?id=ffmpeg", "127.0.0.1:1234", "", 200},
		{"?id=grpcurl", "127.0.0.1:1234", "", 200},
		{"?id=cloudflared&id=aria2", "127.0.0.1:1234", "", 400},
		{"?id=cloudflared&", "127.0.0.1:1234", "", 400},
		{"?id=unknown", "127.0.0.1:1234", "", 400},
		{"", "192.0.2.1:1234", "", 403},
		{"", "127.0.0.1:1234", "cross-site", 403},
	} {
		req := httptest.NewRequest(http.MethodGet, "http://localhost/api/extensions/managed"+tc.query, nil)
		req.RemoteAddr = tc.peer
		req.Header.Set("Sec-Fetch-Site", tc.site)
		response := httptest.NewRecorder()
		mux.ServeHTTP(response, req)
		if response.Code != tc.want {
			t.Errorf("query %q peer %q site %q: got %d, want %d", tc.query, tc.peer, tc.site, response.Code, tc.want)
		}
		if tc.want == 200 && !json.Valid(response.Body.Bytes()) {
			t.Errorf("invalid JSON: %s", response.Body.String())
		}
	}
	req := httptest.NewRequest(http.MethodPost, "http://localhost/api/extensions/managed/install", nil)
	req.RemoteAddr = "127.0.0.1:1234"
	response := httptest.NewRecorder()
	mux.ServeHTTP(response, req)
	if response.Code < 400 {
		t.Fatalf("unauthenticated install accepted: %d", response.Code)
	}
}

func TestManagedCommunityBusyAdvice(t *testing.T) {
	root := t.TempDir()
	t.Setenv("HOME", root)
	t.Setenv("LOCALAPPDATA", root)
	t.Setenv("XDG_CACHE_HOME", root)
	manager, err := communitytools.New()
	if err != nil {
		t.Fatal(err)
	}
	tool, err := manager.Status("grpcurl")
	if err != nil {
		t.Fatal(err)
	}
	if tool.Status == "unavailable" {
		t.Skip("grpcurl is unavailable on this host")
	}
	cache, err := os.UserCacheDir()
	if err != nil {
		t.Fatal(err)
	}
	dir := filepath.Join(cache, "protopeek", "community-tools", "grpcurl")
	if err := os.MkdirAll(filepath.Join(dir, tool.Version), 0700); err != nil {
		t.Fatal(err)
	}
	lease, err := (transfer.FileLocker{}).TryLock(filepath.Join(dir, "operation.lock"))
	if err != nil {
		t.Fatal(err)
	}
	defer lease.Release()
	handler := Handler(nil, "", nil, nil)
	cookie := handlerCSRFCookie(t, handler)
	req := httptest.NewRequest(http.MethodPost, "/api/extensions/managed/remove", strings.NewReader(`{"id":"grpcurl"}`))
	req.RemoteAddr = "127.0.0.1:1234"
	req.Header.Set("Content-Type", "application/json")
	req.AddCookie(cookie)
	req.Header.Set(csrfHeaderName, cookie.Value)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, req)
	if response.Code != http.StatusConflict || !strings.Contains(response.Body.String(), "running companion") || strings.Contains(response.Body.String(), "Quick Tunnel") {
		t.Fatalf("status %d: %s", response.Code, response.Body.String())
	}
}

func TestManagedMediaWritesDirectUsersToOwnedMediaService(t *testing.T) {
	handler := Handler(nil, "", nil, nil)
	cookie := handlerCSRFCookie(t, handler)
	req := httptest.NewRequest(http.MethodPost, "/api/extensions/managed/install", strings.NewReader(`{"id":"gallery-dl"}`))
	req.RemoteAddr = "127.0.0.1:1234"
	req.Header.Set("Content-Type", "application/json")
	req.AddCookie(cookie)
	req.Header.Set(csrfHeaderName, cookie.Value)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, req)
	if response.Code != http.StatusBadRequest || !strings.Contains(response.Body.String(), "media service") {
		t.Fatalf("status %d: %s", response.Code, response.Body.String())
	}
}
