package media

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestPlanUsesTheHostAndPathNotTheQuery(t *testing.T) {
	for _, tc := range []struct{ url, mode, engine, format string }{
		{"https://M.YOUTUBE.COM./watch?v=1", "auto", "yt-dlp", "video"},
		{"https://on.soundcloud.com/track", "auto", "yt-dlp", "audio"},
		{"https://artist.bandcamp.com/track/abc", "auto", "yt-dlp", "audio"},
		{"https://instagram.com/reel/clip", "auto", "yt-dlp", "video"},
		{"https://www.flickr.com/photos/user/1", "auto", "gallery-dl", "images"},
		{"https://imgur.com/a/album", "auto", "gallery-dl", "images"},
		{"https://i.imgur.com/a/123.png?sig=x", "auto", "", "file"},
		{"https://m.tiktok.com/file.mp4", "auto", "", "file"},
		{"https://notimgur.com/a/album", "auto", "", "file"},
		{"https://example.org/data", "file-links", "native-go", "file"},
		{"https://notsoundcloud.com/track", "auto", "", "file"},
		{"https://cdn.test/v.M3U8?token=x", "", "yt-dlp", "video"},
		{"https://notyoutube.com/?url=https://youtu.be/film.mpd", "auto", "", "file"},
		{"https://youtube.com.test/file.mp4", "auto", "", "file"},
		{"https://youtube.com/file", "file", "", "file"},
		{"https://source.test", "media", "native-go", "auto"},
		{"https://source.test", "video-links", "native-go", "video"},
		{"https://source.test", "audio-links", "native-go", "audio"},
		{"https://source.test", "gallery", "gallery-dl", "images"},
		{"https://source.test", "archive", "archivebox", "page"},
	} {
		got, err := Plan(tc.url, tc.mode, 1, 1)
		if err != nil || got.Engine != tc.engine || got.Format != tc.format || got.URL != tc.url {
			t.Errorf("%+v: %+v, %v", tc, got, err)
		}
	}
	for _, tc := range []struct {
		mode       string
		start, end int
	}{{"file", 1, 2}, {"page", 1, 3}, {"archive", 3, 3}, {"images", 2, 102}, {"audio", 0, 1}, {"media", 2, 1}, {"video", 10000, 10001}, {"invalid", 1, 1}} {
		if _, err := Plan("https://example.org", tc.mode, tc.start, tc.end); err == nil {
			t.Errorf("accepted %+v", tc)
		}
	}
}

func TestReadSavedDoesNotOwnOrRewriteHistory(t *testing.T) {
	home := t.TempDir()
	for _, name := range []string{"APPDATA", "HOME", "XDG_CONFIG_HOME"} {
		t.Setenv(name, home)
	}
	root, err := configDirectory()
	if err != nil {
		t.Fatal(err)
	}
	if state, err := ReadSaved(false); err != nil || len(state.Tools)+len(state.Jobs) != 0 {
		t.Fatalf("empty: %+v, %v", state, err)
	}
	if _, err := os.Stat(root); !os.IsNotExist(err) {
		t.Fatal("visit created media state")
	}
	lock, err := lockDirectory(root)
	if err != nil {
		t.Fatal(err)
	}
	defer lock.Release()
	path := filepath.Join(root, "jobs.json")
	raw := `[{"id":"running","status":"queued","request":{"engine":"native-go","url":"https://example.org/a?private=1"}}]`
	if err := os.WriteFile(path, []byte(raw), 0600); err != nil {
		t.Fatal(err)
	}
	if state, err := ReadSaved(false); err != nil || len(state.Jobs) != 1 || state.Jobs[0].Status != "unknown" || state.Jobs[0].RetryAvailable || strings.Contains(state.Jobs[0].Request.URL, "private") {
		t.Fatalf("misreported another process's job: %+v, %v", state, err)
	}
	if err := lock.Release(); err != nil {
		t.Fatal(err)
	}
	if state, err := ReadSaved(false); err != nil || state.Jobs[0].Status != "cancelled" || !state.Jobs[0].RetryAvailable {
		t.Fatalf("stale: %+v, %v", state, err)
	}
	if data, err := os.ReadFile(path); err != nil || string(data) != raw {
		t.Fatal("read-only inspection changed private retry data")
	}
	if err := os.WriteFile(path, []byte(`[{`), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := ReadSaved(false); err == nil {
		t.Fatal("corrupt history reported as empty")
	}
	if service, err := NewAt(root); err == nil {
		service.Close()
		t.Fatal("writer may overwrite corrupt data")
	}
	if data, err := os.ReadFile(path); err != nil || string(data) != `[{` {
		t.Fatal("damaged history overwritten")
	}
}

func TestInspectClassifiesAttachmentsAndPageSourcesAndSumsSavedBytes(t *testing.T) {
	s := testService(t)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/attach" {
			w.Header().Set("Content-Disposition", `attachment; filename="secret.html"`)
		}
		if r.URL.Path == "/page" || r.URL.Path == "/attach" {
			w.Header().Set("Content-Type", "text/html")
			_, _ = w.Write([]byte(`<title>secret</title><img src=" "><img src="a.jpg?secret"><img src="b.jpg"><audio><source src="a.ogg"></audio><video><source src="v.mp4"></video>`))
			return
		}
		w.Header().Set("Content-Type", "image/jpeg")
		_, _ = w.Write([]byte("photo"))
	}))
	defer server.Close()
	file, err := Inspect(t.Context(), server.URL+"/attach")
	if err != nil || file.Evidence().Kind != "file" {
		t.Fatalf("attachment: %+v, %v", file, err)
	}
	page, err := Inspect(t.Context(), server.URL+"/page")
	if err != nil || page.Evidence() != (Evidence{Kind: "page", Images: 2, Audio: 1, Videos: 1}) {
		t.Fatalf("page: %+v, %v", page, err)
	}
	data, _ := json.Marshal(page.Evidence())
	if strings.Contains(string(data), "secret") {
		t.Fatal("receipt disclosed private data")
	}
	req, err := Plan(server.URL+"/page", "images", 1, 2)
	if err != nil {
		t.Fatal(err)
	}
	req.Directory = t.TempDir()
	job, err := s.Add(req)
	if err != nil {
		t.Fatal(err)
	}
	done := awaitJob(t, s, job.ID, "completed")
	if done.Files != 2 || done.Bytes != 10 || done.Speed != 0 || done.ETA != 0 || done.Completed.IsZero() {
		t.Fatalf("wrong completion: %+v", done)
	}
}
