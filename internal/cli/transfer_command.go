package cli

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"math"
	"net/url"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"golang.org/x/term"

	"github.com/shreyam1008/ProtoPeek/internal/media"
	"github.com/shreyam1008/ProtoPeek/internal/transfer"
	"github.com/shreyam1008/ProtoPeek/standalone"
)

const (
	downloadCommandPollInterval = 250 * time.Millisecond
	downloadCommandAppearLimit  = 30 * time.Second
	downloadCommandShutdownTime = 5 * time.Second
	sha256DigestBytes           = 32
)

type downloadCommandService interface {
	Start(context.Context) (transfer.Health, error)
	Add(context.Context, transfer.AddRequest) (transfer.AddResult, error)
	Snapshot(context.Context) (transfer.Snapshot, error)
	Shutdown(context.Context) error
}

type downloadServiceFactory func() (downloadCommandService, error)

func dispatchSubcommand(arguments []string) (int, bool) {
	if len(arguments) == 0 {
		return 0, false
	}
	if arguments[0] == "graph" {
		return graphCommand(arguments[1:], os.Stdin, os.Stdout, os.Stderr), true
	}
	if arguments[0] == "inspect" {
		return inspectCommand(arguments[1:], os.Stdin, os.Stdout, os.Stderr), true
	}
	if arguments[0] == "update" {
		return updateCommand(arguments[1:], os.Stdout, os.Stderr), true
	}
	if arguments[0] == "mcp" || arguments[0] == "agent" {
		return dispatchAgentCommand(arguments), true
	}
	if arguments[0] == "migrate-gobarry" {
		return runGoBarryMigrationCommand(arguments[1:], os.Stdout, os.Stderr, newConfiguredGoBarryMigrationService), true
	}
	if arguments[0] == "extensions" {
		ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
		defer stop()
		return runManagedExtensions(ctx, arguments[1:], os.Stdout, os.Stderr), true
	}
	if arguments[0] != "download" && arguments[0] != "share" {
		return 0, false
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if arguments[0] == "share" {
		return runShare(ctx, arguments[1:], os.Stdin, os.Stdout, os.Stderr), true
	}
	return runDownloadCommand(
		ctx,
		arguments[1:],
		os.Stdout,
		os.Stderr,
		newConfiguredDownloadService,
		term.IsTerminal(int(os.Stderr.Fd())),
	), true
}

func newConfiguredDownloadService() (downloadCommandService, error) {
	return loadConfiguredTransferService()
}

func loadConfiguredTransferService() (*transfer.Service, error) {
	paths, err := transfer.DefaultPaths()
	if err != nil {
		return nil, err
	}
	config, _, err := transfer.NewConfigStore(paths.ConfigFile).Load()
	if err != nil {
		return nil, err
	}
	return transfer.NewService(config, paths)
}

func runDownloadCommand(
	ctx context.Context,
	arguments []string,
	stdout io.Writer,
	stderr io.Writer,
	factory downloadServiceFactory,
	interactive bool,
) (code int) {
	flags := flag.NewFlagSet("download", flag.ContinueOnError)
	flags.SetOutput(stderr)
	outputName := flags.String("output", "", "safe output file name (no directory components)")
	expectedSHA256 := flags.String("sha256", "", "expected SHA-256 digest (64 hexadecimal characters)")
	as := flags.String("as", "auto", "auto, file, video, 720, audio, gallery, archive, media, images, video-links, audio-links, file-links or page")
	directory := flags.String("dir", "", "existing absolute destination folder (defaults to Files settings)")
	pick := flags.Bool("choose-folder", false, "choose the destination on this desktop")
	open := flags.Bool("open-folder", false, "open the saved folder on completion")
	inspect := flags.Bool("inspect", false, "check a URL once; print JSON content kind and link counts without saving")
	first := flags.Int("start", 1, "first item (inclusive)")
	last := flags.Int("end", 0, "last item (defaults to first, 100 items maximum)")
	preference := flags.String("engine", "", "save a direct-engine preference without a URL: built-in or allow-aria2")
	flags.Usage = func() {
		fmt.Fprintf(stderr, `Usage:
	%[1]s download [flags] URL [URL ...]
	%[1]s download -inspect URL
	%[1]s download -engine built-in|allow-aria2

Downloads one HTTP(S) link or up to 32 direct files. Optional tools must be installed first.
The command uses the same host configuration and session as the browser UI,
but does not attach to an already-running ProtoPeek process.

Flags:
`, executableName())
		flags.PrintDefaults()
	}
	if err := flags.Parse(arguments); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			return 0
		}
		return 2
	}
	if *preference != "" {
		if flags.NArg() != 0 || flags.NFlag() != 1 || (*preference != "built-in" && *preference != "allow-aria2") {
			fmt.Fprintln(stderr, "Use download -engine built-in or download -engine allow-aria2 without a URL.")
			return 2
		}
		return saveDownloadEngine(*preference == "built-in", stdout, stderr)
	}
	if flags.NArg() < 1 || flags.NArg() > 32 || (*inspect && (flags.NArg() != 1 || flags.NFlag() != 1)) {
		fmt.Fprintln(stderr, "download requires 1–32 URLs; use -inspect alone with one URL")
		flags.Usage()
		return 2
	}
	if *last == 0 {
		explicit := false
		flags.Visit(func(f *flag.Flag) {
			if f.Name == "end" {
				explicit = true
			}
		})
		if explicit {
			fmt.Fprintln(stderr, "end must be positive")
			return 2
		}
		*last = *first
	}
	request, err := validateDownloadCommandRequest(flags.Arg(0), *outputName, *expectedSHA256)
	if err != nil {
		fmt.Fprintf(stderr, "Invalid download request: %v\n", err)
		return 2
	}
	if *inspect {
		preview, err := media.Inspect(ctx, request.Sources[0])
		if err != nil {
			if ctx.Err() != nil {
				return 130
			}
			fmt.Fprintln(stderr, "Could not inspect the link. Check access and the 4 MiB HTML limit.")
			return 1
		}
		if json.NewEncoder(stdout).Encode(preview.Evidence()) != nil {
			return 1
		}
		return 0
	}
	if flags.NArg() > 1 {
		if *as != "auto" && *as != "file" || *outputName != "" || *expectedSHA256 != "" {
			fmt.Fprintln(stderr, "A batch accepts direct files without a shared name or checksum.")
			return 2
		}
		*as = "file"
	}
	plan, err := media.Plan(request.Sources[0], *as, *first, *last)
	if err != nil {
		fmt.Fprintln(stderr, err)
		return 2
	}
	if plan.Engine != "" && (*outputName != "" || *expectedSHA256 != "") {
		fmt.Fprintln(stderr, "Use -as file with -output or -sha256.")
		return 2
	}
	requests := []transfer.AddRequest{request}
	for _, raw := range flags.Args()[1:] {
		next, err := validateDownloadCommandRequest(raw, "", "")
		if err != nil {
			fmt.Fprintf(stderr, "Invalid download request: %v\n", err)
			return 2
		}
		requests = append(requests, next)
	}
	if *directory != "" {
		if info, err := os.Stat(*directory); !filepath.IsAbs(*directory) || containsCLIControl(*directory) || err != nil || !info.IsDir() {
			fmt.Fprintln(stderr, "Choose an existing absolute directory.")
			return 2
		}
	} else if *pick || plan.Engine != "" {
		paths, err := transfer.DefaultPaths()
		if err != nil {
			fmt.Fprintln(stderr, "Cannot locate the download settings.")
			return 1
		}
		config, _, err := transfer.NewConfigStore(paths.ConfigFile).Load()
		if err != nil {
			fmt.Fprintln(stderr, "Cannot load the download settings.")
			return 1
		}
		*directory = config.DownloadDirectory
	}
	if *pick {
		*directory, err = standalone.DesktopFolder(ctx, true, *directory)
		if err != nil {
			fmt.Fprintln(stderr, "Folder picker unavailable. Use -dir with an existing folder.")
			return 1
		}
		if *directory == "" {
			return 130
		}
	}
	if plan.Engine != "" {
		plan.Directory = *directory
		return downloadMedia(ctx, plan, stdout, stderr, interactive, *open)
	}
	service, err := factory()
	if err != nil {
		fmt.Fprintf(stderr, "Could not load ProtoPeek transfer configuration: %v\n", err)
		return 1
	}
	defer func() {
		shutdownCtx, cancel := context.WithTimeout(context.Background(), downloadCommandShutdownTime)
		defer cancel()
		if err := service.Shutdown(shutdownCtx); err != nil {
			fmt.Fprintln(stderr, "Downloader shutdown was not clean; its local resumable state may need to be checked before another run.")
			if code == 0 {
				code = 1
			}
		}
	}()

	health, err := service.Start(ctx)
	if err != nil {
		if errors.Is(err, transfer.ErrLockHeld) {
			fmt.Fprintln(stderr, "Downloader is already owned by another ProtoPeek process. This command does not connect to an already-running browser session; stop that process and retry.")
		} else if errors.Is(err, context.Canceled) {
			fmt.Fprintln(stderr, "Download interrupted before the engine started; no queue item was added.")
			return 130
		} else if message := transfer.CompanionErrorMessage(err); message != "" {
			fmt.Fprintln(stderr, message)
		} else if errors.Is(err, transfer.ErrAriaQueuePending) {
			fmt.Fprintln(stderr, transfer.ErrAriaQueuePending.Error())
		} else if errors.Is(err, transfer.ErrNativeQueuePending) {
			fmt.Fprintln(stderr, transfer.ErrNativeQueuePending.Error())
		} else if errors.Is(err, transfer.ErrNativeHistoryFull) {
			fmt.Fprintln(stderr, transfer.ErrNativeHistoryFull.Error())
		} else if errors.Is(err, transfer.ErrNativeUnsupportedConfig) {
			fmt.Fprintln(stderr, transfer.ErrNativeUnsupportedConfig.Error())
		} else if errors.Is(err, transfer.ErrAria2NotFound) {
			fmt.Fprintln(stderr, "aria2c was not found. Install it or configure its executable path in ProtoPeek's transfer settings.")
		} else {
			fmt.Fprintln(stderr, "Could not start the local downloader. Check its configuration and local transfer state.")
		}
		return 1
	}
	if !health.Ready {
		fmt.Fprintf(stderr, "Local downloader is not ready: %s\n", health.Message)
		return 1
	}

	var ids []string
	for _, request := range requests {
		request.DestinationDirectory = *directory
		result, err := service.Add(ctx, request)
		if err != nil {
			if errors.Is(err, context.Canceled) {
				fmt.Fprintln(stderr, "Download interrupted before the URL was queued.")
				return 130
			}
			switch {
			case errors.Is(err, transfer.ErrQueueFull):
				fmt.Fprintln(stderr, "Could not add download: the configured local transfer queue is full.")
			case errors.Is(err, transfer.ErrInsufficientDisk):
				fmt.Fprintln(stderr, "Could not add download: the download directory is below its configured free-space reserve.")
			case errors.Is(err, transfer.ErrInvalidAddRequest):
				fmt.Fprintln(stderr, "Could not add download: the transfer request was invalid.")
			default:
				fmt.Fprintln(stderr, "Could not add download: the local engine rejected the transfer operation.")
			}
			code = 1
			continue
		}
		engineName := "aria2c " + health.EngineVersion
		if health.Engine == "native" {
			engineName = "the built-in HTTP engine"
		}
		fmt.Fprintf(stderr, "Queued %s with %s.\n", result.ID, engineName)
		if result.PersistenceWarning != "" {
			fmt.Fprintf(stderr, "Warning: %s\n", result.PersistenceWarning)
		}
		ids = append(ids, result.ID)
	}
	if len(ids) > 0 {
		code = max(code, waitForDownloads(ctx, service, ids, stdout, stderr, interactive, health.Engine == "native", *open))
	}
	return code
}

