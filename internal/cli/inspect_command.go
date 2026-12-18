package cli

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"os"
	"os/signal"
	"strings"
	"syscall"

	"github.com/shreyam1008/ProtoPeek/internal/siteactivity"
	"github.com/shreyam1008/ProtoPeek/internal/thispc"
)

func inspectCommand(args []string, stdin io.Reader, stdout, stderr io.Writer) int {
	fs := flag.NewFlagSet("inspect", flag.ContinueOnError)
	fs.SetOutput(stderr)
	var req thispc.AppRequest
	apps := fs.Bool("apps", false, "list processes owned by this user (Linux and Windows)")
	fs.IntVar(&req.PID, "pid", 0, "inspect one running process")
	fs.StringVar(&req.Instance, "instance", "", "check the start stamp returned by --apps")
	fs.BoolVar(&req.Children, "children", false, "include current child processes and their descendants")
	fs.IntVar(&req.Seconds, "seconds", 0, "watch for 1–120 seconds; default is one snapshot")
	file := fs.String("har", "", "read a local DevTools HAR or ProtoPeek request export; - reads stdin")
	asJSON := fs.Bool("json", false, "print one final JSON report")
	fs.Usage = func() {
		fmt.Fprintln(stderr, "Inspect for Desktop\n  pp inspect --apps\n  pp inspect --pid PID [--children] [--seconds 15]\n  pp inspect --har FILE [--json]")
		fs.PrintDefaults()
		fmt.Fprintln(stderr, "Samples can miss short connections. Linux TCP counters are socket totals; - means unavailable. Browser exports report body sizes, not wire bytes.")
	}
	if err := fs.Parse(args); err != nil {
		if err == flag.ErrHelp {
			return 0
		}
		return 2
	}
	modes := 0
	for _, set := range []bool{*apps, req.PID > 0, *file != ""} {
		if set {
			modes++
		}
	}
	if fs.NArg() != 0 || modes != 1 || req.PID < 0 || req.Seconds < 0 || req.Seconds > thispc.MaxAppSeconds || req.PID == 0 && (req.Children || req.Seconds != 0 || req.Instance != "") {
		fs.Usage()
		return 2
	}
	if *file != "" {
		if *file != "-" {
			f, err := os.Open(*file)
			if err != nil {
				fmt.Fprintln(stderr, "Could not open the request export.")
				return 1
			}
			defer f.Close()
			stdin = f
		}
		report, err := siteactivity.Read(stdin)
		if err != nil {
			fmt.Fprintln(stderr, err)
			return 1
		}
		if *asJSON {
			return inspectJSON(stdout, report)
		}
		fmt.Fprintf(stdout, "Requests: %d · Origins: %d · Skipped: %d\nMETHOD\tSTATUS\tOUT BODY\tIN BODY\tTIME MS\tORIGIN\n", len(report.Entries), len(report.Origins), report.Skipped)
		for _, e := range report.Entries {
			fmt.Fprintf(stdout, "%s\t%d\t%s\t%s\t%s\t%s\n", e.Method, e.Status, inspectMeasure(e.Sent), inspectMeasure(e.Received), inspectMeasure(e.MS), e.Origin)
		}
		return 0
	}
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()
	req.Acknowledge = true
	var emit func(thispc.AppReport) error
	if !*asJSON && !*apps {
		emit = func(r thispc.AppReport) error { return printAppReport(stdout, r) }
	}
	report, err := thispc.NewService().ObserveApps(ctx, req, emit)
	if ctx.Err() != nil {
		return 130
	}
	if err != nil {
		fmt.Fprintln(stderr, err)
		return 1
	}
	if *asJSON {
		return inspectJSON(stdout, report)
	}
	if *apps {
		fmt.Fprintln(stdout, "PID\tPARENT\tINSTANCE\tAPP")
		for _, app := range report.Apps {
			fmt.Fprintf(stdout, "%d\t%d\t%s\t%s\n", app.PID, app.Parent, app.Instance, app.Name)
		}
	}
	if report.Partial || report.Truncated {
		fmt.Fprintln(stderr, "Partial results: some OS records were unavailable or a limit was reached.")
	}
	return 0
}

func inspectJSON(w io.Writer, value any) int {
	if json.NewEncoder(w).Encode(value) != nil {
		return 1
	}
	return 0
}
func inspectMeasure[T int64 | float64](n *T) string {
	if n == nil {
		return "-"
	}
	return fmt.Sprint(*n)
}
func printAppReport(w io.Writer, r thispc.AppReport) error {
	var text strings.Builder
	fmt.Fprintf(&text, "%s · %s (%d) · Processes: %d · Sample %d\n", r.ObservedAt.Local().Format("15:04:05"), r.Target.Name, r.Target.PID, r.Processes, r.Samples)
	fmt.Fprintln(&text, "OWNER\tTYPE\tLOCAL\tPEER\tSTATE\tROLE\tOUT B\tIN B\tΔOUT\tΔIN")
	dash := func(s string) string {
		if s == "" {
			return "-"
		}
		return s
	}
	for _, f := range r.Flows {
		if f.Last != r.Samples {
			continue
		}
		role := f.Role
		if f.Shared {
			role += " (shared)"
		}
		fmt.Fprintf(&text, "%s:%d\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n", f.Owner.Name, f.Owner.PID, f.Protocol, f.Local, dash(f.Peer), f.State, role, dash(f.Sent), dash(f.Received), dash(f.Up), dash(f.Down))
	}
	_, err := io.WriteString(w, text.String())
	return err
}
