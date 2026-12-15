package media

import (
	"encoding/json"
	"path"
	"strconv"
	"strings"
)

// These are hints, never reasons to fetch a link. Use portable classifications
// rather than the platform MIME database (which varies even across Linux hosts).
func pathKind(name string) string {
	switch strings.ToLower(path.Ext(name)) {
	case ".jpg", ".jpeg", ".png", ".gif", ".webp", ".avif", ".svg", ".bmp", ".tif", ".tiff", ".heic", ".heif", ".jxl", ".apng", ".ico":
		return "image"
	case ".mp4", ".mov", ".webm", ".mkv", ".avi", ".m4v", ".mpeg", ".mpg", ".wmv", ".ogv", ".3gp", ".flv":
		return "video"
	case ".mp3", ".aac", ".m4a", ".wav", ".flac", ".opus", ".wma", ".aiff", ".ogg", ".oga":
		return "audio"
	case ".m3u8", ".mpd":
		return "stream"
	case ".pdf", ".epub", ".zip", ".tar", ".gz", ".xz", ".7z", ".rar", ".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx", ".csv", ".srt", ".vtt":
		return "file"
	}
	return ""
}

func typeKind(value string) string {
	t, _, _ := strings.Cut(strings.ToLower(value), ";")
	switch strings.TrimSpace(t) {
	case "application/vnd.apple.mpegurl", "application/x-mpegurl", "audio/mpegurl", "audio/x-mpegurl", "application/dash+xml":
		return "stream"
	case "application/pdf", "application/zip", "text/vtt":
		return "file"
	}
	if kind, _, ok := strings.Cut(t, "/"); ok && (kind == "image" || kind == "audio" || kind == "video") {
		return kind
	}
	return ""
}

type addCandidate func(raw, kind, variant string)

// A comma inside a URL (especially a data URL) isn't a candidate separator.
// Keep width/density labels to distinguish different sizes at the same path.
func srcset(text string, add addCandidate) {
	const space = " \t\n\r\f"
	for text = strings.TrimLeft(text, space+","); text != ""; text = strings.TrimLeft(text, space+",") {
		i := strings.IndexAny(text, space)
		if i < 0 {
			i = len(text)
		}
		src := text[:i]
		text = text[i:]
		if strings.HasSuffix(src, ",") {
			add(strings.TrimRight(src, ","), "image", "")
			continue
		}
		desc, rest, _ := strings.Cut(text, ",")
		text = rest
		desc = strings.TrimSpace(desc)
		if desc != "" {
			if len(desc) > 10 || !strings.HasSuffix(desc, "w") && !strings.HasSuffix(desc, "x") {
				continue
			}
			if size, err := strconv.ParseFloat(desc[:len(desc)-1], 64); err != nil || !(size > 0 && size <= 1e7) {
				continue
			}
		}
		add(src, "image", desc)
	}
}

// Read only explicit media objects in a small JSON-LD block. In particular,
// embedUrl and url usually point to a player or a page, not a downloadable file.
func captureSchema(block []byte, add addCandidate) {
	if len(block) > 256<<10 {
		return
	}
	type object struct {
		Type    string `json:"@type"`
		Content string `json:"contentUrl"`
	}
	var root struct {
		object
		Graph []object `json:"@graph"`
	}
	var items []object
	if json.Unmarshal(block, &root) == nil {
		items = append(root.Graph, root.object)
	} else if json.Unmarshal(block, &items) != nil {
		return
	}
	for _, item := range items {
		switch item.Type {
		case "ImageObject", "VideoObject", "AudioObject":
			add(item.Content, strings.ToLower(strings.TrimSuffix(item.Type, "Object")), "")
		}
	}
}
