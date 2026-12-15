package media

import (
	"bufio"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/shreyam1008/ProtoPeek/internal/transfer"
	"github.com/shreyam1008/ProtoPeek/internal/userroot"
)

type Request struct {
	URL       string `json:"url"`
	Engine    string `json:"engine"`
	Format    string `json:"format"`
	Directory string `json:"directory"`
	Start     int    `json:"start"`
	End       int    `json:"end"`
}

type Job struct {
	ID             string    `json:"id"`
	Request        Request   `json:"request"`
	Status         string    `json:"status"`
	Message        string    `json:"message"`
	Warning        string    `json:"warning,omitempty"`
	Directory      string    `json:"directory"`
	DisplayName    string    `json:"displayName,omitempty"`
	Bytes          float64   `json:"bytes"`
	Total          float64   `json:"total"`
	Speed          float64   `json:"speed"`
	ETA            float64   `json:"eta"`
	Files          int       `json:"files"`
	Created        time.Time `json:"created"`
	Completed      time.Time `json:"completed,omitzero"`
	Historical     bool      `json:"-"`
	RetryAvailable bool      `json:"retryAvailable,omitempty"`
	lastProgress   time.Time
	savedBytes     int64
}

type Snapshot struct {
	Tools     []Tool `json:"tools"`
	Jobs      []Job  `json:"jobs"`
	Directory string `json:"directory"`
}

type Service struct {
	lease     transfer.Lock
	mu        sync.Mutex
	installMu sync.Mutex
	root      string
	jobs      []*Job
	cancels   map[string]context.CancelFunc
	ctx       context.Context
	cancel    context.CancelFunc
	wg        sync.WaitGroup
	wake      chan struct{}
}

func configDirectory() (string, error) {
	root, err := os.UserConfigDir()
	if err != nil {
		return "", ErrLocalUnavailable
	}
	root, err = userroot.Resolve(root)
	if err != nil {
		return "", ErrLocalUnavailable
	}
	return filepath.Join(root, "protopeek", "media"), nil
}

func lockDirectory(root string) (transfer.Lock, error) {
	if err := ensureSafeDirectory(root); err != nil {
		return nil, err
	}
	lease, err := (transfer.FileLocker{}).TryLock(filepath.Join(root, "queue.lock"))
	if err != nil {
		if errors.Is(err, transfer.ErrLockHeld) {
			return nil, fmt.Errorf("media queue is in use: %w", err)
		}
		return nil, ErrLocalUnavailable
	}
	return lease, nil
}

// ChangeCompanion serializes standalone CLI mutations with the workbench.
// It never reads, starts or rewrites the saved download queue.
func ChangeCompanion(ctx context.Context, action, name string) error {
	root, err := configDirectory()
	if err != nil {
		return err
	}
	lease, err := lockDirectory(root)
	if err != nil {
		return err
	}
	defer lease.Release()
	tools := &Service{root: root}
	switch action {
	case "install":
		return tools.Install(ctx, name)
	case "remove":
		return tools.Remove(name)
	default:
		return errors.New("unknown companion action")
	}
}

func New() (*Service, error) {
	root, err := configDirectory()
	if err != nil {
		return nil, err
	}
	return NewAt(root)
}

func NewAt(root string) (*Service, error) {
	lease, err := lockDirectory(root)
	if err != nil {
		return nil, err
	}
	ctx, cancel := context.WithCancel(context.Background())
	s := &Service{lease: lease, root: root, ctx: ctx, cancel: cancel, cancels: make(map[string]context.CancelFunc), wake: make(chan struct{}, 1)}
	if err := s.readJobs(); err != nil {
		cancel()
		_ = lease.Release()
		return nil, errors.New("cannot read saved media history; check jobs.json before retrying")
	}
	if s.prepareHistory() {
		if err := s.saveLocked(); err != nil {
			cancel()
			_ = lease.Release()
			return nil, fmt.Errorf("persist redacted media history: %w", err)
		}
	}
	s.wg.Add(2)
	for range 2 {
		go s.worker()
	}
	return s, nil
}

const maxHistoryBytes = 2 << 20

