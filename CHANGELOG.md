# Changelog

All notable ProtoPeek changes are recorded here. Releases use Git tags as the
version source of truth.

## Unreleased

## v0.13.0 — 2027-01-01

- **Open a service:** Start a WebSocket, SSE or Cap’n Proto TCP/TLS draft from Home. Nothing connects until you ask. A successful gRPC connection now opens the request editor and clears the draft notice.
- **Nearby devices:** Filter addresses by IP, name, advertised service, device clue, MAC or observed TCP port. Possible phone and tablet labels show the advertised name behind the guess. TCP replies without interface evidence stay in a separate list.
- **Network path:** Select a hop in the round-trip chart or a location on the country map. Compare responders separately, see sub-millisecond replies and keep gaps where timings or locations are missing. Public IP lookup stays optional.
- **Extensions:** Open editable HTTP drafts for Prometheus readiness, Grafana health and OpenTelemetry Collector health. The library now has 40 entries, including 21 managed companions.
- **Tailscale:** Search for TailScout or MagicDNS. On eligible peers, use a MagicDNS name for a service draft and inspect the last protocol reported by the installed client.
- **Peer-to-peer transfer:** Copy a raw IPFS CIDv1 from a completed transfer up to 2 MiB. `pp share cid` checks a file offline without starting a sharing session or publishing the file.
- **CLI and MCP:** `pp extensions list` and the paired `extensions_list` tool share integration IDs, managed IDs and loopback request examples. Listing them needs no network or host lookup. Use `pp extensions status` for installed versions.

## v0.12.1 — 2027-01-01

- **JSON graph:** Open a response or draft as linked cards. Expand, collapse, zoom, search hidden branches, copy a JSON Pointer or the selected value and save a visible diagram as SVG. HTTP, gRPC, Cap’n Proto, WebSocket and SSE keep their original evidence. In HTTP → Body, use **Open JSON** with an empty draft to paste a response or open a local file without sending it.
- **Small screens:** Previous and next match stay in view at 320 px, even with a five-digit match count. This fixes the v0.12.0 draft before public release.
- **Local processing:** The viewer loads on demand, keeps raw numeric tokens and duplicate keys, and handles up to 2 MiB, 50,000 values and 128 levels. It uses the existing sanitized data for report and workspace exports. Check keys and values before sharing any diagram.
- **Terminal and agents:** Explore stdin or a file with `pp graph`, focus with `--path`, search with `--find`, extract with `--value` or export with `--json` or `--dot`. The read-only `json_graph` tool brings the paired CLI and MCP catalog to 32. Scalar previews are opt-in.

## v0.11.0 — 2026-12-18

- **Inspect for Desktop:** Under Inspect, choose an app by name or PID and watch its connections, including child processes. See owners, local bindings and peers on Linux and Windows. Linux also shows TCP byte changes when the kernel supplies them. Sampling can miss short connections.
- **Website requests:** Open a browser HAR or record finished requests with the Chrome/Edge helper’s new ProtoPeek DevTools panel. Filter by destination or status and compare timing and body sizes. Reports omit paths, query strings, headers and content.
- **Terminal and agents:** Run `pp inspect --apps`, `pp inspect --pid PID --children --seconds 30` or `pp inspect --har FILE`. Paired CLI and MCP add read-only `desktop_inspect` and `site_inspect` for 31 tools.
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

## v0.9.0 — 2026-12-13

- Start from one address on Home. Find a tool by task, open an unsent draft, and follow a connection from a local TCP listener or private peer to Diagnostics, Next hop and Network path.
- Open **Session activity** from any tool to see active protocol requests, search recent outcomes, filter errors and partial results, or reopen a successful endpoint. The tab keeps at most 40 receipts, excluding credentials, HTTP paths, parameters and payloads.
- Recover an HTTP draft after replacement, search responses, navigate gRPC methods and streamed messages by keyboard, decode standard `google.rpc` error details, reuse WebSocket messages and keep method-specific Cap’n Proto drafts.
- Search Tailscale, Headscale and NetBird peer snapshots, select an IPv4 or IPv6 address and review the service port and transport before connecting.
- Review sanitized response headers and `package.json` locally under **Inspect → Security**. The report distinguishes declared dependencies from observed website evidence.
- Choose built-in HTTP(S) or aria2, review download progress and checksum evidence, and pick files for a recipient-approved direct transfer. Paired CLI and MCP clients can read a single download job and bounded `local_transfer_status`.
- Find task guides on the prerendered site using the same search index in the browser and WebMCP. The in-app roadmap separates versions, proposed work and outstanding acceptance checks.
- Package precompressed console assets and cache fingerprinted JS and CSS. Load protocol styles on demand, keep the Home bootstrap small, and share one executable between `protopeek` and `pp` in Docker and Debian packages.

