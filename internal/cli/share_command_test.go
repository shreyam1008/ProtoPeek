package cli

import (
	"bufio"
	"bytes"
	"context"
	"crypto/sha256"
	"fmt"
	"io"
	"net"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestOfflineShareCID(t *testing.T) {
	const cid = "bafkreif2pall7dybz7vecqka3zo24irdwabwdi4wc55jznaq75q7eaavvu"
	path := filepath.Join(t.TempDir(), "example")
	if err := os.WriteFile(path, []byte("abc"), 0600); err != nil {
		t.Fatal(err)
	}
	check := func(code int, args ...string) {
		t.Helper()
		var out, log bytes.Buffer
		got := runShare(t.Context(), append([]string{"cid"}, args...), nil, &out, &log)
		if got != code || (got == 0 && out.String() != cid+"\n") || (got != 0 && out.Len() != 0) {
			t.Errorf("%v: code %d, out %q, stderr %q", args, got, out.String(), log.String())
		}
	}
	check(0, path)
	check(0, "-expect", cid, path)
	check(1, "-expect", "different", path)
	check(2, "-expect=", path)
	check(2, path, path)
	check(1, filepath.Dir(path))
	if err := os.Truncate(path, 2<<20+1); err != nil {
		t.Fatal(err)
	}
	check(1, path)
}

func TestShareRequiresAnInvitationAndExplicitFiles(t *testing.T) {
	for _, args := range [][]string{
		{"send", "report.txt"}, {"send", "-to", "receiver"}, {"receive", "report.txt"},
		append([]string{"send", "-to", "receiver"}, make([]string, 33)...),
	} {
		if code := runShare(t.Context(), args, nil, io.Discard, io.Discard); code != 2 {
			t.Errorf("%v: want usage error, got %d", args, code)
		}
	}
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	if code := runShare(ctx, []string{"receive"}, nil, io.Discard, io.Discard); code != 130 {
		t.Fatalf("interrupted receiver returned %d", code)
	}
}

func TestShareCommandsRequireASeparateDecisionForEveryFile(t *testing.T) {
	ctx, cancel := context.WithTimeout(t.Context(), 10*time.Second)
	defer cancel()
	dest, source := t.TempDir(), t.TempDir()
	input, commands := io.Pipe()
	defer commands.Close()
	output, terminal := io.Pipe()
	defer output.Close()
	stop := context.AfterFunc(ctx, func() { _ = output.Close() })
	defer stop()
	receiver := make(chan int, 1)
	go func() {
		defer terminal.Close()
		receiver <- runShare(ctx, []string{"receive", "-port", "0", "-dir", dest}, input, terminal, terminal)
	}()
	lines := bufio.NewScanner(output)
	until := func(text string, also ...string) string {
		t.Helper()
		want := append([]string{text}, also...)
		for lines.Scan() {
			if strings.Contains(lines.Text(), "No local address found") {
				t.Skip("receiver has no non-loopback address to advertise")
			}
			for i, token := range want {
				if strings.Contains(lines.Text(), token) {
					want = append(want[:i], want[i+1:]...)
					break
				}
			}
			if len(want) == 0 {
				return lines.Text()
			}
		}
		t.Fatalf("receiver ended before %q: %v", text, ctx.Err())
		return ""
	}
	address, pin, _ := strings.Cut(until("#"), "#")
	_, port, err := net.SplitHostPort(address)
	if err != nil || len(pin) != 64 {
		t.Fatalf("invalid invitation: %v", err)
	}
	// Exercise the actual command parser and pinned TLS transport over loopback.
	args := []string{"send", "-to", "127.0.0.1:" + port + "#" + pin, "-name", "Sender"}
	for _, name := range []string{"first file", "second file"} {
		path := filepath.Join(source, name)
		if err := os.WriteFile(path, []byte(name), 0600); err != nil {
			t.Fatal(err)
		}
		args = append(args, path)
	}
	var receipts, progress bytes.Buffer
	sender := make(chan int, 1)
	go func() {
		sender <- runShare(ctx, args, nil, &receipts, &progress)
	}()
	until("Offer 1:")
	if entries, err := os.ReadDir(dest); err != nil || len(entries) != 0 {
		t.Fatalf("wrote before approval: %v %v", entries, err)
	}
	fmt.Fprintln(commands, "accept 1")
	digest := fmt.Sprintf("%x", sha256.Sum256([]byte("first file")))
	// A fast second offer can arrive in the first completion snapshot.
	until(digest, "Offer 2:")
	fmt.Fprintln(commands, "accept 1")
	until("Use accept N")
	fmt.Fprintln(commands, "decline 2")
	if code := <-sender; code != 1 || !strings.Contains(progress.String(), "declined") ||
		!strings.HasPrefix(receipts.String(), digest) || strings.Contains(receipts.String(), "second file") {
		t.Fatalf("sender %d: %s %s", code, receipts.String(), progress.String())
	}
	until("Declined by receiver")
	fmt.Fprintln(commands, "quit")
	if code := <-receiver; code != 0 {
		t.Fatalf("receiver returned %d", code)
	}
	if entries, err := os.ReadDir(dest); err != nil || len(entries) != 1 || entries[0].Name() != "first file" {
		t.Fatalf("unexpected delivery: %v %v", entries, err)
	}
}
