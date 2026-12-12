//go:build protopeek_packed

package app

import "embed"

// Generated from dist by scripts/pack-console.mjs. Only JS and CSS are compressed.
const Root = ".packed"
const Packed = true

//go:embed all:.packed
var embedded embed.FS
