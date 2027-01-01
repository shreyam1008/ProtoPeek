package jsongraph

import (
	"encoding/json"
	"strings"
	"testing"
)

func TestGraphPreservesOrderPathsAndSpans(t *testing.T) {
	req := Request{Source: ` {"2":false,"1":null,"a/~":[ 9007199254740993123, {"":  1.40e-3} ], "x":1, "\u0078":{"private":"token"}} `}
	g, err := req.Build()
	if err != nil || len(g.Nodes) != 10 || g.Nodes[1].Key != "2" || g.Nodes[6].Path != "/a~1~0/1/" ||
		!g.Nodes[7].Ambiguous || !g.Nodes[8].Ambiguous || !g.Nodes[9].Ambiguous || g.Nodes[9].Parent != g.Nodes[8].ID {
		t.Fatal(g, err)
	}
	for _, n := range g.Nodes {
		if n.Preview != "" {
			t.Fatal("unexpected preview", n)
		}
	}
	for path, want := range map[string]string{"/a~1~0/1/": "1.40e-3", "/a~1~0/1": `{"":  1.40e-3}`, "/a~1~0/0": "9007199254740993123", "/1": "null"} {
		req.Path = path
		if got, err := req.Value(); err != nil || got != want {
			t.Fatal(path, got, err)
		}
	}
	for _, path := range []string{"/x", "/x/private", "/a~1~0/01", "/a~/1/", "/3", "1"} {
		req.Path = path
		if _, err := req.Value(); err == nil {
			t.Fatal("resolved", path)
		}
	}
}

func TestGraphBoundedSearchAndSafeOutput(t *testing.T) {
	req := Request{Source: `{"a":[{"b":{"\u001b\"ok":"Secret"}}],"more":0}`, Find: "SECRET"}
	g, err := req.Build()
	if err != nil || len(g.Nodes) != 5 || !g.Nodes[4].Match {
		t.Fatal(g, err)
	}
	if strings.Contains(string(g.Render(true)), "Secret") || strings.Contains(string(g.Render(false)), "\x1b") {
		t.Fatal("unsafe rendering")
	}
	req.Values = true
	g, err = req.Build()
	if err != nil || !strings.Contains(string(g.Render(true)), "Secret") || !strings.Contains(string(g.Render(true)), "n1 -> n2") {
		t.Fatal(g, err)
	}
	req.Depth = 2
	g, err = req.Build()
	if err != nil || len(g.Nodes) != 0 {
		t.Fatal(g, err)
	}
	g, err = Request{Source: `[` + strings.Repeat(`1,`, 49998) + `0]`}.Build()
	if err != nil || !g.Truncated || len(g.Nodes) != 256 {
		t.Fatal(len(g.Nodes), err)
	}
	data, _ := json.Marshal(g)
	if len(data) > 256<<10 {
		t.Fatal("oversized graph")
	}
	for _, value := range []string{`1 2`, `{"secret":}`, string([]byte{'"', 0xff, '"'}), strings.Repeat("[", 129) + "0" + strings.Repeat("]", 129), `[` + strings.Repeat("1,", 49999) + `2]`, strings.Repeat(" ", MaxBytes) + "0"} {
		_, err := Request{Source: value}.Build()
		if err == nil || strings.Contains(err.Error(), "secret") {
			t.Fatal("input guard", err)
		}
	}
}
