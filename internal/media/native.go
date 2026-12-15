package media

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"strings"
	"time"
	"unicode"

	"golang.org/x/net/html"
)

const maxPageBytes = 4 << 20

type MediaItem struct {
	URL     string `json:"url"`
	Kind    string `json:"kind"`
	Variant string `json:"variant,omitempty"`
}
type Preview struct {
	URL       string      `json:"url"`
	Title     string      `json:"title"`
	Items     []MediaItem `json:"items"`
	IsPage    bool        `json:"isPage"`
	Truncated bool        `json:"truncated"`
}

func validURL(raw string) bool {
	u, err := url.Parse(raw)
	return err == nil && len(raw) <= 8192 && u.Hostname() != "" && u.User == nil && (u.Scheme == "http" || u.Scheme == "https") && !strings.ContainsAny(raw, "\x00\r\n")
}

func mediaHTTP() *http.Client {
	return &http.Client{Timeout: 30 * time.Minute, CheckRedirect: func(req *http.Request, via []*http.Request) error {
		// net/http otherwise derives Referer from the previous URL, including its
		// query. Native media never forwards a source page URL to media hosts.
		req.Header.Del("Referer")
		if len(via) >= 10 || !validURL(req.URL.String()) {
			return errors.New("invalid or excessive redirects")
		}
		return nil
	}}
}

func nativeGet(ctx context.Context, raw string) (*http.Response, error) {
	if !validURL(raw) {
		return nil, errors.New("enter an HTTP or HTTPS URL without credentials")
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, raw, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", "ProtoPeek/1.0 (local media downloader)")
	resp, err := mediaHTTP().Do(req)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode != http.StatusOK {
		resp.Body.Close()
		return nil, fmt.Errorf("source returned HTTP %d", resp.StatusCode)
	}
	return resp, nil
}

// Inspect reads at most 4 MiB of HTML and never executes scripts. Direct files
// are identified from response headers without downloading their bodies.
func (s *Service) Inspect(ctx context.Context, raw string) (Preview, error) {
	return Inspect(ctx, raw)
}

func Inspect(ctx context.Context, raw string) (Preview, error) {
	ctx, cancel := context.WithTimeout(ctx, 45*time.Second)
	defer cancel()
	resp, err := nativeGet(ctx, raw)
	if err != nil {
		return Preview{}, err
	}
	defer resp.Body.Close()
	return inspectResponse(resp)
}

func inspectResponse(resp *http.Response) (Preview, error) {
	base := resp.Request.URL
	p := Preview{URL: base.String(), Title: path.Base(base.Path), Items: []MediaItem{}}
	contentType, _, _ := mime.ParseMediaType(resp.Header.Get("Content-Type"))
	disposition, _, _ := mime.ParseMediaType(resp.Header.Get("Content-Disposition"))
	if disposition == "attachment" || (contentType != "text/html" && contentType != "application/xhtml+xml") {
		kind := typeKind(contentType)
		if kind == "" && (contentType == "" || contentType == "application/octet-stream") {
			kind = pathKind(base.Path)
		}
		if kind == "" {
			kind = "file"
		}
		p.Items = append(p.Items, MediaItem{URL: p.URL, Kind: kind})
		return p, nil
	}
	p.IsPage = true
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxPageBytes+1))
	if err != nil {
		return p, err
	}
	if len(data) > maxPageBytes {
		return p, errors.New("page exceeds the 4 MiB inspection limit")
	}
	seen := map[string]bool{}
	add := func(raw, kind, variant string) {
		raw = strings.TrimSpace(raw)
		if p.Truncated || raw == "" || len(raw) > 8192 || strings.HasPrefix(raw, "#") {
			return
		}
		u, err := base.Parse(raw)
		if err != nil || u.User != nil || u.Hostname() == "" || (u.Scheme != "http" && u.Scheme != "https") {
			return
		}
		if k := pathKind(u.Path); kind == "" || kind == "file" && k != "" || k == "stream" {
			kind = k
		}
		if kind == "" {
			return
		}
		u.Fragment, u.RawFragment = "", ""
		address := u.String()
		if len(address) > 8192 || seen[address] {
			return
		}
		if len(p.Items) >= 100 {
			p.Truncated = true
			return
		}
		seen[address] = true
		p.Items = append(p.Items, MediaItem{URL: address, Kind: kind, Variant: variant})
	}
	z := html.NewTokenizer(bytes.NewReader(data))
	var inTitle, haveBase, structured bool
	parentKind := ""
	for !p.Truncated {
		t := z.Next()
		if t == html.ErrorToken {
			break
		}
		if t == html.TextToken && inTitle {
			p.Title = strings.TrimSpace(string(z.Text()))
			continue
		}
		if t == html.TextToken && structured {
			captureSchema(z.Text(), add)
			continue
		}
		if t == html.EndTagToken {
			name, _ := z.TagName()
			switch string(name) {
			case "title":
				inTitle = false
			case "script":
				structured = false
			case "audio", "video", "picture":
				parentKind = ""
			}
			continue
		}
		if t != html.StartTagToken && t != html.SelfClosingTagToken {
			continue
		}
		token := z.Token()
		attrs := map[string]string{}
		for _, a := range token.Attr {
			attrs[a.Key] = a.Val
		}
		switch token.Data {
		case "title":
			inTitle = true
		case "script":
			structured = strings.EqualFold(attrs["type"], "application/ld+json")
		case "base":
			if u, err := base.Parse(attrs["href"]); !haveBase && attrs["href"] != "" && err == nil && validURL(u.String()) {
				base = u
				haveBase = true
			}
		case "img":
			for _, key := range []string{"data-original", "data-lazy-src", "data-src", "src"} {
				add(attrs[key], "image", "")
			}
			srcset(attrs["srcset"], add)
			srcset(attrs["data-srcset"], add)
		case "video", "audio":
			parentKind = token.Data
			add(attrs["src"], parentKind, "")
			add(attrs["data-src"], parentKind, "")
			add(attrs["poster"], "image", "Poster")
		case "track":
			add(attrs["src"], "file", "Track")
		case "picture":
			parentKind = "image"
		case "source":
			kind := typeKind(attrs["type"])
			if kind == "" {
				kind = parentKind
			}
			add(attrs["src"], kind, "")
			add(attrs["data-src"], kind, "")
			srcset(attrs["srcset"], add)
			srcset(attrs["data-srcset"], add)
		case "link":
			switch strings.ToLower(attrs["as"]) {
			case "video", "audio", "image":
				add(attrs["href"], strings.ToLower(attrs["as"]), "")
				srcset(attrs["imagesrcset"], add)
			default:
				if strings.EqualFold(attrs["rel"], "image_src") {
					add(attrs["href"], "image", "")
				}
			}
		case "meta":
			key := attrs["property"]
			if key == "" {
				key = attrs["name"]
			}
			key = strings.ToLower(key)
			switch key {
			case "og:title":
				p.Title = attrs["content"]
			case "twitter:player:stream":
				add(attrs["content"], "video", "")
			case "twitter:image:src":
				add(attrs["content"], "image", "")
			}
			for _, kind := range []string{"image", "video", "audio"} {
				if key == "og:"+kind || key == "og:"+kind+":url" || key == "og:"+kind+":secure_url" || key == "twitter:"+kind {
					add(attrs["content"], kind, "")
				}
			}
		case "a":
			kind := typeKind(attrs["type"])
			if _, download := attrs["download"]; download && kind == "" {
				kind = "file"
			}
			add(attrs["href"], kind, "")
		}
	}
	if len(p.Title) > 500 {
		p.Title = p.Title[:500]
	}
	return p, nil
}