## v0.8.0 — 2026-12-06

- Confirm reviewed actions directly in publishing, Cloudflare, Tailscale, NetBird, updates, and GoBarryGo migration. The action names the change, and previews still bind it to the reviewed state.
- Plain launches reuse `http://127.0.0.1:8844/` when available, so saved browser work survives restarts. Settings → Workspace data points to the tools that manage it.
- Load the gRPC file catalog on demand, batch live stream rendering, coalesce port draft writes, and avoid duplicate media progress reads. Completed media history omits URL query strings and fragments.
- Open a guided tour of the current workbench with **Guide**. Each step highlights a real control. At narrow widths, **Search tools** opens the command palette directly.
- Find 37 entries under Extensions. Twenty companions support verified installation on supported hosts. Use `pp extensions status` to inspect versions and installation options.
- Start standard HTTP(S) downloads with the built-in engine when aria2 is unavailable. Configured and installed aria2 remains available for advanced transfer controls.
- Windows x64 release recipes keep aria2 outside the executables. Existing verified v0.7.0 caches work on upgrade. For first-time offline setup, copy the separate aria2 ZIP beside the executable.
- Discover agent tools offline with `pp agent search` and `pp agent schema`. Paired agents can inspect managed tools and run bounded DNS, TLS and subnet diagnostics.
- See actual workbench screenshots and task guides on the public homepage. Request Markdown from a guide's canonical URL or open its Markdown link.
- Refresh the Go, browser and release tooling; require green default-branch CI on the exact commit before producing a stable draft.

## v0.7.0 — 2026-10-23

- Adds independently lazy media, gallery and webpage downloads inside Files → Downloader.
  Go handles direct files and bounded HTML media discovery; supported site extractors and
  richer archives use explicit optional engines with pinned installation and retained notices.
- Adds Files → Local transfer for direct TLS 1.3 ProtoPeek-to-ProtoPeek file exchange,
  receiver approval, cancellation and SHA-256 receipts over LAN or existing VPN routes.
  Both devices enable a temporary session; no VPN provisioning, relay or partial resume.
- Brings the service and network family together: five protocol clients, 13 diagnostic modes,
  Nearby devices, single-host TCP scanning, routes, paths, maps and immutable history. Port ranges
  up to 65,535 run in bounded batches; port numbers remain hints until explicitly inspected.
- Adds 20 optional extension packs with six native workbenches and 14 guided companions, plus
  23 opt-in local MCP/CLI tools. Detail packs load on selection; checks never install or execute
  vendor tools. Native results and account readiness remain separate.
- Expands packet triage with transport-aware conversations and optional bounded TCP evidence.
  Offline PCAP/PCAPNG reading is built in; live capture uses installed dumpcap and host permissions.
  This does not provide Wireshark's complete dissectors, decryption or unrestricted reconstruction.
- Adds HTTP environments/libraries and reviewed cURL import, incremental gRPC streaming,
  Cap’n Proto generic bindings and returned-capability plans, plus explicit typed unsent handoffs.
- Uses Go 1.26.10, patched native transports and archive license notices. Release verification
  covers actual draft binaries and public installers on Windows, Linux and macOS. Optional
  capture drivers, real provider accounts, Microsoft Store certification and Snap Store publication
  remain separate operational gates.

- Home starts from a service address, with direct HTTP/gRPC shortcuts and compact recent services.
  The tool sidebar can collapse independently of the mobile drawer. Recent tools are navigation
  links and do not imply retained live sessions. Real scan records survive browser reloads even
  when the server omits empty fields.
