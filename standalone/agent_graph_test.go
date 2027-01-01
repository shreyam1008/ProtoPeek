package standalone

import (
	"strings"
	"testing"
)

func TestPairedJSONGraph(t *testing.T) {
	mux, manager := agentHarness(t)
	token := agentEnable(t, mux, manager, false)
	for _, tt := range []struct {
		input  string
		status int
	}{
		{`{"source":"{\"a\":[\"private\"]}","find":"private"}`, 200},
		{`{"source":"[1]","file":"private"}`, 400},
		{`{"source":"[]","depth":129}`, 400},
	} {
		w := agentRequest(mux, "/api/agent/call", `{"name":"json_graph","arguments":`+tt.input+`}`, token, false)
		if w.Code != tt.status || tt.status == 200 && (!strings.Contains(w.Body.String(), `"path":"/a/0"`) || strings.Contains(w.Body.String(), "private")) {
			t.Fatal(w.Code, w.Body.String())
		}
	}
	// Schema-valid calls return the workbench receipt even on operation failure.
	w := agentRequest(mux, "/api/agent/call", `{"name":"json_graph","arguments":{"source":"{\"private\":}"}}`, token, false)
	if w.Code != 200 || !strings.Contains(w.Body.String(), `"status":400`) || strings.Contains(w.Body.String(), "private") {
		t.Fatal(w.Code, w.Body.String())
	}
}
