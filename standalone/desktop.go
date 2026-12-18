package standalone

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"time"

	"github.com/shreyam1008/ProtoPeek/internal/siteactivity"
	"github.com/shreyam1008/ProtoPeek/internal/thispc"
)

type appObserver interface {
	ObserveApps(context.Context, thispc.AppRequest, func(thispc.AppReport) error) (thispc.AppReport, error)
}

func registerDesktopHandlers(mux *http.ServeMux, admission *thisPCAdmissionLimiter, observer appObserver) {
	registerThisPCPOST(mux, admission, "/api/desktop/apps", "app inspection", func(w http.ResponseWriter, r *http.Request) {
		if !agentLocal(r) {
			writeThisPCError(w, 403, "Open ProtoPeek on its local loopback address.")
			return
		}
		var req thispc.AppRequest
		if !decodeStrictThisPCJSON(w, r, &req) {
			return
		}
		var emit func(thispc.AppReport) error
		started := false
		enc := json.NewEncoder(w)
		if req.PID > 0 && r.Header.Get("Accept") == "application/x-ndjson" {
			controller := http.NewResponseController(w)
			emit = func(report thispc.AppReport) error {
				if !started {
					w.Header().Set("Content-Type", "application/x-ndjson")
					started = true
				}
				_ = controller.SetWriteDeadline(time.Now().Add(5 * time.Second))
				if err := enc.Encode(report); err != nil {
					return err
				}
				return controller.Flush()
			}
			defer func() { _ = controller.SetWriteDeadline(time.Time{}) }()
		}
		report, err := observer.ObserveApps(r.Context(), req, emit)
		if err == nil {
			if !started {
				writeThisPCJSON(w, 200, report)
			}
			return
		}
		status, message := 503, "Socket details are unavailable. Check local permissions and try again."
		switch {
		case errors.Is(err, thispc.ErrAppChanged):
			status, message = 409, err.Error()
		case errors.Is(err, thispc.ErrAppSelection):
			status, message = 400, err.Error()
		case errors.Is(err, thispc.ErrActivityUnsupported):
			status, message = 501, "App sockets require Linux or Windows. Use Website for browser requests."
		case errors.Is(err, context.DeadlineExceeded):
			status, message = 504, "Inspection timed out. Try one process without children."
		}
		if started {
			_ = enc.Encode(map[string]string{"error": message})
			return
		}
		writeThisPCError(w, status, message)
	})
	registerThisPCPOST(mux, admission, "/api/desktop/site", "site review", func(w http.ResponseWriter, r *http.Request) {
		if !agentLocal(r) {
			writeThisPCError(w, 403, "Open ProtoPeek on its local loopback address.")
			return
		}
		var capture siteactivity.Capture
		if !decodeStrictTransferJSON(w, r, 1<<20, &capture) {
			return
		}
		report, err := siteactivity.Review(capture)
		if err != nil {
			writeThisPCError(w, 400, err.Error())
			return
		}
		writeThisPCJSON(w, 200, report)
	})
}
