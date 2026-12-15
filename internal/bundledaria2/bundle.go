// Package bundledaria2 extracts an optional, pinned native aria2 companion.
// Extraction happens only when the user starts Downloader and has no configured
// or PATH engine. No runtime download, installer, elevation, or shell is used.
package bundledaria2

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"sync"

	"github.com/shreyam1008/ProtoPeek/internal/safepromote"
)

var extractMu sync.Mutex

type bundle struct {
	members                               []memberPin
	archive                               []byte
	archiveSHA, binarySHA, prefix, binary string
}

// Embedded reports a build capability, not the running engine. Unlike Inspect
// it never opens the user cache or reads a sidecar on a queue refresh.
func Embedded() bool { return len(nativeBundle.archive) != 0 }

// Path returns an empty path without error on builds with no bundled engine.
func Path() (string, error) {
	payload, err := loadNativeBundle()
	if err != nil && !errors.Is(err, ErrCompanionMissing) {
		return "", err
	}
	if payload.binary == "" {
		return "", err
	}
	cache, err := os.UserCacheDir()
	if err != nil {
		return "", fmt.Errorf("resolve aria2 cache: %w", err)
	}
	extractMu.Lock()
	defer extractMu.Unlock()
	hasArchive := len(payload.archive) > 0
	directory, err := cacheDirectory(cache, payload.binarySHA, hasArchive)
	if errors.Is(err, os.ErrNotExist) && !hasArchive {
		return "", ErrCompanionMissing
	}
	if err != nil {
		return "", ErrCacheInvalid
	}
	switch inspectCacheDirectory(directory, payload.members) {
	case cacheComplete:
		return filepath.Join(directory, payload.binary), nil
	case cacheChanged, cacheUnsafe:
		return "", ErrCacheInvalid
	}
	if !hasArchive {
		return "", ErrCompanionMissing
	}
	path, err := extract(payload, directory)
	if err != nil {
		if errors.Is(err, safepromote.ErrUnsupported) {
			return "", ErrPromotionUnsupported
		}
		return "", ErrCacheInvalid
	}
	return path, nil
}

// The user-selected cache root may be a link, but app-owned descendants must
// be real directories; never create an extraction through a substituted link.
func cacheDirectory(cache, binarySHA string, create bool) (string, error) {
	if !filepath.IsAbs(cache) {
		return "", ErrCacheInvalid
	}
	if create {
		if err := os.MkdirAll(cache, 0700); err != nil {
			return "", err
		}
	}
	dir := cache
	for _, name := range []string{"protopeek", "engines", "aria2", binarySHA} {
		dir = filepath.Join(dir, name)
		info, err := os.Lstat(dir)
		if errors.Is(err, os.ErrNotExist) && create {
			if err = os.Mkdir(dir, 0700); err != nil && !errors.Is(err, os.ErrExist) {
				return "", err
			}
			info, err = os.Lstat(dir)
		}
		if err != nil {
			return "", err
		}
		if !info.IsDir() || info.Mode()&os.ModeSymlink != 0 {
			return "", ErrCacheInvalid
		}
	}
	return dir, nil
}

func extract(payload bundle, directory string) (string, error) {
	if digest(payload.archive) != payload.archiveSHA {
		return "", errors.New("bundled aria2 archive checksum mismatch")
	}
	if err := os.MkdirAll(directory, 0o700); err != nil {
		return "", err
	}
	info, err := os.Lstat(directory)
	if err != nil {
		return "", err
	}
	if !info.IsDir() || info.Mode()&os.ModeSymlink != 0 {
		return "", errors.New("aria2 extraction directory must be a real directory")
	}
	target := filepath.Join(directory, payload.binary)
	reader, err := zip.NewReader(bytes.NewReader(payload.archive), int64(len(payload.archive)))
	if err != nil {
		return "", err
	}
	// Explicit entries only: do not interpret arbitrary archive paths as local paths.
	files := make(map[string]*zip.File)
	for _, entry := range reader.File {
		files[entry.Name] = entry
	}
	// Write notices before exposing the executable. A partial extraction can retry.
	if len(payload.members) == 0 || payload.members[0].name != payload.binary || payload.members[0].sha != payload.binarySHA {
		return "", errors.New("invalid aria2 executable pin")
	}
	for i := len(payload.members) - 1; i >= 0; i-- {
		pin := payload.members[i]
		entry := files[payload.prefix+pin.name]
		if entry == nil || entry.UncompressedSize64 > 16<<20 || entry.UncompressedSize64 != uint64(pin.size) {
			return "", fmt.Errorf("bundled aria2 entry %s missing or wrong size", pin.name)
		}
		if err := extractFile(entry, filepath.Join(directory, pin.name), i == 0, pin.sha); err != nil {
			return "", err
		}
	}
	return target, nil
}

func extractFile(entry *zip.File, target string, executable bool, expectedSHA string) error {
	input, err := entry.Open()
	if err != nil {
		return err
	}
	defer input.Close()
	file, err := os.CreateTemp(filepath.Dir(target), ".extract-*")
	if err != nil {
		return err
	}
	defer os.Remove(file.Name())
	defer file.Close()
	hash := sha256.New()
	written, err := io.Copy(io.MultiWriter(file, hash), io.LimitReader(input, (16<<20)+1))
	if err != nil {
		return err
	}
	if written > 16<<20 || uint64(written) != entry.UncompressedSize64 {
		return errors.New("invalid aria2 archive entry length")
	}
	if hex.EncodeToString(hash.Sum(nil)) != expectedSHA {
		return errors.New("bundled aria2 member checksum mismatch")
	}
	mode := os.FileMode(0o600)
	if executable {
		mode = 0o700
	}
	if err := file.Chmod(mode); err != nil {
		return err
	}
	if err := file.Sync(); err != nil {
		return err
	}
	if err := file.Close(); err != nil {
		return err
	}
	// Promotion never replaces an existing file. A verified identical file is
	// accepted for retry after an interrupted extraction; all others stay intact.
	if err := safepromote.Rename(file.Name(), target); err != nil {
		if _, statErr := os.Lstat(target); statErr != nil {
			return err
		}
		info, statErr := os.Lstat(target)
		if statErr != nil || !info.Mode().IsRegular() || info.Size() != written {
			return errors.New("aria2 cache entry already exists and differs")
		}
		existing, openErr := os.Open(target)
		if openErr != nil {
			return openErr
		}
		opened, statErr := existing.Stat()
		actual := sha256.New()
		count, readErr := io.Copy(actual, io.LimitReader(existing, written+1))
		closeErr := existing.Close()
		if statErr != nil || !os.SameFile(info, opened) || readErr != nil || closeErr != nil || count != written || !bytes.Equal(actual.Sum(nil), hash.Sum(nil)) {
			return errors.New("aria2 cache entry already exists and differs")
		}
	}
	return nil
}

func digest(value []byte) string {
	sum := sha256.Sum256(value)
	return hex.EncodeToString(sum[:])
}
