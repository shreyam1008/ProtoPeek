package standalone

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/shreyam1008/ProtoPeek/internal/transfer"
)

func TestFilesViewReusesOnlyAnIdenticalHistoryTail(t *testing.T) {
	queue := transfer.Snapshot{Jobs: []transfer.Job{
		{ID: "saved", Status: transfer.JobCompleted, Name: "private", Media: &transfer.MediaEvidence{Engine: "yt-dlp", Files: 1}},
		{ID: "active", Status: transfer.JobDownloading, TotalBytes: 256, BytesPerSecond: 32},
		{ID: "paused", Status: transfer.JobPaused},
	}}
	first := filesSnapshot(queue, "new")
	if first.HistoryRevision == "" || first.Jobs[0].ID != "active" || first.Jobs[1].ID != "paused" || queue.Jobs[0].ID != "saved" {
		t.Fatal("the view must order activity without modifying the engine's slice")
	}
	queue.Jobs[1].CompletedBytes = 32
	// Each observation reconstructs the nested media pointer.
	queue.Jobs[0].Media = &transfer.MediaEvidence{Engine: "yt-dlp", Files: 1}
	next := filesSnapshot(queue, first.HistoryRevision)
	body, err := json.Marshal(next)
	if err != nil || strings.Contains(string(body), "private") || len(next.Jobs) != 1 || next.ReuseHistory != 2 ||
		next.Metrics.Received != 32 || next.Metrics.ETA != 7 {
		t.Fatalf("expected only active progress, got %s: %v", body, err)
	}
	for _, change := range []func(){
		func() { queue.Jobs[0].Media.Notice = "changed" },
		func() { queue.Jobs[0].Verification = "mismatch" },
		func() { queue.Jobs[2].RetryAvailable = true },
		func() { queue.Jobs[1].Status = transfer.JobCompleted },
		func() { queue.Jobs = queue.Jobs[:2] },
	} {
		change()
		view := filesSnapshot(queue, next.HistoryRevision)
		if view.ReuseHistory != 0 || len(view.Jobs) != len(queue.Jobs) || next.HistoryRevision == view.HistoryRevision {
			t.Fatalf("stale completion or action evidence: %+v", view)
		}
		next = view
	}
	if full := filesSnapshot(queue, ""); full.HistoryRevision != "" || len(full.Jobs) != len(queue.Jobs) {
		t.Fatal("unconditional callers must receive every record")
	}
}
