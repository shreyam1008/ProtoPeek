package bundledaria2

import (
	"archive/zip"
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func fixtureBundle(t *testing.T) bundle {
	t.Helper()
	var output bytes.Buffer
	writer := zip.NewWriter(&output)
	var members []memberPin
	for _, name := range []string{"aria2c", "COPYING", "AUTHORS", "README.mingw", "LICENSE.OpenSSL"} {
		members = append(members, memberPin{name, int64(len(name)), digest([]byte(name))})
		file, err := writer.Create("fixture/" + name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := file.Write([]byte(name)); err != nil {
			t.Fatal(err)
		}
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	return bundle{members: members, archive: output.Bytes(), archiveSHA: digest(output.Bytes()), binarySHA: digest([]byte("aria2c")), prefix: "fixture/", binary: "aria2c"}
}

func TestExtractionVerifiesCacheAndIncludesNotices(t *testing.T) {
	t.Parallel()
	fixture := fixtureBundle(t)
	dir := t.TempDir()
	path, err := extract(fixture, dir)
	if err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"COPYING", "AUTHORS", "README.mingw", "LICENSE.OpenSSL", "aria2c"} {
		if _, err := os.Stat(filepath.Join(dir, name)); err != nil {
			t.Fatal(err)
		}
	}
	if reused, err := extract(fixture, dir); err != nil || reused != path {
		t.Fatalf("reuse = %q %v", reused, err)
	}
	// Same-length tampering must fail; size alone is not evidence of integrity.
	if err := os.WriteFile(path, []byte("xxxxxx"), 0o700); err != nil {
		t.Fatal(err)
	}
	if _, err := extract(fixture, dir); err == nil {
		t.Fatal("tampered cache accepted")
	}
}

func TestExtractionPreservesConflictingFilesAndRetriesIdenticalPartial(t *testing.T) {
	t.Parallel()
	payload := fixtureBundle(t)
	dir := t.TempDir()
	userFile := filepath.Join(dir, "COPYING")
	if err := os.WriteFile(userFile, []byte("user content"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := extract(payload, dir); err == nil {
		t.Fatal("accepted conflicting notice")
	}
	got, err := os.ReadFile(userFile)
	if err != nil || string(got) != "user content" {
		t.Fatalf("overwrote user file: %q %v", got, err)
	}
	if err := os.WriteFile(userFile, []byte("COPYING"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := extract(payload, dir); err != nil {
		t.Fatalf("retry of identical partial failed: %v", err)
	}
}

func TestSafeCacheDirectoryRejectsLinkedAncestor(t *testing.T) {
	t.Parallel()
	cache, outside := t.TempDir(), t.TempDir()
	if err := os.Symlink(outside, filepath.Join(cache, "protopeek")); err != nil {
		t.Skipf("symlink unavailable: %v", err)
	}
	if _, err := cacheDirectory(cache, "fixture", true); err == nil {
		t.Fatal("accepted linked cache ancestor")
	}
	entries, err := os.ReadDir(outside)
	if err != nil || len(entries) != 0 {
		t.Fatalf("wrote through linked ancestor: %v %v", entries, err)
	}
}

func TestExtractionRejectsInvalidPayloadBeforeExposingExecutable(t *testing.T) {
	t.Parallel()
	for _, kind := range []string{"archive", "binary", "missing", "notice"} {
		t.Run(kind, func(t *testing.T) {
			payload := fixtureBundle(t)
			switch kind {
			case "archive":
				payload.archiveSHA = "invalid"
			case "binary":
				payload.binarySHA = "invalid"
			case "notice":
				payload.members[1].sha = "invalid"
			case "missing":
				payload.prefix = "absent/"
			}
			dir := t.TempDir()
			if _, err := extract(payload, dir); err == nil {
				t.Fatal("invalid bundle accepted")
			}
			if _, err := os.Stat(filepath.Join(dir, "aria2c")); !os.IsNotExist(err) {
				t.Fatalf("executable exposed: %v", err)
			}
		})
	}
}

func TestEmbeddedEngineRepairPreservesChangedFiles(t *testing.T) {
	if !Embedded() {
		t.Skip("no embedded engine")
	}
	cache := t.TempDir()
	t.Setenv("LOCALAPPDATA", cache)
	t.Setenv("XDG_CACHE_HOME", cache)
	if info := Inspect(); !info.Included || info.CacheError != "" || info.CachedPath != "" {
		t.Fatalf("unexpected state before use: %+v", info)
	}
	if _, err := os.Stat(filepath.Join(cache, "protopeek")); !os.IsNotExist(err) {
		t.Fatalf("inspection wrote the cache: %v", err)
	}
	path, err := Path()
	if err != nil {
		t.Fatal(err)
	}
	dir := filepath.Dir(path)
	notice := filepath.Join(dir, "COPYING")
	if err := os.WriteFile(notice, []byte("changed"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := Path(); !errors.Is(err, ErrCacheInvalid) || !Inspect().Repairable {
		t.Fatalf("changed notice should require repair: %v", err)
	}
	if err := RemoveCached(); err == nil {
		t.Fatal("removed unverified cache")
	}
	if err := QuarantineChangedCache(); err != nil {
		t.Fatal(err)
	}
	if repaired, err := Path(); err != nil || repaired != path || Inspect().CachedPath != path {
		t.Fatalf("repair: %q %v", repaired, err)
	}
	if err := RemoveCached(); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(dir); !os.IsNotExist(err) {
		t.Fatalf("verified cache not removed: %v", err)
	}
	kept, err := filepath.Glob(filepath.Join(filepath.Dir(dir), ".aria2-cache-quarantine-*", "files", "COPYING"))
	if err != nil || len(kept) != 1 {
		t.Fatalf("expected one quarantined notice: %v %v", kept, err)
	}
	if data, err := os.ReadFile(kept[0]); err != nil || string(data) != "changed" {
		t.Fatalf("quarantined bytes: %q %v", data, err)
	}
}

func TestNativeBundleIntegrity(t *testing.T) {
	if len(nativeBundle.archive) == 0 {
		t.Skip("this platform has no bundled engine")
	}
	path, err := extract(nativeBundle, t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	if filepath.Base(path) != nativeBundle.binary {
		t.Fatal(path)
	}
}
