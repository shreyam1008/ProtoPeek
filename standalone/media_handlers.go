package standalone

import (
	"errors"
	"math"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"

	"github.com/shreyam1008/ProtoPeek/internal/extensionstore"
	"github.com/shreyam1008/ProtoPeek/internal/media"
	"github.com/shreyam1008/ProtoPeek/internal/transfer"
)

// Merge only the visible evidence. The two services still own their own
// persistence, cancellation and retry rules. Keep active work above history.
func mergeMediaQueue(queue *transfer.Snapshot, observe mediaObserver) {
	snapshot, err := observe(false)
	if err != nil {
		queue.PersistenceWarning = strings.TrimSpace(queue.PersistenceWarning + " Media history unavailable. Check the local media directory and refresh.")
		return
	}
	if len(snapshot.Jobs) == 0 {
		return
	}
	jobs := make([]transfer.Job, 0, len(queue.Jobs)+len(snapshot.Jobs))
	for _, item := range snapshot.Jobs {
		job := transfer.Job{
			ID: item.ID, Directory: item.Directory, Status: transfer.JobStatus(item.Status),
			Media: &transfer.MediaEvidence{Engine: item.Request.Engine, Format: item.Request.Format, Files: item.Files, Notice: item.Warning},
			Name:  item.Request.Engine, Verification: "not_requested", RetryAvailable: item.RetryAvailable,
			CompletedBytes: int64(item.Bytes), TotalBytes: int64(item.Total),
		}
		if u, err := url.Parse(item.Request.URL); err == nil && u.Hostname() != "" && (u.Scheme == "http" || u.Scheme == "https") {
			u.User, u.RawQuery, u.ForceQuery, u.Fragment, u.RawFragment = nil, "", false, "", ""
			job.Source = u.String()
			job.Name = u.Hostname() + strings.TrimSuffix(u.EscapedPath(), "/")
		}
		if item.DisplayName != "" {
			job.Name = item.DisplayName
		}
		queue.Metrics.TotalCount++
		switch job.Status {
		case transfer.JobDownloading:
			queue.Metrics.ActiveCount++
			job.BytesPerSecond, job.ETASeconds = int64(item.Speed), int64(math.Ceil(item.ETA))
			queue.Metrics.BytesPerSecond += job.BytesPerSecond
			if item.Total > 0 {
				job.ProgressPercent = min(99.9, 100*item.Bytes/item.Total)
			}
		case "processing", "cancelling":
			queue.Metrics.ActiveCount++
			job.TotalBytes = 0
		case transfer.JobQueued:
			queue.Metrics.QueuedCount++
		case transfer.JobCompleted:
			queue.Metrics.CompletedCount++
			job.Historical = item.Historical
			if !item.Completed.IsZero() {
				job.CompletedAt = item.Completed.UTC().Format(time.RFC3339Nano)
			}
			job.ProgressPercent = 100
			job.OutputPath = job.Directory
			if item.Request.Engine == "archivebox" {
				job.Media.Notice = strings.TrimSpace(item.Message + " " + job.Media.Notice)
			}
		case transfer.JobFailed, transfer.JobCancelled:
			if job.Status == transfer.JobFailed {
				queue.Metrics.FailedCount++
			} else {
				queue.Metrics.CancelledCount++
			}
			job.ErrorMessage = item.Message
			if !item.RetryAvailable {
				job.RetryReason = "Set up " + item.Request.Engine + " before retrying this download."
			}
		}
		jobs = append(jobs, job)
	}
	queue.Jobs = append(jobs, queue.Jobs...)
	rank := func(job transfer.Job) int {
		if job.Verification == "verifying" {
			return 0
		}
		switch job.Status {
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
	slices.SortStableFunc(queue.Jobs, func(a, b transfer.Job) int {
		if d := rank(a) - rank(b); d != 0 {
			return d
		}
		return strings.Compare(b.CompletedAt, a.CompletedAt)
	})
}

// WithMediaService shares one local queue across console handlers.
func WithMediaService(service *media.Service) HandlerOption {
	return optFunc(func(opts *handlerOptions) {
		opts.mediaService = service
		opts.mediaServiceFactory = nil
		opts.mediaObserver = nil
		if service != nil {
			opts.mediaObserver = service.Observe
		}
	})
}

// WithMediaServiceFactory resolves a process-owned queue only after request
// admission. The caller owns its lifetime; this option never constructs it.
func WithMediaServiceFactory(factory func() (*media.Service, error)) HandlerOption {
	return optFunc(func(opts *handlerOptions) {
		opts.mediaService = nil
		opts.mediaServiceFactory = factory
		opts.mediaObserver = nil
	})
}

type mediaObserver func(withTools bool) (media.Snapshot, error)

// WithMediaObserver lets a lazy launcher show history without taking a queue lock.
func WithMediaObserver(observe func(bool) (media.Snapshot, error)) HandlerOption {
	return optFunc(func(opts *handlerOptions) { opts.mediaObserver = observe })
}

func localMediaRead(r *http.Request) bool {
	site := r.Header.Get("Sec-Fetch-Site")
	return isLoopbackPeer(r.RemoteAddr) && !hasForwardingHeaders(r) && (site == "" || site == "same-origin" || site == "none")
}

func registerMediaHandlers(mux *http.ServeMux, service *media.Service, factory func() (*media.Service, error), observe mediaObserver) {
	resolve := func(w http.ResponseWriter) *media.Service {
		if service != nil {
			return service
		}
		message := "Media downloads are disabled for this host. Use the safe local ProtoPeek launcher."
		if factory != nil {
			resolved, err := factory()
			if err == nil && resolved != nil {
				return resolved
			}
			message = "Media downloader could not be initialized."
			if err != nil {
				message = "Media downloader unavailable: " + err.Error()
			}
		}
		http.Error(w, message, http.StatusServiceUnavailable)
		return nil
	}
	mux.HandleFunc("/api/media/snapshot", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			w.WriteHeader(http.StatusMethodNotAllowed)
			return
		}
		if !localMediaRead(r) {
			w.WriteHeader(http.StatusForbidden)
			return
		}
		if observe != nil {
			snapshot, err := observe(true)
			if err != nil {
				http.Error(w, "Cannot read media history or tools.", http.StatusServiceUnavailable)
				return
			}
			writeTransferJSON(w, http.StatusOK, snapshot)
			return
		}
		if resolved := resolve(w); resolved != nil {
			writeTransferJSON(w, http.StatusOK, resolved.Snapshot())
		}
	})
	admission := newAdmissionLimiter(3)
	writeTools := func(w http.ResponseWriter, r *http.Request, service *media.Service) {
		if r.URL.RawQuery == "view=library" {
			writeLibrary(w, extensionstore.MediaInventory(service))
			return
		}
		writeTransferJSON(w, http.StatusOK, service.Snapshot())
	}
	registerTransferConfigPOST(mux, admission, "/api/media/install", "install media engine", func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			Engine string `json:"engine"`
		}
		if !decodeStrictTransferJSON(w, r, 1024, &input) {
			return
		}
		service := resolve(w)
		if service == nil {
			return
		}
		if err := service.Install(r.Context(), input.Engine); err != nil {
			if errors.Is(err, media.ErrRemoveInvalid) {
				http.Error(w, "Managed tool files could not be verified; nothing was removed. "+service.RecoveryGuidance(input.Engine), http.StatusConflict)
				return
			}
			if errors.Is(err, media.ErrInstallUnsupported) {
				http.Error(w, "This filesystem cannot safely install the tool. Use a local config directory on a filesystem that supports atomic rename.", http.StatusConflict)
				return
			}
			if errors.Is(err, media.ErrExternalToolPresent) {
				http.Error(w, "Use the installed tool on PATH or remove it from PATH before managed setup.", http.StatusConflict)
				return
			}
			if errors.Is(err, media.ErrLocalUnavailable) {
				http.Error(w, "Check the media configuration directory and its permissions.", http.StatusConflict)
				return
			}
			if errors.Is(err, media.ErrInstallUnsafe) {
				http.Error(w, "Existing local tool files or an unsafe directory prevent installation; no files were replaced. "+service.RecoveryGuidance(input.Engine), http.StatusConflict)
				return
			}
			writeTransferError(w, err, http.StatusBadRequest)
			return
		}
		writeTools(w, r, service)
	})
	registerTransferConfigPOST(mux, admission, "/api/media/remove", "remove media engine", func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			Engine string `json:"engine"`
		}
		if !decodeStrictTransferJSON(w, r, 1024, &input) {
			return
		}
		service := resolve(w)
		if service == nil {
			return
		}
		if err := service.Remove(input.Engine); err != nil {
			switch {
			case errors.Is(err, media.ErrRemoveBusy):
				http.Error(w, "Stop active media downloads before removing this tool", http.StatusConflict)
			case errors.Is(err, media.ErrNotInstalled):
				http.Error(w, "There is no managed copy to remove.", http.StatusConflict)
			case errors.Is(err, media.ErrRemoveInvalid):
				http.Error(w, "Managed tool files could not be verified; nothing was removed. "+service.RecoveryGuidance(input.Engine), http.StatusConflict)
			default:
				http.Error(w, "The tool could not be fully removed; check the local tool directory", http.StatusConflict)
			}
			return
		}
		writeTools(w, r, service)
	})
	registerTransferConfigPOST(mux, admission, "/api/media/inspect", "inspect media", func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			URL string `json:"url"`
		}
		if !decodeStrictTransferJSON(w, r, 16<<10, &input) {
			return
		}
		if observe == nil && resolve(w) == nil {
			return
		}
		preview, err := media.Inspect(r.Context(), input.URL)
		if err != nil {
			writeTransferError(w, err, http.StatusBadRequest)
			return
		}
		if r.URL.RawQuery == "view=receipt" {
			writeTransferJSON(w, http.StatusOK, preview.Evidence())
			return
		}
		writeTransferJSON(w, http.StatusOK, preview)
	})

	registerTransferConfigPOST(mux, admission, "/api/media/add", "queue media", func(w http.ResponseWriter, r *http.Request) {
		var input media.Request
		if !decodeStrictTransferJSON(w, r, 16<<10, &input) {
			return
		}
		service := resolve(w)
		if service == nil {
			return
		}
		job, err := service.Add(input)
		if err != nil {
			writeTransferError(w, err, http.StatusBadRequest)
			return
		}
		writeTransferJSON(w, http.StatusOK, job)
	})
	registerTransferConfigPOST(mux, admission, "/api/media/action", "control media job", func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			ID     string `json:"id"`
			Action string `json:"action"`
		}
		if !decodeStrictTransferJSON(w, r, 1024, &input) {
			return
		}
		service := resolve(w)
		if service == nil {
			return
		}
		if err := service.Action(input.ID, input.Action); err != nil {
			writeTransferError(w, err, http.StatusConflict)
			return
		}
		if r.URL.RawQuery == "view=receipt" {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		writeTransferJSON(w, http.StatusOK, service.Snapshot())
	})
}
