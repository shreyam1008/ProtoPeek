package standalone

import (
	"bytes"
	"compress/gzip"
	"io"
	"net/http"
	"regexp"
	"strconv"
	"strings"
)

// The HTML shell must revalidate on upgrades. Only Vite's fingerprinted files
// are reusable across launches at the same local address.
var hashedConsoleAsset = regexp.MustCompile(`^assets/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8}\.(js|css)$`)

// The usual browser request reads the compressed embed.FS file directly.
// Only clients needing identity bytes inflate the one file requested.
func consoleRepresentation(w http.ResponseWriter, r *http.Request, file io.ReadSeeker) (io.ReadSeeker, error) {
	w.Header().Add("Vary", "Accept-Encoding")
	compressed, identity := consoleEncodings(r.Header.Values("Accept-Encoding"))
	if compressed > 0 && (identity == 0 || (compressed >= identity && r.Header.Get("Range") == "")) {
		w.Header().Set("Content-Encoding", "gzip")
		return file, nil
	}
	if identity == 0 {
		return nil, nil
	}
	stream, err := gzip.NewReader(file)
	if err != nil {
		return nil, err
	}
	defer stream.Close()
	data, err := io.ReadAll(stream)
	if err != nil {
		return nil, err
	}
	return bytes.NewReader(data), nil
}

// An unlisted identity encoding is a fallback unless *;q=0 excludes it.
// An explicit entry takes precedence over the wildcard in either order.
func consoleEncodings(headers []string) (compressed, identity float64) {
	compressed, identity, wildcard := -1.0, -1.0, -1.0
	for _, line := range headers {
		for token := range strings.SplitSeq(line, ",") {
			name, params, weighted := strings.Cut(token, ";")
			q := 1.0
			if weighted {
				key, value, ok := strings.Cut(params, "=")
				weight, err := strconv.ParseFloat(strings.TrimSpace(value), 64)
				if !ok || !strings.EqualFold(strings.TrimSpace(key), "q") || err != nil || !(weight >= 0 && weight <= 1) {
					weight = 0
				}
				q = weight
			}
			switch strings.ToLower(strings.TrimSpace(name)) {
			case "gzip", "x-gzip":
				compressed = q
			case "identity":
				identity = q
			case "*":
				wildcard = q
			}
		}
	}
	if compressed < 0 {
		compressed = max(0, wildcard)
	}
	if identity < 0 {
		identity = 0
		if wildcard != 0 {
			identity = 1
			if compressed > 0 {
				identity = compressed
			}
		}
	}
	return compressed, identity
}
