package standalone

import (
	"archive/zip"
	"embed"
	"net/http"
)

// No bridge into the workbench: the optional browser popup copies selected
// URLs. Deliver the exact sources from this build, without a remote store.
//
//go:embed capture/manifest.json capture/popup.html capture/popup.js
var captureSources embed.FS

func browserCapture(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		w.WriteHeader(http.StatusMethodNotAllowed)
		return
	}
	if !localMediaRead(r) {
		w.WriteHeader(http.StatusForbidden)
		return
	}
	w.Header().Set("Content-Type", "application/zip")
	w.Header().Set("Content-Disposition", `attachment; filename="protopeek-capture.zip"`)
	w.Header().Set("Cache-Control", "no-store")
	archive := zip.NewWriter(w)
	defer archive.Close()
	for _, name := range []string{"manifest.json", "popup.html", "popup.js"} {
		data, err := captureSources.ReadFile("capture/" + name)
		if err != nil {
			return
		}
		entry, err := archive.Create(name)
		if err != nil {
			return
		}
		if _, err := entry.Write(data); err != nil {
			return
		}
	}
}
