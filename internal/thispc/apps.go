package thispc

import (
	"context"
	"errors"
	"net"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode"
)

// App observation is scoped to one request. No watch, process list or socket
// history lives in Service, so stopping a client also stops the OS reads.
const (
	MaxAppSeconds = 120
	maxAppList    = 768
	maxAppTree    = 128
	maxAppFlows   = 256
)

var (
	ErrAppSelection = errors.New("choose an app PID and a duration from 0 to 120 seconds, or list apps without filters")
	ErrAppChanged   = errors.New("the process exited, changed identity or cannot be inspected; refresh the app list")
)

type AppRequest struct {
	Acknowledge bool   `json:"acknowledgeLocalInspection"`
	PID         int    `json:"pid,omitempty"`
	Instance    string `json:"instance,omitempty"`
	Children    bool   `json:"children,omitempty"`
	Seconds     int    `json:"seconds,omitempty"`
}

// Instance is the native process creation stamp, not a wall clock. A display
// name (especially a truncated Linux comm) is never an identity.
type App struct {
	PID      int    `json:"pid"`
	Parent   int    `json:"parent"`
	Name     string `json:"name"`
	Instance string `json:"instance"`
}

type AppReport struct {
	Platform   string    `json:"platform"`
	ObservedAt time.Time `json:"observedAt"`
	Apps       []App     `json:"apps,omitempty"`
	Target     *App      `json:"target,omitempty"`
	Processes  int       `json:"processes,omitempty"`
	Samples    int       `json:"samples"`
	Flows      []AppFlow `json:"flows"`
	Partial    bool      `json:"partial"`
	Stopped    string    `json:"stopped,omitempty"`
	Truncated  bool      `json:"truncated"`
}

type AppFlow struct {
	ID       int    `json:"id"`
	Owner    App    `json:"owner"`
	Shared   bool   `json:"shared,omitempty"`
	Protocol string `json:"protocol"`
	Local    string `json:"local"`
	Peer     string `json:"peer,omitempty"`
	State    string `json:"state"`
	Role     string `json:"role"`
	First    int    `json:"first"`
	Last     int    `json:"last"`
	// Counter values are socket lifetime totals, not interface totals. Omit
	// unavailable readings; a measured zero is different from an unknown.
	Sent     string `json:"sent,omitempty"`
	Received string `json:"received,omitempty"`
	Up       string `json:"up,omitempty"`
	Down     string `json:"down,omitempty"`
}

type appSocket struct {
	socket Socket
	owner  App
	shared bool
	cookie uint64
	counts *appCounts
}
type appCounts struct{ sent, received uint64 }

func appName(name string) string {
	return boundedText(strings.Map(func(r rune) rune {
		if !unicode.IsPrint(r) || r == '/' || r == '\\' {
			return '_'
		}
		return r
	}, name), 64)
}

func (service *Service) ObserveApps(ctx context.Context, req AppRequest, emit func(AppReport) error) (AppReport, error) {
	report := AppReport{Platform: runtime.GOOS, Flows: []AppFlow{}}
	if !req.Acknowledge || req.PID < 0 || req.PID > 1<<31-1 || req.Seconds < 0 || req.Seconds > MaxAppSeconds ||
		(req.PID == 0 && (req.Instance != "" || req.Children || req.Seconds != 0)) {
		return report, ErrAppSelection
	}
	if ok, _ := platformActivityCapability(); !ok {
		return report, ErrActivityUnsupported
	}
	if err := ctx.Err(); err != nil {
		return report, err
	}
	if req.PID == 0 {
		listCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
		defer cancel()
		var err error
		report.Apps, report.Truncated, err = listApps(listCtx)
		report.ObservedAt = time.Now().UTC()
		sort.Slice(report.Apps, func(i, j int) bool {
			a, b := report.Apps[i], report.Apps[j]
			if a.Name == b.Name {
				return a.PID < b.PID
			}
			return a.Name < b.Name
		})
		return report, err
	}
	root, ok := readApp(req.PID)
	if !ok || (req.Instance != "" && root.Instance != req.Instance) {
		return report, ErrAppChanged
	}
	report.Target = &root
	history := make(map[flowKey]int)
	start := time.Now()
	end := start.Add(time.Duration(req.Seconds) * time.Second)
	for i := 0; i <= req.Seconds; i++ {
		if i > 0 {
			if !time.Now().Before(end) {
				break
			}
			if err := waitContext(ctx, min(time.Until(end), time.Second-time.Since(start))); err != nil {
				return report, err
			}
			start = time.Now()
		}
		one, cancel := context.WithTimeout(ctx, 2*time.Second)
		rows, err := report.sample(one, root, req.Children)
		cancel()
		if err != nil {
			if report.Samples > 0 && errors.Is(err, ErrAppChanged) {
				// A short-lived app can exit during a watch. Return its evidence
				// to one-response clients without following the recycled PID.
				report.Stopped = ErrAppChanged.Error()
				report.Partial = true
				if emit == nil {
					return report, nil
				}
			}
			return report, err
		}
		report.ObservedAt = time.Now().UTC()
		report.add(rows, history)
		if emit != nil {
			if err := emit(report); err != nil {
				return report, err
			}
		}
	}
	return report, nil
}

