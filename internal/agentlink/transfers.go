package agentlink

import (
	"encoding/hex"
	"encoding/json"
	"net/http"
	"slices"
	"time"
)

func (t Tool) IsTransfer() bool {
	return t.Route == "/downloader" || t.Route == "/files/local"
}

func (t Tool) transferInputHelp() string {
	switch t.Name {
	case "download_queue":
		return `pass {} or {"id":"..."} with the full 16-, 24- or 32-hex job ID, not the call receipt ID`
	case "download_inspect":
		return "provide one authorized HTTP(S) url without credentials"
	case "download_engine":
		return "use stop, built-in or allow-aria2"
	case "download_add":
		return "provide one HTTP(S) url, saveAs and optional media range or file-only outputName and expectedSHA256; check the destination and required tools in Files"
	case "download_action":
		return "use a job id from download_queue with a supported action; only direct files support pause and resume"
	case "local_transfer_status":
		return "pass {} for status only; review offers and control sharing in Files > Local transfer"
	case "local_transfer_cancel":
		return "use the 48-hex job id from local_transfer_status"
	default:
		return "pass {} without any settings or paths"
	}
}

// TransferResult projects the browser response before it reaches activity or
// the wire. Apply the same projection at the CLI/MCP boundary for older paired
// workbenches. Never forward a raw error, partial body or free-form message.
func (t Tool) TransferResult(input json.RawMessage, result Result) Result {
	raw := result.Data
	result.Data, result.Preview = nil, ""
	if result.Status >= 400 {
		return t.transferFailure(result, result.Status)
	}
	if result.Truncated {
		return t.transferFailure(result, http.StatusBadGateway)
	}
	switch result.Status {
	case http.StatusNoContent:
		if t.Name == "download_action" || t.Name == "download_engine" {
			return result
		}
	case http.StatusOK, http.StatusCreated:
		evidence, status := t.transferEvidence(input, raw, result.Status)
		if status >= 400 {
			return t.transferFailure(result, status)
		}
		if data, err := json.Marshal(evidence); err == nil {
			result.Data = data
			return result
		}
	}
	return t.transferFailure(result, http.StatusBadGateway)
}

func (t Tool) transferFailure(result Result, status int) Result {
	result.Status = status
	if result.State != "timed_out" && result.State != "cancelled" {
		result.State = "failed"
	}
	result.Preview = t.transferError(status)
	return result
}

func (t Tool) transferError(status int) string {
	switch status {
	case http.StatusUnauthorized:
		return "pair again in Settings > AI agents on the running workbench and reload your MCP client"
	case http.StatusForbidden:
		if t.Name == "local_transfer_cancel" {
			return "cancellation requires write actions; use local_transfer_status for read-only status"
		}
		if t.Writes {
			return "download controls require write actions; use download_queue for read-only status"
		}
		return "use a direct loopback connection to the paired workbench"
	case http.StatusTooManyRequests:
		return "wait for active operations to finish before requesting status again"
	case http.StatusBadRequest:
		return t.transferInputHelp() + "; check the paired build's schema with workbench_info"
	}
	if t.Name == "local_transfer_cancel" {
		return "cancellation unconfirmed; check the job with local_transfer_status"
	}
	if t.Name == "local_transfer_status" {
		return "local transfer status unavailable; check Files > Local transfer in the paired, safe local launcher"
	}
	switch status {
	case http.StatusUnprocessableEntity:
		return "job not found in this snapshot; check the paired workbench and use a job ID from download_queue or download_add"
	case http.StatusLocked:
		return "another process owns the downloader; pair with that workbench"
	case http.StatusConflict:
		return "download state conflict; check download_queue for engine readiness, queue and job status before retrying"
	case http.StatusInsufficientStorage:
		return "check the free-space reserve in Files > Downloader"
	case http.StatusBadGateway:
		return "download evidence was invalid or exceeded the capture limit; check Files > Downloader before repeating any action"
	default:
		return "download operation unavailable; check Files > Downloader in the paired workbench before retrying"
	}
}

// Only numeric measurements, fixed vocabulary and known job identifiers cross
// this boundary. Keep these allowlists independent of the browser's full DTOs.
type downloadHealth struct {
	Ready  bool   `json:"ready"`
	Status string `json:"status"`
	Engine string `json:"engine,omitempty"`
}

