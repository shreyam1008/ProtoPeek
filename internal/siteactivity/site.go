// Package siteactivity projects a user-selected DevTools capture onto origin
// and request measurements. It never follows URLs or reads browser profiles.
package siteactivity

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/url"
	"sort"
	"strconv"
	"strings"

	"golang.org/x/net/idna"
)

const MaxFile = 16 << 20
const MaxEntries = 2000

var ErrCapture = errors.New("choose a DevTools HAR or ProtoPeek request export (up to 16 MiB and 2,000 entries)")
var ErrEntries = errors.New("provide up to 2,000 HTTP(S) request measurements with origins only")

type Entry struct {
	Origin   string   `json:"origin"`
	Method   string   `json:"method"`
	Status   int      `json:"status"`
	Sent     *int64   `json:"sent,omitempty"`
	Received *int64   `json:"received,omitempty"`
	MS       *float64 `json:"ms,omitempty"`
}

type Capture struct {
	Entries []Entry `json:"entries"`
	Skipped int     `json:"skipped,omitempty"`
}

type Origin struct {
	Origin        string `json:"origin"`
	Count         int    `json:"count"`
	Errors        int    `json:"errors"`
	Sent          int64  `json:"sent"`
	Received      int64  `json:"received"`
	SentKnown     int    `json:"sentKnown"`
	ReceivedKnown int    `json:"receivedKnown"`
}

type Report struct {
	Capture
	Origins []Origin `json:"origins"`
}

func originOf(raw string, strict bool) string {
	u, err := url.Parse(raw)
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Hostname() == "" || u.Opaque != "" ||
		(strict && (u.User != nil || u.Path != "" || u.RawQuery != "" || u.ForceQuery || strings.Contains(raw, "#"))) {
		return ""
	}
	host := strings.ToLower(u.Hostname())
	if ip := net.ParseIP(host); ip != nil {
		host = ip.String()
		if strings.Contains(host, ":") {
			host = "[" + host + "]"
		}
	} else {
		host, err = idna.Lookup.ToASCII(host)
		if err != nil || len(host) > 253 || host == "" || strings.ContainsAny(host, ":%") {
			return ""
		}
	}
	if port := u.Port(); port != "" {
		value, err := strconv.ParseUint(port, 10, 16)
		if err != nil {
			return ""
		}
		if !(u.Scheme == "https" && value == 443 || u.Scheme == "http" && value == 80) {
			host += ":" + strconv.FormatUint(value, 10)
		}
	}
	return u.Scheme + "://" + host
}

func validMethod(method string) bool {
	if len(method) < 1 || len(method) > 24 {
		return false
	}
	for _, c := range method {
		if !(c >= 'A' && c <= 'Z' || c == '-') {
			return false
		}
	}
	return true
}

func validStatus(status int) bool {
	return status == 0 || status >= 100 && status <= 599
}

func size(n *int64) *int64 {
	if n == nil || *n < 0 || *n > 1<<42 {
		return nil
	}
	return n
}

func Review(c Capture) (Report, error) {
	if c.Entries == nil || len(c.Entries) > MaxEntries || c.Skipped < 0 || c.Skipped > MaxFile {
		return Report{}, ErrEntries
	}
	r := Report{Capture: c, Origins: []Origin{}}
	byOrigin := map[string]int{}
	for i := range r.Entries {
		e := &r.Entries[i]
		e.Origin = originOf(e.Origin, true)
		if e.Origin == "" || !validMethod(e.Method) || !validStatus(e.Status) {
			return Report{}, ErrEntries
		}
		e.Sent, e.Received = size(e.Sent), size(e.Received)
		if e.MS != nil && (*e.MS < 0 || *e.MS > 86400000) {
			e.MS = nil
		}
		n, ok := byOrigin[e.Origin]
		if !ok {
			n = len(r.Origins)
			byOrigin[e.Origin] = n
			r.Origins = append(r.Origins, Origin{Origin: e.Origin})
		}
		o := &r.Origins[n]
		o.Count++
		if e.Status >= 400 {
			o.Errors++
		}
		if e.Sent != nil {
			o.SentKnown++
			o.Sent += *e.Sent
		}
		if e.Received != nil {
			o.ReceivedKnown++
			o.Received += *e.Received
		}
	}
	sort.SliceStable(r.Origins, func(i, j int) bool { return r.Origins[i].Count > r.Origins[j].Count })
	return r, nil
}

// Limit the array before allocating a struct per element. Only the fields
// below are decoded; never include parser errors containing source text.
type entries []Entry

func (list *entries) UnmarshalJSON(raw []byte) error {
	dec := json.NewDecoder(bytes.NewReader(raw))
	if tok, err := dec.Token(); err != nil || tok != json.Delim('[') {
		return ErrCapture
	}
	*list = entries{}
	for dec.More() {
		if len(*list) >= MaxEntries {
			return ErrCapture
		}
		var record struct {
			Entry
			Request *struct {
				URL    string `json:"url"`
				Method string `json:"method"`
				Body   *int64 `json:"bodySize"`
			} `json:"request"`
			Response struct {
				Status int    `json:"status"`
				Body   *int64 `json:"bodySize"`
			} `json:"response"`
			Time *float64 `json:"time"`
		}
		if dec.Decode(&record) != nil {
			return ErrCapture
		}
		e := record.Entry
		if req := record.Request; req != nil {
			e = Entry{Origin: originOf(req.URL, false), Method: req.Method, Status: record.Response.Status, Sent: req.Body, Received: record.Response.Body, MS: record.Time}
		}
		*list = append(*list, e)
	}
	return nil
}

func Read(reader io.Reader) (Report, error) {
	data, err := io.ReadAll(io.LimitReader(reader, MaxFile+1))
	var file struct {
		Log *struct {
			Entries entries `json:"entries"`
		} `json:"log"`
		Entries entries `json:"entries"`
		Skipped int     `json:"skipped"`
	}
	if err != nil || len(data) > MaxFile || json.Unmarshal(data, &file) != nil {
		return Report{}, ErrCapture
	}
	if file.Log != nil {
		file.Entries = file.Log.Entries
	}
	if file.Entries == nil {
		return Report{}, ErrCapture
	}
	c := Capture{Entries: []Entry{}, Skipped: file.Skipped}
	for _, e := range file.Entries {
		if e.Origin == "" || !validMethod(e.Method) || !validStatus(e.Status) {
			c.Skipped++
			continue
		}
		c.Entries = append(c.Entries, e)
	}
	return Review(c)
}
