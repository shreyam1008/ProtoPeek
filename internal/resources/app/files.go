package app

import "io/fs"

// Files exposes the same relative names in source and packaged builds.
func Files() fs.FS {
	files, err := fs.Sub(embedded, Root)
	if err != nil {
		panic(err)
	}
	return files
}
