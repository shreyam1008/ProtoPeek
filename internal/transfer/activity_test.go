package transfer

import (
	"math"
	"testing"
)

func TestConcurrentActivityRequiresAllEstimates(t *testing.T) {
	var a Activity
	for _, j := range []Job{
		{Status: JobDownloading, TotalBytes: 200, CompletedBytes: 100, BytesPerSecond: 3},
		{Status: JobDownloading, TotalBytes: 1250, CompletedBytes: 250, BytesPerSecond: 1000},
		{Status: JobPaused, TotalBytes: 200, CompletedBytes: 100},
		{Status: JobCompleted, CompletedBytes: 250},
	} {
		a.Include(&j)
	}
	if a.ETA != 34 || a.Total != 1450 || a.Received != 350 {
		t.Fatalf("fast download masked slower concurrent job: %+v", a)
	}
	for _, j := range []Job{
		{Status: JobQueued, TotalBytes: 400},
		{Status: JobDownloading, TotalBytes: 1},
		{Status: JobDownloading, TotalBytes: 1, BytesPerSecond: 2, Media: &MediaEvidence{Engine: "yt-dlp"}},
		{Status: JobCompleted, Verification: "verifying"},
		{Status: JobDownloading, TotalBytes: math.MaxInt64, CompletedBytes: math.MaxInt64},
		{Status: "processing"},
	} {
		combined := a
		combined.Include(&j)
		combined.Include(&Job{Status: JobDownloading, TotalBytes: 10, BytesPerSecond: 5})
		if combined.ETA != 0 || combined.Received < 0 || combined.Total < 0 {
			t.Fatalf("incomplete work %+v gave %+v", j, combined)
		}
	}
}
