## Unreleased

## v0.11.0 — 2026-12-18

- **Inspect for Desktop:** Under Inspect, choose an app by name or PID and watch its connections, including child processes. See owners, local bindings and peers on Linux and Windows. Linux also shows TCP byte changes when the kernel supplies them. Sampling can miss short connections.
- **Website requests:** Open a browser HAR or record finished requests with the Chrome/Edge helper’s new ProtoPeek DevTools panel. Filter by destination or status and compare timing and body sizes. Reports omit paths, query strings, headers and content.
- **Terminal and agents:** Run `pp inspect --apps`, `pp inspect --pid PID --children --seconds 30` or `pp inspect --har FILE`. Paired CLI and MCP add read-only `desktop_inspect` and `site_inspect` for 31 tools.
- **Extension store:** Find tools by name or task, pin favorites and install or remove verified copies from compact cards. Browser capture and system setup stay available alongside managed tools.
- **Updates:** Select the running version in the status bar. Choose **Update now** to check and install a newer release on your current channel, or check first to read the changes. Restart after active work finishes.
- **CLI:** `pp update` updates direct installations. `pp update --current` shows local changes offline. `pp update --changelog` reads the latest release notes without installing.
- **Paired CLI and MCP:** Ask `workbench_info` for the current or latest changelog without changing an update preview or installing software.
