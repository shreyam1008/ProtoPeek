package media

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
)

// ManagedTool is a cheap, read-only observation. It does not open the media
// queue, create directories, run a tool, or verify the executable's bytes.
type ManagedTool struct {
	ID, Status, Version, Message, SourceURL string
	InstallBytes                            int64
	CanInstall, CanRemove                   bool
	Helpers                                 []string
}

func InspectManaged(name string) (ManagedTool, error) {
	return inspectManaged(nil, name, nil)
}

// InspectTools uses an existing service's tool directory or, before the queue
// is opened, the default location. Share observations of yt-dlp's helpers.
func InspectTools(s *Service, names []string) []ManagedTool {
	observed := make(map[string]Tool)
	out := make([]ManagedTool, 0, len(names))
	for _, name := range names {
		t, err := inspectManaged(s, name, observed)
		if err == nil {
			out = append(out, t)
		}
	}
	return out
}

func inspectManaged(s *Service, name string, observed map[string]Tool) (out ManagedTool, resultErr error) {
	out = ManagedTool{ID: name}
	if name != "yt-dlp" && name != "gallery-dl" && name != "deno" && name != "ffmpeg" {
		return out, errors.New("unknown media tool")
	}
	if s == nil {
		root, err := configDirectory()
		if err != nil {
			out.Status = "unavailable"
			out.Message = "The media tool directory is unavailable."
			return out, nil
		}
		s = &Service{root: root}
	}
	a, supported := assetFor(name)
	if supported && checkExistingAncestors(filepath.Dir(s.assetPath(a))) != nil {
		out.Status = "invalid"
		out.Message = "The local media tool directory is unsafe."
		return out, nil
	}
	t := s.inspectTool(name, observed)
	defer func() {
		if t.warning != "" {
			out.Message += " " + t.warning
		}
	}()
	out.Version, out.InstallBytes, out.Helpers = t.Version, t.InstallBytes, t.Helpers
	if supported {
		out.SourceURL = a.URL
		path := s.assetPath(a)
		if t.Invalid {
			out.Status = "invalid"
			out.Message = "Local media tool files are incomplete or changed; no automatic replacement was attempted. " + s.RecoveryGuidance(name)
			return out, nil
		}
		if t.Incomplete {
			out.Status, out.CanInstall, out.CanRemove = "incomplete", true, true
			out.Message = "A previous operation stopped; remaining files will be verified before repair or removal. If verification fails: " + s.RecoveryGuidance(name)
			return out, nil
		}
		if t.CanRemove && strings.EqualFold(filepath.Clean(t.Path), filepath.Clean(path)) {
			out.Status, out.CanRemove = "installed", true
			out.CanInstall = name == "yt-dlp" && t.InstallBytes > 0
			out.Message = "Managed files are present; integrity is verified before use or removal."
			if out.CanInstall {
				out.Message += " Setup also installs missing supported Deno and FFmpeg dependencies when needed."
			}
			return out, nil
		}
		entries, readErr := toolDirectoryEntries(filepath.Dir(path))
		if readErr != nil && !errors.Is(readErr, os.ErrNotExist) {
			out.Status = "invalid"
			out.Message = "The local media tool directory cannot be read safely."
			return out, nil
		}
		if len(entries) > 0 {
			out.Status = "invalid"
			out.Message = "Local media tool files are incomplete or changed; no automatic replacement was attempted. " + s.RecoveryGuidance(name)
			return out, nil
		}
	}
	if t.Path != "" {
		out.Status = "external"
		out.CanInstall = name == "yt-dlp" && supported && t.InstallBytes > 0
		out.Message = "An external executable is on PATH; ProtoPeek will not remove it."
	} else if supported {
		out.Status, out.CanInstall = "available", true
		out.Message = "Install the pinned media tool only when requested."
	} else {
		out.Status = "unavailable"
		out.Message = "No managed build is offered for this operating system and architecture."
	}
	if name == "yt-dlp" && out.CanInstall {
		out.Message += " Setup also installs missing supported Deno and FFmpeg dependencies when needed."
	}
	return out, nil
}