// Observe the whole batch in one snapshot per tick. Another job may finish
// before the first, and saved jobs from a previous run may also be active.
func waitForDownloads(
	ctx context.Context,
	service downloadCommandService,
	ids []string,
	stdout io.Writer,
	stderr io.Writer,
	interactive bool,
	native bool,
	open bool,
) int {
	interrupted := "Download interrupted. Partial data and the aria2 session were preserved for resumption."
	if native {
		interrupted = "Download interrupted. Partial data and local queue state were preserved for resumption."
	}
	ticker := time.NewTicker(downloadCommandPollInterval)
	defer ticker.Stop()
	type progress struct {
		missingSince time.Time
		status       transfer.JobStatus
		bucket       int
		bytes        int64
		done         bool
	}
	pending := make([]progress, len(ids))
	remaining, code := len(ids), 0
	lastLine := ""
	for {
		snapshot, err := service.Snapshot(ctx)
		if err != nil {
			if errors.Is(err, context.Canceled) {
				finishInteractiveProgress(stderr, interactive, lastLine)
				fmt.Fprintln(stderr, interrupted)
				return 130
			}
			finishInteractiveProgress(stderr, interactive, lastLine)
			fmt.Fprintln(stderr, "Could not read progress from the local transfer engine.")
			return 1
		}
		var speed, received int64
		var activity transfer.Activity
		known := true
		for i, id := range ids {
			state := &pending[i]
			received += state.bytes
			if state.done {
				continue
			}
			job, found := findDownloadJob(snapshot.Jobs, id)
			if !found {
				known = false
				if state.missingSince.IsZero() {
					state.missingSince = time.Now()
				}
				if time.Since(state.missingSince) > downloadCommandAppearLimit {
					finishInteractiveProgress(stderr, interactive, lastLine)
					fmt.Fprintf(stderr, "Transfer %s did not appear in the local engine before the observation deadline.\n", id)
					state.done, code = true, 1
					remaining--
				}
				continue
			}
			state.missingSince = time.Time{}
			received += job.CompletedBytes - state.bytes
			state.bytes = job.CompletedBytes
			activity.Include(&job)
			if job.Status == transfer.JobDownloading {
				speed += job.BytesPerSecond
			} else if job.Status == transfer.JobPaused || job.Status == transfer.JobUnknown {
				known = false
			}
			bucket := int(job.ProgressPercent) / 10
			if interactive && len(ids) == 1 {
				lastLine = formatDownloadProgress(job)
				fmt.Fprintf(stderr, "\r%-96s", lastLine)
			} else if !interactive && (job.Status != state.status || bucket != state.bucket) {
				if len(ids) > 1 {
					fmt.Fprintf(stderr, "[%s] ", id)
				}
				fmt.Fprintln(stderr, formatDownloadProgress(job))
			}
			state.status, state.bucket = job.Status, bucket
			if job.Verification == "verifying" && job.Status == transfer.JobCompleted {
				continue
			}
			if job.Status != transfer.JobCompleted && job.Status != transfer.JobFailed && job.Status != transfer.JobCancelled {
				continue
			}
			finishInteractiveProgress(stderr, interactive, lastLine)
			lastLine = ""
			state.done = true
			remaining--
			switch job.Status {
			case transfer.JobCompleted:
				if job.ExpectedSHA256 != "" && job.Verification != "verified" {
					fmt.Fprintf(stderr, "Checksum evidence is incomplete: %s\n", fallback(job.VerifyMessage, string(job.Verification)))
					code = 1
					continue
				}
				output := fallback(job.OutputPath, filepath.Join(job.Directory, job.Name))
				fmt.Fprintln(stdout, output)
				if open {
					openDownloadFolder(ctx, filepath.Dir(output), stderr)
					open = false
				}
			case transfer.JobFailed:
				fmt.Fprintf(stderr, "Download failed: %s\n", fallback(job.ErrorMessage, "transfer error "+job.ErrorCode))
				code = 1
			case transfer.JobCancelled:
				fmt.Fprintln(stderr, "Download was cancelled.")
				code = 1
			}
		}
		if interactive && len(ids) > 1 {
			lastLine = fmt.Sprintf("%d/%d finished  %s received", len(ids)-remaining, len(ids), humanBytes(received))
			if remaining > 0 {
				lastLine += "  " + humanBytes(speed) + "/s"
				if known && activity.ETA > 0 {
					lastLine += "  ETA " + formatETA(activity.ETA)
				}
			}
			fmt.Fprintf(stderr, "\r%-96s", lastLine)
		}
		if remaining == 0 {
			finishInteractiveProgress(stderr, interactive, lastLine)
			return code
		}

		select {
		case <-ctx.Done():
			finishInteractiveProgress(stderr, interactive, lastLine)
			fmt.Fprintln(stderr, interrupted)
			return 130
		case <-ticker.C:
		}
	}
}

