package cli

import (
	"bytes"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestGraphCommand(t *testing.T) {
	const source = `{"nested":[9007199254740993]}`
	file := filepath.Join(t.TempDir(), "response.json")
	if err := os.WriteFile(file, []byte(source), 0600); err != nil {
		t.Fatal(err)
	}
	for _, tt := range []struct {
		args   []string
		want   string
		status int
	}{
		{[]string{"--path", "/nested/0", "--value", file}, "9007199254740993\n", 0},
		{[]string{"--json", "-"}, `"path":"/nested/0"`, 0},
		{[]string{"--dot", "--values"}, `number 9007199254740993`, 0},
		{[]string{"--json", "--value"}, "", 2},
		{[]string{"--path", "/nested/2"}, "", 1},
	} {
		var out, stderr bytes.Buffer
		code := graphCommand(tt.args, strings.NewReader(source), &out, &stderr)
		if code != tt.status || !strings.Contains(out.String(), tt.want) || code != 0 && out.Len() != 0 {
			t.Fatal(tt.args, code, out.String(), stderr.String())
		}
	}
}
