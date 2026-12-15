//go:build !android && !protopeek_lite

package bundledaria2

import _ "embed"

//go:embed assets/aria2-1.37.0-linux-amd64.zip
var linuxArchive []byte

const (
	linuxArchiveSHA = "8517d359c7275f83be5ee8c60ff279636cea2e8cc45afd5221624110e3502932"
	linuxBinarySHA  = "475e06d538a902c7809117ea076824ecb90ded2a082253c24eb0d2fdaa33decd"
	linuxBinarySize = 2895600
)
