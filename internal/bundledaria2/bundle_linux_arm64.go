//go:build !android && !protopeek_lite

package bundledaria2

import _ "embed"

//go:embed assets/aria2-1.37.0-linux-arm64.zip
var linuxArchive []byte

const (
	linuxArchiveSHA = "6a343cae505e3264d96bb291cdb382cf7e8feb5a6c7111e8ee45fac943821eab"
	linuxBinarySHA  = "440dc3833d709d975787781912046714dbed615656e7a7ddcace2b2231e6bf82"
	linuxBinarySize = 2788544
)
