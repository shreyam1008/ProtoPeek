package standalone

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/shreyam1008/ProtoPeek/internal/agentlink"
	"github.com/shreyam1008/ProtoPeek/internal/localshare"
	"github.com/shreyam1008/ProtoPeek/internal/media"
	"github.com/shreyam1008/ProtoPeek/internal/transfer"
)

// Check the retained activity as well as the live response. A truncated or
// invalid browser payload must never be kept as a raw file-tool preview.
func checkAgentTransferReceipt(t *testing.T, mux http.Handler, result agentlink.Result, private ...string) {
	t.Helper()
	stored := agentRequest(mux, "/api/agent/result?id="+result.ID, "", "", true)
	body, err := json.Marshal(result)
	if err != nil || stored.Code != 200 || strings.TrimSpace(stored.Body.String()) != string(body) {
		t.Fatal("the bounded transfer receipt did not match the live response")
	}
	for _, text := range private {
		if strings.Contains(string(body), text) {
			t.Fatal("private value present in transfer response or activity")
		}
	}
}

func TestAgentDownloadQueueFiltersBeforeLimitingAndRetaining(t *testing.T) {
	mux, m := agentHarness(t)
	service := &fakeTransferService{snapshot: transfer.Snapshot{
		Health:             transfer.Health{Ready: true, Status: "running", Engine: "native", BinaryPath: "/private", Message: "private"},
		Config:             transfer.HostConfig{DownloadDirectory: "/private", UserAgent: "private"},
		Metrics:            transfer.Metrics{ActiveCount: 32, CompletedCount: 1, TotalCount: 33},
		PersistenceWarning: "private",
		PreservedPartials:  []transfer.PreservedPartial{{Path: "/private"}},
	}}
	for i := range 32 {
		service.snapshot.Jobs = append(service.snapshot.Jobs, transfer.Job{
			ID: fmt.Sprintf("%016x", i), Status: transfer.JobDownloading, Verification: "pending",
			Directory: "/private", Name: "private.zip", OutputPath: "/private.zip", Source: "https://private.test/?token=private",
			ErrorMessage: "private", VerifyMessage: "private", RetryReason: "private", ActualSHA256: strings.Repeat("a", 64),
		})
	}
	service.snapshot.Jobs[0].Status = "private"
	service.snapshot.Jobs[0].Verification = "private"
	service.snapshot.Jobs[0].ID = "private"
	id := strings.Repeat("b", 32)
	service.snapshot.Jobs = append(service.snapshot.Jobs, transfer.Job{
		ID: id, Status: transfer.JobCompleted, Historical: true, TotalBytes: 12, CompletedBytes: 12, Verification: "verified",
		CompletedAt: "2026-12-11T12:00:00Z",
	})
	registerTransferHandlers(mux, service, nil)
	token := agentEnable(t, mux, m, false)
	result := callAgentProtocol(t, mux, token, "download_queue", json.RawMessage(`{}`))
	checkAgentTransferReceipt(t, mux, result, "private", "token", "config", strings.Repeat("a", 64), id)
	var queue struct {
		transfer.Snapshot
		Omitted int `json:"omittedJobs"`
	}
	if result.State != "completed" || json.Unmarshal(result.Data, &queue) != nil || queue.Omitted != 1 ||
		len(queue.Jobs) != 32 || queue.Metrics.TotalCount != 33 || queue.Health.Engine != "native" ||
		queue.Jobs[0].Verification != "unknown" || queue.PersistenceWarning == "" {
		t.Fatalf("unexpected queue evidence: %s", result.Data)
	}
	result = callAgentProtocol(t, mux, token, "download_queue", json.RawMessage(`{"id":"`+id+`"}`))
	var match transfer.Snapshot
	if result.State != "completed" || json.Unmarshal(result.Data, &match) != nil || len(match.Jobs) != 1 ||
		match.Jobs[0].ID != id || !match.Jobs[0].Historical || match.Jobs[0].Verification != "verified" ||
		match.Jobs[0].CompletedBytes != 12 || match.Jobs[0].CompletedAt != "2026-12-11T12:00:00Z" {
		t.Fatalf("missing selected job: %s", result.Data)
	}
	service.snapshot.PersistenceWarning = ""
	result = callAgentProtocol(t, mux, token, "download_queue", json.RawMessage(`{"id":"ffffffffffffffff"}`))
	if result.State != "failed" || !strings.Contains(result.Preview, "job not found in this snapshot") || len(result.Data) != 0 {
		t.Fatal("absent job was not reported explicitly")
	}
	for _, call := range []string{
		`{"name":"download_start_engine"}`,
		`{"name":"download_add","arguments":{"url":"https://example.test/file"}}`,
		`{"name":"download_action","arguments":{"id":"0123456789abcdef","action":"pause"}}`,
		`{"name":"download_engine","arguments":{"action":"built-in"}}`,
		`{"name":"download_action","arguments":{"id":"0123456789abcdef01234567","action":"open-folder"}}`,
		`{"name":"download_add","arguments":{"url":"https://example.test/path","saveAs":"page"}}`,
	} {
		if resp := agentRequest(mux, "/api/agent/call", call, token, false); resp.Code != http.StatusForbidden {
			t.Fatalf("unexpected write response: %d", resp.Code)
		}
	}
	if !slices.Equal(service.calls, []string{"snapshot", "snapshot", "snapshot"}) {
		t.Fatal("unexpected transfer operations:", service.calls)
	}
}

