package standalone

import (
	"hash/maphash"
	"slices"
	"strconv"
	"strings"

	"github.com/shreyam1008/ProtoPeek/internal/transfer"
)

type downloadView struct {
	transfer.Snapshot
	HistoryRevision string `json:"historyRevision,omitempty"`
	ReuseHistory    int    `json:"reuseHistory,omitempty"`
}

// A view-local cache hint, never an identifier or an authorization token.
// A restart invalidates every hint. The server retains no queue or client data.
var historySeed = maphash.MakeSeed()

func downloadRank(j transfer.Job) int {
	if j.Verification == "verifying" {
		return 0
	}
	switch j.Status {
	case transfer.JobDownloading, "processing", "cancelling":
		return 0
	case transfer.JobQueued:
		return 1
	case transfer.JobPaused:
		return 2
	case transfer.JobCompleted:
		return 4
	default:
		return 3
	}
}

func filesSnapshot(queue transfer.Snapshot, previous string) downloadView {
	view := downloadView{Snapshot: queue}
	view.Metrics.Activity = transfer.Activity{}
	active := 0
	mixed := false
	for i := range view.Jobs {
		job := &view.Jobs[i]
		mixed = mixed || job.Media != nil
		if downloadRank(*job) < 2 {
			view.Metrics.Include(job)
			active++
		}
	}
	// Preserve the engine's order for existing direct-only API consumers.
	if !mixed && previous == "" {
		return view
	}
	compare := func(a, b transfer.Job) int {
		if diff := downloadRank(a) - downloadRank(b); diff != 0 {
			return diff
		}
		return strings.Compare(b.CompletedAt, a.CompletedAt)
	}
	if !slices.IsSortedFunc(view.Jobs, compare) {
		// Some embedders return their own slice. Never rearrange the engine.
		view.Jobs = slices.Clone(view.Jobs)
		slices.SortStableFunc(view.Jobs, compare)
	}
	// Ordinary callers (including agents) always receive a complete snapshot.
	// Only a Files view with an exact copy may reuse the unchanged tail. Every
	// field and the order count, including late verification and retry changes.
	if previous == "" || active == len(view.Jobs) {
		return view
	}
	var h maphash.Hash
	h.SetSeed(historySeed)
	for _, j := range view.Jobs[active:] {
		if j.Media != nil {
			maphash.WriteComparable(&h, *j.Media)
			j.Media = nil
		}
		maphash.WriteComparable(&h, j)
	}
	view.HistoryRevision = strconv.FormatUint(h.Sum64(), 16)
	if previous == view.HistoryRevision {
		view.ReuseHistory = len(view.Jobs) - active
		view.Jobs = view.Jobs[:active]
	}
	return view
}
