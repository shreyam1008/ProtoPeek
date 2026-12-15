package communitytools

import (
	"context"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
	"time"
)

// Only the client version is requested. No cluster or user config is needed.
func TestNativeKubectlLifecycle(t *testing.T) {
	if os.Getenv("PROTOPEEK_KUBECTL_INTEGRATION") != "1" {
		t.Skip("explicit upstream asset acceptance required")
	}
	root := t.TempDir()
	for _, key := range []string{"HOME", "USERPROFILE", "XDG_CACHE_HOME", "APPDATA", "LOCALAPPDATA", "PATH"} {
		t.Setenv(key, root)
	}
	t.Setenv("KUBECONFIG", filepath.Join(root, "unused"))
	m, err := New()
	if err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()
	tool, err := m.Install(ctx, "kubectl")
	if err != nil || !tool.CanRemove || tool.Status != "installed" {
		t.Fatalf("install: %+v %v", tool, err)
	}
	path, release, err := m.Acquire("kubectl")
	if err != nil {
		t.Fatal(err)
	}
	output, err := exec.CommandContext(ctx, path, "version", "--client", "--output=json").Output()
	release()
	var version struct {
		ClientVersion struct{ GitVersion string }
	}
	if err != nil || json.Unmarshal(output, &version) != nil || version.ClientVersion.GitVersion != "v"+tool.Version {
		t.Fatalf("client version: %q %v", output, err)
	}
	after, err := m.Remove("kubectl")
	if err != nil || !after.CanInstall || after.Status != "available" {
		t.Fatalf("remove: %+v %v", after, err)
	}
}