func validateDownloadCommandRequest(rawURL, outputName, expectedSHA256 string) (transfer.AddRequest, error) {
	rawURL = strings.TrimSpace(rawURL)
	if rawURL == "" || len(rawURL) > 8<<10 || containsCLIControl(rawURL) {
		return transfer.AddRequest{}, errors.New("URL is empty, too long, or contains a control character")
	}
	parsed, err := url.Parse(rawURL)
	if err != nil || !parsed.IsAbs() || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Hostname() == "" || parsed.User != nil {
		return transfer.AddRequest{}, errors.New("URL must be absolute HTTP or HTTPS without user information")
	}
	parsed.Fragment = ""

	outputName = strings.TrimSpace(outputName)
	if outputName != "" && (len(outputName) > 255 || outputName == "." || outputName == ".." || filepath.Base(outputName) != outputName || strings.ContainsAny(outputName, "/\\") || containsCLIControl(outputName)) {
		return transfer.AddRequest{}, errors.New("output must be one safe file name without directory components")
	}

	expectedSHA256 = strings.ToLower(strings.TrimSpace(expectedSHA256))
	if expectedSHA256 != "" {
		digest, err := hex.DecodeString(expectedSHA256)
		if err != nil || len(digest) != sha256DigestBytes {
			return transfer.AddRequest{}, errors.New("sha256 must contain exactly 64 hexadecimal characters")
		}
	}
	return transfer.AddRequest{
		Sources:    []string{parsed.String()},
		OutputName: outputName,
		SHA256:     expectedSHA256,
	}, nil
}

