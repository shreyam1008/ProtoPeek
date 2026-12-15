//go:build !(windows && amd64) && !(linux && !android && !protopeek_lite && (amd64 || arm64 || 386))

package bundledaria2

// Other targets continue to use a configured or PATH engine until their native
// payloads and source-distribution recipes have been validated.
var nativeBundle bundle

func loadNativeBundle() (bundle, error) { return nativeBundle, nil }