- HTTP results identify the request that ran; imports preserve the current editor until an
  operation is chosen. Request replacement cancels stale work, and overlapping imports cannot
  replace newer state. Run shortcuts stay scoped to request controls and ignore key repeat.
- gRPC setup exposes required schema paths, supports startup/schema recovery, and reveals
  responses and cancellation on narrow screens. Discovery stays user-triggered; an explicit CLI
  scan runs once per shell across Home and gRPC. Direct links include Extensions and packet tools.

- Extensions groups Tailscale and Cloudflare Tunnel with optional capture, Nmap and aria2 setup.
  Read-only local detection distinguishes a located executable from operational readiness;
  core network tools and packet-file reading remain available without companions.
- Replace the pagination-only table dependency with a small shared pager across five workbenches,
  reducing the installed frontend while preserving filtering and transfer refresh behavior.

- Network opens Nearby devices with an available interface selected, cached neighbors,
  bounded mDNS advertisements and map/list views. Device, port and packet handoffs
  prepare the next tool without starting a probe. Narrow screens start with a list.
- Website inspection preserves its target through TLS/header evidence, historical names,
  path checks, ports and measured hops. Logical maps and optional approximate IP locations
  retain timing and provenance without claiming physical cable routes or live device identity.
- Packet inspection adds conversation summaries and filtering; capability retries, cancelled
  request recovery and imported IPv6 validation are hardened. New views stay lazy and bounded.

- Added Microsoft Store MSIX packaging for published stable Windows x64 releases,
  with the existing logo and `protopeek`/`pp` console aliases. Newer self-updater
  builds direct WindowsApps installations to Microsoft Store updates. Store
  reservation and package preparation do not imply certification or availability.

- Branch pushes now publish one rolling `v0.0.0-nightly` prerelease with Windows, macOS
  and Linux archives, checksums and attestations. Stable versions, GitHub Latest and package
  manifests remain separately promoted. Nightly is opt-in through both installers, the CLI
  and Settings → Updates; rolling updates compare source commits. Edge is manual-only.

- Added `pp update` / `protopeek update` for direct Windows, macOS and Linux installs,
  with explicit check/channel flags, SHA-256 verification, bounded extraction, installation
  locking, stale-preview protection, owned-alias preservation and rollback on failure.
  Managed installations show their own update commands. Settings → Updates adds release
  availability, channel warnings, confirmation, cancellation and restart guidance.

- Redesigned every embedded workspace around a permanent destination rail and grouped tool navigator.
  Destination switches resume the last tool, with validated browser-session route references.
  Network tools retain their navigation across device, scanner, path, map and history routes.
- Unified page headers, controls, empty/loading/error states, desktop spacing and responsive layouts.
  Reworked the gRPC launcher, Home, website evidence, download queue, local discovery, agent setup
  and roadmap search/status filters. Existing deep links, drafts and evidence workflows remain.
- Downloads can create a newly selected destination folder before the disk-reserve check.
  Blocked paths remain rejected; transfer files and host settings retain their existing ownership.


- Local AI agent connection: `protopeek mcp` exposes 23 bounded tools and an instruction resource;
  `protopeek agent tools`, `guide` and `call` provide the same workflows through a JSON CLI.
  Agents attach to the running UI's services with explicit local pairing and separate write access.
- AI agents activity shows live calls, retained results, native HTTP evidence, cancellation,
  copyable setup and a practical example prompt. Results stay bounded and in memory; disabling
  access revokes tokens and cancels active calls. The official Go MCP SDK adds no model runtime.

## v0.6.1 — 2026-09-07

- Supersedes the v0.6.1 release candidate with Go 1.26.8, including the upstream Windows runtime
  crash fix. Stable and edge publishing now pin their intended tags so coincident tags cannot
  overwrite another channel. The source-archive check consumes the full listing before matching.
- Rebuilt the workbench around Home, Inspect, Network, Publish, Files and Settings. Side navigation,
  vertical request/response and settings tabs, independent scrolling, fuzzy commands and saved HTTP
  requests use the available desktop space. Drafts and appearance remain local; failed saves report
  session-only state instead of claiming persistence.
- Added bounded WebSocket/SSE inspection and Cap’n Proto bootstrap RPC with compiled or source
  schemas, exact 64-bit JSON values, verified TLS, deadlines and cancellation. Improved ProtoJSON
  request templates, streaming evidence, copy feedback and import-root resolution for host protos.