func findDownloadJob(jobs []transfer.Job, id string) (transfer.Job, bool) {
	for _, job := range jobs {
		if job.ID == id {
			return job, true
		}
	}
	return transfer.Job{}, false
}

func formatDownloadProgress(job transfer.Job) string {
	size := humanBytes(job.CompletedBytes)
	if job.TotalBytes > 0 {
		size = fmt.Sprintf("%5.1f%%  %s / %s", job.ProgressPercent, size, humanBytes(job.TotalBytes))
	}
	line := fmt.Sprintf("%-11s %s", job.Status, size)
	if job.Status == transfer.JobDownloading {
		line += "  " + humanBytes(job.BytesPerSecond) + "/s"
	}
	if job.ETASeconds > 0 {
		line += "  ETA " + formatETA(job.ETASeconds)
	}
	return line
}

func openDownloadFolder(ctx context.Context, dir string, stderr io.Writer) {
	if _, err := standalone.DesktopFolder(ctx, false, dir); err != nil {
		fmt.Fprintln(stderr, "Saved, but the file manager could not open the folder.")
	}
}

func saveDownloadEngine(builtIn bool, stdout, stderr io.Writer) int {
	s, err := loadConfiguredTransferService()
	if err == nil {
		var state transfer.Snapshot
		state, err = s.Snapshot(context.Background())
		if err == nil {
			_, _, err = s.ConfigureAndSavePatch(state.ConfigRevision, transfer.HostConfigPatch{BuiltInOnly: &builtIn})
		}
	}
	if err != nil {
		fmt.Fprintln(stderr, "Could not save the engine preference. Stop any active downloader and check the host settings.")
		return 1
	}
	fmt.Fprintf(stdout, "builtInOnly=%t\n", builtIn)
	return 0
}

