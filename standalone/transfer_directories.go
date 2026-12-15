package standalone

import (
	"context"
	"errors"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strings"
	"time"
)

type transferDirectory struct {
	Name string `json:"name"`
	Path string `json:"path"`
}

type transferDirectories struct {
	Path        string              `json:"path"`
	Parent      string              `json:"parent"`
	Directories []transferDirectory `json:"directories"`
	Truncated   bool                `json:"truncated"`
}

func localFolder(path string) (string, error) {
	if len(path) > 4096 || !filepath.IsAbs(path) || strings.ContainsAny(path, "\x00\r\n") ||
		strings.HasPrefix(path, `\\`) || strings.HasPrefix(path, "//") ||
		(runtime.GOOS == "windows" && len(filepath.VolumeName(path)) != 2) {
		return "", errors.New("choose an absolute local directory; network shares are not browsed")
	}
	path = filepath.Clean(path)
	// Do not follow directory links or junctions during browsing.
	for current := path; ; current = filepath.Dir(current) {
		info, err := os.Lstat(current)
		if err != nil {
			return "", errors.New("choose an existing folder")
		}
		if info.Mode()&os.ModeSymlink != 0 {
			return "", errors.New("directory links are not browsed; enter the real directory path")
		}
		if !info.IsDir() {
			return "", errors.New("choose an existing directory")
		}
		if current == filepath.Dir(current) {
			break
		}
	}
	return path, nil
}

func listTransferDirectories(ctx context.Context, path string) (transferDirectories, error) {
	result := transferDirectories{Directories: []transferDirectory{}}
	if path == "" {
		path, _ = os.UserHomeDir()
	}
	path, err := localFolder(path)
	if err != nil {
		return result, err
	}
	directory, err := os.Open(path)
	if err != nil {
		return result, err
	}
	defer directory.Close()
	info, err := directory.Stat()
	if err != nil || !info.IsDir() {
		return result, errors.New("choose an existing directory")
	}
	result.Path, result.Parent = path, filepath.Dir(path)
	for inspected := 0; inspected < 4096; {
		if err := ctx.Err(); err != nil {
			return result, err
		}
		entries, err := directory.ReadDir(128)
		inspected += len(entries)
		for _, entry := range entries {
			if entry.IsDir() && entry.Type()&os.ModeSymlink == 0 {
				if len(result.Directories) == 512 {
					result.Truncated = true
					break
				}
				result.Directories = append(result.Directories, transferDirectory{Name: entry.Name(), Path: filepath.Join(path, entry.Name())})
			}
		}
		if result.Truncated || errors.Is(err, io.EOF) {
			break
		}
		if err != nil {
			return result, err
		}
		if inspected >= 4096 {
			result.Truncated = true
		}
	}
	sort.Slice(result.Directories, func(i, j int) bool {
		return strings.ToLower(result.Directories[i].Name) < strings.ToLower(result.Directories[j].Name)
	})
	return result, nil
}

// WithDesktopFolders enables local, interactive folder operations in the desktop
// launcher. Embedders and remote servers retain the ordinary directory browser.
func WithDesktopFolders() HandlerOption {
	return optFunc(func(opts *handlerOptions) { opts.desktopFolders = true })
}

func registerDesktopFolders(mux *http.ServeMux, enabled bool) {
	registerTransferConfigPOST(mux, newAdmissionLimiter(1), "/api/transfers/folder", "desktop folder", func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			Action string `json:"action"`
			Path   string `json:"path"`
		}
		if !decodeStrictTransferJSON(w, r, 8<<10, &input) {
			return
		}
		if input.Action != "choose" && input.Action != "open" {
			http.Error(w, "Choose or open a folder.", http.StatusBadRequest)
			return
		}
		if site := r.Header.Get("Sec-Fetch-Site"); site != "" && site != "same-origin" {
			http.Error(w, "Use the local workbench.", http.StatusForbidden)
			return
		}
		pick := input.Action == "choose"
		path, err := localFolder(input.Path)
		if pick && err != nil {
			home, _ := os.UserHomeDir()
			path, err = localFolder(home)
		}
		if !enabled || err != nil {
			if pick {
				writeTransferJSON(w, http.StatusOK, map[string]bool{"browse": true})
			} else {
				http.Error(w, "Open an existing folder on the local desktop.", http.StatusBadRequest)
			}
			return
		}
		selected, err := DesktopFolder(r.Context(), pick, path)
		if err != nil {
			if pick {
				writeTransferJSON(w, http.StatusOK, map[string]bool{"browse": true})
			} else {
				http.Error(w, "Could not open the file manager. Copy the path to open it manually.", http.StatusServiceUnavailable)
			}
			return
		}
		if !pick {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		writeTransferJSON(w, http.StatusOK, map[string]string{"path": selected})
	})
}

