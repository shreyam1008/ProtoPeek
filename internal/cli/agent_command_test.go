package cli

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/modelcontextprotocol/go-sdk/mcp"
	"github.com/shreyam1008/ProtoPeek/internal/agentlink"
)

func TestAgentStdioFrameLimit(t *testing.T) {
	r := newAgentMessageReader(io.NopCloser(strings.NewReader("{\"id\":1}\n{\"id\":2}\n")))
	data, err := io.ReadAll(r)
	if err != nil || string(data) != "{\"id\":1}\n{\"id\":2}\n" {
		t.Fatal(string(data), err)
	}
	r = newAgentMessageReader(io.NopCloser(strings.NewReader(strings.Repeat("x", 257<<10))))
	if _, err := io.ReadAll(r); err == nil {
		t.Fatal("unbounded stdio frame accepted")
	}
}

func TestAgentMCPDiscoveryResourceAndCall(t *testing.T) {
	api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer local-test" || r.URL.Path != "/api/agent/call" {
			t.Error("wrong connection")
		}
		var call agentlink.Call
		if err := json.NewDecoder(r.Body).Decode(&call); err != nil {
			t.Error(err)
		}
		data := json.RawMessage(`{"version":"test"}`)
		if call.Name == "local_transfer_status" {
			if string(call.Arguments) != "{}" {
				t.Error("peer control arguments reached the workbench")
			}
			data = json.RawMessage(`{"running":false,"directory":"private","jobs":[{"state":"completed","direction":"receive","sha256Recorded":true}]}`)
		}
		_ = json.NewEncoder(w).Encode(agentlink.Result{ID: "receipt", State: "completed", Status: 200, Data: data})
	}))
	defer api.Close()
	bridge, err := agentlink.NewClient(agentlink.Connection{URL: api.URL, Token: "local-test"})
	if err != nil {
		t.Fatal(err)
	}
	defer bridge.HTTP.CloseIdleConnections()
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	clientTransport, serverTransport := mcp.NewInMemoryTransports()
	serverSession, err := newAgentMCPServer(bridge).Connect(ctx, serverTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer serverSession.Close()
	client := mcp.NewClient(&mcp.Implementation{Name: "test-agent", Version: "1"}, nil)
	session, err := client.Connect(ctx, clientTransport, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer session.Close()
	list, err := session.ListTools(ctx, nil)
	if err != nil || len(list.Tools) != len(agentlink.Tools()) {
		t.Fatal(list, err)
	}
	hints := map[string]bool{}
	for _, tool := range list.Tools {
		if tool.Annotations != nil {
			hints[tool.Name] = tool.Annotations.ReadOnlyHint
		}
	}
	if !hints["local_transfer_status"] || hints["local_transfer_cancel"] || !hints["download_queue"] || hints["download_add"] || hints["download_action"] || hints["download_start_engine"] {
		t.Fatal("incorrect file permissions advertised by MCP")
	}
	guide, err := session.ReadResource(ctx, &mcp.ReadResourceParams{URI: "protopeek://agent-guide"})
	if err != nil || len(guide.Contents) != 1 || guide.Contents[0].Text != agentlink.Guide {
		t.Fatal(guide, err)
	}
	result, err := session.CallTool(ctx, &mcp.CallToolParams{Name: "workbench_info", Arguments: map[string]any{}})
	if err != nil || result.IsError {
		t.Fatal(result, err)
	}
	result, err = session.CallTool(ctx, &mcp.CallToolParams{Name: "local_transfer_status", Arguments: map[string]any{}})
	if err != nil || result.IsError || len(result.Content) != 1 {
		t.Fatal(result, err)
	}
	text := result.Content[0].(*mcp.TextContent).Text
	if !strings.Contains(text, `"sha256Recorded":true`) || strings.Contains(text, "private") {
		t.Fatal("MCP file evidence missing or disclosed private data")
	}
	result, err = session.CallTool(ctx, &mcp.CallToolParams{Name: "local_transfer_status", Arguments: map[string]any{"accept": true}})
	if err != nil || !result.IsError || !strings.Contains(result.Content[0].(*mcp.TextContent).Text, "Files > Local transfer") {
		t.Fatal("MCP did not explain where to review offers", err)
	}
	result, err = session.CallTool(ctx, &mcp.CallToolParams{Name: "http_request", Arguments: map[string]any{"method": "DESTROY"}})
	if err != nil {
		t.Fatal(err)
	}
	if !result.IsError {
		t.Fatal("invalid arguments succeeded")
	}
}