func portableStem(name string) string {
	var b strings.Builder
	for _, ch := range name {
		if b.Len() >= 60 {
			break
		}
		if unicode.IsLetter(ch) || unicode.IsDigit(ch) || strings.ContainsRune("-_. ", ch) {
			b.WriteRune(ch)
		} else {
			b.WriteByte('_')
		}
	}
	if stem := strings.Trim(b.String(), ". _-"); stem != "" {
		return stem
	}
	return "download"
}

// Retried pre-0.10 jobs already have numbered files. Keep their names and
// never construct a local path from a query, a remote title or a directory.
func captureName(j Job, item MediaItem, index int, mimeType string) string {
	u, _ := url.Parse(item.URL)
	base := path.Base(u.Path)
	ext := strings.ToLower(path.Ext(base))
	prefix := fmt.Sprintf("%03d", index)
	if filepath.Base(j.Directory) != "ProtoPeek-"+j.ID {
		prefix += " - " + portableStem(strings.TrimSuffix(base, path.Ext(base)))
		if pathKind(base) == "" {
			ext = map[string]string{
				"image/jpeg": ".jpg", "image/png": ".png", "image/gif": ".gif", "image/webp": ".webp",
				"image/avif": ".avif", "image/svg+xml": ".svg", "audio/mpeg": ".mp3", "audio/ogg": ".ogg",
				"audio/mp4": ".m4a", "video/mp4": ".mp4", "video/webm": ".webm", "application/pdf": ".pdf",
				"application/zip": ".zip", "text/vtt": ".vtt",
			}[mimeType]
		}
	} else if len(ext) > 10 || strings.ContainsAny(ext, "% ?\\:") {
		ext = ""
	}
	if ext == "" {
		ext = map[string]string{"image": ".img", "video": ".video", "audio": ".audio", "file": ".bin"}[item.Kind]
	}
	return prefix + ext
}

