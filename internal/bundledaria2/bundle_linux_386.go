//go:build !android && !protopeek_lite

package bundledaria2

import _ "embed"

//go:embed assets/aria2-1.37.0-linux-386.zip
var linuxArchive []byte

const (
	linuxArchiveSHA = "f378aea529dfccf9fbdde0548ed48bb583c672de25bcecd5346d5c8637183952"
	linuxBinarySHA  = "a9d7c00f55531f71d8ed81086842b1073bd25d8b4616e919675506fcadd848f4"
	linuxBinarySize = 2809112
)