func (h *downloadHealth) normalize() {
	h.Status = knownValue(h.Status, "running", "stopped", "starting", "stopping", "locked", "unavailable", "failed", "binary_missing")
	if h.Engine != "" {
		h.Engine = knownValue(h.Engine, "native", "aria2")
	}
}

type downloadJob struct {
	ID             string `json:"id,omitempty"`
	Status         string `json:"status"`
	TotalBytes     int64  `json:"totalBytes"`
	CompletedBytes int64  `json:"completedBytes"`
	BytesPerSecond int64  `json:"bytesPerSecond"`
	ETASeconds     int64  `json:"etaSeconds,omitempty"`
	Media          *struct {
		Engine string `json:"engine"`
		Format string `json:"format"`
		Files  int    `json:"files"`
	} `json:"media,omitempty"`
	Historical    bool      `json:"historical"`
	CompletedAt   time.Time `json:"completedAt,omitzero"`
	Verification  string    `json:"verificationStatus"`
	VerifiedBytes int64     `json:"verifiedBytes,omitempty"`
}

type downloadQueue struct {
	BuiltInOnly   bool           `json:"builtInOnly"`
	HasSavedQueue bool           `json:"hasSavedQueue"`
	ObservedAt    time.Time      `json:"observedAt,omitzero"`
	Health        downloadHealth `json:"health"`
	Metrics       struct {
		Active         int   `json:"activeCount"`
		Queued         int   `json:"queuedCount"`
		Paused         int   `json:"pausedCount"`
		Completed      int   `json:"completedCount"`
		Failed         int   `json:"failedCount"`
		Cancelled      int   `json:"cancelledCount"`
		Total          int   `json:"totalCount"`
		BytesPerSecond int64 `json:"bytesPerSecond"`
		InFlightBytes  int64 `json:"inFlightBytes,omitempty"`
		InFlightTotal  int64 `json:"inFlightTotal,omitempty"`
		ETASeconds     int64 `json:"etaSeconds,omitempty"`
	} `json:"metrics"`
	Jobs               []downloadJob `json:"jobs"`
	Omitted            int           `json:"omittedJobs,omitempty"`
	PersistenceWarning string        `json:"persistenceWarning,omitempty"`
}

type localReceipt struct {
	ID             string `json:"id,omitempty"`
	Direction      string `json:"direction"`
	State          string `json:"state"`
	Size           int64  `json:"size"`
	Bytes          int64  `json:"bytes"`
	BytesPerSecond int64  `json:"bytesPerSecond,omitempty"`
	ETASeconds     int64  `json:"etaSeconds,omitempty"`
	SHA256Recorded bool   `json:"sha256Recorded"`
}

