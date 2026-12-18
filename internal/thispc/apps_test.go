package thispc

import (
	"context"
	"errors"
	"io"
	"net"
	"os"
	"runtime"
	"strconv"
	"testing"
)

func TestAppTreeRejectsOlderChildAndCycles(t *testing.T) {
	root := App{PID: 8, Parent: 10, Instance: "123"}
	child := App{PID: 9, Parent: 8, Instance: "125"}
	grandchild := App{PID: 10, Parent: 9, Instance: "126"}
	tree, limited := appTree(root, []App{root, grandchild, {PID: 4, Parent: 8, Instance: "99"}, child, {PID: 11, Parent: 4, Instance: "130"}})
	if limited || len(tree) != 3 || tree[0] != root || tree[1] != child || tree[2] != grandchild {
		t.Fatal(tree)
	}
}

func TestAppFlowLifetimeAndObservationAreDistinct(t *testing.T) {
	var r AppReport
	history := map[flowKey]int{}
	row := appSocket{owner: App{PID: 3, Instance: "40"}, socket: Socket{Protocol: "tcp4", State: "ESTABLISHED", Local: Endpoint{Address: "127.0.0.1", Port: 9000}, Remote: Endpoint{Address: "127.0.0.1", Port: 8123}}, cookie: 1}
	listener := appSocket{owner: row.owner, socket: Socket{Protocol: "tcp4", State: "LISTEN", Local: Endpoint{Address: "0.0.0.0", Wildcard: true, Port: 9000}}}
	const big = 1 << 55
	for i := uint64(0); i < 3; i++ {
		row.counts = &appCounts{big + i*5, 1234}
		r.add([]appSocket{row, listener}, history)
	}
	f := r.Flows[0]
	if f.Role != "listener match" || f.Up != "10" || f.Down != "0" || f.Sent != strconv.FormatUint(big+10, 10) || r.Flows[1].Received != "" {
		t.Fatalf("%+v", r.Flows)
	}
	row.cookie++
	r.add([]appSocket{row}, history)
	r.add(nil, history)
	r.add([]appSocket{row}, history)
	if len(r.Flows) != 4 || r.Flows[2].Up != "" || r.Flows[0].Last != 3 || r.Flows[3].First != 6 {
		t.Fatal(r.Flows)
	}
	row.counts = &appCounts{2, 1}
	r.add([]appSocket{row}, history)
	if r.Flows[3].Up != "" || r.Flows[3].Down != "" {
		t.Fatal("counter reset turned into traffic")
	}
}

func TestAppWatchKeepsOnlyMeasuredIntervals(t *testing.T) {
	var r AppReport
	history := map[flowKey]int{}
	for _, counts := range []*appCounts{{10, 3}, {20, 8}, nil, {400, 700}, {401, 702}, {1, 0}, {4, 1}} {
		r.add([]appSocket{{counts: counts}}, history)
		if counts == nil && (r.Flows[0].Sent != "" || r.Flows[0].Up != "10") {
			t.Fatal("missing reading changed measured bytes", r.Flows)
		}
	}
	if !r.Partial || r.Flows[0].Up != "14" || r.Flows[0].Down != "8" {
		t.Fatal("missing or reset counters changed the watch totals", r.Flows)
	}
}

func TestAppWatchRequiresIntentAndIdentity(t *testing.T) {
	service := NewService()
	for _, req := range []AppRequest{{PID: os.Getpid()}, {Acknowledge: true, Seconds: 1}, {Acknowledge: true, PID: 1, Seconds: 121}} {
		if _, err := service.ObserveApps(t.Context(), req, nil); !errors.Is(err, ErrAppSelection) {
			t.Fatal(req, err)
		}
	}
	req := AppRequest{Acknowledge: true, PID: os.Getpid(), Instance: "0"}
	_, err := service.ObserveApps(t.Context(), req, nil)
	if runtime.GOOS != "linux" && runtime.GOOS != "windows" {
		if !errors.Is(err, ErrActivityUnsupported) {
			t.Fatal(err)
		}
		return
	}
	if !errors.Is(err, ErrAppChanged) {
		t.Fatal(err)
	}
}

func TestAppWatchNativeTCPAndUDP(t *testing.T) {
	if runtime.GOOS != "linux" && runtime.GOOS != "windows" {
		t.Skip("app observation is platform-specific")
	}
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	udp, err := net.ListenPacket("udp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer udp.Close()
	client, err := net.Dial("tcp4", listener.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	defer client.Close()
	server, err := listener.Accept()
	if err != nil {
		t.Fatal(err)
	}
	defer server.Close()
	if _, err = client.Write([]byte("measured")); err != nil {
		t.Fatal(err)
	}
	if _, err = io.ReadFull(server, make([]byte, 8)); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	report, err := NewService().ObserveApps(ctx, AppRequest{Acknowledge: true, PID: os.Getpid(), Seconds: 120}, func(r AppReport) error {
		cancel()
		return nil
	})
	if !errors.Is(err, context.Canceled) || report.Samples != 1 || report.Target == nil || report.Target.Instance == "" {
		t.Fatalf("watch cancellation: samples=%d err=%v", report.Samples, err)
	}
	found := map[string]bool{}
	for _, f := range report.Flows {
		if f.Owner.PID != os.Getpid() {
			t.Fatal("unrelated owner")
		}
		if f.Local == listener.Addr().String() && f.Role == "listener" {
			found["listener"] = true
		}
		if f.Local == udp.LocalAddr().String() && f.Protocol == "udp4" && f.Peer == "" && f.Sent == "" {
			found["udp"] = true
		}
		if f.Local == client.LocalAddr().String() && f.Peer == listener.Addr().String() {
			found["client"] = true
			if f.Sent != "" && f.Sent != "8" {
				t.Errorf("sent: %s", f.Sent)
			}
		}
		if f.Local == listener.Addr().String() && f.Peer == client.LocalAddr().String() && f.Role == "listener match" {
			found["server"] = true
			if f.Received != "" && f.Received != "8" {
				t.Errorf("received: %s", f.Received)
			}
		}
	}
	if len(found) != 4 {
		t.Errorf("missing native rows: found %v", found)
	}
}