func TestAgentMediaAndPreferenceReceipts(t *testing.T) {
	mux, m := agentHarness(t)
	folder := realTransferTestDirectory(t)
	service := &fakeTransferService{snapshot: transfer.Snapshot{
		ConfigRevision: strings.Repeat("d", 64), Config: transfer.HostConfig{DownloadDirectory: folder},
		Health: transfer.Health{Status: "stopped"},
	}}
	queue, err := media.NewAt(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	defer queue.Close()
	m.downloads, m.observeMedia = service, queue.Observe
	registerTransferHandlers(mux, service, queue.Observe)
	registerMediaHandlers(mux, queue, nil, queue.Observe)
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/page" {
			w.Header().Set("Content-Type", "text/html")
			_, _ = w.Write([]byte(`<title>private</title><img src="/one.jpg"><img src="/two.jpg?private">`))
			return
		}
		if r.URL.Path != "/two.jpg" {
			t.Error("unexpected selection", r.URL.Path)
		}
		w.Header().Set("Content-Type", "image/jpeg")
		_, _ = w.Write([]byte("data"))
	}))
	defer server.Close()
	token := agentEnable(t, mux, m, false)
	call := func(name, body string, want int) agentlink.Result {
		t.Helper()
		result := callAgentProtocol(t, mux, token, name, json.RawMessage(body))
		checkAgentTransferReceipt(t, mux, result, "private", folder, server.URL, ".jpg", "configRevision")
		if result.Status != want {
			t.Fatalf("%s: %+v", name, result)
		}
		return result
	}
	url := server.URL + "/page?private"
	result := call("download_inspect", `{"url":"`+url+`"}`, 200)
	if !strings.Contains(string(result.Data), `"images":2`) || len(queue.Snapshot().Jobs) != 0 {
		t.Fatalf("unexpected inspection: %s", result.Data)
	}
	token = agentEnable(t, mux, m, true)
	result = call("download_engine", `{"action":"built-in"}`, 200)
	if !service.lastHostConfig.BuiltInOnly || !strings.Contains(string(result.Data), `"builtInOnly":true`) {
		t.Fatalf("preference was not applied: %s", result.Data)
	}
	call("download_engine", `{"action":"stop"}`, 204)
	call("download_add", `{"url":"`+url+`","saveAs":"images","outputName":"x"}`, 400)
	result = call("download_add", `{"url":"`+url+`","saveAs":"images","start":2}`, 200)
	var job media.Job
	if json.Unmarshal(result.Data, &job) != nil || len(job.ID) != 24 {
		t.Fatalf("invalid receipt: %s", result.Data)
	}
	id := `{"id":"` + job.ID + `"`
	deadline := time.Now().Add(5 * time.Second)
	for {
		saved, ok := queue.Job(job.ID)
		if ok && saved.Status == "completed" && saved.Files == 1 && saved.Request.Directory == folder {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("job did not complete: %+v", saved)
		}
		time.Sleep(10 * time.Millisecond)
	}
	result = call("download_queue", id+`}`, 200)
	var current transfer.Snapshot
	if json.Unmarshal(result.Data, &current) != nil || len(current.Jobs) != 1 || current.Jobs[0].Media == nil || current.Jobs[0].Media.Files != 1 || current.Jobs[0].CompletedBytes != 4 || current.Metrics.CompletedCount != 1 || current.Health.Ready {
		t.Fatalf("lost media evidence: %s", result.Data)
	}
	call("download_action", id+`,"action":"pause"}`, 400)
	call("download_action", id+`,"action":"forget"}`, 204)
	call("download_queue", id+`}`, 422)
}

