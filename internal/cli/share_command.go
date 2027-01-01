package cli

import (
	"bufio"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/shreyam1008/ProtoPeek/internal/localshare"
)

const shareUsage = `Usage:
  pp share nearby
  pp share cid [-expect CID] FILE
  pp share receive [-dir FOLDER] [-name NAME] [-port PORT]
  pp share send -to 'IP:port#fingerprint' [-name NAME] FILE [FILE...]

CID prints the raw IPFS CIDv1 of a local file up to 2 MiB, offline. Use -expect
to compare it with a trusted raw CID. A mismatch exits 1. No publishing or lookup.
Nearby lists receiver names and connection text on the LAN for three seconds.
Receive in an existing folder (default: ~/Downloads) for up to one hour.
Share the connection text with the sender. Compare fingerprints before sending.
Type accept N or decline N for each offer, cancel N during transfer, or quit.
Send streams up to 32 files in order without starting a receiver. Each delivery
prints the SHA-256 matched with the receiver. Ctrl+C stops the command.`

func runShare(ctx context.Context, args []string, stdin io.Reader, stdout, stderr io.Writer) int {
	if len(args) > 0 && (args[0] == "--help" || args[0] == "-h") {
		fmt.Fprintln(stdout, shareUsage)
		return 0
	}
	if len(args) == 1 && args[0] == "nearby" {
		peers, err := localshare.Nearby(ctx)
		if ctx.Err() != nil {
			return 130
		}
		if err != nil {
			fmt.Fprintln(stderr, "Nearby discovery unavailable. Ask the receiver for its connection text.")
			return 1
		}
		if len(peers) == 0 {
			fmt.Fprintln(stderr, "No nearby receivers found. Enable sharing on the other device or use its connection text.")
		}
		for _, peer := range peers {
			fmt.Fprintf(stdout, "%q\t%s#%s\n", peer.Name, peer.Address, peer.ID)
		}
		return 0
	}
	if len(args) == 0 || args[0] != "send" && args[0] != "receive" && args[0] != "cid" {
		fmt.Fprintln(stderr, shareUsage)
		return 2
	}
	flags := flag.NewFlagSet("share "+args[0], flag.ContinueOnError)
	flags.SetOutput(stderr)
	flags.Usage = func() { fmt.Fprintln(stderr, shareUsage) }
	if args[0] == "cid" {
		return shareCID(ctx, flags, args[1:], stdout, stderr)
	}
	name := flags.String("name", "ProtoPeek", "display name")
	var to, dir string
	var port int
	if args[0] == "send" {
		flags.StringVar(&to, "to", "", "receiver connection")
	} else {
		flags.StringVar(&dir, "dir", "", "existing receive folder")
		flags.IntVar(&port, "port", localshare.DefaultPort, "listener port")
	}
	if err := flags.Parse(args[1:]); err != nil {
		if err == flag.ErrHelp {
			return 0
		}
		return 2
	}
	if ctx.Err() != nil {
		return 130
	}
	if args[0] == "send" {
		if to == "" || flags.NArg() < 1 || flags.NArg() > 32 {
			flags.Usage()
			return 2
		}
		sender, err := localshare.DialSender(ctx, *name, to)
		if err != nil {
			if ctx.Err() != nil {
				return 130
			}
			fmt.Fprintln(stderr, "Could not verify the receiver. Check its connection text and sharing status.")
			return 1
		}
		for _, path := range flags.Args() {
			if !sendFile(ctx, sender, path, stdout, stderr) {
				if ctx.Err() != nil {
					return 130
				}
				return 1
			}
		}
		return 0
	}
	if flags.NArg() != 0 {
		flags.Usage()
		return 2
	}
	if dir == "" {
		home, err := os.UserHomeDir()
		if err != nil || !filepath.IsAbs(home) {
			fmt.Fprintln(stderr, "Choose an existing receive folder with -dir.")
			return 2
		}
		dir = filepath.Join(home, "Downloads")
	}
	folder, err := filepath.Abs(dir)
	service := localshare.New()
	if err == nil {
		err = service.Start(*name, folder, port)
	}
	if err != nil {
		fmt.Fprintf(stderr, "Could not start local transfer: %q\n", err)
		return 1
	}
	defer service.Stop()
	return receiveFiles(ctx, service, stdin, stdout, stderr)
}

func shareCID(ctx context.Context, flags *flag.FlagSet, args []string, stdout, stderr io.Writer) int {
	var expect string
	flags.Func("expect", "trusted raw CIDv1", func(value string) error {
		if value == "" || expect != "" {
			return fmt.Errorf("supply one non-empty CID")
		}
		expect = value
		return nil
	})
	if err := flags.Parse(args); err != nil {
		if err == flag.ErrHelp {
			return 0
		}
		return 2
	}
	if flags.NArg() != 1 {
		flags.Usage()
		return 2
	}
	if ctx.Err() != nil {
		return 130
	}
	path := flags.Arg(0)
	info, err := os.Stat(path)
	if err != nil || !info.Mode().IsRegular() || info.Size() > localshare.MaxBlockSize {
		fmt.Fprintln(stderr, "Choose a regular file of at most 2 MiB for a single raw block.")
		return 1
	}
	file, err := os.Open(path)
	if err != nil {
		fmt.Fprintln(stderr, "Cannot read file.")
		return 1
	}
	defer file.Close()
	hash := sha256.New()
	n, err := io.Copy(hash, io.LimitReader(file, localshare.MaxBlockSize+1))
	if err != nil || n != info.Size() {
		fmt.Fprintln(stderr, "Cannot read file or its size changed.")
		return 1
	}
	cid := localshare.RawCID(n, hex.EncodeToString(hash.Sum(nil)))
	if expect != "" && cid != expect {
		fmt.Fprintln(stderr, "File does not match the expected lowercase base32 raw CIDv1.")
		return 1
	}
	fmt.Fprintln(stdout, cid)
	return 0
}

