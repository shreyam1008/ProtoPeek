package standalone

import (
	"bytes"
	"compress/gzip"
	"io"
	"io/fs"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	appassets "github.com/shreyam1008/ProtoPeek/internal/resources/app"
)

func TestEmbeddedConsoleAssetRanges(t *testing.T) {
	t.Parallel()
	handler := http.StripPrefix("/console", Handler(nil, "", nil, nil, WithBasePath("/console")))
	for pattern, wantType := range map[string]string{
		"assets/*.js":  "application/javascript",
		"assets/*.css": "text/css; charset=utf-8",
	} {
		names, err := fs.Glob(appassets.Files(), pattern)
		if err != nil || len(names) == 0 {
			t.Fatalf("finding %s: %v (%d matches)", pattern, err, len(names))
		}
		data, err := os.ReadFile(filepath.Join("../internal/resources/app/dist", names[0]))
		if err != nil || len(data) < 2 {
			t.Fatalf("reading %s: %v (%d bytes)", names[0], err, len(data))
		}
		url := "/console/" + names[0]
		req := httptest.NewRequest(http.MethodGet, url, nil)
		req.Header.Set("Accept-Encoding", "gzip")
		req.Header.Set("Range", "bytes=0-1")
		res := httptest.NewRecorder()
		handler.ServeHTTP(res, req)
		if res.Code != http.StatusPartialContent || !bytes.Equal(res.Body.Bytes(), data[:2]) {
			t.Fatalf("%s: range status = %d, bytes = %d", url, res.Code, res.Body.Len())
		}
		if got := res.Header().Get("Content-Type"); got != wantType {
			t.Fatalf("%s: Content-Type = %q, want %q", url, got, wantType)
		}
		if res.Header().Get("Content-Encoding") != "" {
			t.Fatalf("%s: expected an identity range", url)
		}
	}
}

func TestEmbeddedConsoleDelivery(t *testing.T) {
	t.Parallel()
	handler := Handler(nil, "", nil, nil)
	get := func(url, encoding string) *httptest.ResponseRecorder {
		r := httptest.NewRequest(http.MethodGet, url, nil)
		r.Header.Set("Accept-Encoding", encoding)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		return w
	}
	for _, url := range []string{"/", "/api/bootstrap?view=home", "/assets/missing-12345678.js", "/favicon.svg"} {
		res := get(url, "gzip")
		if strings.Contains(res.Header().Get("Cache-Control"), "immutable") || res.Header().Get("Content-Encoding") != "" {
			t.Fatalf("%s should not use fingerprinted asset delivery", url)
		}
	}
	raw := os.DirFS("../internal/resources/app/dist")
	assets, err := fs.Glob(raw, "assets/*")
	if err != nil || len(assets) == 0 {
		t.Fatalf("missing console assets: %v", err)
	}
	for _, name := range assets {
		if !strings.HasSuffix(name, ".js") && !strings.HasSuffix(name, ".css") {
			continue
		}
		want, err := fs.ReadFile(raw, name)
		if err != nil {
			t.Fatal(err)
		}
		res := get("/"+name, "br, gzip, deflate")
		if res.Code != http.StatusOK || res.Header().Get("Cache-Control") != "private, max-age=31536000, immutable" {
			t.Fatalf("%s: status %d, cache %s", name, res.Code, res.Header().Get("Cache-Control"))
		}
		var body io.Reader = res.Body
		if appassets.Packed {
			if res.Header().Get("Content-Encoding") != "gzip" || res.Header().Get("Vary") != "Accept-Encoding" {
				t.Fatalf("%s: missing compressed response headers", name)
			}
			stream, err := gzip.NewReader(body)
			if err != nil {
				t.Fatal(err)
			}
			body = stream
			plain := get("/"+name, "gzip;q=0, *;q=1")
			if plain.Header().Get("Content-Encoding") != "" || !bytes.Equal(plain.Body.Bytes(), want) {
				t.Fatalf("%s: identity response differs from the build", name)
			}
		}
		got, err := io.ReadAll(body)
		if err != nil || !bytes.Equal(got, want) {
			t.Fatalf("%s: browser response differs from the build: %v", name, err)
		}
	}
}

func TestEmbeddedConsoleNegotiation(t *testing.T) {
	t.Parallel()
	if !appassets.Packed {
		t.Skip("requires scripts/pack-console.mjs and -tags protopeek_packed")
	}
	handler := Handler(nil, "", nil, nil)
	names, err := fs.Glob(appassets.Files(), "assets/index-*.js")
	if err != nil || len(names) != 1 {
		t.Fatalf("missing console entry: %v", err)
	}
	for _, test := range []struct {
		header, encoding string
		status           int
	}{
		{"", "", 200},
		{"br, gzip;q=0.5", "gzip", 200},
		{"GZip ; Q=1, identity;q=0.5", "gzip", 200},
		{"gzip;q=0.1, identity;q=0.9", "", 200},
		{"*;q=0, identity;q=1", "", 200},
		{"*;q=0, gzip", "gzip", 200},
		{"identity;q=0, gzip;q=0", "", 406},
		{"*;q=0", "", 406},
	} {
		r := httptest.NewRequest(http.MethodHead, "/"+names[0], nil)
		r.Header.Set("Accept-Encoding", test.header)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		if w.Code != test.status || w.Header().Get("Content-Encoding") != test.encoding || (test.status == 200 && w.Body.Len() != 0) {
			t.Errorf("%q: status %d, encoding %q, body %d", test.header, w.Code, w.Header().Get("Content-Encoding"), w.Body.Len())
		}
	}
}
