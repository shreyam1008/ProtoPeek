# Features and guides

> Find a ProtoPeek tool or task: import API requests, check DNS and TLS, read PCAP files, compare routes, share services or verify a file transfer.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/docs/)

Browse by task or find a tool by its name in the app. Stable guides cover v0.10.0. The roadmap lists proposals and platform checks.

## Find by tool

- **Home:** [Home](https://protopeek.shreyam1008.com.np/open-a-service/)
- **Inspect:** [Inspect](https://protopeek.shreyam1008.com.np/docs/#protocols) · [gRPC](https://protopeek.shreyam1008.com.np/grpc-workbench/) · [HTTP](https://protopeek.shreyam1008.com.np/http-workbench/) · [Event streams](https://protopeek.shreyam1008.com.np/event-streams/) · [Cap’n Proto](https://protopeek.shreyam1008.com.np/capnp-workbench/) · [Inspect for Desktop](https://protopeek.shreyam1008.com.np/inspect-desktop/) · [Security](https://protopeek.shreyam1008.com.np/security/)
- **Network:** [Network](https://protopeek.shreyam1008.com.np/network-workbench/#choose-the-evidence-you-need) · [Diagnostics](https://protopeek.shreyam1008.com.np/network-diagnostics/) · [Port scanner](https://protopeek.shreyam1008.com.np/network-workbench/#current-source-host-port-scanner) · [Next hop](https://protopeek.shreyam1008.com.np/route-evidence/#read-a-kernel-route) · [Packets](https://protopeek.shreyam1008.com.np/pcap-reader/) · [Network path](https://protopeek.shreyam1008.com.np/route-evidence/#read-a-trace-to-the-same-address) · [Nearby devices](https://protopeek.shreyam1008.com.np/network-workbench/#start-with-nearby-devices) · [Network evidence map](https://protopeek.shreyam1008.com.np/network-snapshots/#annotate-the-evidence-map) · [Network history](https://protopeek.shreyam1008.com.np/network-snapshots/#interpret-the-comparison) · [This Device](https://protopeek.shreyam1008.com.np/this-pc/)
- **Extensions:** [Nmap](https://protopeek.shreyam1008.com.np/route-and-nmap-evidence/#optional-installed-nmap) · [NetBird](https://protopeek.shreyam1008.com.np/netbird-connection/) · [Tailscale](https://protopeek.shreyam1008.com.np/tailscale-headscale/) · [Extensions](https://protopeek.shreyam1008.com.np/extensions/) · [Share a local service](https://protopeek.shreyam1008.com.np/share-local-service/) · [Cloudflare Tunnel](https://protopeek.shreyam1008.com.np/cloudflare-tunnels/)
- **Files:** [Downloads](https://protopeek.shreyam1008.com.np/downloader/) · [Local transfer](https://protopeek.shreyam1008.com.np/local-transfer/)
- **Settings:** [Settings](https://protopeek.shreyam1008.com.np/settings/) · [AI agents](https://protopeek.shreyam1008.com.np/ai-agents/) · [Updates](https://protopeek.shreyam1008.com.np/settings/#updates) · [Roadmap](https://protopeek.shreyam1008.com.np/feature-roadmap/)

## Get started

Install ProtoPeek and choose the shortest path into the local workbench.

- [Install ProtoPeek](https://protopeek.shreyam1008.com.np/install/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/install.md) (Stable · v0.10.0) — Install, upgrade, roll back, or remove ProtoPeek on macOS, Linux, and Windows with verified releases, Homebrew, Scoop, direct scripts, or Docker.
- [Open a service from Home](https://protopeek.shreyam1008.com.np/open-a-service/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/open-a-service.md) (Stable · v0.10.0) — Open ProtoPeek locally, choose the right service address for HTTP or gRPC, and check the transport, port and path before sending a request.
- [Workspace navigation and design](https://protopeek.shreyam1008.com.np/workspace-ui/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/workspace-ui.md) (Stable · v0.10.0) — Find ProtoPeek tools in six destinations, return to recent tools, collapse the sidebar, and understand browser-local request recovery and its limits.

## Inspect services

Start with the service contract, import a request, or follow a live message from connection to response.

- [HTTP workbench](https://protopeek.shreyam1008.com.np/http-workbench/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/http-workbench.md) (Stable · v0.10.0) — Send bounded HTTP and REST requests locally with methods, headers, auth, bodies, TLS verification, redirect control, timing, response evidence, and cURL export.
- [gRPC workbench](https://protopeek.shreyam1008.com.np/grpc-workbench/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/grpc-workbench.md) (Stable · v0.10.0) — Use ProtoPeek’s local gRPC workbench for reflection, proto files, streaming RPCs, metadata, trailers, Health checks, repeat runs, and saved requests.
- [WebSocket and SSE workbench](https://protopeek.shreyam1008.com.np/event-streams/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/event-streams.md) (Stable · v0.10.0) — Connect to WebSocket or SSE services locally, inspect bounded message timelines, send text or binary WebSocket data, and stop each session explicitly.
- [Cap’n Proto workbench](https://protopeek.shreyam1008.com.np/capnp-workbench/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/capnp-workbench.md) (Stable · v0.10.0) — Load Cap’n Proto schemas and call concrete bootstrap methods with exact 64-bit values, verified TLS, deadlines, cancellation and JSON export.
- [Inspect for Desktop](https://protopeek.shreyam1008.com.np/inspect-desktop/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/inspect-desktop.md) (Current source) — Watch a desktop app’s TCP and UDP connections on Linux or Windows, or review HTTP requests from one browser tab with DevTools, CLI and MCP.
- [Website security evidence](https://protopeek.shreyam1008.com.np/security/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/security.md) (Stable · v0.10.0) — Inspect historical certificate names and one consented public website response with bounded DNS, TLS, HTTP, header, redirect, and timing evidence.
- [Import a cURL request](https://protopeek.shreyam1008.com.np/curl-import/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/curl-import.md) (Stable · v0.10.0) — Preview a browser’s Copy as cURL command in a local HTTP editor. Check cookies, quoting, body, timeout and compression before sending the request.
- [Import OpenAPI or Swagger JSON](https://protopeek.shreyam1008.com.np/openapi-import/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/openapi-import.md) (Stable · v0.10.0) — Try a working OpenAPI JSON example, load a Swagger or Scalar definition, and review path parameters, server URLs and example values before sending.
- [Monitor requests in Session activity](https://protopeek.shreyam1008.com.np/session-activity/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/session-activity.md) (Stable · v0.10.0) — Monitor HTTP, gRPC, WebSocket, SSE and Cap’n Proto requests in one tab, filter errors and reopen an endpoint without replaying the request.
- [Use gRPC without reflection](https://protopeek.shreyam1008.com.np/grpc-reflection/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/grpc-reflection.md) (Stable · v0.10.0) — Load a gRPC service contract from a browser folder, host proto paths or a compiled protoset. Resolve imports and distinguish schema errors from TLS failures.
- [WebSocket vs SSE](https://protopeek.shreyam1008.com.np/websocket-vs-sse/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/websocket-vs-sse.md) (Stable · v0.10.0) — Choose a WebSocket or Server-Sent Events client. Compare an echo message with an SSE progress event, check replay IDs and troubleshoot a quiet stream.
- [Review your own website offline](https://protopeek.shreyam1008.com.np/offline-security-review/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/offline-security-review.md) (Stable · v0.10.0) — Read a copy of your own HTTP response headers or package.json in the browser. Compare enforced and report-only policies and interpret declared dependencies.
- [Learn gRPC](https://protopeek.shreyam1008.com.np/learn-grpc/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/learn-grpc.md) (Stable · v0.10.0) — Learn the gRPC concepts ProtoPeek keeps visible: proto contracts, reflection, HTTP/2, RPC stream shapes, metadata, trailers, status, timing, and Health.

## Diagnose a connection

Check name resolution, the selected address, certificate trust and protocol negotiation from the machine running ProtoPeek.

- [Network diagnostics](https://protopeek.shreyam1008.com.np/network-diagnostics/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/network-diagnostics.md) (Stable · v0.10.0) — Run bounded DNS, TLS, TCP/UDP, proxy and HTTP/2 or HTTP/3 checks, plus offline subnet planning, with explicit evidence and private-input boundaries.
- [Check IPv4 and IPv6 connectivity](https://protopeek.shreyam1008.com.np/connection-check/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/connection-check.md) (Stable · v0.10.0) — Compare TCP reachability by address, reproduce a localhost IPv6 refusal, and interpret timeouts, median and p95 timings from a finite connection sample.
- [Look up DNS records and compare resolvers](https://protopeek.shreyam1008.com.np/dns-lookup/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/dns-lookup.md) (Stable · v0.10.0) — Compare your system DNS answers with a chosen resolver. Read A and AAAA differences, alias limits, TTLs and response codes for a service you operate.
- [Check a TLS certificate chain](https://protopeek.shreyam1008.com.np/tls-certificate-check/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/tls-certificate-check.md) (Stable · v0.10.0) — Check certificate names, issuer, expiry and SHA-256 fingerprint. Compare received and verified chains, test SNI by IP and use a private CA for one run.
- [Check HTTP/3 over QUIC](https://protopeek.shreyam1008.com.np/http3-check/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/http3-check.md) (Stable · v0.10.0) — Test HTTP/3 without TCP fallback. Read the QUIC handshake, TLS version, h3 negotiation and HEAD status separately, including redirects and 405 responses.
- [Compare TCP and UDP replies](https://protopeek.shreyam1008.com.np/tcp-udp-exchange/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/tcp-udp-exchange.md) (Stable · v0.10.0) — Check a local echo service with a three-byte payload. Compare TCP streams and UDP datagrams, then interpret partial reads, missing replies and byte limits.
- [Test HTTP CONNECT and SOCKS5 proxies](https://protopeek.shreyam1008.com.np/proxy-check/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/proxy-check.md) (Stable · v0.10.0) — Check your development proxy and distinguish a local DNS failure, a refused proxy connection, a handshake error and an accepted tunnel to your service.
- [Calculate an IPv4 or IPv6 subnet](https://protopeek.shreyam1008.com.np/subnet-calculator/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/subnet-calculator.md) (Stable · v0.10.0) — Work through a /26 example in ProtoPeek’s offline subnet planner. Calculate the address range, usable hosts, /31 exceptions and exact IPv6 counts.

## Inspect devices and traffic

Find a local listener, read a saved packet file, follow a route or compare observations on your own network.

- [Network workbench](https://protopeek.shreyam1008.com.np/network-workbench/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/network-workbench.md) (Stable · v0.10.0) — Inspect TCP ports, PCAP/PCAPNG files, nearby devices and measured paths. Use optional dumpcap/Nmap with explicit scope and source-labelled evidence.
- [Next hop vs network path](https://protopeek.shreyam1008.com.np/route-evidence/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/route-evidence.md) (Stable · v0.10.0) — Check the source IP, interface and next hop selected by your kernel. Compare that decision with a bounded trace, silent hops and round-trip times.
- [Read a PCAP or PCAPNG file](https://protopeek.shreyam1008.com.np/pcap-reader/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/pcap-reader.md) (Stable · v0.10.0) — Open a packet capture locally without Wireshark. Filter retained rows, compare endpoint pairs, interpret TCP gaps and export metadata without payload.
- [Compare network snapshots](https://protopeek.shreyam1008.com.np/network-snapshots/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/network-snapshots.md) (Stable · v0.10.0) — Compare two saved network observations, read added, missing or ambiguous records, and restore the editable map while preserving snapshot history.
- [Network evidence boundaries](https://protopeek.shreyam1008.com.np/route-and-nmap-evidence/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/route-and-nmap-evidence.md) (Stable · v0.10.0) — Read safety, trust and platform boundaries for kernel routes, active paths, TCP ports, local discovery, optional Nmap scans and imported network evidence.
- [This Device evidence](https://protopeek.shreyam1008.com.np/this-pc/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/this-pc.md) (Stable · v0.10.0) — Inspect bounded Linux and Windows sockets, process owners and interface traffic, plus explicit public-IP/BGP and Cloudflare quality checks in ProtoPeek.
- [Find the process using a local port](https://protopeek.shreyam1008.com.np/local-listeners/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/local-listeners.md) (Stable · v0.10.0) — Diagnose an address already in use on Linux or Windows. Match local ports to PIDs, distinguish TCP listeners from UDP bindings and read wildcard addresses.

## Connect and share services

Review optional tools, check a private connection or choose who can reach a temporary demo.

- [Extensions and setup](https://protopeek.shreyam1008.com.np/extensions/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/extensions.md) (Stable · v0.10.0) — Find a built-in tool, install a verified CLI or media engine, or follow system setup instructions. Check what is installed and remove managed copies.
- [Add a Headscale account in Tailscale](https://protopeek.shreyam1008.com.np/tailscale-headscale/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/tailscale-headscale.md) (Stable · v0.10.0) — Review a Headscale HTTPS control-server URL, complete sign-in with the installed Tailscale client and switch back to your previous saved account.
- [Check a NetBird peer connection](https://protopeek.shreyam1008.com.np/netbird-connection/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/netbird-connection.md) (Stable · v0.10.0) — Compare a NetBird peer’s connection type, ICE candidates and relay with Management and Signal status. Find out why reconnect may be unavailable.
- [From a private peer to a service](https://protopeek.shreyam1008.com.np/private-networks/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/private-networks.md) (Stable · v0.10.0) — Find a Tailscale, Headscale or NetBird peer, compare direct and relay evidence, and open its address in Diagnostics, HTTP, gRPC or a route draft.
- [Manage Cloudflare Tunnel locally](https://protopeek.shreyam1008.com.np/cloudflare-tunnels/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/cloudflare-tunnels.md) (Stable · v0.10.0) — Inspect cloudflared on the real host, compare versions, use guarded canonical-service controls, and trace config authority.
- [Share a local service temporarily](https://protopeek.shreyam1008.com.np/share-local-service/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/share-local-service.md) (Stable · v0.10.0) — Choose a private tailnet demo or a public endpoint, review a loopback origin, check HTTPS and stop a temporary sharing session on Windows or Linux.

## Download and send files

Choose a download engine, save media or webpages, and verify files sent between devices.

- [Downloader](https://protopeek.shreyam1008.com.np/downloader/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/downloader.md) (Stable · v0.10.0) — Paste a link to download a file, choose media from a page or capture links from Chrome or Edge. Track progress and verify SHA-256 in one local queue.
- [Choose aria2 or built-in downloads](https://protopeek.shreyam1008.com.np/aria2-downloads/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/aria2-downloads.md) (Stable · v0.10.0) — Choose a local HTTP download engine, configure aria2c without losing an existing queue and understand strong ETags, byte ranges and preserved partial files.
- [Send a completed download to another device](https://protopeek.shreyam1008.com.np/download-and-share/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/download-and-share.md) (Stable · v0.10.0) — Retry an HTTP download, check the saved path and SHA-256, then send the file directly to another device on your LAN or VPN with the recipient’s approval.
- [Media and webpages](https://protopeek.shreyam1008.com.np/media-downloads/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/media-downloads.md) (Stable · v0.10.0) — Save direct media and original HTML with native Go, or choose verified optional site engines. Review formats, bounded queues and local storage behavior.
- [Local transfer](https://protopeek.shreyam1008.com.np/local-transfer/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/local-transfer.md) (Stable · v0.10.0) — Send files directly between ProtoPeek devices with LAN discovery, TLS encryption, receiver approval and SHA-256 receipts.
- [Verify SHA-256 when sharing files](https://protopeek.shreyam1008.com.np/file-checksums/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/file-checksums.md) (Stable · v0.10.0) — Check an archive against its published SHA-256, send it over a LAN or existing VPN, then compare the receiver’s digest with the original checksum.

## Settings and AI agents

Pair a local agent, manage browser and host settings, or check for updates.

- [Local AI agents](https://protopeek.shreyam1008.com.np/ai-agents/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/ai-agents.md) (Stable · v0.10.0) — Connect a local AI agent to ProtoPeek through MCP or a JSON CLI, share the running workbench, and inspect real results with bounded activity and cancellation.
- [Settings](https://protopeek.shreyam1008.com.np/settings/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/settings.md) (Stable · v0.10.0) — Check your ProtoPeek version and updates, configure local preferences, review the GoBarryGo bridge and manage Downloader host settings.

## Roadmap and design

Compare published features with current source, planned work and design decisions.

- [Feature roadmap](https://protopeek.shreyam1008.com.np/feature-roadmap/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/feature-roadmap.md) (Stable + proposals) — See what shipped in ProtoPeek v0.10.0, compare earlier releases and review proposed work on recovery, compatibility and upgrade checks.
- [Transport boundaries](https://protopeek.shreyam1008.com.np/transport-boundaries/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/transport-boundaries.md) (Architecture guide) — Understand ProtoPeek’s shared local shell, protocol-owned evidence, workspace transfer limits, target safety policy, and gates for additional adapters.
- [Competitive workflow decisions](https://protopeek.shreyam1008.com.np/competitive-landscape/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/competitive-landscape.md) (Research record) — Review the source-backed workflows ProtoPeek learns from and the lightweight, local-first, protocol-native boundaries it deliberately preserves.
- [VS Code and Open VSX spec](https://protopeek.shreyam1008.com.np/vscode-extension-spec/) · [Markdown](https://protopeek.shreyam1008.com.np/markdown/vscode-extension-spec.md) (Planned · not shipped) — Read the compact extension plan for launching ProtoPeek from proto files without duplicating its gRPC runtime, request editor, or local safety policy.
