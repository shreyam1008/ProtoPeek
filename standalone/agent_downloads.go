package standalone

import (
	"context"
	"encoding/json"
	"net/http"

	"github.com/shreyam1008/ProtoPeek/internal/agentlink"
	"github.com/shreyam1008/ProtoPeek/internal/media"
	"github.com/shreyam1008/ProtoPeek/internal/transfer"
)

// Resolve private host choices here, after pairing and write admission. The
// agent can name a tracked job, never supply a directory or executable path.
func (m *agentManager) downloadRequest(ctx context.Context, tool agentlink.Tool, input json.RawMessage) (string, json.RawMessage, int) {
	var args struct {
		URL        string `json:"url"`
		OutputName string `json:"outputName"`
		SHA256     string `json:"expectedSHA256"`
		As         string `json:"saveAs"`
		Start      int    `json:"start"`
		End        int    `json:"end"`
		ID         string `json:"id"`
		Action     string `json:"action"`
	}
	args.Start = 1
	if json.Unmarshal(input, &args) != nil {
		return "", nil, http.StatusBadRequest
	}
	if args.End == 0 {
		args.End = args.Start
	}
	payload := func(path string, data any) (string, json.RawMessage, int) {
		body, _ := json.Marshal(data)
		return path, body, 0
	}
	var plan media.Request
	switch tool.Name {
	case "download_add":
		var err error
		plan, err = media.Plan(args.URL, args.As, args.Start, args.End)
		if err != nil {
			return "", nil, http.StatusBadRequest
		}
		if plan.Engine == "" {
			return payload(tool.Endpoint, transfer.AddRequest{Sources: []string{args.URL}, OutputName: args.OutputName, SHA256: args.SHA256})
		}
		if args.OutputName != "" || args.SHA256 != "" {
			return "", nil, http.StatusBadRequest
		}
	case "download_engine":
		if args.Action == "stop" {
			return "/api/transfers/stop", nil, 0
		}
	case "download_action":
		if args.Action != "open-folder" {
			if len(args.ID) == 24 {
				if args.Action == "pause" || args.Action == "resume" {
					return "", nil, http.StatusBadRequest
				}
				return "/api/media/action?view=receipt", input, 0
			}
			return payload("/api/transfers/"+args.Action, map[string]string{"id": args.ID})
		}
	}
	if m.downloads == nil {
		return "", nil, http.StatusServiceUnavailable
	}
	state, err := m.downloads.Snapshot(ctx)
	if err != nil {
		return "", nil, http.StatusServiceUnavailable
	}
	switch tool.Name {
	case "download_add":
		plan.Directory = state.Config.DownloadDirectory
		return payload("/api/media/add", plan)
	case "download_engine":
		return payload("/api/transfers/config", map[string]any{"expectedRevision": state.ConfigRevision, "builtInOnly": args.Action == "built-in"})
	default:
		if len(args.ID) == 24 && m.observeMedia != nil {
			mergeMediaQueue(&state, m.observeMedia)
		}
		for _, job := range state.Jobs {
			if job.ID == args.ID && job.Status == transfer.JobCompleted && job.Directory != "" {
				return payload("/api/transfers/folder", map[string]string{"action": "open", "path": job.Directory})
			}
		}
		return "", nil, http.StatusUnprocessableEntity
	}
}