func TestAgentDownloadUnavailableAndWriteReceipts(t *testing.T) {
	mux, m := agentHarness(t)
	service := &fakeTransferService{
		snapshot:    transfer.Snapshot{Health: transfer.Health{Status: "unavailable", Message: "private"}},
		startHealth: transfer.Health{Status: "running", Ready: true, Engine: "aria2", BinaryPath: "/private", Message: "private"},
	}
	registerTransferHandlers(mux, service, nil)
	token := agentEnable(t, mux, m, true)
	result := callAgentProtocol(t, mux, token, "download_queue", json.RawMessage(`{}`))
	if result.Status != 503 || result.State != "failed" || len(result.Data) != 0 {
		t.Fatal("unavailable snapshot returned an empty queue")
	}
	checkAgentTransferReceipt(t, mux, result, "private")
	result = callAgentProtocol(t, mux, token, "download_start_engine", json.RawMessage(`{}`))
	if result.State != "completed" || !strings.Contains(string(result.Data), `"engine":"aria2"`) {
		t.Fatal("lost engine receipt")
	}
	checkAgentTransferReceipt(t, mux, result, "private", "binaryPath")
	args := json.RawMessage(`{"id":"0123456789abcdef","action":"pause"}`)
	result = callAgentProtocol(t, mux, token, "download_action", args)
	if result.State != "completed" || result.Status != 204 || service.lastID != "0123456789abcdef" {
		t.Fatal("missing successful action")
	}
	service.actionErr = transfer.ErrQueueStateNotPersisted
	result = callAgentProtocol(t, mux, token, "download_action", args)
	if result.State != "completed" || !strings.Contains(string(result.Data), "persistenceWarning") {
		t.Fatal("lost persistence warning")
	}
}

func TestAgentLocalTransferRequiresDirectPairingAndOnlyReportsJobEvidence(t *testing.T) {
	mux, m := agentHarness(t)
	digest := strings.Repeat("f", 64)
	service := &localShareStateStub{state: localshare.Snapshot{
		Running: true, Name: "private", Directory: "/private", Addresses: []string{"192.0.2.1"}, Fingerprint: digest, Warning: "private",
		Peers: []localshare.Peer{{ID: "private", Address: "192.0.2.2", Name: "private"}},
		Jobs: []localshare.Job{
			{Direction: "receive", State: "pending", Size: 22, Name: "private.bin", Peer: "private", ID: "private"},
			{Direction: "send", State: "completed", Size: 12, Bytes: 12, SHA256: digest, Path: "/private"},
			{Direction: "private", State: "private", Error: "private", SHA256: digest},
		},
	}}
	registerLocalShareHandlers(mux, service)
	token := agentEnable(t, mux, m, false)
	body := `{"name":"local_transfer_status","arguments":{}}`
	for _, forwarded := range []bool{false, true} {
		req := httptest.NewRequest(http.MethodPost, "http://127.0.0.1:8844/api/agent/call", strings.NewReader(body))
		req.RemoteAddr = "127.0.0.1:1234"
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", token)
		want := http.StatusUnauthorized
		if forwarded {
			req.Header.Set("Authorization", "Bearer "+token)
			req.Header.Set("X-Forwarded-For", "192.0.2.3")
			want = http.StatusForbidden
		}
		response := httptest.NewRecorder()
		mux.ServeHTTP(response, req)
		if response.Code != want {
			t.Fatal(response.Code)
		}
	}
	if resp := agentRequest(mux, "/api/agent/call", `{"name":"local_transfer_status","arguments":{"accept":true}}`, token, false); resp.Code != 400 {
		t.Fatal("unexpected control argument admitted")
	}
	result := callAgentProtocol(t, mux, token, "local_transfer_status", json.RawMessage(`{}`))
	checkAgentTransferReceipt(t, mux, result, "private", digest, "192.0.2.", "peer", "directory", "fingerprint")
	var data struct {
		Running bool
		Jobs    []struct {
			Direction, State string
			Bytes, Size      int64
			SHA256Recorded   bool
		}
	}
	if result.State != "completed" || json.Unmarshal(result.Data, &data) != nil || !data.Running || len(data.Jobs) != 3 ||
		data.Jobs[0].State != "pending" || data.Jobs[0].Size != 22 || data.Jobs[1].Direction != "send" ||
		data.Jobs[1].Bytes != 12 || !data.Jobs[1].SHA256Recorded || data.Jobs[2].SHA256Recorded || data.Jobs[2].State != "unknown" {
		t.Fatalf("unexpected peer evidence: %s", result.Data)
	}
	if records := m.snapshot().Records; len(records) != 1 || records[0].Route != "/files/local" {
		t.Fatal("unexpected activity")
	}
}

