package media

import (
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestNativeDownloadNeverDisclosesPageReferrer(t *testing.T) {
	for _, mode := range []string{"same-origin", "cross-origin", "cross-origin-redirect"} {
		t.Run(mode, func(t *testing.T) {
			s := testService(t)
			referrers := make(chan string, 10)
			destination := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				referrers <- r.Header.Get("Referer")
				w.Header().Set("Content-Type", "image/png")
				io.WriteString(w, "fixture-image")
			}))
			defer destination.Close()
			page := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				referrers <- r.Header.Get("Referer")
				switch r.URL.Path {
				case "/page":
					mediaURL := "/image.png"
					if mode == "cross-origin" {
						mediaURL = destination.URL + "/image.png"
					} else if mode == "cross-origin-redirect" {
						mediaURL = "/redirect?credential=media-secret"
					}
					w.Header().Set("Content-Type", "text/html")
					fmt.Fprintf(w, `<img src=%q>`, mediaURL)
				case "/redirect":
					http.Redirect(w, r, destination.URL+"/image.png", http.StatusFound)
				default:
					w.Header().Set("Content-Type", "image/png")
					io.WriteString(w, "fixture-image")
				}
			}))
			defer page.Close()
			job, err := s.Add(Request{URL: page.URL + "/page?token=page-secret", Engine: "native-go", Format: "images", Directory: t.TempDir(), Start: 1, End: 1})
			if err != nil {
				t.Fatal(err)
			}
			done := awaitJob(t, s, job.ID, "completed")
			if done.Request.URL != page.URL+"/page" {
				t.Fatalf("completed source was not redacted: %q", done.Request.URL)
			}
			saved, err := os.ReadFile(filepath.Join(s.root, "jobs.json"))
			if err != nil || strings.Contains(string(saved), "page-secret") {
				t.Fatalf("completed job persisted a query or could not be read: %v", err)
			}
			matches, err := filepath.Glob(filepath.Join(done.Directory, "001 - *.png"))
			if err != nil || len(matches) != 1 {
				t.Fatalf("missing downloaded fixture: %v %v", matches, err)
			}
			if data, err := os.ReadFile(matches[0]); err != nil || string(data) != "fixture-image" {
				t.Fatalf("wrong downloaded fixture: %q %v", data, err)
			}
			close(referrers)
			for header := range referrers {
				if header != "" {
					t.Fatalf("source URL disclosed in Referer: %q", header)
				}
			}
		})
	}
}

func TestNativePageManifestOmitsQueryAndFragment(t *testing.T) {
	s := testService(t)
	page := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("token") != "fixture-key" {
			http.Error(w, "missing token", http.StatusForbidden)
			return
		}
		w.Header().Set("Content-Type", "text/html")
		io.WriteString(w, "<html><body>fixture page</body></html>")
	}))
	defer page.Close()
	job, err := s.Add(Request{URL: page.URL + "/page?token=fixture-key#private", Engine: "native-go", Format: "page", Directory: t.TempDir(), Start: 1, End: 1})
	if err != nil {
		t.Fatal(err)
	}
	done := awaitJob(t, s, job.ID, "completed")
	source, err := os.ReadFile(filepath.Join(done.Directory, "source.json"))
	if err != nil || !strings.Contains(string(source), page.URL+"/page") || strings.Contains(string(source), "fixture-key") || strings.Contains(string(source), "#private") {
		t.Fatalf("wrong source manifest: %s (%v)", source, err)
	}
}

func TestNativeRedirectNeverSendsReferrerOnTLSDowngrade(t *testing.T) {
	observed := make(chan string, 1)
	destination := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		observed <- r.Header.Get("Referer")
		io.WriteString(w, "fixture")
	}))
	defer destination.Close()
	source := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, destination.URL+"/image", http.StatusFound)
	}))
	defer source.Close()
	client := mediaHTTP()
	client.Transport = source.Client().Transport
	response, err := client.Get(source.URL + "/private/page?token=secret")
	if err != nil {
		t.Fatal(err)
	}
	defer response.Body.Close()
	if data, err := io.ReadAll(response.Body); err != nil || string(data) != "fixture" {
		t.Fatalf("redirect fixture failed: %q %v", data, err)
	}
	if header := <-observed; header != "" {
		t.Fatalf("TLS source disclosed to HTTP destination: %q", header)
	}
}