// DesktopFolder picks or opens an existing host directory. A cancelled picker
// returns an empty path without an error. Paths never enter script text.
func DesktopFolder(parent context.Context, pick bool, path string) (string, error) {
	path, err := localFolder(path)
	if err != nil {
		return "", err
	}
	timeout := 10 * time.Second
	if pick {
		timeout = 3 * time.Minute
	}
	ctx, cancel := context.WithTimeout(parent, timeout)
	defer cancel()
	var cmd *exec.Cmd
	cancelCode := 1
	switch runtime.GOOS {
	case "linux":
		if os.Getenv("DISPLAY") == "" && os.Getenv("WAYLAND_DISPLAY") == "" {
			return "", errors.New("no desktop session")
		}
		if !pick {
			cmd = exec.CommandContext(ctx, "xdg-open", path)
		} else if _, err := exec.LookPath("zenity"); err == nil {
			cmd = exec.CommandContext(ctx, "zenity", "--file-selection", "--directory", "--title=Choose a folder", "--filename="+path+"/")
		} else {
			cmd = exec.CommandContext(ctx, "kdialog", "--getexistingdirectory", path)
		}
	case "darwin":
		if pick {
			cmd = exec.CommandContext(ctx, "/usr/bin/osascript", "-e", `on run argv
try
return POSIX path of (choose folder default location (POSIX file (item 1 of argv)))
on error number -128
return ""
end try
end run`, path)
			cancelCode = -2
		} else {
			cmd = exec.CommandContext(ctx, "/usr/bin/open", "-a", "Finder", path)
		}
	case "windows":
		root := os.Getenv("SystemRoot")
		if !filepath.IsAbs(root) {
			return "", errors.New("missing Windows system root")
		}
		if pick {
			cancelCode = 3
			cmd = exec.CommandContext(ctx, filepath.Join(root, `System32\WindowsPowerShell\v1.0\powershell.exe`), "-NoProfile", "-NonInteractive", "-STA", "-Command", `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
$picker = New-Object System.Windows.Forms.FolderBrowserDialog
$picker.SelectedPath = $env:PROTOPEEK_FOLDER
if ($picker.ShowDialog() -ne 'OK') { exit 3 }
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
[Console]::WriteLine($picker.SelectedPath)`)
			cmd.Env = append(os.Environ(), "PROTOPEEK_FOLDER="+path)
		} else {
			cmd = exec.CommandContext(ctx, filepath.Join(root, "explorer.exe"), path)
		}
	default:
		return "", errors.New("desktop unavailable")
	}
	cmd.WaitDelay = time.Second
	if !pick {
		err := cmd.Run()
		// Explorer may report 1 when it hands off to an existing window.
		if runtime.GOOS == "windows" && cmd.ProcessState != nil && cmd.ProcessState.ExitCode() == 1 && ctx.Err() == nil {
			err = nil
		}
		return path, err
	}
	var output strings.Builder
	cmd.Stdout = &output
	if err := cmd.Run(); err != nil {
		var exited *exec.ExitError
		if errors.As(err, &exited) && exited.ExitCode() == cancelCode && ctx.Err() == nil {
			return "", nil
		}
		return "", err
	}
	path = strings.TrimSuffix(strings.TrimSuffix(output.String(), "\n"), "\r")
	if path == "" {
		return "", nil
	}
	return localFolder(path)
}

func registerTransferDirectoryBrowser(mux *http.ServeMux, admission *admissionLimiter) {
	registerTransferConfigPOST(mux, admission, "/api/transfers/directories", "browse download directories", func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			Path string `json:"path"`
		}
		if !decodeStrictTransferJSON(w, r, 8<<10, &input) {
			return
		}
		result, err := listTransferDirectories(r.Context(), input.Path)
		if err != nil {
			writeTransferError(w, err, http.StatusBadRequest)
			return
		}
		writeTransferJSON(w, http.StatusOK, result)
	})
}
