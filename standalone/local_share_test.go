package standalone

import (
	"context"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/shreyam1008/ProtoPeek/internal/localshare"
)

func TestLocalShareSuggestsOnlyAnExistingDownloadsFolder(t *testing.T) {
	home := t.TempDir()
	t.Setenv("USERPROFILE", home)
	t.Setenv("HOME", home)
	folder := filepath.Join(home, "Downloads")
	service := localshare.New()
	handler := Handler(nil, "", nil, nil, WithLocalShareService(service))
	cookie := handlerCSRFCookie(t, handler)
	for _, want := range []string{"", folder} {
		if want != "" {
			if err := os.Mkdir(folder, 0700); err != nil {
				t.Fatalf("opening the view must not create Downloads: %v", err)
			}
		}
		req := httptest.NewRequest("POST", "/api/local-share/snapshot", strings.NewReader("{}"))
		req.RemoteAddr = "127.0.0.1:4321"
		req.Header.Set("Content-Type", "application/json")
		req.AddCookie(cookie)
		req.Header.Set(csrfHeaderName, cookie.Value)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, req)
		var got localshare.Snapshot
		if w.Code != 200 || json.Unmarshal(w.Body.Bytes(), &got) != nil || got.Running || got.Directory != want || service.Snapshot().Directory != "" {
			t.Fatalf("unexpected local suggestion: %d %s", w.Code, w.Body.String())
		}
	}
}

func TestLocalShareControlsRequireLocalCSRFBeforeBody(t *testing.T) {
	handler := Handler(nil, "", nil, nil, WithLocalShareService(localshare.New()))
	cookie := handlerCSRFCookie(t, handler)
	for _, action := range []string{"snapshot", "watch", "start", "stop", "discover", "connect", "decide", "cancel", "send"} {
		for _, authorized := range []bool{false, true} {
			body := &failOnReadBody{}
			req := httptest.NewRequest("POST", "/api/local-share/"+action, body)
			req.RemoteAddr = "203.0.113.5:4321"
			if authorized {
				req.AddCookie(cookie)
				req.Header.Set(csrfHeaderName, cookie.Value)
			}
			w := httptest.NewRecorder()
			handler.ServeHTTP(w, req)
			want := http.StatusUnauthorized
			if authorized {
				want = http.StatusForbidden
			}
			if w.Code != want || body.read {
				t.Fatalf("%s authorized=%v: %d read=%v", action, authorized, w.Code, body.read)
			}
		}
	}
	req := httptest.NewRequest("POST", "/api/local-share/snapshot", strings.NewReader("{}"))
	req.RemoteAddr = "127.0.0.1:4321"
	req.AddCookie(cookie)
	req.Header.Set(csrfHeaderName, cookie.Value)
	req.Header.Set("Content-Type", "application/json")
	w := httptest.NewRecorder()
	handler.ServeHTTP(w, req)
	if w.Code != 200 || !strings.Contains(w.Body.String(), `"running":false`) {
		t.Fatalf("Initial state: %d %s", w.Code, w.Body.String())
	}
}

func TestLocalShareIsOptInBeforeReadingHostInput(t *testing.T) {
	handler := Handler(nil, "", nil, nil)
	cookie := handlerCSRFCookie(t, handler)
	for _, action := range []string{"snapshot", "watch", "start", "stop", "discover", "connect", "decide", "cancel", "send"} {
		body := &failOnReadBody{}
		request := httptest.NewRequest(http.MethodPost, "/api/local-share/"+action, body)
		request.RemoteAddr = "127.0.0.1:4321"
		request.AddCookie(cookie)
		request.Header.Set(csrfHeaderName, cookie.Value)
		request.Header.Set("Content-Type", "application/json")
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		if response.Code != http.StatusServiceUnavailable || body.read {
			t.Fatalf("%s: code=%d read=%v", action, response.Code, body.read)
		}
		if !strings.Contains(response.Body.String(), "Local transfer is disabled") {
			t.Fatalf("%s: missing domain-specific unavailable guidance", action)
		}
	}
}

func TestLocalShareTypedNilIsUnavailable(t *testing.T) {
	var service *localshare.Service
	handler := Handler(nil, "", nil, nil, WithLocalShareService(service))
	cookie := handlerCSRFCookie(t, handler)
	request := httptest.NewRequest(http.MethodPost, "/api/local-share/snapshot", strings.NewReader("{}"))
	request.RemoteAddr = "127.0.0.1:4321"
	request.AddCookie(cookie)
	request.Header.Set(csrfHeaderName, cookie.Value)
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	if response.Code != http.StatusServiceUnavailable {
		t.Fatalf("nil native service should be unavailable: %d %s", response.Code, response.Body.String())
	}
}

type localShareStateStub struct {
	LocalShareService
	state localshare.Snapshot
}

type watchingService struct {
	localShareStateStub
	entered chan uint64
}

func (s *watchingService) Watch(ctx context.Context, revision uint64) {
	s.entered <- revision
	<-ctx.Done()
}