- Added single-host TCP port scanning, explicit private-network Nmap scans, PCAP/PCAPNG inspection
  and optional dumpcap capture. Findings retain their provenance; a port hint is not a verified
  protocol, and packet metadata does not claim decrypted contents or full stream reconstruction.
- Added native Windows IPv4/IPv6 ICMP paths and opt-in public-hop country/ASN attribution. Extended
  This Device with Windows socket ownership, bounded traffic monitoring and typed unsent handoffs.
- Added installed Tailscale status, peer/netcheck evidence and reviewed CLI actions, plus Cloudflare
  Tunnel host/config inspection and guarded canonical service control. Headscale, NetBird,
  integrated sign-in/elevation and Cloudflare configuration writes remain future work.
- Added explicit website TLS/header evidence and five fixed HEAD path checks, with separate
  historical certificate-name lookup. Reports preserve failures and never assign a security score.
- Bundled the pinned aria2 1.37.0 Windows x64 companion inside the Go executable (about 2.36 MiB
  compressed), extracted only when needed. Other platforms use installed aria2. Releases include
  license notices and a checksum-verified source companion. Downloader now has destination browsing,
  bounded persisted queue/history, foreground progress, safe filename conflicts and restart recovery.
  Up to 16 connections can help compatible servers; this is not a guaranteed 16× speed increase.
- Fixed the documented Windows PowerShell 5.1 pipeline installer, including architecture detection,
  native stderr during binary validation and empty ownership markers. Added a per-user Start-menu
  shortcut with a stable browser origin and regression checks from System32 in PowerShell 5.1 and 7.
- Kept tools route-lazy and idle work bounded. Added transport, cancellation, malformed-input,
  persistence and UI regression coverage alongside real-browser acceptance recorded in the guide.

- Added the typed v1 broker and unscoped TCP-listener drafts backed by evidence
  no more than five minutes old. HTTP, gRPC, next-hop, and Publish handoffs are bounded,
  consume-once, and draft-only; they perform no automatic I/O and make no reachability claim.
- Added native Windows This Device socket activity and interface counters through bounded IP Helper
  APIs. Process basenames remain best-effort and permission-sensitive, UDP binds do not prove receive
  behavior or reachability, and ProtoPeek does not shell out or request elevation.
- Added the route-lazy This Device workspace for process-perspective identity and interfaces,
  explicit bounded Linux and Windows listener/connection ownership and one-shot interface load,
  separately consented public IPv4/IPv6 plus provider-reported BGP origin, and a small opt-in
  Cloudflare connection-quality plan. Nothing external or process-intensive runs on mount, and no
  result is labelled an Internet-open port, verified ISP, per-process traffic, packet loss, or
  line-rate maximum.
- Bound GoBarryGo import approval to one opaque revision of the reviewed source, target, and mapped
  host configuration; changed bytes or executable resolution now require a fresh preview, and
  duplicate or case-aliased preference fields fail closed instead of using last-value-wins.
- Promoted the owned Homebrew tap and Scoop bucket to v0.5.0 after their dependency-aware
  definitions and default-branch install checks passed. Those v0.5.0 channels kept aria2 external to the
  MIT ProtoPeek archives while making Downloader available through the package-manager install.

## v0.5.0 — 2026-08-24

- Unified the console around six primary areas—Overview, Protocols, Network,
  Downloader, Security, and Settings—with canonical hash routes, compatibility redirects, a
  responsive keyboard-accessible shell, and browser-local appearance preferences.
- Added an explicit local Downloader backed only by a configured or system-installed `aria2c`.
  The browser and one-shot `pp download` CLI use the same bounded transfer core, host configuration,
  and resumable session format without attaching to each other's live process, deleting partial or
  completed files, or claiming an unavailable computed digest. The browser accepts 1–32 independent
  jobs with honest partial-success results, bounded per-job destination/headers/User-Agent, job and
  whole-queue controls, and single-job-only naming/SHA-256 evidence. Exact retry metadata stays in
  private local host state and is never returned in queue/API results.