func downloadMedia(ctx context.Context, request media.Request, stdout, stderr io.Writer, interactive, open bool) int {
	service, err := media.New()
	if err != nil {
		fmt.Fprintln(stderr, "Media queue unavailable. If already running, use pp agent call download_add.")
		return 1
	}
	defer service.Close()
	if ctx.Err() != nil {
		return 130
	}
	job, err := service.Add(request)
	if err != nil {
		fmt.Fprintf(stderr, "Cannot queue %s. Check the folder, engine and available queue space in Files.\n", request.Engine)
		return 1
	}
	fmt.Fprintf(stderr, "Queued %s with %s.\n", job.ID, request.Engine)
	ticker := time.NewTicker(downloadCommandPollInterval)
	defer ticker.Stop()
	last := ""
	bucket := -1
	for {
		current, ok := service.Job(job.ID)
		if !ok {
			fmt.Fprintln(stderr, "The media job is no longer tracked.")
			return 1
		}
		item := transfer.Job{Status: transfer.JobStatus(current.Status), CompletedBytes: int64(current.Bytes), BytesPerSecond: int64(current.Speed), ETASeconds: int64(math.Ceil(current.ETA))}
		if current.Status == "downloading" && current.Total > 0 {
			item.TotalBytes = int64(current.Total)
			item.ProgressPercent = min(99.9, 100*current.Bytes/current.Total)
		}
		line := formatDownloadProgress(item)
		if interactive {
			fmt.Fprintf(stderr, "\r%-96s", line)
		} else if bucket != int(item.ProgressPercent)/10 || current.Status != last {
			fmt.Fprintln(stderr, line)
		}
		last, bucket = current.Status, int(item.ProgressPercent)/10
		switch current.Status {
		case "completed":
			finishInteractiveProgress(stderr, interactive, line)
			fmt.Fprintln(stdout, current.Directory)
			if open {
				openDownloadFolder(ctx, current.Directory, stderr)
			}
			return 0
		case "cancelled", "failed":
			finishInteractiveProgress(stderr, interactive, line)
			fmt.Fprintln(stderr, "Media was not saved completely. Check Files for job details and retry options.")
			return 1
		}
		select {
		case <-ticker.C:
		case <-ctx.Done():
			_ = service.Action(job.ID, "cancel")
			finishInteractiveProgress(stderr, interactive, line)
			fmt.Fprintln(stderr, "Media download interrupted. Retry in Files.")
			return 130
		}
	}
}