func TestWatchHasSeparateCapacityAndStopsOnDisconnect(t *testing.T) {
	s := &watchingService{entered: make(chan uint64, 8)}
	handler := Handler(nil, "", nil, nil, WithLocalShareService(s))
	cookie := handlerCSRFCookie(t, handler)
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	post := func(path, body string) int {
		req := httptest.NewRequestWithContext(ctx, http.MethodPost, "/api/local-share/"+path, strings.NewReader(body))
		req.RemoteAddr = "127.0.0.1:1234"
		req.Header.Set("Content-Type", "application/json")
		req.AddCookie(cookie)
		req.Header.Set(csrfHeaderName, cookie.Value)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, req)
		return w.Code
	}
	if code := post("watch", "{}"); code != 400 {
		t.Fatalf("watch without revision: %d", code)
	}
	done := make(chan int, 8)
	for range 8 {
		go func() { done <- post("watch", `{"after":7}`) }()
		select {
		case revision := <-s.entered:
			if revision != 7 {
				t.Fatal("wrong revision")
			}
		case <-ctx.Done():
			t.Fatal("watch not admitted")
		}
	}
	if code := post("snapshot", "{}"); code != 200 {
		t.Fatalf("watch blocked host controls: %d", code)
	}
	cancel()
	for range 8 {
		select {
		case <-done:
		case <-time.After(time.Second):
			t.Fatal("disconnected watch still running")
		}
	}
}

func (service *localShareStateStub) Start(name, directory string, _ int) error {
	service.state.Name, service.state.Directory, service.state.Running = name, directory, true
	return nil
}

func (service *localShareStateStub) Snapshot() localshare.Snapshot { return service.state }

func TestLocalShareHandlersShareTheInjectedSession(t *testing.T) {
	service := &localShareStateStub{}
	first := Handler(nil, "", nil, nil, WithLocalShareService(service))
	second := Handler(nil, "", nil, nil, WithLocalShareService(service))
	for index, handler := range []http.Handler{first, second} {
		cookie := handlerCSRFCookie(t, handler)
		action, body := "start", `{"name":"Shared session","directory":"owned test folder"}`
		if index == 1 {
			action, body = "snapshot", "{}"
		}
		request := httptest.NewRequest(http.MethodPost, "/api/local-share/"+action, strings.NewReader(body))
		request.RemoteAddr = "127.0.0.1:4321"
		request.AddCookie(cookie)
		request.Header.Set(csrfHeaderName, cookie.Value)
		request.Header.Set("Content-Type", "application/json")
		response := httptest.NewRecorder()
		handler.ServeHTTP(response, request)
		if response.Code != http.StatusOK || !strings.Contains(response.Body.String(), `"name":"Shared session"`) || !strings.Contains(response.Body.String(), `"running":true`) {
			t.Fatalf("handler %d did not retain the shared host session: %d %s", index, response.Code, response.Body.String())
		}
	}
}

type awaitingApproval struct {
	localShareStateStub
	entered chan context.Context
}

func (s *awaitingApproval) Send(ctx context.Context, _, _ string, _ int64, _ io.Reader) error {
	s.entered <- ctx
	<-ctx.Done()
	return ctx.Err()
}

func TestBrowserCanWithdrawOnlyItsOwnUnreadSend(t *testing.T) {
	s := &awaitingApproval{entered: make(chan context.Context, 2)}
	handler := Handler(nil, "", nil, nil, WithLocalShareService(s))
	cookie := handlerCSRFCookie(t, handler)
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	post := func(action, key, body string) int {
		r := httptest.NewRequestWithContext(ctx, http.MethodPost, "/api/local-share/"+action, strings.NewReader(body))
		r.RemoteAddr = "127.0.0.1:4321"
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("X-ProtoPeek-Send", key)
		r.AddCookie(cookie)
		r.Header.Set(csrfHeaderName, cookie.Value)
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		return w.Code
	}
	done := make(chan string, 2)
	start := func(key string) context.Context {
		go func() {
			post("send?name=same.txt&peer=same", key, "unread")
			done <- key
		}()
		select {
		case request := <-s.entered:
			return request
		case <-ctx.Done():
			t.Fatal("send not admitted")
			return nil
		}
	}
	first, second := strings.Repeat("a", 36), strings.Repeat("b", 36)
	a, b := start(first), start(second)
	for _, key := range []string{first, second} {
		if code := post("cancel", "", `{"sendKey":"`+key+`"}`); code != http.StatusNoContent {
			t.Fatalf("withdrawal failed: HTTP %d", code)
		}
		select {
		case stopped := <-done:
			if stopped != key || a.Err() == nil || (key == first && b.Err() != nil) {
				t.Fatal("withdrawal affected the wrong request")
			}
		case <-ctx.Done():
			t.Fatal("request still waiting after withdrawal")
		}
	}
}

func TestLocalShareCancellationUnblocksStalledBrowserBody(t *testing.T) {
	done := make(chan error, 1)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body := &localShareBody{ReadCloser: r.Body, controller: http.NewResponseController(w)}
		timer := time.AfterFunc(100*time.Millisecond, func() { _ = body.Close() })
		defer timer.Stop()
		_, err := io.Copy(io.Discard, body)
		done <- err
	}))
	defer server.Close()
	conn, err := net.Dial("tcp", server.Listener.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()
	_, err = io.WriteString(conn, "POST / HTTP/1.1\r\nHost: localhost\r\nContent-Length: 1024\r\n\r\nx")
	if err != nil {
		t.Fatal(err)
	}
	select {
	case err := <-done:
		if err == nil {
			t.Fatal("Stalled upload unexpectedly completed")
		}
	case <-time.After(3 * time.Second):
		t.Fatal("Cancellation left the browser body blocked")
	}
}
