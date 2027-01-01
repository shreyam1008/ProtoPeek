package cli

import (
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"os"

	"github.com/shreyam1008/ProtoPeek/internal/jsongraph"
)

func graphCommand(args []string, stdin io.Reader, stdout, stderr io.Writer) int {
	var req jsongraph.Request
	fs := flag.NewFlagSet("graph", flag.ContinueOnError)
	fs.SetOutput(stderr)
	fs.StringVar(&req.Path, "path", "", "Focus an RFC 6901 JSON Pointer such as /orders/0.")
	fs.StringVar(&req.Find, "find", "", "Match keys or scalar values and show their ancestors.")
	fs.IntVar(&req.Depth, "depth", 0, "Levels to expand (1–128; default 3, or 128 for search).")
	fs.BoolVar(&req.Values, "values", false, "Include short scalar previews. These may expose secrets.")
	asJSON := fs.Bool("json", false, "Print structured nodes, parent IDs and JSON Pointers.")
	dot := fs.Bool("dot", false, "Write a Graphviz DOT diagram to stdout.")
	value := fs.Bool("value", false, "Print just the selected JSON value, preserving its original tokens.")
	fs.Usage = func() {
		fmt.Fprintln(stderr, "Usage: pp graph [options] [FILE|-]\nRead one local JSON document (2 MiB maximum; default stdin). Keys and paths are visible.\nUp to 256 nodes; use --path to explore a branch.")
		fs.PrintDefaults()
	}
	if err := fs.Parse(args); err != nil {
		if err == flag.ErrHelp {
			return 0
		}
		return 2
	}
	if fs.NArg() > 1 || *asJSON && *dot || *value && (*asJSON || *dot || req.Values || req.Find != "" || req.Depth != 0) {
		fs.Usage()
		return 2
	}
	if fs.NArg() == 1 && fs.Arg(0) != "-" {
		file, err := os.Open(fs.Arg(0))
		if err != nil {
			fmt.Fprintln(stderr, "Could not open JSON file.")
			return 1
		}
		defer file.Close()
		stdin = file
	}
	data, err := io.ReadAll(io.LimitReader(stdin, jsongraph.MaxBytes+1))
	if err != nil {
		fmt.Fprintln(stderr, "Could not read JSON.")
		return 1
	}
	req.Source = string(data)
	var out []byte
	if *value {
		var value string
		value, err = req.Value()
		out = []byte(value + "\n")
	} else {
		var g jsongraph.Graph
		g, err = req.Build()
		if err == nil {
			if *asJSON {
				out, err = json.Marshal(g)
				out = append(out, '\n')
			} else {
				out = g.Render(*dot)
			}
		}
	}
	if err != nil {
		fmt.Fprintln(stderr, err)
		return 1
	}
	if _, err = stdout.Write(out); err != nil {
		return 1
	}
	return 0
}
