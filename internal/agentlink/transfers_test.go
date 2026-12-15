package agentlink

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestTransferCatalogBoundsAndPermissions(t *testing.T) {
	for _, test := range []struct {
		name, args string
		writes     bool
	}{
		{"download_queue", `{}`, false},
		{"download_queue", `{"id":"1234567890abcdef"}`, false},
		{"download_queue", `{"id":"1234567890abcdef12345678"}`, false},
		{"download_inspect", `{"url":"https://example.test/page"}`, false},
		{"download_add", `{"url":"https://example.test/page","saveAs":"images","start":2,"end":8}`, true},
		{"download_action", `{"id":"1234567890abcdef","action":"retry"}`, true},
		{"download_action", `{"id":"1234567890abcdef1234567890abcdef","action":"pause"}`, true},
		{"download_engine", `{"action":"built-in"}`, true},
		{"download_queue", `{"id":"1234567890abcdef1234567890abcdef"}`, false},
		{"local_transfer_status", `{}`, false},
		{"local_transfer_cancel", `{"id":"` + strings.Repeat("a", 48) + `"}`, true},
		{"download_action", `{"id":"1234567890abcdef","action":"cancel"}`, true},
		{"download_start_engine", `{}`, true},
		{"download_add", `{"url":"https://example.test/file"}`, true},
	} {
		tool, err := Lookup(test.name, json.RawMessage(test.args))
		if err != nil || tool.Writes != test.writes || !tool.IsTransfer() {
			t.Fatalf("unexpected %s capability: %+v %v", test.name, tool, err)
		}
		if !test.writes && (tool.MaxDurationSeconds <= 0 || tool.MaxDurationSeconds > 10) {
			t.Fatal("unbounded inspection:", tool.Name)
		}
	}
	for _, test := range []struct{ name, args string }{
		{"local_transfer_status", `{"accept":true}`},
		{"local_transfer_status", `{"discover":true}`},
		{"local_transfer_status", `{"address":"private"}`},
		{"local_transfer_status", `{"id":"private"}`},
		{"local_transfer_status", `null`},
		{"local_transfer_cancel", `{"id":"0123456789abcdef"}`},
		{"local_transfer_cancel", `{"id":"` + strings.Repeat("a", 48) + `","accept":true}`},
		{"local_transfer_send", `{}`},
		{"local_transfer_decide", `{}`},
		{"download_queue", `{"id":"private"}`},
		{"download_queue", `{"id":"1234567890abcdef1234567"}`},
		{"download_queue", `{"id":null}`},
		{"download_queue", `{"recheck":true}`},
		{"download_queue", `{"path":"private"}`},
		{"download_start_engine", `{"path":"private"}`},
		{"download_add", `{"url":"https://private.test/?token=private","headers":[]}`},
		{"download_add", `{"url":"https://private.test/","expectedSHA256":"private"}`},
		{"download_action", `{"id":"1234567890abcdef","action":"open-folder","path":"private"}`},
		{"download_engine", `{"action":"built-in","aria2Path":"private"}`},
		{"download_add", `{"url":"https://private.test/","directory":"private"}`},
	} {
		if _, err := Lookup(test.name, json.RawMessage(test.args)); err == nil || strings.Contains(err.Error(), "private") {
			t.Errorf("%s accepted unsupported arguments or echoed private data: %v", test.name, err)
		}
	}
}

func TestTransferClientFiltersLegacyWorkbenchResponses(t *testing.T) {
	for _, test := range []struct {
		status int
		body   string
		want   string
	}{
		{200, `{"state":"completed","status":200,"data":{"health":{"status":"stopped","binaryPath":"private"},"config":{"downloadDirectory":"private"},"jobs":[]}}`, `"stopped"`},
		{200, `{"state":"completed","status":200,"truncated":true,"preview":"private"}`, "capture limit"},
		{200, `{"state":"failed","status":503,"preview":"private"}`, "Files > Downloader"},
		{400, `arguments contained private`, "workbench_info"},
		{401, `private`, "pair again"},
	} {
		t.Run(test.want, func(t *testing.T) {
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				w.WriteHeader(test.status)
				_, _ = w.Write([]byte(test.body))
			}))
			defer server.Close()
			client, err := NewClient(Connection{URL: server.URL, Token: "test"})
			if err != nil {
				t.Fatal(err)
			}
			defer client.HTTP.CloseIdleConnections()
			result, err := client.Call(context.Background(), Call{Name: "download_queue"})
			text := string(result.Data) + result.Preview
			if err != nil {
				text = err.Error()
			}
			if strings.Contains(text, "private") || !strings.Contains(text, test.want) {
				t.Fatal(text)
			}
			if test.status != 200 && err == nil || result.Truncated && result.State != "failed" {
				t.Fatalf("unexpected success: %+v", result)
			}
		})
	}
}