- Added an explicit GoBarryGo bridge in Settings and `pp migrate-gobarry`: observational preview by
  default, bounded copy-only preference/session import, paused imported jobs, idempotence, private
  receipts, and rollback that refuses to overwrite changed ProtoPeek state. GoBarryGo source files,
  releases, checksums, screenshots, and repository history remain independent and preserved.
- Added consent-gated Security evidence: passive historical certificate-name candidates through
  `crt.name`, plus a separate resolve-once, public-only, pinned, non-following, bodyless one-HEAD
  website observation. Neither path probes returned candidates or emits a security score.
- Reworked the public site, README, man pages, guides, screenshots, and bundle budgets for the
  v0.5.0 release. The release includes a crawlable `/downloader/` page backed by real captures;
  indexing, GoBarryGo retirement and redirects, and broader
  protocol/security plans remain separately gated work.

## v0.4.0 — 2026-08-21

- Added the dependency-free Network Workbench for bounded native path evidence, authorized private
  discovery, browser-local snapshots, lossless JSON/GraphML exchange, and an SVG/CSS topology
  canvas. The embedded binary and web assets grow to carry those diagnostics and their strict data
  model; `/network` remains route-lazy, while Local Scan and Map are split into on-demand chunks so
  the dashboard and protocol workspaces do not pay their interactive cost.
- Promoted the owned Homebrew tap and Scoop bucket to the public v0.3.2 archives after Homebrew's
  audit, install, test, and linkage checks and Scoop's install, update, uninstall, and
  multi-architecture autoupdate checks passed.

## v0.3.2 — 2026-08-21

- Kept the Health Watch duration limit inside the ProtoPeek relay instead of propagating it as a
  downstream gRPC deadline. Timer ownership is fixed before terminal evidence is classified, so a
  server-owned `DeadlineExceeded` or `Canceled` result cannot be relabeled as a local duration stop.
- Promoted the owned Homebrew tap and Scoop bucket to the public v0.3.1 archives after their
  independent default-branch install, update, uninstall, checksum, and multi-architecture checks
  passed.

## v0.3.1 — 2026-08-20

- Added explicit Copy as cURL export for the live HTTP draft. POSIX quoting preserves duplicate
  query parameters, Unicode, method, non-sensitive headers, timeout, and active body content after
  the same preparation used by Send; auth and credential-like headers are omitted and sensitive URL
  values are left blank. Export rejects redirect-enabled drafts, non-HTTP(S) URLs, more than 64
  effective headers, and commands over 512 KiB, reports omissions and clipboard failures
  accessibly, and warns that bodies are copied verbatim and shell transport context can differ.
  cURL import remains future work.
- Bounded ordinary direct and workspace gRPC invokes to 512 retained responses, 8 MiB of serialized
  response-message JSON, and a 60-second local wall when a deadline is absent or excessive. Local
  stops cancel the RPC, preserve bounded partial evidence, and never masquerade as a server gRPC
  status in the console, assertions, history, or Unary Repeat.
- Separated container-interface binding from unsafe remote access. The scratch image now keeps the
  loopback request Host and Origin policy on its documented loopback-published path, preventing a
  browser DNS-rebinding Host from reaching scan, relay, or invocation APIs. Explicit remote mode
  remains available only through `-unsafe-allow-remote` and still requires an external trusted
  boundary.
- Added an executable console bundle budget to the canonical build. It guards the shared entry,
  lazy gRPC, HTTP, and scan boundaries, shared CSS, and aggregate JavaScript in both raw and gzip
  bytes without adding a runtime dependency.
- Added handler-wide admission limits for ordinary gRPC invokes, HTTP relays, and native route
  requests, plus pre-publication workspace schema limits for path/file bytes, services, methods,
  descriptors, messages, fields, enums, enum values, nesting depth, and catalog size. Reflection
  resolves incrementally; structural counts run before recursive catalog materialization.
- Fixed the website's source-install fallback so one `go install` command installs both the primary
  `protopeek` binary and the documented `pp` alias.
- Published owned Homebrew and Scoop definitions pinned to the v0.3.0 release checksums. Homebrew
  CI covers style, strict audit, cross-platform readall, install, test, linkage, both command names,
  and manpages on macOS and Linux. Scoop CI covers schema validation, checksum-backed install, both
  command shims, update, uninstall, and three-architecture autoupdate on Windows. WinGet remains
  gated on initial user feedback.