func sendFile(ctx context.Context, sender *localshare.Sender, path string, stdout, stderr io.Writer) bool {
	info, err := os.Stat(path)
	if err != nil || !info.Mode().IsRegular() {
		fmt.Fprintf(stderr, "Choose a readable regular file: %q\n", path)
		return false
	}
	file, err := os.Open(path)
	if err != nil {
		fmt.Fprintf(stderr, "Cannot open %q\n", path)
		return false
	}
	defer file.Close()
	fmt.Fprintf(stderr, "%q · %s · waiting for approval\n", info.Name(), humanBytes(info.Size()))
	sum, err := sender.Send(ctx, info.Name(), info.Size(), file, func(job localshare.Job) {
		shareProgress(stderr, job)
	})
	if err != nil {
		fmt.Fprintf(stderr, "Delivery unconfirmed for %q: %q\n", info.Name(), err)
		return false
	}
	fmt.Fprintf(stdout, "%s  %q\n", sum, path)
	return true
}

func shareProgress(out io.Writer, job localshare.Job) {
	line := fmt.Sprintf("%s %s / %s", job.State, humanBytes(job.Bytes), humanBytes(job.Size))
	if job.BytesPerSecond > 0 {
		line += "  " + humanBytes(job.BytesPerSecond) + "/s"
	}
	if job.ETASeconds > 0 {
		line += "  ETA " + formatETA(job.ETASeconds)
	}
	fmt.Fprintln(out, line)
}

// The foreground receiver owns stdin until EOF or quit. Numbers are never
// reused, so an answer typed as an offer expires cannot accept its successor.
func receiveFiles(ctx context.Context, service *localshare.Service, stdin io.Reader, stdout, stderr io.Writer) int {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	commands := make(chan string)
	go func() {
		defer close(commands)
		lines := bufio.NewScanner(stdin)
		for lines.Scan() {
			select {
			case commands <- lines.Text():
			case <-ctx.Done():
				return
			}
		}
	}()
	updates := make(chan localshare.Snapshot)
	go func() {
		for ctx.Err() == nil {
			state := service.Snapshot()
			select {
			case updates <- state:
			case <-ctx.Done():
				return
			}
			if !state.Running {
				return
			}
			service.Watch(ctx, state.Revision)
		}
	}()
	type entry struct {
		number int
		state  string
		bytes  int64
	}
	var previous map[string]entry
	var issued int
	for {
		select {
		case <-ctx.Done():
			return 130
		case state := <-updates:
			if !state.Running {
				return 0
			}
			if previous == nil {
				fmt.Fprintf(stderr, "Receiving as %q in %q for one hour. Type quit to stop.\n", state.Name, state.Directory)
				if state.Warning != "" {
					fmt.Fprintln(stderr, state.Warning)
				}
				if len(state.Addresses) == 0 {
					fmt.Fprintln(stderr, "No local address found. Check your LAN or VPN.")
				}
				for _, address := range state.Addresses {
					fmt.Fprintf(stdout, "%s#%s\n", address, state.Fingerprint)
				}
			}
			next := make(map[string]entry, len(state.Jobs))
			for _, j := range state.Jobs {
				last, known := previous[j.ID]
				if !known {
					issued++
					last.number = issued
				}
				next[j.ID] = entry{last.number, j.State, j.Bytes}
				if last.state == j.State && last.bytes == j.Bytes {
					continue
				}
				switch j.State {
				case "pending":
					fmt.Fprintf(stderr, "Offer %d: %q from %q · %s. Type accept %d or decline %d\n", last.number, j.Name, j.Peer, humanBytes(j.Size), last.number, last.number)
				case "receiving":
					fmt.Fprintf(stderr, "[%d] ", last.number)
					shareProgress(stderr, j)
				case "completed":
					fmt.Fprintf(stdout, "%s  %q\n", j.SHA256, j.Path)
				case "failed", "cancelled":
					fmt.Fprintf(stderr, "[%d] %s %q\n", last.number, j.State, j.Error)
				}
			}
			previous = next
		case command, ok := <-commands:
			if !ok || strings.TrimSpace(command) == "quit" {
				return 0
			}
			fields := strings.Fields(command)
			answered := false
			if len(fields) == 2 {
				for id, j := range previous {
					if strconv.Itoa(j.number) != fields[1] {
						continue
					}
					switch fields[0] {
					case "accept", "decline":
						answered = service.Decide(id, fields[0] == "accept") == nil
					case "cancel":
						answered = service.Cancel(id) == nil
					}
				}
			}
			if !answered {
				fmt.Fprintln(stderr, "Use accept N, decline N, cancel N for a current transfer, or quit.")
			}
		}
	}
}