func (r *AppReport) sample(ctx context.Context, root App, children bool) ([]appSocket, error) {
	if current, ok := readApp(root.PID); !ok || current.Instance != root.Instance || current.Name != root.Name {
		return nil, ErrAppChanged
	}
	selected := []App{root}
	if children {
		apps, truncated, err := listApps(ctx)
		if err != nil {
			return nil, err
		}
		var more bool
		selected, more = appTree(root, apps)
		r.Truncated = r.Truncated || truncated || more
	}
	sockets, partial, err := appSockets(ctx, selected)
	if err != nil {
		return nil, err
	}
	r.Partial = r.Partial || partial
	valid := make(map[int]bool, len(selected))
	for _, app := range selected {
		current, ok := readApp(app.PID)
		if !ok || current.Instance != app.Instance || current.Name != app.Name ||
			(app.PID != root.PID && (current.Parent != app.Parent || !valid[app.Parent])) {
			if app.PID == root.PID {
				return nil, ErrAppChanged
			}
			r.Partial = true
			continue
		}
		valid[app.PID] = true
	}
	r.Processes = len(valid)
	rows := sockets[:0]
	for _, row := range sockets {
		if valid[row.owner.PID] {
			rows = append(rows, row)
		}
	}
	return rows, ctx.Err()
}

// Only follow a direct parent link when the parent predates the child.
// Windows can retain a dead parent's PID long after that number is reused.
func appTree(root App, all []App) ([]App, bool) {
	byParent := make(map[int][]App)
	for _, app := range all {
		byParent[app.Parent] = append(byParent[app.Parent], app)
	}
	result := []App{root}
	seen := map[int]bool{root.PID: true}
	for n := 0; n < len(result); n++ {
		parent := result[n]
		stamp, _ := strconv.ParseUint(parent.Instance, 10, 64)
		for _, child := range byParent[parent.PID] {
			born, err := strconv.ParseUint(child.Instance, 10, 64)
			if seen[child.PID] || err != nil || born < stamp {
				continue
			}
			if len(result) == maxAppTree {
				return result, true
			}
			result = append(result, child)
			seen[child.PID] = true
		}
	}
	return result, false
}

type flowKey struct {
	pid                int
	instance, protocol string
	local, remote      Endpoint
	inode, cookie      uint64
}

func endpointText(ep Endpoint) string {
	return net.JoinHostPort(ep.Address, strconv.Itoa(int(ep.Port)))
}

func (r *AppReport) add(rows []appSocket, history map[flowKey]int) {
	r.Samples++
	type bind struct {
		protocol string
		port     uint16
		address  string
	}
	listeners := make(map[bind]bool)
	for _, row := range rows {
		s := row.socket
		if s.State == "LISTEN" {
			address := s.Local.Address
			if s.Local.Wildcard {
				address = ""
			}
			listeners[bind{s.Protocol, s.Local.Port, address}] = true
		}
	}
	for _, row := range rows {
		s := row.socket
		key := flowKey{row.owner.PID, row.owner.Instance, s.Protocol, s.Local, s.Remote, s.inode, row.cookie}
		index, exists := history[key]
		// A gap matters for endpoint-only sources: a tuple may have been reused.
		if !exists || r.Flows[index].Last < r.Samples-1 {
			if len(r.Flows) == maxAppFlows {
				r.Truncated = true
				continue
			}
			index = len(r.Flows)
			history[key] = index
			flow := AppFlow{ID: index + 1, Owner: row.owner, Protocol: s.Protocol, Local: endpointText(s.Local), First: r.Samples, Role: "peer"}
			switch {
			case s.State == "LISTEN":
				flow.Role = "listener"
			case s.Remote.Port == 0:
				flow.Role = "bound"
			case s.State == "SYN_SENT":
				flow.Role = "connecting"
			case s.State == "SYN_RECV" || s.State == "NEW_SYN_RECV":
				flow.Role = "accepting"
			case listeners[bind{s.Protocol, s.Local.Port, s.Local.Address}] || listeners[bind{s.Protocol, s.Local.Port, ""}]:
				flow.Role = "listener match"
			}
			if s.Remote.Port != 0 && s.State != "LISTEN" {
				flow.Peer = endpointText(s.Remote)
			}
			r.Flows = append(r.Flows, flow)
		}
		f := &r.Flows[index]
		if f.Last == r.Samples {
			// Windows can expose multiple indistinguishable endpoint tuples.
			f.Shared = true
			continue
		}
		f.State, f.Last, f.Shared = s.State, r.Samples, row.shared || f.Shared
		if row.counts != nil {
			f.Up = r.counterChange(f.Sent, f.Up, row.counts.sent)
			f.Down = r.counterChange(f.Received, f.Down, row.counts.received)
			f.Sent = strconv.FormatUint(row.counts.sent, 10)
			f.Received = strconv.FormatUint(row.counts.received, 10)
		} else if f.Sent != "" {
			// Keep measured changes, but never count across a missing reading.
			f.Sent, f.Received = "", ""
			r.Partial = true
		}
	}
}

func (r *AppReport) counterChange(previous, change string, now uint64) string {
	if previous == "" {
		return change
	}
	before, err := strconv.ParseUint(previous, 10, 64)
	if err != nil || now < before {
		r.Partial = true
		return change
	}
	accumulated, _ := strconv.ParseUint(change, 10, 64)
	return strconv.FormatUint(accumulated+(now-before), 10)
}
