//go:build !protopeek_packed

package app

import "embed"

const Root = "dist"
const Packed = false

//go:embed all:dist
var embedded embed.FS
