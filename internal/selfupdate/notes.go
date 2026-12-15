package selfupdate

import (
	"context"
	"io/fs"
	"regexp"
	"strings"
	"unicode"

	appassets "github.com/shreyam1008/ProtoPeek/internal/resources/app"
)

// ReleaseInfo is the read-only view for paired clients. Never include installation
// paths, manager commands, plan IDs, or any other authorization to apply an update.
type ReleaseInfo struct {
	Version         string `json:"version"`
	Channel         string `json:"channel"`
	Notes           string `json:"notes"`
	URL             string `json:"url,omitempty"`
	UpdateAvailable *bool  `json:"updateAvailable,omitempty"`
}

// Changelog reads the bundled notes unless the caller explicitly asks for the
// latest release on this build's channel. Neither path inspects package managers.
func (e *Engine) Changelog(ctx context.Context, latest bool) (ReleaseInfo, error) {
	i := runningBuild(e.version)
	if !latest {
		return ReleaseInfo{Version: i.Version, Channel: i.Channel, Notes: i.Notes}, nil
	}
	p, err := e.lookup(ctx, i, i.Channel)
	if err != nil {
		return ReleaseInfo{}, err
	}
	return ReleaseInfo{Version: p.Version, Channel: p.Channel, Notes: p.Notes, URL: p.URL, UpdateAvailable: &p.Available}, nil
}

var markdownLink = regexp.MustCompile(`!?\[([^]\n]+)\]\([^)\n]+\)`)

// Release bodies are untrusted. Share bounded plain text between the terminal
// and the browser; never interpret HTML, link destinations or terminal escapes.
func releaseNotes(body string) string {
	var text strings.Builder
	for _, r := range body {
		if text.Len() >= 8<<10 {
			text.WriteString("…")
			break
		}
		switch {
		case r == '\n':
			text.WriteRune(r)
		case r == '\t':
			text.WriteByte(' ')
		case unicode.IsPrint(r):
			text.WriteRune(r)
		}
	}
	plain := markdownLink.ReplaceAllString(text.String(), "$1")
	plain = strings.NewReplacer("**", "", "`", "", "### ", "", "## ", "").Replace(plain)
	return strings.TrimSpace(plain)
}

// Only show a matching version. A custom build can carry a version label
// unrelated to the release notes in the embedded console.
func localNotes(version string) string {
	data, err := fs.ReadFile(appassets.Files(), "changelog.md")
	if err != nil {
		return ""
	}
	heading := version
	if !stableVersion.MatchString(version) {
		heading = "Unreleased"
	}
	for _, section := range strings.Split("\n"+string(data), "\n## ") {
		title, body, _ := strings.Cut(section, "\n")
		if title == heading || strings.HasPrefix(title, heading+" — ") {
			return releaseNotes(body)
		}
	}
	return ""
}
