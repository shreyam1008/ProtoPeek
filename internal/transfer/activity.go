package transfer

import "math"

// Activity describes unfinished work, excluding paused jobs and past receipts.
// Concurrent transfers finish when the slowest one does. A fast transfer must
// not hide a stalled, queued or unknown-size job behind a reassuring ETA.
type Activity struct {
	Received                 int64 `json:"inFlightBytes,omitempty"`
	Total                    int64 `json:"inFlightTotal,omitempty"`
	ETA                      int64 `json:"etaSeconds,omitempty"`
	unknownSize, unknownTime bool
}

func (a *Activity) Include(j *Job) {
	if j.Status != JobDownloading && j.Status != JobQueued && j.Status != "processing" &&
		j.Status != "cancelling" && j.Verification != "verifying" {
		return
	}
	received := max(0, j.CompletedBytes)
	a.Received += min(math.MaxInt64-a.Received, received)
	if j.TotalBytes <= 0 || j.TotalBytes < received || j.TotalBytes > math.MaxInt64-a.Total {
		a.unknownSize = true
	}
	if a.unknownSize {
		a.Total = 0
	} else {
		a.Total += j.TotalBytes
	}
	if a.unknownSize || j.Status != JobDownloading || j.BytesPerSecond <= 0 || j.TotalBytes <= received || j.Verification == "verifying" || j.Media != nil && j.ETASeconds <= 0 {
		a.unknownTime = true
	}
	if a.unknownTime {
		a.ETA = 0
	} else {
		seconds := j.ETASeconds
		if seconds <= 0 {
			seconds = 1 + (j.TotalBytes-received-1)/j.BytesPerSecond
		}
		a.ETA = max(a.ETA, seconds)
	}
}