type cancellableShareStub struct {
	localShareStateStub
	cancelled string
}

func (s *cancellableShareStub) Cancel(id string) error {
	if s.cancelled != "" || id != s.state.Jobs[0].ID {
		return fmt.Errorf("private failure from peer")
	}
	s.cancelled = id
	s.state.Jobs[0].State = "cancelled"
	return nil
}

func TestAgentCancelsOnlyAnExplicitTransferWithWriteAccess(t *testing.T) {
	mux, m := agentHarness(t)
	id := strings.Repeat("ab", 24)
	service := &cancellableShareStub{}
	service.state = localshare.Snapshot{Running: true, ExpiresAt: time.Now().Add(time.Hour), Jobs: []localshare.Job{
		{ID: id, Peer: "private", Name: "private", Direction: "receive", State: "receiving", BytesPerSecond: 500, ETASeconds: 2},
	}}
	registerLocalShareHandlers(mux, service)
	token := agentEnable(t, mux, m, false)
	status := callAgentProtocol(t, mux, token, "local_transfer_status", json.RawMessage(`{}`))
	checkAgentTransferReceipt(t, mux, status, "private")
	for _, field := range []string{id, `"bytesPerSecond":500`, `"etaSeconds":2`, `"expiresAt"`} {
		if !strings.Contains(string(status.Data), field) {
			t.Fatal(string(status.Data))
		}
	}
	args := json.RawMessage(`{"id":"` + id + `"}`)
	if result := agentRequest(mux, "/api/agent/call", `{"name":"local_transfer_cancel","arguments":`+string(args)+`}`, token, false); result.Code != 403 || service.cancelled != "" {
		t.Fatal("read-only pairing admitted cancellation", result.Code)
	}
	token = agentEnable(t, mux, m, true)
	for _, want := range []int{200, 409} {
		result := callAgentProtocol(t, mux, token, "local_transfer_cancel", args)
		checkAgentTransferReceipt(t, mux, result, "private")
		if result.Status != want || service.cancelled != id || want == 200 && !strings.Contains(string(result.Data), `"state":"cancelled"`) {
			t.Fatal(result)
		}
	}
}

func TestAgentLocalTransferDisabledIsDistinctFromStopped(t *testing.T) {
	for _, enabled := range []bool{false, true} {
		mux, m := agentHarness(t)
		var service LocalShareService
		if enabled {
			service = localshare.New()
		}
		registerLocalShareHandlers(mux, service)
		token := agentEnable(t, mux, m, false)
		result := callAgentProtocol(t, mux, token, "local_transfer_status", json.RawMessage(`{}`))
		if enabled {
			if result.State != "completed" || !strings.Contains(string(result.Data), `"running":false`) || service.Snapshot().Running {
				t.Fatal("status started sharing or failed to report the stopped session")
			}
		} else if result.State != "failed" || result.Status != http.StatusServiceUnavailable || !strings.Contains(result.Preview, "safe local launcher") {
			t.Fatal("unavailable host reported as an idle session")
		}
	}
}

func TestAgentTransferBadResponsesNeverExposePreviews(t *testing.T) {
	for _, test := range []struct {
		name, endpoint string
		status         int
		body           string
	}{
		{"local_transfer_status", "/api/local-share/snapshot", 200, `{"running":true,"name":"private"`},
		{"download_queue", "/api/transfers/snapshot", 200, `{"private":"` + strings.Repeat("x", 512<<10) + `"}`},
		{"download_queue", "/api/transfers/snapshot", 404, "private"},
		{"download_start_engine", "/api/transfers/start", 503, "private"},
		{"download_add", "/api/transfers/add", 409, `{"error":"private"}`},
	} {
		t.Run(test.name, func(t *testing.T) {
			mux, m := agentHarness(t)
			mux.HandleFunc(test.endpoint, func(w http.ResponseWriter, _ *http.Request) {
				w.WriteHeader(test.status)
				_, _ = w.Write([]byte(test.body))
			})
			token := agentEnable(t, mux, m, true)
			args := json.RawMessage(`{}`)
			if test.name == "download_add" {
				args = json.RawMessage(`{"url":"https://private.test/file"}`)
			}
			result := callAgentProtocol(t, mux, token, test.name, args)
			checkAgentTransferReceipt(t, mux, result, "private")
			if result.State != "failed" || len(result.Data) != 0 || result.Preview == "" || result.Status < 400 {
				t.Fatal("missing actionable error")
			}
		})
	}
}
