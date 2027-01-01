// Package jsongraph projects a caller-supplied JSON document into an ordered,
// bounded tree. Nothing here resolves URLs, opens files or runs a renderer.
package jsongraph

import (
	"bytes"
	"encoding/json"
	"errors"
	"strconv"
	"strings"
	"unicode/utf8"
)

const MaxBytes = 2 << 20

type Request struct {
	Source string `json:"source"`
	Path   string `json:"path"`
	Find   string `json:"find"`
	Depth  int    `json:"depth"`
	Values bool   `json:"values"`
}

type Node struct {
	ID        int    `json:"id"`
	Parent    int    `json:"parent,omitempty"`
	Key       string `json:"key"`
	Path      string `json:"path"`
	Type      string `json:"type"`
	Children  int    `json:"children"`
	Ambiguous bool   `json:"ambiguous,omitempty"`
	Preview   string `json:"preview,omitempty"`
	Match     bool   `json:"match,omitempty"`
}

type Graph struct {
	Nodes     []Node `json:"nodes"`
	Truncated bool   `json:"truncated"`
}

type field struct {
	id, start, end             int
	key, kind, value           string
	children                   []*field
	duplicate, match, included bool
}

var invalid = errors.New("expected one complete UTF-8 JSON value")

func parse(source string) (*field, error) {
	if len(source) > MaxBytes {
		return nil, errors.New("JSON exceeds 2 MiB")
	}
	if !utf8.ValidString(source) || !json.Valid([]byte(source)) {
		return nil, invalid
	}
	dec := json.NewDecoder(strings.NewReader(source))
	dec.UseNumber()
	count := 0
	var read func(string, int) (*field, error)
	read = func(key string, depth int) (*field, error) {
		count++
		if count > 50000 || depth > 128 {
			return nil, errors.New("graph supports 50,000 values and 128 levels")
		}
		// InputOffset precedes the comma or colon separating this token.
		start := int(dec.InputOffset())
		for start < len(source) && strings.ContainsRune(" \r\n\t,:", rune(source[start])) {
			start++
		}
		t, err := dec.Token()
		if err != nil {
			return nil, invalid
		}
		f := &field{id: count, key: key, start: start}
		switch v := t.(type) {
		case json.Delim:
			f.kind = "array"
			if v == '{' {
				f.kind = "object"
			}
			keys := make(map[string]*field)
			for dec.More() {
				name := strconv.Itoa(len(f.children))
				if v == '{' {
					k, err := dec.Token()
					if err != nil {
						return nil, invalid
					}
					name = k.(string)
				}
				child, err := read(name, depth+1)
				if err != nil {
					return nil, err
				}
				if v == '{' {
					if prev := keys[name]; prev != nil {
						prev.duplicate, child.duplicate = true, true
					}
					keys[name] = child
				}
				f.children = append(f.children, child)
			}
			if _, err = dec.Token(); err != nil {
				return nil, invalid
			}
		case string:
			f.kind, f.value = "string", v
		case json.Number:
			f.kind, f.value = "number", v.String()
		case bool:
			f.kind, f.value = "boolean", strconv.FormatBool(v)
		default:
			f.kind, f.value = "null", "null"
		}
		f.end = int(dec.InputOffset())
		return f, nil
	}
	return read("", 0)
}

func segment(s string) string {
	return strings.ReplaceAll(strings.ReplaceAll(s, "~", "~0"), "/", "~1")
}

func (r Request) selectField() (*field, error) {
	f, err := parse(r.Source)
	if err != nil {
		return nil, err
	}
	if r.Path == "" {
		return f, nil
	}
	if len(r.Path) > MaxBytes || !strings.HasPrefix(r.Path, "/") {
		return nil, errors.New("expected a JSON Pointer beginning with /")
	}
	for part := range strings.SplitSeq(r.Path[1:], "/") {
		var next *field
		for _, child := range f.children {
			if segment(child.key) == part {
				if child.duplicate {
					return nil, errors.New("ambiguous JSON Pointer: duplicate object key")
				}
				next = child
				break
			}
		}
		if next == nil {
			return nil, errors.New("JSON Pointer does not resolve")
		}
		f = next
	}
	return f, nil
}

