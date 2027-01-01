package localshare

import (
	"strings"
	"testing"
)

func TestRawBlockCID(t *testing.T) {
	const empty = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
	if RawCID(0, empty) != "bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku" {
		t.Fatal("incorrect empty block")
	}
	if RawCID(2<<20, empty) == "" || RawCID((2<<20)+1, empty) != "" || RawCID(-1, empty) != "" {
		t.Fatal("unexpected block size limit")
	}
	for _, bad := range []string{"", empty[:63], empty + "0", strings.Repeat("x", 64)} {
		if RawCID(0, bad) != "" {
			t.Fatal("invalid digest accepted")
		}
	}
}