## v0.3.0 — 2026-08-20

- Added explicit canonical `grpc.health.v1` Check and Watch diagnostics. Check preserves serving
  status, headers, trailers, final gRPC status, and handler-observed duration; Watch flushes one
  bounded NDJSON epoch with status transitions, cancellation, trailers, and terminal evidence.
  Blank-service, unknown-service, and `UNIMPLEMENTED` semantics remain canonical. Watch never polls
  or retries, is capped at four concurrent streams per console, 1–600 seconds, and 512 observations,
  while the browser retains the latest 200 with a dropped count. Request metadata is used live but
  never echoed, persisted, or exported.
- Direct `/grpc`, `/http`, `/routes`, and `/roadmap` links now canonicalize to the hash-routed
  workbench, including when ProtoPeek is mounted below a base path. Refreshing or sharing a protocol
  surface no longer falls through to a server 404 or silently renders Home.
- Bounded the discovery relay against target-controlled evidence: two scan requests may run at once;
  reflection receive/header data, retained service names, HTTP protocol/status/server values,
  diagnostic details, and errors have explicit byte ceilings. Additive truncation flags keep a
  genuine oversized reflection response distinguishable from absent or fabricated evidence.
- Added real browser proto-folder snapshots for reflection-disabled services. File System Access
  uses an explicit user gesture where supported with directory-input fallback; only lowercase
  `.proto` files are included, nested import paths are preserved, and profiles persist no handle,
  bytes, root name, browser path, or staging path. The server independently enforces a 20 MiB
  multipart envelope, 512 files, 4 MiB per file, 16 MiB aggregate, and a portable path grammar. A
  manifest-only resolver prevents imports from escaping the snapshot, while built-in Google
  well-known protos remain available. Bounded upload buffers are cleared before target dial/session
  publication, no schema file is written on the server, and browser-folder targets require a fresh
  selection after reload.
- Replaced the browser Simulation surface with bounded Unary Repeat: 2–50 strictly sequential calls,
  0–5000 ms between-call delay, an explicit 0.1–30 s per-call deadline, one cancellable run, and a
  60 s wall cap with partial results. Results keep OK, gRPC status, relay/transport, and cancellation
  separate. Export includes method, target, run ID/start timestamp, frozen configuration, counts,
  per-attempt offsets/timings, classifications, and error/status text, but never request bodies or
  metadata; target/internal addresses and service/relay text must be reviewed before sharing.
  Latency summaries prefer ProtoPeek handler invoke duration when present, visibly fall back to
  console round trip, and withhold p95 until 20 measured samples. The handler duration includes
  JSON/protobuf conversion and callbacks, but excludes the browser and HTTP relay. Assertions and
  overlapping Invoke are blocked while Repeat owns the request; leaving Checks cancels the run and
  preserves partial evidence. Completed results show their start time and frozen configuration,
  mark changed controls as a previous run, and warn that every attempt is a potentially mutating RPC.
- Labeled gRPC timing as callback-observed lifecycle boundaries: headers, first message, final status,
  and invoke return. Unary callbacks may cluster after transport completion; these values are not
  packet-arrival, server-processing, or TTFB measurements.
- Added safe, target-scoped gRPC replay: persisted redaction markers are never invoked, legacy
  records bind safely on first replay, unavailable/cross-target records fail in place, and browser
  storage failures are visible for saves and imports.
- Versioned workspace JSON as `protopeek-workspace` v1, removed automatic RPC history from default
  exports, and bounded imports to 4 MiB with structural, type, count, and string validation. Imported
  target paths stay inactive and are explicitly identified as ProtoPeek-host file-read authority.
- Added fail-safe browser-storage recovery: valid bounded records are salvaged without overwriting
  the exact readable original, every normal workspace write is schema-checked, full lists refuse new
  entries instead of evicting old ones, and normal import/export pauses until recovery is resolved.
- Made HTTP history credential-redacting and deterministic with a strict retained-header allowlist,
  no request body, URL user-info removal, credential-like query redaction, and a full reset of body,
  auth, timeout, redirect choice, prior errors, and response evidence before replay or a discovered
  origin handoff. Prior requests are cancelled and generation-guarded against stale completion.