// Value returns the original token span, including whitespace inside containers.
func (r Request) Value() (string, error) {
	f, err := r.selectField()
	if err != nil {
		return "", err
	}
	return r.Source[f.start:f.end], nil
}

func (r Request) Build() (Graph, error) {
	var g = Graph{Nodes: []Node{}}
	if r.Depth < 0 || r.Depth > 128 || len(r.Find) > 4096 {
		return g, errors.New("depth must be 1–128 and search text at most 4096 bytes")
	}
	root, err := r.selectField()
	if err != nil {
		return g, err
	}
	q := strings.ToLower(r.Find)
	if r.Depth == 0 {
		r.Depth = 3
		if q != "" {
			r.Depth = 128
		}
	}
	var mark func(*field, int) bool
	mark = func(f *field, depth int) bool {
		f.match = q != "" && (strings.Contains(strings.ToLower(f.key), q) || strings.Contains(strings.ToLower(f.value), q))
		f.included = q == "" || f.match
		if depth < r.Depth {
			for _, child := range f.children {
				if mark(child, depth+1) {
					f.included = true
				}
			}
		}
		return f.included
	}
	mark(root, 0)
	remaining := 256 << 10
	var visit func(*field, int, string, bool)
	visit = func(f *field, parent int, path string, ambiguous bool) {
		if !f.included {
			return
		}
		if len(g.Nodes) >= 256 || len(path) > remaining || len(f.key) > remaining {
			g.Truncated = true
			return
		}
		n := Node{ID: f.id, Parent: parent, Key: f.key, Path: path, Type: f.kind, Children: len(f.children), Match: f.match, Ambiguous: ambiguous || f.duplicate}
		if r.Values && f.kind != "object" && f.kind != "array" {
			n.Preview = r.Source[f.start:f.end]
			if len(n.Preview) > 160 {
				n.Preview = strings.ToValidUTF8(n.Preview[:160], "") + "…"
			}
		}
		b, _ := json.Marshal(n)
		remaining -= len(b) + 1
		if remaining < 0 {
			g.Truncated = true
			return
		}
		g.Nodes = append(g.Nodes, n)
		for _, child := range f.children {
			if g.Truncated {
				return
			}
			if child.included {
				visit(child, f.id, path+"/"+segment(child.key), n.Ambiguous)
			}
		}
	}
	visit(root, 0, r.Path, false)
	if g.Truncated && len(g.Nodes) == 0 {
		return g, errors.New("selected path exceeds graph output limit")
	}
	return g, nil
}

// Render quotes untrusted keys and previews, including terminal control bytes.
func (g Graph) Render(dot bool) []byte {
	var out bytes.Buffer
	if dot {
		out.WriteString("digraph json {\n  rankdir=LR;\n")
	}
	for _, n := range g.Nodes {
		title := n.Type
		if n.Type == "array" || n.Type == "object" {
			title += " (" + strconv.Itoa(n.Children) + ")"
		}
		if n.Ambiguous {
			title += " [duplicate key]"
		}
		if n.Match {
			title += " *"
		}
		if n.Preview != "" {
			title += " " + n.Preview
		}
		if dot {
			id := strconv.Itoa(n.ID)
			out.WriteString("  n" + id + " [label=" + strconv.Quote(n.Key+": "+title) + "];\n")
			if n.Parent != 0 {
				out.WriteString("  n" + strconv.Itoa(n.Parent) + " -> n" + id + ";\n")
			}
		} else {
			out.WriteString(strconv.Quote(n.Path) + "\t" + title + "\n")
		}
	}
	if g.Truncated {
		out.WriteString("// Output limited; focus a smaller branch with --path.\n")
	}
	if dot {
		out.WriteString("}\n")
	}
	return out.Bytes()
}
