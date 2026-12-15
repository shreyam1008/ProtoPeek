## Unreleased

- **Extension store:** Find tools by name or task, pin favorites and install or remove verified copies from compact cards. Browser capture and system setup stay available alongside managed tools.
- **Updates:** Select the running version in the status bar. Choose **Update now** to check and install a newer release on your current channel, or check first to read the changes. Restart after active work finishes.
- **CLI:** `pp update` updates direct installations. `pp update --current` shows local changes offline. `pp update --changelog` reads the latest release notes without installing.
- **Paired CLI and MCP:** Ask `workbench_info` for the current or latest changelog without changing an update preview or installing software.

## v0.10.0 — 2026-12-15

- **Check link** finds responsive and lazy images, posters, audio, video, streams, documents and archives. Filter by type, then download up to 32 selected files. For content loaded in a tab, get the optional **ProtoPeek Capture** helper from Extensions and copy selected links from Chrome or Edge.
- **Media storage** uses a folder per job with the source host, date and a unique suffix. Built-in captures keep a numbered, readable filename. At the history limit, the oldest completed record makes room for a new job without deleting files or stopped retries.
- **Files** puts download setup beside a searchable queue on desktop and folds it down on phones. Press Enter for one link or Ctrl/⌘ + Enter for a batch. Active jobs stay above receipts. The queue skips unchanged history and estimates time remaining only when every active job has a usable estimate.
- **Local transfer** shows session expiry, incoming offers, live speed and time remaining after approval. Find receivers with `pp share nearby`, send with `pp share send` or approve files in the terminal with `pp share receive`. Paired CLI and MCP can cancel one transfer with `local_transfer_cancel` when writes are enabled.
- Find optional tools by task in **Extensions** or **Find anything**. Choose **Get** beside the download size, then open the workbench or copy a terminal command. Filter **Installed** to remove a verified copy. The 37 entries now include 21 managed companions on supported hosts, adding kubectl 1.37.4 to its existing guide.
- **Downloads** brings files and media into one queue. Paste a link, override **Save as** or use **Check link** to choose specific page media. Watch combined and per-job speed, progress and ETA. Pick and open folders on the local desktop, or use **Share** to select files for local transfer.
- **Downloads** and **Extensions** share in-progress installs. Video setup offers yt-dlp 2026.12.12, lists missing helpers and lets you manage Deno and FFmpeg individually.
- `pp download` adds media modes, inspection, item ranges, up to 32 direct links, destination and desktop folder options. Paired CLI and MCP add `download_inspect` and `download_engine` plus media jobs, retry, history removal and opening a completed job’s folder.
- Choose **Use built-in HTTP only** or `pp download -engine built-in` to skip aria2 lookup and extraction. Existing aria2 jobs require their original engine.
- Standard Windows x64 and Linux x64, arm64 and x86 builds include aria2 1.37.0. Downloads prepare it offline on first use, after checking the configured executable and PATH. Unfinished built-in downloads keep their engine.
- In **Local transfer**, select files before enabling sharing. Review the suggested device name and receive folder, choose a nearby device or connect manually, then send. The receiver approves each file.
