package media

import (
	"errors"
	"net/url"
	"strings"
)

// Plan resolves a save intent without probing the source or starting an engine.
// An empty engine means the normal direct transfer service. Keep the small set
// of URL hints in sync with the browser's download-source.ts.
func Plan(raw, as string, start, end int) (Request, error) {
	if !validURL(raw) {
		return Request{}, errors.New("expected one HTTP(S) URL without credentials")
	}
	if as == "" || as == "auto" {
		u, _ := url.Parse(raw)
		host := strings.TrimSuffix(strings.ToLower(u.Hostname()), ".")
		as = "file"
		for _, domain := range []string{"youtube.com", "youtu.be", "youtube-nocookie.com", "vimeo.com", "tiktok.com", "twitch.tv"} {
			if host == domain || strings.HasSuffix(host, "."+domain) {
				as = "video"
				break
			}
		}
		if path := strings.ToLower(u.EscapedPath()); strings.HasSuffix(path, ".m3u8") || strings.HasSuffix(path, ".mpd") {
			as = "video"
		}
		if host == "soundcloud.com" || strings.HasSuffix(host, ".soundcloud.com") {
			as = "audio"
		}
	}
	if start < 1 || end < start || end-start >= 100 || end > 10000 {
		return Request{}, errors.New("select 1–100 items between positions 1 and 10000")
	}
	if (as == "file" || as == "page" || as == "archive") && (start != 1 || end != 1) {
		return Request{}, errors.New("item ranges apply only to media and galleries")
	}
	r := Request{URL: raw, Start: start, End: end, Format: as}
	switch as {
	case "file":
	case "video", "audio", "720":
		r.Engine = "yt-dlp"
	case "gallery":
		r.Engine, r.Format = "gallery-dl", "images"
	case "archive":
		r.Engine, r.Format = "archivebox", "page"
	case "media", "images", "video-links", "audio-links", "page":
		r.Engine = "native-go"
		r.Format = strings.TrimSuffix(as, "-links")
		if as == "media" {
			r.Format = "auto"
		}
	default:
		return Request{}, errors.New("unsupported save mode")
	}
	return r, nil
}

// Evidence is safe to keep in command output and agent activity. Never return
// page titles, URLs, filenames or arbitrary text from the upstream response.
type Evidence struct {
	Kind      string `json:"kind"`
	Images    int    `json:"images"`
	Videos    int    `json:"videos"`
	Audio     int    `json:"audio"`
	Truncated bool   `json:"truncated"`
}

func (p Preview) Evidence() Evidence {
	result := Evidence{Kind: "page", Truncated: p.Truncated}
	for _, item := range p.Items {
		if !p.IsPage {
			result.Kind = item.Kind
		}
		switch item.Kind {
		case "image":
			result.Images++
		case "video":
			result.Videos++
		case "audio":
			result.Audio++
		}
	}
	return result
}