func (t Tool) transferEvidence(input, raw json.RawMessage, status int) (any, int) {
	switch t.Name {
	case "download_inspect":
		var evidence struct {
			Kind      string `json:"kind"`
			Images    int    `json:"images"`
			Videos    int    `json:"videos"`
			Audio     int    `json:"audio"`
			Files     int    `json:"files,omitempty"`
			Streams   int    `json:"streams,omitempty"`
			Truncated bool   `json:"truncated"`
		}
		if json.Unmarshal(raw, &evidence) != nil || knownValue(evidence.Kind, "file", "image", "video", "audio", "page", "stream") == "unknown" {
			break
		}
		remaining := 100
		for _, n := range []int{evidence.Images, evidence.Videos, evidence.Audio, evidence.Files, evidence.Streams} {
			if n < 0 || n > remaining {
				return nil, http.StatusBadGateway
			}
			remaining -= n
		}
		return evidence, status
	case "download_engine":
		var preference struct {
			BuiltInOnly bool   `json:"builtInOnly"`
			Warning     string `json:"warning,omitempty"`
		}
		if json.Unmarshal(raw, &preference) != nil {
			break
		}
		preference.Warning = persistenceWarning(preference.Warning)
		return preference, status
	case "download_queue":
		var filter struct {
			ID string `json:"id"`
		}
		var queue downloadQueue
		if json.Unmarshal(input, &filter) != nil || json.Unmarshal(raw, &queue) != nil || queue.Health.Status == "" {
			break
		}
		queue.Health.normalize()
		var host struct {
			Config struct {
				BuiltInOnly bool `json:"builtInOnly"`
			} `json:"config"`
		}
		if json.Unmarshal(raw, &host) != nil {
			break
		}
		queue.BuiltInOnly = queue.BuiltInOnly || host.Config.BuiltInOnly
		if queue.Health.Status == "unavailable" {
			// The browser represents failed observations with empty rows and
			// zero metrics. Those aren't evidence of an empty queue.
			return nil, http.StatusServiceUnavailable
		}
		queue.PersistenceWarning = persistenceWarning(queue.PersistenceWarning)
		if filter.ID != "" {
			index := slices.IndexFunc(queue.Jobs, func(job downloadJob) bool { return job.ID == filter.ID })
			if index < 0 {
				if queue.PersistenceWarning != "" {
					return nil, http.StatusServiceUnavailable
				}
				return nil, http.StatusUnprocessableEntity
			}
			queue.Jobs = queue.Jobs[index : index+1]
		} else if len(queue.Jobs) > 32 {
			queue.Omitted = len(queue.Jobs) - 32
			queue.Jobs = queue.Jobs[:32]
		}
		for i := range queue.Jobs {
			job := &queue.Jobs[i]
			if !downloadID(job.ID) {
				job.ID = ""
			}
			job.Status = knownValue(job.Status, "queued", "downloading", "processing", "cancelling", "paused", "completed", "failed", "cancelled")
			if job.Media != nil {
				job.Media.Engine = knownValue(job.Media.Engine, "native-go", "yt-dlp", "gallery-dl", "archivebox")
				job.Media.Format = knownValue(job.Media.Format, "auto", "images", "video", "audio", "720", "file", "page")
			}
			job.Verification = verificationStatus(job.Verification)
		}
		return queue, status
	case "download_start_engine":
		var health downloadHealth
		if json.Unmarshal(raw, &health) == nil && health.Status != "" {
			health.normalize()
			return health, status
		}
	case "download_add", "download_action":
		var mutation struct {
			ID                 string `json:"id,omitempty"`
			Verification       string `json:"verificationStatus,omitempty"`
			PersistenceWarning string `json:"persistenceWarning,omitempty"`
		}
		if json.Unmarshal(raw, &mutation) != nil {
			break
		}
		if t.Name == "download_add" || mutation.ID != "" {
			if !downloadID(mutation.ID) {
				break
			}
			mutation.Verification = verificationStatus(mutation.Verification)
		} else if mutation.PersistenceWarning == "" {
			break
		} else {
			mutation.ID, mutation.Verification = "", ""
		}
		mutation.PersistenceWarning = persistenceWarning(mutation.PersistenceWarning)
		return mutation, status
	case "local_transfer_status", "local_transfer_cancel":
		var snapshot struct {
			Running   *bool     `json:"running"`
			ExpiresAt time.Time `json:"expiresAt"`
			Jobs      []struct {
				localReceipt
				SHA256 string `json:"sha256"`
			} `json:"jobs"`
		}
		if json.Unmarshal(raw, &snapshot) != nil || snapshot.Running == nil || len(snapshot.Jobs) > 64 {
			break
		}
		jobs := make([]localReceipt, len(snapshot.Jobs))
		for i, job := range snapshot.Jobs {
			receipt := job.localReceipt
			if len(receipt.ID) != 48 || !isHex(receipt.ID) {
				receipt.ID = ""
			}
			receipt.Direction = knownValue(job.Direction, "send", "receive")
			receipt.State = knownValue(job.State, "pending", "waiting", "sending", "receiving", "completed", "cancelled", "failed")
			receipt.SHA256Recorded = receipt.State == "completed" && (job.SHA256Recorded || (len(job.SHA256) == 64 && isHex(job.SHA256)))
			jobs[i] = receipt
		}
		evidence := map[string]any{"running": *snapshot.Running, "jobs": jobs}
		if *snapshot.Running && !snapshot.ExpiresAt.IsZero() {
			evidence["expiresAt"] = snapshot.ExpiresAt
		}
		return evidence, status
	}
	return nil, http.StatusBadGateway
}

func knownValue(value string, allowed ...string) string {
	if slices.Contains(allowed, value) {
		return value
	}
	return "unknown"
}

func verificationStatus(value string) string {
	return knownValue(value, "not_requested", "pending", "verifying", "verified", "failed", "mismatch", "unavailable")
}

func downloadID(value string) bool {
	return (len(value) == 16 || len(value) == 24 || len(value) == 32) && isHex(value)
}

func isHex(value string) bool {
	_, err := hex.DecodeString(value)
	return err == nil
}

func persistenceWarning(value string) string {
	if value != "" {
		return "Saved state may be incomplete. Check Files > Downloader before retrying."
	}
	return ""
}
