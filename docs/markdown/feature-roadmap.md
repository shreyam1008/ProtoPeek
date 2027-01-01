# Feature roadmap

> See what shipped in ProtoPeek v0.13.0, compare earlier releases and review proposed work on recovery, compatibility and upgrade checks.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/feature-roadmap/)

**Stable + proposals.** v0.13.0 is the published stable release. The recovery and compatibility proposals have no scheduled release dates.

**Updated 1 January 2027.** The default installers deliver **v0.13.0**. Use the running
version and the [distribution log](https://github.com/shreyam1008/ProtoPeek/blob/master/guides/distribution-log.md) to check what a particular channel
actually supplies. The versions below describe the order of work, not release dates.

| Version | Stage | Main outcome |
| --- | --- | --- |
| v0.6.1 | Published history | Six destinations, typed protocol editors, network and host observations |
| v0.7.0 | Published history | Local transfer, private clients, expanded diagnostics and agent workflows |
| v0.8.0 | Published history | Consistent local address, guided tools, built-in downloads and optional companions |
| v0.9.0 | Published history | Carry a target between tools, see the outcome and recover the next draft |
| v0.10.0 | Published history | Download files and media in one queue and share them from the workbench or terminal |
| v0.11.0 | Published history | Inspect an app or browser tab, find tools and update direct installations |
| v0.12.1 | Published history | Explore JSON in linked cards, a terminal or MCP |
| v0.13.0 | Published stable | Prepare service drafts, find nearby devices and compare round trips per responder |
| Next | Proposed | Repeat a diagnosis and recover work across interruptions |
| v1.0 | Candidates | Documented compatibility, tested upgrades and support boundaries |

## v0.13.0 · Local services and network paths

[Home](https://protopeek.shreyam1008.com.np/open-a-service/) can open WebSocket, SSE and Cap’n Proto drafts.
In [Network](https://protopeek.shreyam1008.com.np/network-workbench/), filter addresses by advertised names
and services or select a responder on the RTT chart and country map.
Use `pp extensions list` offline to find [local health requests](https://protopeek.shreyam1008.com.np/extensions/#check-a-local-service).
Paired CLI and MCP clients get the same catalog from `extensions_list`.
Use a [Tailscale MagicDNS name](https://protopeek.shreyam1008.com.np/tailscale/) for a service draft
and compare [raw IPFS content IDs](https://protopeek.shreyam1008.com.np/ipfs-content-ids/) on completed transfers
of up to 2 MiB. The receiver still reviews every incoming offer.

<a id="v0-12-0-json-graph"></a>
## v0.12.1 · JSON graph

Choose **Graph** on a JSON draft, response or report. Explore one message,
search hidden branches and copy the selected value or its JSON Pointer. See
[the graph guide](https://protopeek.shreyam1008.com.np/http-workbench/#explore-json-as-a-graph) for local file
input and `pp graph`. The read-only `json_graph` tool takes the catalog to 32.

<a id="current-source-after-v0-10-0"></a>
## v0.11.0 · Inspect for Desktop

- [Inspect for Desktop](https://protopeek.shreyam1008.com.np/inspect-desktop/) follows a process tree on Linux or Windows.
  See individual tab requests from the DevTools panel or HAR, use `pp inspect` in a
  terminal, or use `desktop_inspect` and `site_inspect` through the paired CLI or
  MCP. These additions bring the catalog to 31 tools.
- The [Extension store](https://protopeek.shreyam1008.com.np/extensions/) groups versions, sizes, install actions and
  pinned tools in a responsive catalog.
- Select the running version for [Updates](https://protopeek.shreyam1008.com.np/settings/#updates). Direct installs can
  update in one click or review the release first. Read changes with `pp update --current`,
  `pp update --changelog` or the paired `workbench_info` tool.

<a id="current-source-after-v0-9-0"></a>
## v0.10.0 · Downloads and sharing

- Paste a direct link and press Enter. Check a page to choose images, audio, video,
  documents or archives. For links loaded in Chrome or Edge, use the optional
  [browser helper](https://protopeek.shreyam1008.com.np/media-downloads/#capture-from-a-tab).

- [Extensions](https://protopeek.shreyam1008.com.np/extensions/) shows download sizes and **Get** beside supported tools.
  The existing kubectl guide now offers a verified client, bringing managed companions to 21.
  Filter **Installed** to remove a copy.
- [Files](https://protopeek.shreyam1008.com.np/download-and-share/) combines files and media in one queue with link inspection,
  speed, ETA, desktop folders and sharing to [Local transfer](https://protopeek.shreyam1008.com.np/local-transfer/).
  Supported builds include aria2 and let you choose built-in HTTP only.
- `pp download` adds media, ranges, batches and desktop folders. `pp share` finds nearby
  receivers and transfers files between terminals or the workbench. [Paired CLI and MCP](https://protopeek.shreyam1008.com.np/ai-agents/)
  add `download_inspect`, `download_engine` and `local_transfer_cancel` for 29 tools in total.

<a id="v0-9-0-connected-workbench-in-development"></a>
## v0.9.0 · Connected workbench

These journeys ship in [v0.9.0](https://github.com/shreyam1008/ProtoPeek/releases/tag/v0.9.0).
The last column describes what to check when changing them. A local fixture cannot establish
that a particular provider account or physical network works.

| Journey | Available in v0.9.0 | Regression checks and external acceptance |
| --- | --- | --- |
| Start from one address | Home prepares HTTP, gRPC, next-hop and network-path drafts. Search finds commands by tasks and tool names. | Test bare hosts, bracketed IPv6, invalid ports, pasted URLs and expired observations. Verify that opening a draft makes no request. |
| Monitor a request | [Session activity](https://protopeek.shreyam1008.com.np/session-activity/) shows active protocol counts and searchable results. The original workbench owns the full response. | Distinguish a returned 503 from transport failure, cancellation and a partial stream. Check redaction, clear, reload and focus return on phones. |
| Find a private service | Use [private peers](https://protopeek.shreyam1008.com.np/private-networks/) to carry a Tailscale, Headscale or NetBird address into Diagnostics, HTTP, gRPC, route or path drafts. | Check missing clients, stale peers, two address families and provider-specific status. Verify real sign-in, consent and routes independently. |
| Diagnose a path | Move from a [local listener](https://protopeek.shreyam1008.com.np/local-listeners/) to a [connection check](https://protopeek.shreyam1008.com.np/connection-check/), [the selected route and a trace](https://protopeek.shreyam1008.com.np/route-evidence/) without retyping the host. | Preserve the chosen address and observation source. Distinguish timeouts, local routes and measured replies on each supported OS. |
| Review a website offline | [Offline review](https://protopeek.shreyam1008.com.np/offline-security-review/) explains owner-supplied response headers and declared package dependencies. | Check malformed, oversized and sensitive input. Verify that local review causes no requests and clears pasted material when leaving. |
| Move a file | Choose [built-in HTTP(S) or aria2](https://protopeek.shreyam1008.com.np/aria2-downloads/), review the queue or open [direct transfer](https://protopeek.shreyam1008.com.np/local-transfer/). | Test missing engines, interrupted downloads, incorrect hashes, refusal, cancellation and receiver approval. Verify transfers between real devices separately. |
| Check work from an agent | [CLI and MCP](https://protopeek.shreyam1008.com.np/ai-agents/) expose 26 tools, including bounded peer-transfer status and individual job lookup. | Confirm parity for a paired client, read-only access, response limits and redaction of paths, file names, URLs, peer identity and raw provider errors. |
| Keep startup small | Home asks only for a launch target. Protocol styles load with their tools. The public homepage is prerendered. | Compare the binary, cold start, idle memory, first-view bytes and full lazy bundle with the published build. Exercise direct links and browser navigation. |

<a id="v0-10-proposed-recovery-and-comparison-work"></a>
## Next · Proposed recovery and comparison work

- **Repeat a diagnosis.** Save two explicit runs against the same endpoint. Identify changes
  in address family, resolver, selected interface and TLS identity before comparing elapsed time.
  Acceptance requires a useful result when DNS changes, one run times out or data is missing.
- **Recover an interrupted transfer.** Identify matching partial files and recheck the
  destination before continuing. Require renewed peer approval, safe conflict handling and
  matching final checksums across a real LAN and an existing VPN route.
- **Peer-to-peer content verification (Web3).** Start with a [raw IPFS content ID](https://protopeek.shreyam1008.com.np/local-transfer/#compare-a-raw-ipfs-content-id)
  on a completed direct transfer. Next, let the receiver enter a trusted ID before
  accepting a file. Only publish the file to the destination after a match. Test
  an incorrect ID, cancellation and a conflicting filename between independent peers.
  Keep discovery local. Larger UnixFS trees would need separate compatibility tests
  for chunking, layouts and memory use.
- **Share a request example.** Preview a deterministic, redacted export offline. Show unresolved
  variables before opening it. Require round-trip tests and a no-network dry run before allowing
  an agent to apply a multi-step workflow.
- **Expand package availability.** Verify each engine on its OS and architecture, including
  uninstall, notices, source availability and recovery without network access. Package managers
  and stores promote separately.

## v1.0 · Compatibility candidates

Define the supported desktop matrix and version the workspace, CLI JSON and MCP contracts.
Require upgrade and rollback exercises with older browser profiles, host queues and saved
schemas. Publish reproducible size and memory comparisons, offline setup and recovery
instructions. Longer-lived Cap’n Proto sessions and deeper QUIC evidence need independent
design and acceptance before inclusion. None is a prerequisite for using today's stable build.

<a id="stable-v0-8-0-6-december-2026"></a>
## v0.8.0 · 6 December 2026

- Plain launches prefer `http://127.0.0.1:8844/`. **Settings → Workspace data** points to existing browser exports and host controls.
- Choose **Guide** on any of the 29 registered workbenches or the Files media view. Follow the highlighted control, or read the prerequisite for an unavailable step. **Search tools** opens the command palette directly.
- Search the Extensions library. It supports 20 managed companions on supported hosts, including 14 separately downloaded standalone tools. The v0.9.0 Windows x64 release offers a verified aria2 companion separately and can reuse a verified v0.7.0 cache offline. See [Extensions](https://protopeek.shreyam1008.com.np/extensions/).
- Use built-in HTTP(S) downloads without aria2. The engine uses one connection per download and requires a strong ETag for safe resume; existing aria2 sessions and advanced settings remain separate.
- Agents can search tools offline, inspect a single schema, read managed-companion availability, and request bounded DNS, TLS or subnet checks. See [agent setup](https://protopeek.shreyam1008.com.np/ai-agents/).

See the [release notes](https://github.com/shreyam1008/ProtoPeek/releases/tag/v0.8.0) and
[distribution log](https://github.com/shreyam1008/ProtoPeek/blob/master/guides/distribution-log.md) for the published artifacts and independent package checks.

## Published checkpoint · 23 October 2026

The following capabilities are included in published v0.7.0, beyond the older v0.6.1
binaries and earlier edge archives. Check the running build and its live agent catalog. Source,
fixture tests, native acceptance, exact-commit CI and public distribution are separate evidence.

| Journey | Current implementation | Boundary / remaining acceptance |
| --- | --- | --- |
| Diagnose a service | [Network diagnostics](https://protopeek.shreyam1008.com.np/network-diagnostics/): connection stages, DNS records/resolver comparison, TLS, IPv4/IPv6 comparison, finite samples, TCP/UDP exchange, HTTP CONNECT/SOCKS5, h2c, verified HTTP/3 HEAD and offline subnet planning | Explicit bounded runs; proxy acceptance/TCP connectivity do not prove application health; private CA/credentials stay in memory; raw diagnostics are not MCP tools |
| Reuse a request | HTTP environment templates, session-only secret values, portable library import/merge and a reviewed cURL import subset | Import prepares an unsent editor; no shell execution, host file reads or insecure TLS; persistence/export strip secrets |
| Inspect protocol evidence | Incremental gRPC streams with headers/messages/trailers/local limits; Cap’n Proto generic bindings and typed returned-capability plans up to eight steps | No fabricated final status after local truncation; capability connections close after each bounded plan |
| Compare observations | Immutable A/B snapshot diff, sourced enrichment and reviewed Nmap XML-to-workspace conversion with exact loss counts | Ambiguous identities stay ambiguous; absence is “not observed”, not an outage; imported hints create no fake links |
| Triage packets | PCAPNG section/interface identity, transport-aware conversations, DHCP/QUIC-like metadata and explicit default-off TCP payload evidence | 32 flows/512 segments/64 KiB per flow/256 KiB total; gaps and conflicting overlap remain visible; metadata export omits payload; native dumpcap acceptance remains separate |
| Use native macOS evidence | Unprivileged ICMP backend and aggregate interface counters, with native macOS CI loopback/cancellation/traffic checks | Cross-compilation and portable fixtures are insufficient; actual macOS CI and real intermediate-hop acceptance remain required. Socket/process ownership remains unavailable |
| Reach private services | Reviewed separate Headscale HTTPS login-server account flow and distinct installed NetBird status/actions for management, signal, ICE, relay, DNS and peers | Native authentication/elevation remain user-owned; real supported-version/account acceptance is required; no Headscale administration or provider-model substitution |
| Publish deliberately | cloudflared validation, route match, bounded logs/metrics/diagnostics; reviewed writable user-owned canonical-config changes with validation/rollback; owned private Serve/public Quick Tunnel/Funnel sessions | Explicit audience/prerequisites/argv review; origin and public endpoint are verified separately. Windows owns a child job; Linux admits direct native vendor Go commands only, with an owned Stop process group and direct-child parent-death protection. Scripts, Snap/Flatpak launchers and unknown builds are refused; all macOS modes remain unavailable. Real provider accounts/native cleanup acceptance remain gates |
| Choose optional tools | [Twenty-entry Extensions library](https://protopeek.shreyam1008.com.np/extensions/): six native workbenches and fourteen lazy command, MCP, endpoint or external companions | Checks are explicit metadata lookups; opening the library installs and executes nothing. Detection does not prove readiness. Observations stay in memory; only pins and the manual setup-platform ID persist. The existing Windows x64 aria2 companion remains the bundled exception |
| Connect an agent | [23 local MCP/CLI tools](https://protopeek.shreyam1008.com.np/ai-agents/), including `extensions_list` and allowlisted `extension_inspect`, gRPC connect/schema/call/disconnect, compiled Cap’n Proto, finite receive-only events and caller-shared packet metadata | Strict schemas, 128 KiB input envelope, 512 KiB captured handler output and 64 KiB retained receipts. Native RPC deadlines ≤30 seconds inside a 35-second agent wall; other protocol/packet tools ≤30 seconds and shorter event/capture windows. Side-effecting tools require write actions; no arbitrary endpoints, host paths or reconstruction |
| Transfer to another device | [Local transfer](https://protopeek.shreyam1008.com.np/local-transfer/): TLS 1.3, receiver approval, bounded concurrency, cancellation and SHA-256 receipts | Both peers enable a temporary session; VPN provisioning, relays, partial resume and real cross-machine discovery/throughput remain separate |
| Resume context | Typed consume-once drafts, original discovery provenance and up to 40 sanitized session receipts in memory | No operation starts from a handoff/history view; HTTP receipt targets omit paths/queries; reload clears receipts; earlier success is context, not current reachability |

The original local agent adapter is published on the explicit
[edge channel](https://github.com/shreyam1008/ProtoPeek/releases/tag/v0.0.0-edge). The expanded
catalog above is included in v0.7.0; native clients and provider accounts retain separate acceptance gates.

The [workspace overhaul](https://protopeek.shreyam1008.com.np/workspace-ui/) is also on edge: persistent grouped navigation,
last-tool resume, shared headers and recoverable route states, redesigned connection/queue/evidence
layouts, mobile command search and a searchable roadmap. The verified implementation at `1970338`
passed 776 UI tests, cross-platform CI and production archive checks. Browser PCAP and compiled
Cap’n Proto uploads now have real acceptance evidence; privileged live capture remains unverified.

## Earlier milestones

On 8 September 2026, Nightly added a verified updater for Windows, macOS and Linux. Run
`pp update` or open **Settings → Updates** to check the installed channel and review a change.
Package-managed installations use their manager. Existing v0.6.1 installations need an initial
installer upgrade to obtain the updater. The [changelog](https://github.com/shreyam1008/ProtoPeek/blob/master/CHANGELOG.md) records previous
releases and the [September acceptance record](https://github.com/shreyam1008/ProtoPeek/blob/master/guides/workbench-overhaul-2026-09.md) lists their tests.

### Available in v0.6.1

Six permanent destinations keep related tools together. Existing deep links remain compatible.

| Destination | Available work |
| --- | --- |
| Home | Resume workspaces, discover a target, fuzzy commands and saved HTTP requests |
| Inspect | gRPC, HTTP, WebSocket/SSE, Cap’n Proto, website and certificate evidence |
| Network | This Device, routes and hops, ports, private discovery, topology/history, Nmap, packets and Tailscale |
| Publish | Cloudflare Tunnel host/config inspection, explicit version checks and guarded service controls |
| Files | Local aria2 downloads, queue, destination browser, resume and completed history |
| Settings | Appearance, browser preferences, host download policy and reversible GoBarryGo migration |

### Protocol workbench

- gRPC reflection, host proto/protoset and browser-folder schemas; exact ProtoJSON templates;
  unary and all streaming shapes; metadata, headers, trailers, deadlines, cancellation and copy/export.
- HTTP methods, body/auth/headers, OpenAPI/Swagger JSON import, response timing/formatting,
  recoverable secret-safe drafts and up to 50 named browser-local recipes. Fuzzy commands load unsent recipes.
- WebSocket text/binary messages and SSE event inspection with explicit connection, bounded retained
  events, cancellation and typed transport failures.
- Cap’n Proto concrete bootstrap RPC with compiled schemas or optional source compiler, verified
  TLS, exact 64-bit values, JSON input/output and cancellation. See the [Cap’n Proto guide](https://protopeek.shreyam1008.com.np/capnp-workbench/).

### Network and this device

- Single-host TCP port scans use bounded workers and distinguish open ports from likely service hints.
  Discovery hands targets into HTTP/gRPC without automatically sending requests.
- Native Windows IPv4/IPv6 ICMP and Linux UDP path evidence preserves timeouts and responder RTT.
  Optional public-IP country/ASN attribution identifies its external source; it cannot prove a
  datacenter, inter-router link latency or the return path.
- Authorized private discovery and optional Nmap connect scans produce bounded host/service evidence.
  Offline Nmap XML, snapshots, JSON/GraphML and the logical map retain provenance.
- PCAP/PCAPNG parsing shows bounded Ethernet/IP/TCP/UDP/ICMP and selected DNS/HTTP/TLS metadata.
  Optional dumpcap captures an explicitly selected interface and IP/port for a bounded period.
  This is not full Wireshark decoding, TCP stream reassembly or encrypted-payload decryption.
- This Device reads identity/interfaces and explicitly inspects Linux/Windows sockets, process
  ownership and aggregate traffic. Public-IP and provider speed checks are separate actions.
  Counter rates are interface totals, not per-process packet accounting.

### Installed tools and downloads

- Tailscale shows installed-client state, peers and netcheck/ping evidence. Account, connection,
  exit-node, advertisement and Taildrop actions use reviewed, bounded CLI operations with stale-state checks.
- Cloudflare Tunnel inspects canonical OS service/config authority, redacts credentials, compares
  versions on request and verifies reviewed start/stop/restart. Route drafts remain browser-only.
- Standard source builds embed pinned aria2 1.37.0 on Windows x64 (about 2.36 MiB)
  and Linux x64, arm64 and x86 (about 1.2 MiB). Downloader extracts it on demand
  when no configured or PATH engine is available. Packages include notices and a
  source companion. The upstream Windows TLS stack cannot reach TLS 1.3-only servers.
- Queue/history and settings survive restart in host files. The browser can close during downloads
  while ProtoPeek keeps running. On server restart, recoverable jobs can be explicitly resumed.
  Up to 16 connections is a configurable concurrency limit, not a guaranteed speed multiplier.

### Website evidence and local UX

- Explicit website DNS/TLS/header observation, five fixed HEAD path checks and separate historical
  certificate-name lookup. Redirects, certificate failures and fallback pages remain visible;
  no security score or complete subdomain-discovery claim is made.
- Side navigation, vertical protocol/settings tabs and independent scrolling preserve desktop height.
  Long operations expose progress, cancellation and actionable failures. Saved-state failures are visible.
- Protocol information explains each tool’s transport and evidence boundary. Lazy routes and bounded
  buffers keep unused tools out of the initial workbench cost.

## Remaining acceptance and deliberate limits

| Priority | Work | Completion evidence |
| --- | --- | --- |
| 1 | Exact-commit native acceptance | Windows/Linux/macOS CI, actual macOS loopback/counters and real-router checks; installed dumpcap/Npcap capture and cancellation on each supported OS |
| 1 | Installed accounts and publishing | Exercise actual Headscale/NetBird accounts, canonical cloudflared service/config ownership and private Serve/public Quick Tunnel/Funnel. Verify origin, endpoint and Stop/expiry/shutdown cleanup independently |
| 1 | Release/package acceptance | Validate final archives/installers/checksums and the pushed commit. Source/build success does not publish a release or complete Store/Snap/WinGet owner approval |
| 2 | Broader aria2 availability | v0.13.0 includes aria2 on Windows x64 and Linux x64, arm64 and x86. Verify architecture-specific builds, notices, sources and native transfers before adding more targets. |
| 3 | Optional native service lifecycle | Separate explicit installation, recovery, privileges and removal design; foreground launch/reuse does not install a system service |
| 3 | Persistent capability or advanced QUIC workflows | Current Cap’n Proto plans and HTTP/3 HEAD are bounded slices; durable capabilities and broader QUIC analysis need distinct lifetime/evidence contracts |

No date is promised for these gates. Headscale and NetBird are not interchangeable Tailscale adapters.
Administrator-owned config writes, credentials/account administration, implicit elevation, wider public
range discovery, raw payload export and decryption remain outside the implemented bounded flows.
TailScout remains an active standalone app; Tailscale workflows are also available in the full ProtoPeek package. GoBarryGo public retirement/redirects remain a separate decision.

## Maintainer: prepare WinGet manifests from real release artifacts

Current source includes an offline preparation script; it does not publish a release or submit to
WinGet. Supply authoritative published stable GitHub release JSON, its `checksums.txt`, and the
corresponding local Windows x86_64, x86_32 and arm64 ZIPs. The final output directory must not exist;
its parent must already exist. From the repository root:

```powershell
bun scripts/prepare-winget.ts .local/release/release.json .local/release/checksums.txt .local/release/archives .local/release/winget-prepared
winget validate --manifest .local/release/winget-prepared
```

The script derives the version from the stable tag, checks repository/release/download authority,
requires exactly one ZIP per architecture, and verifies each file's size and SHA-256 against the
checksums and GitHub asset digest when supplied. Only then does it create three schema-1.28.0
manifests for `ShreyamAdhikari.ProtoPeek`, declaring `protopeek.exe` and `pp.exe` portable aliases.
Existing output is never overwritten.

Synthetic fixture tests, or native `winget validate` on their generated manifests, prove preparation
and manifest acceptance only. The script does not inspect ZIP contents or PE architecture. Repeat
validation with real verified release artifacts, check executable identity/architecture, and exercise
native install, upgrade and both aliases before owner review/submission. Store/Snap/WinGet release
approval remains separate from source, build and CI success.

## Verification and performance gates

For each change: exercise success and failure, variation in inputs, cancellation, reload/restart,
missing dependencies and responsive browser layout. Keep synthetic fixture evidence explicitly labeled.
Browser file selection was exercised through actual PCAP and compiled Cap’n Proto uploads. Real live
capture still needs an installed capture backend and native acceptance; parser tests alone do not prove it.

Run the frontend type/lint/tests, all Go packages, generated-site checks, bundle budgets and applicable
installer/package tests. The default matrix includes Windows, Linux and macOS. For v0.13.0,
source CI passed on all three. Direct macOS installation and upgrades remain pending. Both macOS
archives passed static verification. Homebrew passed on Linux and macOS. Windows and Linux passed source,
fresh install and upgrade checks. See the [distribution log](https://github.com/shreyam1008/ProtoPeek/blob/master/guides/distribution-log.md) for exact runs.

Keep the runtime local-first, route-lazy and quiet when idle. Measure binary and initial/aggregate web
size, avoid unnecessary polling and bound every operation’s time, concurrency and retained evidence.
The detailed architectural contracts remain linked from the [documentation index](https://github.com/shreyam1008/ProtoPeek/blob/master/README.md).

### Service drafts and network evidence in v0.13.0

The published Linux amd64 `pp` is 44,413,090 bytes. Chromium opened
30 workbenches at 1440, 393 and 320 px on both v0.12.1 and v0.13.0.
Home still loads 11 resources. The hop chart, country map, graph and new
endpoint guides stayed unloaded on all 90 initial views of each version.
Across all routes, the changes add 3,813 gzip bytes of JavaScript and
372 of CSS. Home JavaScript increased from 352,009 to 353,207 uncompressed
bytes. Home CSS stayed at 117,590 bytes. The startup and Home limits stayed unchanged.

On a shared Linux x64 workstation (Core Ultra 7 270K Plus), the median
`pp extensions list` time was 8.41 ms from process launch to exit with
a warm filesystem, empty PATH and a clean profile. The same catalog took
0.33 ms per `extensions_list` call over an already paired MCP stdio session,
including JSON processing in the client. Each measurement used three warmups
and 31 sequential samples. Reuse a session for repeated calls. The MCP
measurement excludes startup and pairing.

### JSON graph in v0.12.1

The published Linux amd64 `pp` is 44,392,610 bytes. The graph loads on
demand (5,306 gzip bytes of JavaScript and 1,444 of CSS). It stayed out of
all 90 initial views at 1440, 393 and 320 px. Chromium and Firefox opened a
48,002-value document and found the last row without drawing the whole list.
The paired CLI and MCP returned the same paths as `pp graph`.

### Inspect for Desktop in v0.11.0

The public Linux x64 `pp` executable is 44,355,746 bytes, compared with 44,236,962
in v0.10.0. The new route costs 6,233 gzip bytes of JavaScript and 1,552 of CSS.
Home loaded neither file. Opening the route waited for **Show apps** before
requesting a process list.

In a controlled Linux x64 test, 16 loopback TCP streams sent 15 MiB during
a two-minute watch. All 121 readings matched the cumulative bytes sent. The
largest sampling interval was 1.016 seconds and peak observed server RSS was
38.8 MiB. Short-lived connections can still fall between readings.

### Downloads in v0.10.0

In a local Linux x64 comparison with the merged Files redesign, page and browser
capture added 64 KiB to the packed executable and 1,561 gzip bytes across all
console JavaScript chunks. Opening Downloads still loaded 21 JS/CSS resources and
read one queue snapshot. An idle queue made no repeat requests. Pasting a link
made no request to its destination.

<a id="size-and-delivery-in-v0-9-0-source"></a>
### Size and delivery in v0.9.0

On 13 December 2026 we repeated the Linux amd64 browser survey with the public v0.9.0 package.
Compared with v0.8.0, Home loaded 11 resources instead of 17 and transferred 135,999 instead of
530,600 bytes of encoded resource bodies, including bootstrap. A return visit to the same
loopback origin transferred no JS or CSS. The `pp` executable shrank from 43.9 MB to 42.7 MB.
The amd64 Debian package shrank from 29.1 MB to 14.7 MB by sharing one executable between
commands. The Linux amd64 archive still ships both binaries and grew by 1%. These are local
measurements, not a startup guarantee on other machines.

- **First view:** Home loads a small launch-target response. Protocol editors and their styles load
  on demand. `bun run check:bundle-budget` follows static imports and counts Home separately from
  the entry point. It also counts every lazy chunk: the additional peer, transfer, protocol,
  activity and offline review workflows bring the full console to about 1.50 MB of JavaScript
  and 405 KB of CSS before compression.
- **Packaged builds:** `bun run build:app` refreshes the checked-in `internal/resources/app/dist`.
  `bun scripts/pack-console.mjs` generates a disposable `.packed` tree. The `protopeek_packed`
  build tag embeds that tree instead of `dist`. Gzip-capable browsers receive precompressed bytes;
  other clients can receive the original content. Only fingerprinted JS and CSS use long-lived,
  private caching. HTML and API responses have separate policies.
- **Install size:** Debian and Docker use a relative `pp` link to `protopeek`. Archives still carry
  two executable files for the installer and updater. In matched Linux packaging trials the link
  nearly halved Debian package size. Precompression can slightly increase the outer archive size.
- **Compatibility:** Go 1.26.12 keeps the macOS 12 baseline. Go 1.27.5 moved the minimum to 13.
  Removing gRPC xDS reduced binary size at the cost of resolver support. React 19.3.1 added about
  29 KB to initial JavaScript, above the startup budget. Bun's experimental native AOT output
  was a standalone process and could not run the DOM-based console. The standard build keeps
  xDS, React 19.2.9 and browser-targeted modules.