func finishInteractiveProgress(writer io.Writer, interactive bool, lastLine string) {
	if interactive && lastLine != "" {
		fmt.Fprintln(writer)
	}
}

func humanBytes(value int64) string {
	if value < 1024 {
		return fmt.Sprintf("%d B", value)
	}
	units := []string{"KiB", "MiB", "GiB", "TiB"}
	size := float64(value)
	for _, unit := range units {
		size /= 1024
		if size < 1024 || unit == units[len(units)-1] {
			return fmt.Sprintf("%.1f %s", size, unit)
		}
	}
	return fmt.Sprintf("%d B", value)
}

func formatETA(seconds int64) string {
	duration := time.Duration(seconds) * time.Second
	if duration < time.Minute {
		return duration.String()
	}
	return duration.Round(time.Second).String()
}

func fallback(value, fallbackValue string) string {
	if strings.TrimSpace(value) != "" {
		return value
	}
	return fallbackValue
}

func executableName() string {
	if len(os.Args) == 0 || strings.TrimSpace(os.Args[0]) == "" {
		return "protopeek"
	}
	return filepath.Base(os.Args[0])
}

func containsCLIControl(value string) bool {
	for _, character := range value {
		if character < 0x20 || character == 0x7f {
			return true
		}
	}
	return false
}