- Added a lazy next-hop workbench backed by one read-only kernel route selection: direct Linux
  `RTM_GETROUTE`, Darwin routing sockets, and Windows `GetBestRoute2`, with bounded DNS, deadlines,
  concurrency, per-address failures, source/interface/gateway evidence, and no packets or privilege.
- Added streaming, non-persistent `nmap -oX` import with strict XML and collection bounds. Imported
  service labels remain untrusted hints and must pass the existing explicit bounded scanner before
  gRPC or HTTP can open; ProtoPeek never locates or runs Nmap/Npcap.
- Added a lazy in-app roadmap with Available in this build, Next, Exploring, and Gated states, and updated dashboard,
  help, README, site source, and detailed guides to distinguish next-hop lookup from traceroute and
  Nmap XML import from active Nmap execution.
- Unified the console, website, favicon, and install icons around the ProtoPeek waveform mark; added
  real light, persisted-dark, and 390 px dashboard captures; and aligned v0.3.0 canonical, social,
  manifest, sitemap, and structured metadata. Internal launch/runbook pages remain in the repository
  but are no longer indexed as end-user product documentation.
- Made the repository CI gate ignore tool caches, pin its analyzers into a local tools directory,
  and pass gofmt, vet, staticcheck, ineffassign, predeclared, Go tests, frontend tests, and a
  deterministic production build after release tooling has populated `.tmp`.

### Milestone 1 foundation

- Added a light-first Protocol Peek dashboard at `/`, moved the gRPC console to `/grpc`, retained
  `/http`, and kept exact `host:port` CLI startup opening directly into gRPC.
- Added a compact global command entry, protocol activity rail, shared keyboard-contained scan
  dialog, local recent discoveries, and guarded versioned light/dark preference storage.
- Extended bounded discovery to report independent gRPC, safe non-following HTTP `HEAD`, and open
  TCP evidence with fixed candidate/deadline limits and request cancellation.
- Kept traceroute/hop probes and Cap'n Proto gated and labeled Nmap and packet evidence as optional rather
  than presenting unimplemented diagnostics.

## v0.2.0 — 2026-08-20

- Rebuilt the local launcher and gRPC call workspace around explicit request,
  response, metadata, headers, trailers, deadline, and status inspection.
- Added loopback-only defaults, Host/Origin checks, explicit session teardown,
  and an opt-in unsafe remote-bind flag.
- Added responsive desktop and mobile workspaces while preserving reflection,
  proto, protoset, unary, and streaming behavior.
- Added a protocol rail with separate gRPC and HTTP request surfaces. The HTTP
  adapter uses the Go standard library and supports bounded HTTP(S) methods,
  headers, request/response bodies, timeouts, cancellation, redirect choice,
  protocol/status evidence, TLS/peer context, and phase timings.
- Made discovery results distinguish reflection, gRPC without reflection, and
  non-gRPC endpoints. Ambient probes remain fixed to loopback; private literals
  require opt-in, and explicit hosts use a small visible candidate policy.
- Made `pp <bare-host>` and `pp <HTTP(S)-authority>` open that same bounded,
  visible launcher probe while preserving exact `host:port` direct mode.
- Opened detected plaintext gRPC services in one action and stopped writing
  failed connection attempts to Recents.
- Redacted credentials, cookies, binary metadata, and API-key/token-like values
  from automatic history and default workspace export.
- Bounded JSON invoke/connect request envelopes, accepted parameterized JSON
  content types, fixed IPv6 browser URLs, added signal-aware local shutdown, and
  served an embedded favicon.
- Added accessible request/response tabs, an embedded-safe hash router, native
  Help drawer, focus containment/restoration, platform-correct shortcuts, and a
  narrow one-pane layout without placeholder protocol tabs.
- Added dual-command release archives, checksum-enforcing Unix and Windows
  installers, three-OS CI, archive SBOMs, and GitHub build provenance.
- Added a prerendered homepage, current social metadata, and cross-platform man
  pages.

## v0.1.6

- Historical tagged release before the local-console rebuild. See its immutable
  release notes and artifacts on GitHub.
