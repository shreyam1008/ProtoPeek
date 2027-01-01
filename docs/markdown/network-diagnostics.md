# Network diagnostics

> Run bounded DNS, TLS, TCP/UDP, proxy and HTTP/2 or HTTP/3 checks, plus offline subnet planning, with explicit evidence and private-input boundaries.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/network-diagnostics/)

**Stable · v0.13.0.** Choose from 13 checks. A next-hop or path draft carries the target forward and waits for you to run the next check.

Use **Network → Diagnostics** at `/network/diagnostics`. Choose a question,
enter one target and run it explicitly. The page makes no network requests on opening or
changing modes. Results and private inputs live in this tab's memory.

For a slow service, [check the name](https://protopeek.shreyam1008.com.np/dns-lookup/), compare [IPv4 and IPv6](https://protopeek.shreyam1008.com.np/connection-check/)
and examine [certificate trust](https://protopeek.shreyam1008.com.np/tls-certificate-check/). If the connection
works and the request still fails, compare [HTTP versions](https://protopeek.shreyam1008.com.np/http3-check/) or
the [proxy handshake](https://protopeek.shreyam1008.com.np/proxy-check/). For a custom test service, check the
expected [TCP or UDP](https://protopeek.shreyam1008.com.np/tcp-udp-exchange/) transport first.

These 13 modes answer connection questions; they are separate from the HTTP/gRPC/WebSocket/SSE/
Cap’n Proto workbenches, TCP port scanning and capture-file reading. HTTP/2 and HTTP/3 diagnostics
perform the limited exchanges described below, not arbitrary application requests or packet decryption.

The local CLI enables this capability only in safe local mode. Each request requires CSRF
validation and a direct loopback peer; forwarded and remote requests are refused. Embedded
handlers omit probes by default and must explicitly select `standalone.WithNetworkDiagnostics()`.
The unsafe remote CLI mode does not enable them.

| Diagnostic | Evidence |
| --- | --- |
| Connection check | One resolution, pinned addresses, TCP setup and optional verified TLS |
| DNS records | A, AAAA, CNAME, MX, TXT, NS, SOA, SRV or PTR; TTL/rcode only from an explicit resolver |
| Compare resolvers | System and explicit DNS answer sets, with incomplete observations marked inconclusive |
| TLS certificates | Server identity, negotiated TLS/ALPN, received certificates and verified chain separately |
| IPv4 / IPv6 reachability | A TCP result for every admitted resolved address; partial family failures remain visible |
| Connection samples | A finite sample with successful-connection min/median/p95, refusal and timeout counts |
| TCP exchange | Up to 4 KiB sent and a bounded text/hex reply |
| UDP exchange | One optional datagram and one reply; silence never proves a closed port |
| HTTP proxy | A CONNECT handshake to a locally resolved, pinned numeric destination |
| SOCKS5 proxy | Native greeting/auth/connect evidence, with no application payload sent through the tunnel |
| Cleartext HTTP/2 | h2c prior-knowledge SETTINGS and matching PING; no request stream |
| HTTP/3 over QUIC | One verified QUIC connection and HEAD `/`; no redirect, TCP fallback or 0-RTT |
| Subnet planner | Exact IPv4/IPv6 range/count arithmetic without enumerating or contacting addresses |

Search commands with Ctrl/Cmd+K or link to a mode using, for example,
`#/network/diagnostics?mode=dns-compare&target=example.com`. Opening a link only prepares a draft.

<a id="follow-one-service-current-source"></a>
## Follow one service

Enter an internal service such as `orders.internal:8443` or an external service URL you own.
**Connection check** uses port 443 for a bare host. An explicit `http://` or `https://` sets
the transport; for a bare authority, review **Verify TLS after connecting** before running.

- **Open draft → Diagnostics** on a [local TCP listener](https://protopeek.shreyam1008.com.np/local-listeners/)
  and **Diagnostics draft** on a [private peer](https://protopeek.shreyam1008.com.np/private-networks/) carry an address, port and
  editable TLS choice. The handoff stays in memory and runs no check. A listener's TLS choice is
  inferred from the port; a peer's comes from your transport selection.
- **Prepare next hop** and **Prepare path** copy only the host or IP. You can do this before
  running a diagnostic. A URL's path, query, fragment and port are left out. URLs with credentials
  are rejected. Use brackets for IPv6 with a port, for example `[2001:db8::10]:8443`.
- After **Run diagnostic**, choose the specific pinned address you want to follow. The pinned
  set contains resolution candidates. Read the connection rows to see which ones were tried:
  Connection check stops after the first successful TCP connection, while **IPv4 / IPv6
  reachability** compares the admitted addresses within the time limit. Editing **Target** makes
  the header actions available for the new draft. The address rows still refer to the previous run.
- For a service request, **Prepare HTTP request** or **Prepare gRPC target** uses the submitted
  service authority and transport intent, even if you have since edited the Target field. These
  drafts do not copy trust inputs, proxy credentials or payloads. Review the protocol before sending.

The [network views](https://protopeek.shreyam1008.com.np/network-workbench/#follow-one-destination) open for review.
Cancel releases the form immediately. A late response cannot replace a retry or turn a cancelled
run into a success. A partial result can still contain useful checks; missing DNS records or
unfinished samples do not establish that the service is down.

## Bounds and interpretation

An operation lasts at most 15 seconds; each probe uses 0.1–3 seconds. Connection sampling
accepts 1–20 attempts with a 0–1 second interval. Two diagnostics can run at once. Resolution
admits at most four addresses per family; larger answers require an explicit IP rather than
silently dropping destinations. Unspecified, multicast, reserved and known local directed
broadcast addresses are rejected. Explicit IPv6 zone identifiers are retained.

Default DNS uses ProtoPeek's OS/Go resolver path. It does not promise the browser's resolver,
NSS behavior, cache state or split-DNS selection. The system API does not expose raw TTLs,
response codes or SOA. An explicit DNS server must be a unicast IP, with optional port;
replies must match the ID and question. Truncated UDP replies use bounded TCP fallback.

TCP connectivity is not HTTP or RPC health. Proxy acceptance is the proxy's claim that a
tunnel was established, not an application response. Proxy DNS is not tested: ProtoPeek
resolves the destination locally. HTTP/3 shows the actual status independently from transport
success. It sends HEAD `/` even when the input URL contains a path.

IPv4 `/31` uses point-to-point semantics and `/32` contains one address. IPv6 counts all
addresses without claiming they are allocated hosts. Only an RFC1918 IPv4 `/24` or smaller
can prepare a nearby-device scan. That handoff opens the existing plan; **Scan network** is
still a separate explicit action.

## Private inputs and exported evidence

Private CA PEM augments trust only for that run. It is never installed, persisted or exported.
Certificate verification remains enabled. Received chains and verified chains are separate,
so a missing intermediate or unknown root remains visible.

Proxy usernames/passwords remain in memory. These proxy handshakes use plaintext to the
proxy; the page warns before use. Server responses cannot reflect arbitrary proxy text or
headers into errors or reports. API request/response bodies are excluded from verbose CLI dumps.

Raw sent payloads are excluded from results. Replies remain visible only on this screen and
are omitted from **Export evidence**, since a service can echo a private request. Exported
diagnostic metadata can still identify private hosts and certificates; review it before sharing.
Session activity stores only a closed outcome, elapsed time and counts, not diagnostic payloads,
credentials, CA input or free-form errors. The new raw diagnostics are not agent/MCP tools.

## Verification

The package uses real loopback TCP, UDP, DNS, proxy, TLS, HTTP/2 and HTTP/3 fixtures, including
untrusted/private CA, refusal, cancellation and bounded input tests. Browser acceptance uses
the native Windows server and local protocol peers. Native Linux/macOS and release packaging
remain distinct CI gates; a successful web build alone is not native runtime evidence.

## Task guides

- [Check IPv4 and IPv6 connectivity](https://protopeek.shreyam1008.com.np/connection-check/) — Stable · v0.13.0
- [Look up DNS records and compare resolvers](https://protopeek.shreyam1008.com.np/dns-lookup/) — Stable · v0.13.0
- [Check a TLS certificate chain](https://protopeek.shreyam1008.com.np/tls-certificate-check/) — Stable · v0.13.0
- [Check HTTP/3 over QUIC](https://protopeek.shreyam1008.com.np/http3-check/) — Stable · v0.13.0
- [Compare TCP and UDP replies](https://protopeek.shreyam1008.com.np/tcp-udp-exchange/) — Stable · v0.13.0
- [Test HTTP CONNECT and SOCKS5 proxies](https://protopeek.shreyam1008.com.np/proxy-check/) — Stable · v0.13.0
- [Calculate an IPv4 or IPv6 subnet](https://protopeek.shreyam1008.com.np/subnet-calculator/) — Stable · v0.13.0
- [OpenSSL and TLS certificate checks](https://protopeek.shreyam1008.com.np/openssl/) — Stable · v0.13.0
- [doggo and DNS record types](https://protopeek.shreyam1008.com.np/doggo/) — Stable · v0.13.0
- [dnslookup and encrypted DNS transports](https://protopeek.shreyam1008.com.np/dnslookup/) — Stable · v0.13.0