func (s *Service) nativeDownload(ctx context.Context, j Job) error {
	if j.Request.Format == "page" {
		// Raw HTML preserves source evidence. It is not presented as an offline,
		// browser-rendered ArchiveBox capture; linked resources remain external.
		if err := s.nativeFile(ctx, j, MediaItem{URL: j.Request.URL}, 0, nil); err != nil {
			return err
		}
		manifest, _ := json.MarshalIndent(map[string]any{"url": savedSourceURL(j.Request.URL), "savedAt": time.Now().UTC(), "format": "original response; linked assets are not bundled"}, "", "  ")
		return os.WriteFile(filepath.Join(j.Directory, "source.json"), manifest, 0600)
	}
	// Reuse a non-HTML response body: a signed download may work only once.
	resp, err := nativeGet(ctx, j.Request.URL)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	p, err := inspectResponse(resp)
	if err != nil {
		return err
	}
	items := []MediaItem{}
	for _, item := range p.Items {
		if item.Kind == "stream" {
			continue
		}
		if j.Request.Format == "auto" && (!p.IsPage || item.Kind != "file") || (j.Request.Format == "images" && item.Kind == "image") || item.Kind == j.Request.Format {
			items = append(items, item)
		}
	}
	if j.Request.Start > len(items) {
		return errors.New("no matching link at this position; check the page or choose another format")
	}
	if !p.IsPage {
		return s.nativeFile(ctx, j, items[0], 1, resp)
	}
	end := min(j.Request.End, len(items))
	for i := j.Request.Start - 1; i < end; i++ {
		if err := s.nativeFile(ctx, j, items[i], i+1, nil); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) nativeFile(ctx context.Context, j Job, item MediaItem, index int, resp *http.Response) error {
	name := "page.html"
	if index > 0 {
		name = captureName(j, item, index, "")
	}
	reuse := func() bool {
		info, err := os.Lstat(filepath.Join(j.Directory, name))
		if err == nil && info.Mode().IsRegular() {
			s.recordNativeFile(j.ID, info.Size(), name)
			return true
		}
		return false
	}
	if reuse() {
		return nil
	}
	if resp == nil {
		var err error
		resp, err = nativeGet(ctx, item.URL)
		if err != nil {
			return err
		}
		defer resp.Body.Close()
	}
	contentType, _, _ := mime.ParseMediaType(resp.Header.Get("Content-Type"))
	// A page that replaces a media URL (login, challenge, expiry) is not media.
	if index > 0 {
		if contentType == "text/html" || contentType == "application/xhtml+xml" {
			return errors.New("the link returned a webpage instead of a file")
		}
		if typeKind(contentType) == "stream" {
			return errors.New("this link is a stream; use Best video")
		}
		if resolved := captureName(j, item, index, contentType); resolved != name {
			name = resolved
			if reuse() {
				return nil
			}
		}
	}
	dest := filepath.Join(j.Directory, name)
	f, err := os.CreateTemp(j.Directory, ".capture-*.part")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	last := time.Now()
	var downloaded, sampled int64
	buf := make([]byte, 128<<10)
	for {
		n, readErr := resp.Body.Read(buf)
		if n > 0 {
			if _, err = f.Write(buf[:n]); err != nil {
				break
			}
			downloaded += int64(n)
			if elapsed := time.Since(last); elapsed >= 500*time.Millisecond {
				s.mu.Lock()
				for _, job := range s.jobs {
					if job.ID == j.ID {
						job.Bytes = float64(job.savedBytes + downloaded)
						job.Total = 0
						if resp.ContentLength > 0 {
							job.Total = float64(job.savedBytes) + float64(resp.ContentLength)
						}
						job.lastProgress = time.Now()
						job.Speed = float64(downloaded-sampled) / elapsed.Seconds()
						job.ETA = 0
						if job.Total > job.Bytes && job.Speed > 0 {
							job.ETA = (job.Total - job.Bytes) / job.Speed
						}
					}
				}
				s.mu.Unlock()
				last, sampled = time.Now(), downloaded
			}
		}
		if readErr != nil {
			if readErr != io.EOF {
				err = readErr
			}
			break
		}
	}
	if closeErr := f.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return err
	}
	if err = ctx.Err(); err != nil {
		return err
	}
	if err = os.Rename(f.Name(), dest); err != nil {
		return err
	}
	s.recordNativeFile(j.ID, downloaded, name)
	return nil
}

func (s *Service) recordNativeFile(id string, size int64, name string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, job := range s.jobs {
		if job.ID == id {
			job.Files++
			if job.Files == 1 {
				job.DisplayName = name
			} else {
				job.DisplayName = ""
			}
			job.Speed, job.ETA = 0, 0
			job.savedBytes += size
			job.Bytes, job.Total = float64(job.savedBytes), float64(job.savedBytes)
			return
		}
	}
}
