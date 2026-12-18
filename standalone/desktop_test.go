package standalone

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/shreyam1008/ProtoPeek/internal/thispc"
)

func TestDesktopLocalBoundaryAndPairedTools(t *testing.T) {
	mux, manager := agentHarness(t)
	registerThisPCHandlers(mux, thispc.NewService())
	token := agentEnable(t, mux, manager, false)
	const site = `{"entries":[{"origin":"https://example.org","method":"GET","status":404,"received":123}]}`
	for _, test := range []struct {
		name, input string
		want        int
	}{
		{"desktop_inspect", `{}`, 400},
		{"desktop_inspect", `{"acknowledgeLocalInspection":true,"pid":1,"seconds":31}`, 400},
		{"site_inspect", `{"entries":[{"method":"GET","origin":"https://example.org/private","status":200}]}`, 400},
		{"site_inspect", site, 200},
	} {
		w := agentRequest(mux, "/api/agent/call", `{"name":"`+test.name+`","arguments":`+test.input+`}`, token, false)
		if w.Code != test.want || test.want == 200 && !strings.Contains(w.Body.String(), `"errors":1`) {
			t.Fatal(w.Code, w.Body.String())
		}
	}
	for _, path := range []string{"/api/desktop/apps", "/api/desktop/site"} {
		r := httptest.NewRequest("POST", "http://127.0.0.1:8844"+path, strings.NewReader(site))
		r.Header.Set("Content-Type", "application/json")
		r.AddCookie(&http.Cookie{Name: csrfCookieName, Value: "test"})
		r.Header.Set(csrfHeaderName, "test")
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		if w.Code != 403 || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatal(w.Code)
		}
		if w = agentRequest(mux, path, site, "", false); w.Code != 401 {
			t.Fatal(w.Code)
		}
	}
}
