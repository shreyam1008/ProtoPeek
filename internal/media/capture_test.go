package media

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
)

func TestCaptureVariantsFilesAndStreams(t *testing.T) {
	var downloads atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" {
			if r.URL.Path != "/art/report" || r.URL.Query().Get("key") != "private" {
				t.Errorf("unexpected fetch: %s", r.URL.Path)
			}
			downloads.Add(1)
			w.Header().Set("Content-Type", "application/pdf")
			io.WriteString(w, "paper")
			return
		}
		w.Header().Set("Content-Type", "text/html")
		io.WriteString(w, `<base href="/art/"><base href="/ignored/">
			<picture><source srcset="data:image/png,AAAA 1x, hero,large.webp?sig=private 2x">
			<img data-original="cover.avif" data-srcset="small.jpg 320w, big.jpg 1200w" src="cover.avif#again"></picture>
			<video poster="still.png"><source type="application/x-mpegURL" src="watch"></video>
			<a href="movie.MPD?key=x">Watch</a><a href="track.OPUS">listen</a>
			<link rel="preload" as="video" href="teaser"><a href="report?key=private" download>paper</a>
			<a href="book.EPUB">book</a><a href="https://user:pass@bad.test/a.png">invalid</a>
			<script>var link = "hidden.jpg"</script>
			<script type="application/ld+json">{"@graph":[{"@type":"VideoObject","contentUrl":"clip.mkv"}]}</script>`)
	}))
	defer server.Close()
	p, err := Inspect(t.Context(), server.URL)
	if err != nil || p.Evidence() != (Evidence{Kind: "page", Images: 5, Streams: 2, Files: 2, Videos: 2, Audio: 1}) || downloads.Load() != 0 {
		t.Fatalf("inspection: %+v %v", p, err)
	}
	if p.Items[0].URL != server.URL+"/art/hero,large.webp?sig=private" || p.Items[0].Variant != "2x" {
		t.Fatal(p.Items[0])
	}
	s := testService(t)
	r, _ := Plan(server.URL, "file-links", 1, 1)
	r.Directory = t.TempDir()
	j, err := s.Add(r)
	if err != nil {
		t.Fatal(err)
	}
	done := awaitJob(t, s, j.ID, "completed")
	if done.DisplayName != "001 - report.pdf" || !strings.Contains(filepath.Base(j.Directory), "127.0.0.1") || downloads.Load() != 1 {
		t.Fatalf("wrong selection or name: %+v", done)
	}
	if b, err := os.ReadFile(filepath.Join(done.Directory, done.DisplayName)); err != nil || string(b) != "paper" {
		t.Fatalf("missing file: %s %v", b, err)
	}
}

func TestDirectCaptureUsesOneResponseAndRotatesOnlyCompletions(t *testing.T) {
	var count atomic.Int32
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if count.Add(1) != 1 {
			w.WriteHeader(http.StatusGone)
			return
		}
		w.Header().Set("Content-Type", "image/jpeg")
		io.WriteString(w, "photo")
	}))
	defer server.Close()
	root := t.TempDir()
	saved := make([]Job, 128)
	for i := range saved {
		saved[i] = Job{ID: fmt.Sprint(i), Status: "failed", Request: Request{Engine: "native-go"}}
	}
	saved[6].Status = "completed"
	raw, _ := json.Marshal(saved)
	if err := os.WriteFile(filepath.Join(root, "jobs.json"), raw, 0600); err != nil {
		t.Fatal(err)
	}
	s, err := NewAt(root)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	r, _ := Plan(server.URL+"/image?key=private", "images", 1, 1)
	r.Directory = t.TempDir()
	j, err := s.Add(r)
	if err != nil {
		t.Fatal(err)
	}
	done := awaitJob(t, s, j.ID, "completed")
	if count.Load() != 1 || done.DisplayName != "001 - image.jpg" || len(s.Snapshot().Jobs) != 128 {
		t.Fatal(done)
	}
	if _, ok := s.Job("6"); ok {
		t.Fatal("did not retire completion")
	}
	if _, ok := s.Job("0"); !ok {
		t.Fatal("lost retry")
	}
}
