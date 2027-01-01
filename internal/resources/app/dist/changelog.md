## Unreleased

## v0.12.1 — 2027-01-01

- **JSON graph:** Open a response or draft as linked cards. Expand, collapse, zoom, search hidden branches, copy a JSON Pointer or the selected value and save a visible diagram as SVG. HTTP, gRPC, Cap’n Proto, WebSocket and SSE keep their original evidence. In HTTP → Body, use **Open JSON** with an empty draft to paste a response or open a local file without sending it.
- **Small screens:** Previous and next match stay in view at 320 px, even with a five-digit match count. This fixes the v0.12.0 draft before public release.
- **Local processing:** The viewer loads on demand, keeps raw numeric tokens and duplicate keys, and handles up to 2 MiB, 50,000 values and 128 levels. It uses the existing sanitized data for report and workspace exports. Check keys and values before sharing any diagram.
- **Terminal and agents:** Explore stdin or a file with `pp graph`, focus with `--path`, search with `--find`, extract with `--value` or export with `--json` or `--dot`. The read-only `json_graph` tool brings the paired CLI and MCP catalog to 32. Scalar previews are opt-in.