func (s *Service) readJobs() error {
	if err := checkExistingAncestors(s.root); err != nil {
		return ErrLocalUnavailable
	}
	path := filepath.Join(s.root, "jobs.json")
	info, err := os.Lstat(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil || !info.Mode().IsRegular() || info.Size() > maxHistoryBytes {
		return ErrLocalUnavailable
	}
	f, err := os.Open(path)
	if err != nil {
		return err
	}
	defer f.Close()
	decoder := json.NewDecoder(io.LimitReader(f, maxHistoryBytes+1))
	if decoder.Decode(&s.jobs) != nil || decoder.Decode(new(json.RawMessage)) != io.EOF {
		return ErrLocalUnavailable
	}
	return nil
}

// History is deliberately bounded. Interrupted work requires explicit retry.
func (s *Service) prepareHistory() bool {
	validJobs := s.jobs[:0]
	for _, j := range s.jobs {
		if j != nil {
			validJobs = append(validJobs, j)
		}
	}
	s.jobs = validJobs
	if len(s.jobs) > 128 {
		s.jobs = s.jobs[len(s.jobs)-128:]
	}
	redacted := false
	var checked, external bool
	for _, j := range s.jobs {
		j.RetryAvailable = false
		if j.Status == "completed" {
			j.Historical = true
			if source := savedSourceURL(j.Request.URL); source != j.Request.URL {
				j.Request.URL = source
				redacted = true
			}
		}
		if j.Status == "queued" || j.Status == "downloading" || j.Status == "processing" || j.Status == "cancelling" {
			if s.lease == nil && !checked {
				held, err := (transfer.FileLocker{}).HasWriter(filepath.Join(s.root, "queue.lock"))
				checked, external = true, held || err != nil
			}
			if external {
				j.Status, j.Warning = "unknown", "Saved state only. Check the process running this download, then refresh."
				continue
			}
			j.Status, j.Message = "cancelled", "Interrupted when ProtoPeek stopped. Retry to restart unfinished work."
			redacted = true
		}
	}
	return redacted
}

func (s *Service) Close() { s.cancel(); s.wg.Wait(); _ = s.lease.Release() }

// ReadSaved observes an atomic history snapshot without taking ownership,
// writing history, creating directories, starting workers or executing tools.
func ReadSaved(withTools bool) (Snapshot, error) {
	root, err := configDirectory()
	if err != nil {
		return Snapshot{}, err
	}
	s := &Service{root: root}
	if err := s.readJobs(); err != nil {
		return Snapshot{}, err
	}
	s.prepareHistory()
	return s.Observe(withTools)
}

func (s *Service) Snapshot() Snapshot {
	snapshot, _ := s.Observe(true)
	return snapshot
}

// Job reads one live job without rechecking the tool inventory or history.
func (s *Service) Job(id string) (Job, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, job := range s.jobs {
		if job.ID == id {
			return job.observation(), true
		}
	}
	return Job{}, false
}

func (j Job) observation() Job {
	j.Request.URL = savedSourceURL(j.Request.URL)
	if j.Status != "downloading" || time.Since(j.lastProgress) > 3*time.Second {
		j.Speed, j.ETA = 0, 0
	}
	return j
}

func (s *Service) Observe(withTools bool) (Snapshot, error) {
	home, _ := os.UserHomeDir()
	result := Snapshot{Jobs: []Job{}, Directory: filepath.Join(home, "Downloads")}
	tools := make(map[string]Tool)
	if withTools {
		for _, name := range []string{"native-go", "yt-dlp", "gallery-dl", "archivebox", "ffmpeg", "deno", "node"} {
			result.Tools = append(result.Tools, s.inspectTool(name, tools))
		}
	}
	s.mu.Lock()
	for i := len(s.jobs) - 1; i >= 0; i-- {
		if s.jobs[i] != nil {
			result.Jobs = append(result.Jobs, s.jobs[i].observation())
		}
	}
	s.mu.Unlock()
	for i := range result.Jobs {
		j := &result.Jobs[i]
		if j.Status == "failed" || j.Status == "cancelled" {
			switch j.Request.Engine {
			case "yt-dlp", "native-go", "gallery-dl", "archivebox":
				j.RetryAvailable = s.inspectTool(j.Request.Engine, tools).Path != ""
			}
		}
	}
	return result, nil
}

func validateRequest(r *Request) error {
	r.URL = strings.TrimSpace(r.URL)
	u, err := url.Parse(r.URL)
	if err != nil || len(r.URL) > 8192 || u.Hostname() == "" || (u.Scheme != "https" && u.Scheme != "http") || u.User != nil || strings.ContainsAny(r.URL, "\r\n\x00") {
		return errors.New("enter one HTTP or HTTPS URL without embedded credentials")
	}
	if r.Engine != "native-go" && r.Engine != "yt-dlp" && r.Engine != "gallery-dl" && r.Engine != "archivebox" {
		return errors.New("select a supported download engine")
	}
	if r.Format != "video" && r.Format != "720" && r.Format != "audio" && r.Format != "auto" && r.Format != "images" && r.Format != "page" && !(r.Format == "file" && r.Engine == "native-go") {
		return errors.New("unknown media format")
	}
	if r.Start < 1 || r.End < r.Start || r.End-r.Start >= 100 || r.End > 10000 {
		return errors.New("select a range of 1–100 items, between positions 1 and 10000")
	}
	if !filepath.IsAbs(r.Directory) || strings.ContainsRune(r.Directory, 0) {
		return errors.New("choose an absolute destination directory")
	}
	info, err := os.Stat(r.Directory)
	if err != nil || !info.IsDir() {
		return errors.New("destination directory does not exist")
	}
	return nil
}

func savedSourceURL(source string) string {
	address, err := url.Parse(source)
	if err != nil || address.Hostname() == "" || (address.Scheme != "http" && address.Scheme != "https") {
		return ""
	}
	address.User = nil
	address.RawQuery = ""
	address.ForceQuery = false
	address.Fragment = ""
	address.RawFragment = ""
	return address.String()
}

func (s *Service) Add(r Request) (Job, error) {
	if err := validateRequest(&r); err != nil {
		return Job{}, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.tool(r.Engine).Path == "" {
		return Job{}, fmt.Errorf("install %s first", r.Engine)
	}
	if s.ctx.Err() != nil {
		return Job{}, errors.New("downloader is shutting down")
	}
	var id [12]byte
	if _, err := rand.Read(id[:]); err != nil {
		return Job{}, err
	}
	j := &Job{ID: hex.EncodeToString(id[:]), Request: r, Status: "queued", Created: time.Now().UTC()}
	source, _ := url.Parse(r.URL)
	host := portableStem(strings.TrimPrefix(source.Hostname(), "www."))
	j.Directory = filepath.Join(r.Directory, "ProtoPeek - "+host+" - "+j.Created.Format("2006-01-02")+" - "+j.ID[:12])
	// Retire only a completion, never an active download or a private retry.
	// Keep the old slice intact until the new snapshot is on disk.
	before := s.jobs
	if len(before) >= 128 {
		for i, old := range before {
			if old.Status == "completed" {
				s.jobs = append(before[:i:i], before[i+1:]...)
				break
			}
		}
		if len(s.jobs) >= 128 {
			return Job{}, errors.New("media queue is full; remove a stopped job first")
		}
	}
	s.jobs = append(s.jobs, j)
	if err := s.saveLocked(); err != nil {
		s.jobs = before
		return Job{}, err
	}
	s.signal()
	return j.observation(), nil
}

func (s *Service) Action(id, action string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	for i, j := range s.jobs {
		if j == nil || j.ID != id {
			continue
		}
		switch action {
		case "cancel":
			if j.Status != "queued" && j.Status != "downloading" && j.Status != "processing" {
				return errors.New("job is already stopped")
			}
			if cancel := s.cancels[id]; cancel != nil {
				cancel()
			}
			j.Status, j.Message = "cancelled", "Cancelled. Retry to continue."
			if s.cancels[id] != nil {
				j.Status = "cancelling"
			}
		case "retry":
			if _, running := s.cancels[id]; running {
				return errors.New("wait for the previous process to stop")
			}
			if j.Status != "failed" && j.Status != "cancelled" {
				return errors.New("only stopped jobs can be retried")
			}
			if s.tool(j.Request.Engine).Path == "" {
				return fmt.Errorf("install %s before retrying this job", j.Request.Engine)
			}
			j.Status, j.Message, j.Speed, j.ETA = "queued", "", 0, 0
			j.Bytes, j.Total, j.Files, j.savedBytes = 0, 0, 0, 0
			j.Warning, j.DisplayName = "", ""
			s.signal()
		case "forget":
			if _, running := s.cancels[id]; running || j.Status == "queued" {
				return errors.New("stop the job before removing history")
			}
			s.jobs = append(s.jobs[:i], s.jobs[i+1:]...)
		default:
			return errors.New("unknown action")
		}
		return s.saveLocked()
	}
	return errors.New("job not found")
}

func (s *Service) signal() {
	select {
	case s.wake <- struct{}{}:
	default:
	}
}

func (s *Service) saveLocked() error {
	f, err := os.CreateTemp(s.root, ".jobs-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	// A signed URL can contain hundreds of ampersands. This is a private
	// JSON file, not HTML. Never replace it with a snapshot we cannot reopen.
	enc := json.NewEncoder(f)
	enc.SetEscapeHTML(false)
	err = enc.Encode(s.jobs)
	if err == nil {
		var info os.FileInfo
		if info, err = f.Stat(); err == nil && info.Size() > maxHistoryBytes {
			err = errors.New("media history size limit reached; remove an old job first")
		}
	}
	if err == nil {
		err = f.Sync()
	}
	if e := f.Close(); err == nil {
		err = e
	}
	if err != nil {
		return err
	}
	return os.Rename(f.Name(), filepath.Join(s.root, "jobs.json"))
}

func (s *Service) worker() {
	defer s.wg.Done()
	for {
		select {
		case <-s.ctx.Done():
			return
		case <-s.wake:
		}
		for s.ctx.Err() == nil {
			s.mu.Lock()
			var job *Job
			for _, j := range s.jobs {
				if j != nil && j.Status == "queued" {
					job = j
					break
				}
			}
			if job == nil {
				s.mu.Unlock()
				break
			}
			ctx, cancel := context.WithTimeout(s.ctx, 12*time.Hour)
			s.cancels[job.ID] = cancel
			job.Status = "downloading"
			copyJob := *job
			s.mu.Unlock()
			s.signal()
			err := s.download(ctx, copyJob)
			s.mu.Lock()
			delete(s.cancels, job.ID)
			if ctx.Err() != nil {
				job.Status, job.Message = "cancelled", "Stopped. Retry to continue."
			} else if err != nil {
				job.Status, job.Message = "failed", err.Error()
			} else {
				job.Status, job.Message = "completed", "Saved to the destination folder."
				job.Completed = time.Now().UTC()
				job.Request.URL = savedSourceURL(job.Request.URL)
				if job.Request.Engine == "archivebox" {
					job.Message = "ArchiveBox finished. Open index.html in the destination folder to inspect which formats succeeded."
				}
			}
			job.Speed, job.ETA = 0, 0
			if err := s.saveLocked(); err != nil {
				job.Warning = strings.TrimSpace(job.Warning + " History could not be saved. Check the local media directory.")
			}
			s.mu.Unlock()
			cancel()
		}
	}
}

type selectedMediaTools struct{ engine, runtimeName, runtimePath, ffmpeg, warning string }

func (s *Service) resolveTools(j Job) (selectedMediaTools, error) {
	var out selectedMediaTools
	var err error
	out.engine, err = s.selectedTool(j.Request.Engine)
	if err != nil {
		return out, err
	}
	if out.engine == "" {
		return out, errors.New("the selected media engine is unavailable; install it first")
	}
	if j.Request.Engine != "yt-dlp" {
		return out, nil
	}
	for _, runtime := range []string{"deno", "node"} {
		p, err := s.selectedTool(runtime)
		if err != nil {
			out.warning = "Managed Deno could not be verified; it was skipped. Repair or remove it in Files."
			continue
		}
		if p != "" {
			out.runtimeName, out.runtimePath = runtime, p
			break
		}
	}
	out.ffmpeg, err = s.selectedTool("ffmpeg")
	if err != nil {
		out.ffmpeg = ""
		if out.warning != "" {
			out.warning += " "
		}
		out.warning += "Managed FFmpeg could not be verified; only already-combined formats are available. Repair or remove it in Files."
	}
	return out, nil
}

func (s *Service) args(j Job, tools selectedMediaTools) []string {
	r := j.Request
	if r.Engine == "gallery-dl" {
		return []string{"--config-ignore", "--no-input", "--no-postprocessors", "--no-colors", "--windows-filenames", "--retries", "3", "--http-timeout", "20", "--range", fmt.Sprintf("%d-%d", r.Start, r.End), "--directory", j.Directory, "--", r.URL}
	}
	// A full yt-dlp progress object can contain the entire format list and
	// signed URLs. Stream only the counters the queue actually uses.
	args := []string{
		"--ignore-config", "--no-plugin-dirs", "--no-remote-components", "--no-js-runtimes",
		"--newline", "--no-colors", "--no-overwrites", "--windows-filenames", "--trim-filenames", "180",
		"--socket-timeout", "20", "--retries", "3", "--fragment-retries", "3", "--concurrent-fragments", "4",
		"--playlist-start", strconv.Itoa(r.Start), "--playlist-end", strconv.Itoa(r.End),
		"--progress", "--progress-delta", "0.5",
		"--progress-template", "download:PP_PROGRESS:%(progress.{status,downloaded_bytes,total_bytes,total_bytes_estimate,speed,eta})j",
		// ext keeps a stream in the list even when both sizes are missing.
		"--print", "before_dl:PP_STREAMS:%(requested_formats.:.{ext,filesize,filesize_approx})j",
		"--print", "before_dl:PP_NAME:%(filename)j", "--print", "after_move:PP_FILE:%(filepath)j",
		"--paths", j.Directory, "--output", "%(title).120B [%(id)s].%(ext)s",
	}
	if tools.runtimePath != "" {
		args = append(args, "--js-runtimes", tools.runtimeName+":"+tools.runtimePath)
	}
	format := "best[acodec!=none][vcodec!=none]"
	if tools.ffmpeg != "" {
		args = append(args, "--ffmpeg-location", filepath.Dir(tools.ffmpeg))
		format = "bestvideo+bestaudio/best"
		if r.Format == "720" {
			format = "bestvideo[height<=720]+bestaudio/best[height<=720]"
		}
	} else if r.Format == "720" {
		format += "[height<=720]"
	}
	if r.Format == "audio" {
		format = "bestaudio"
		if tools.ffmpeg != "" {
			// A direct or generic URL often has no codec metadata. Let
			// FFmpeg inspect the combined file and extract its audio.
			format = "bestaudio/best"
			args = append(args, "--extract-audio")
		}
	}
	return append(args, "--format", format, "--", r.URL)
}

func (s *Service) download(ctx context.Context, j Job) error {
	if err := os.MkdirAll(j.Directory, 0700); err != nil {
		return err
	}
	if j.Request.Engine == "native-go" {
		return s.nativeDownload(ctx, j)
	}
	if j.Request.Engine == "archivebox" {
		return s.archive(ctx, j)
	}
	tools, err := s.resolveTools(j)
	if err != nil {
		return err
	}
	if tools.warning != "" {
		s.mu.Lock()
		for _, job := range s.jobs {
			if job != nil && job.ID == j.ID {
				job.Warning = tools.warning
				break
			}
		}
		s.mu.Unlock()
	}
	cmd := exec.CommandContext(ctx, tools.engine, s.args(j, tools)...)
	configureProcess(cmd)
	cmd.Dir = j.Directory
	cmd.WaitDelay = 3 * time.Second
	var logs tailBuffer
	cmd.Stderr = &logs
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	if err := cmd.Start(); err != nil {
		return err
	}
	scanner := bufio.NewScanner(stdout)
	scanner.Buffer(make([]byte, 8192), 512<<10)
	var progress extractorProgress
	for scanner.Scan() {
		s.progress(j.ID, scanner.Text(), &progress)
	}
	if scanner.Err() != nil {
		_ = cmd.Cancel()
	}
	err = cmd.Wait()
	if err != nil {
		return fmt.Errorf("%s: %s", j.Request.Engine, strings.TrimSpace(logs.String()+" "+err.Error()))
	}
	if scanner.Err() != nil {
		return scanner.Err()
	}
	// A successful extractor exit may still mean no matching media was found.
	count := 0
	var size int64
	var filename string
	_ = filepath.WalkDir(j.Directory, func(p string, d os.DirEntry, err error) error {
		if err == nil && !d.IsDir() && d.Type().IsRegular() && !strings.HasSuffix(p, ".part") && !strings.HasSuffix(p, ".ytdl") {
			count++
			filename = d.Name()
			if info, err := d.Info(); err == nil {
				size += info.Size()
			}
		}
		if count > 10000 {
			return filepath.SkipAll
		}
		return nil
	})
	s.mu.Lock()
	for _, job := range s.jobs {
		if job.ID == j.ID {
			job.Files = count
			job.Bytes, job.Total = float64(size), float64(size)
			// Use the real post-merge or extracted name, not a temporary
			// stream extension. A multi-file job keeps the source label.
			job.DisplayName = ""
			if count == 1 {
				job.DisplayName = filename
			}
		}
	}
	s.mu.Unlock()
	if count == 0 {
		return errors.New("the engine finished without saving any media; check the URL and selected item range")
	}
	return nil
}

func (s *Service) progress(id, line string, progress *extractorProgress) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, j := range s.jobs {
		if j != nil && j.ID == id && j.Status != "cancelled" && j.Status != "cancelling" {
			progress.update(j, line)
			return
		}
	}
}

// yt-dlp starts a new byte counter for each stream and a new stream list
// for each playlist item. Keep this state local to one extractor invocation.
type extractorProgress struct {
	finishedBytes float64
	streams       []struct {
		Size     float64 `json:"filesize"`
		Estimate float64 `json:"filesize_approx"`
	}
}

func (e *extractorProgress) update(j *Job, line string) {
	if raw, ok := strings.CutPrefix(line, "PP_STREAMS:"); ok {
		e.streams = nil
		if json.Unmarshal([]byte(raw), &e.streams) != nil {
			e.streams = nil
		}
		return
	}
	if raw, ok := strings.CutPrefix(line, "PP_NAME:"); ok {
		var path string
		if json.Unmarshal([]byte(raw), &path) == nil && path != "" && filepath.Dir(path) == j.Directory {
			name := filepath.Base(path)
			j.DisplayName = strings.TrimSuffix(name, filepath.Ext(name))
		}
		return
	}
	if strings.HasPrefix(line, "PP_FILE:") {
		j.Files++
		j.Speed, j.ETA = 0, 0
		return
	}
	raw, ok := strings.CutPrefix(line, "PP_PROGRESS:")
	if !ok {
		return
	}
	var p struct {
		Status   string  `json:"status"`
		Bytes    float64 `json:"downloaded_bytes"`
		Total    float64 `json:"total_bytes"`
		Estimate float64 `json:"total_bytes_estimate"`
		Speed    float64 `json:"speed"`
		ETA      float64 `json:"eta"`
	}
	if json.Unmarshal([]byte(raw), &p) != nil {
		return
	}
	j.lastProgress = time.Now()
	j.Status = "downloading"
	j.Bytes, j.Speed, j.ETA = e.finishedBytes+p.Bytes, p.Speed, p.ETA
	total := p.Total
	if total == 0 {
		total = p.Estimate
	}
	for i, stream := range e.streams {
		if i == 0 && total > 0 {
			continue
		}
		size := stream.Size
		if size == 0 {
			size = stream.Estimate
		}
		if size <= 0 {
			total = 0
			break
		}
		total += size
	}
	j.Total = 0
	if total > 0 {
		j.Total = e.finishedBytes + total
	}
	if p.Status == "finished" {
		e.finishedBytes = j.Bytes
		if len(e.streams) > 0 {
			e.streams = e.streams[1:]
		}
		j.Speed, j.ETA = 0, 0
		if len(e.streams) == 0 {
			j.Status = "processing"
		}
	} else if len(e.streams) > 1 || j.ETA <= 0 {
		// An ETA for video alone would count down to zero before audio.
		j.ETA = 0
		if j.Total > j.Bytes && j.Speed > 0 {
			j.ETA = (j.Total - j.Bytes) / j.Speed
		}
	}
}

type tailBuffer struct{ data []byte }

func (b *tailBuffer) Write(p []byte) (int, error) {
	n := len(p)
	if n >= 4096 {
		b.data = append(b.data[:0], p[n-4096:]...)
	} else {
		b.data = append(b.data, p...)
		if len(b.data) > 4096 {
			b.data = b.data[len(b.data)-4096:]
		}
	}
	return n, nil
}
func (b *tailBuffer) String() string { return string(b.data) }
