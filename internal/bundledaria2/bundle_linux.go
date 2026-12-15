//go:build !android && !protopeek_lite && (amd64 || arm64 || 386)

package bundledaria2

// Only the matching ELF is linked. See scripts/build-aria2-linux.sh.
var nativeBundle = bundle{
	archive:    linuxArchive,
	archiveSHA: linuxArchiveSHA,
	binarySHA:  linuxBinarySHA,
	binary:     "aria2c",
	members: []memberPin{
		{"aria2c", linuxBinarySize, linuxBinarySHA},
		{"COPYING", 18092, "8177f97513213526df2cf6184d8ff986c675afb514d4e68a404010521b880643"},
		{"AUTHORS", 1231, "674f3d71beaed6015a9fc189fb28835e3bc538aa30dd5c9b4c7effd7024250c1"},
		{"LICENSE.linux", 63961, "8b22e46c8094b8d9837dd3dde8c210d8b650902dabbfef87c21f157dd442934e"},
	},
}

func loadNativeBundle() (bundle, error) { return nativeBundle, nil }
