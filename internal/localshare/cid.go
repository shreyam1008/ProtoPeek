package localshare

import (
	"crypto/sha256"
	"encoding/base32"
	"encoding/hex"
	"strings"
)

// MaxBlockSize is the Bitswap interoperability limit for an individual block.
// This limit applies only to content IDs, never to the transfer itself.
const MaxBlockSize = 2 << 20

// RawCID uses the completed transfer's digest. A UnixFS DAG would have a
// different root; never imply we know how another program chunked a file.
func RawCID(size int64, digest string) string {
	if size < 0 || size > MaxBlockSize || len(digest) != 2*sha256.Size {
		return ""
	}
	// CIDv1, raw codec, sha2-256 multihash, 32-byte digest. All four
	// unsigned varints fit in one byte. Multibase b is unpadded base32.
	block := [4 + sha256.Size]byte{1, 0x55, 0x12, sha256.Size}
	if _, err := hex.Decode(block[4:], []byte(digest)); err != nil {
		return ""
	}
	return "b" + strings.ToLower(base32.StdEncoding.WithPadding(base32.NoPadding).EncodeToString(block[:]))
}
