# This Device evidence

> Inspect bounded Linux and Windows sockets, process owners and interface traffic, plus explicit public-IP/BGP and Cloudflare quality checks in ProtoPeek.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/this-pc/)

**Stable · v0.10.0.** Inspect local socket owners on Linux and Windows where permitted. Open an eligible TCP listener in Diagnostics without retyping the port.

Status: **available under Network in v0.6.1**.

The v0.7 foundation added native Windows activity/counters and typed listener drafts;
these capabilities are included in published v0.7.0, with platform acceptance stated below. The versioned handoff, freshness, and no-automatic-I/O
rules are defined in the
[Connected Workbench integration plan](https://github.com/shreyam1008/ProtoPeek/blob/master/guides/connected-workbench-integration-plan.md).

**Published v0.7.0:** macOS adds native aggregate interface counters and the bounded
one-shot traffic sample. Socket activity and process ownership remain unavailable there. Native
macOS CI includes loopback traffic-counter checks; exact-commit CI and real-host acceptance remain
separate from portable fixtures and cross-compilation. This does not change old v0.6.1 binaries.

**This Device** is ProtoPeek's device-centred Network workspace. Its canonical `/this-pc` route and
`/api/this-pc/*` endpoints retain their technical names for compatibility. The broader **Network**
workspace starts with a target and asks how this ProtoPeek process can reach it. This Device starts
with the machine running ProtoPeek and answers four narrower questions:

1. What local system and interface evidence can this process observe without sending a packet?
2. Which local listeners and current connections can the operating system expose to it?
3. Which public IPv4 or IPv6 address and BGP-origin network do named providers observe?
4. What bounded browser-to-Cloudflare connection quality is measured during one explicit run?

The page is an evidence workspace, not a health score. Mounting it reads only local identity,
capability, and interface data. It does not inspect processes, contact an external provider, start a
benchmark, poll in the background, elevate privileges, or persist the returned evidence.

## Read the evidence spine

The page keeps four perspectives visibly separate:

| Stage | Evidence | What it does not prove |
|---|---|---|
| Device | Hostname, operating system, architecture, and logical CPUs visible to this ProtoPeek process | Physical-machine identity, ownership, serial number, username, or host evidence outside a container |
| Interfaces | Local addresses, prefix, flags, MTU, and available operating-system counters | A unique physical link, Wi-Fi identity, Internet reachability, or exact traffic after VPN/bridge/container double counting |
| Exposure | Local socket tables and best-effort process attribution within platform permissions | Firewall permission, router/NAT state, public reachability, application safety, or who initiated an established connection |
| Internet | Public address, provider-reported BGP origin, and bounded Cloudflare measurements | A verified retail ISP, geography, line-rate maximum, packet loss, or performance to every destination |

Local snapshot, activity, traffic-sample, and public-identity results are timestamped and labelled
`process-network-namespace`. The benchmark remains a separately labelled browser-path result. A
containerized run describes the container's network namespace where the operating system presents
one; it does not silently claim to describe the physical host.

## Local overview

`GET /api/this-pc/capabilities` reports platform support and fixed limits. It performs no process
enumeration and no external request.

`GET /api/this-pc/snapshot` returns the bounded local snapshot used on first render:

- hostname, operating system, architecture, and logical CPU count;
- interface index, name, MTU, flags, and normalized IPv4/IPv6 addresses;
- address scope such as loopback, link-local, private, public, or unspecified;
- interface counters only where the platform backend has a reviewed implementation.

MAC addresses, usernames, home paths, serial numbers, Wi-Fi SSIDs, DNS search domains, command
lines, executable paths, working directories, and environments are not part of the v1 schema.
Unsigned 64-bit counters are encoded as decimal strings so JavaScript cannot silently round them.

## Local listeners and current connections

Choose **Listeners → Inspect local listeners** or **Activity → Inspect current
connections** to request one snapshot. `POST /api/this-pc/activity` reads the local socket table
without sending packets to the displayed services. The result separates listeners from current
connections and labels each bind as:

- `loopback-only`;
- `interface-bound`;
- `all-interfaces`; or
- `unknown`.

`0.0.0.0` and `::` mean that a socket accepts connections on applicable local interfaces. They do
not mean that a firewall, router, carrier-grade NAT, or public route allows an Internet connection.
ProtoPeek therefore says **local listener**, never **Internet-open port**.
A local listener is not proof that the port is reachable from the Internet.

The Linux v1 backend reads the running process namespace's TCP/UDP socket tables and performs
best-effort same-effective-user attribution through socket inode references. It reads only PID and
the bounded process `comm` name. Access restrictions remain visible as partial evidence rather than
becoming an empty success.

The native Windows v1 backend reads the IP Helper owner-PID tables for TCP4, TCP6, UDP4, and UDP6.
It uses limited process-query rights to resolve at most a bounded executable basename; executable
paths are not returned. A protected process can remain access-restricted and a process that exits
during observation can remain unattributed. Windows UDP rows report bound local endpoints only: a
socket can be send-only, so a row is not proof that an application receives datagrams.

One activity operation retains at most 4,096 sockets and resolves at most 512 owner PIDs; Linux inode
attribution also examines at most 16,384 file descriptors. The reported 2,000 ms limit is a
cooperative processing budget on Windows, not a hard interruption boundary around synchronous IP
Helper or process-query calls; cancellation and expiry are checked between native calls and partial
evidence remains labelled. Neither backend requests elevation. macOS reports activity as
unsupported, and ProtoPeek never falls back to `lsof`, `netstat`, PowerShell, WMI, or another
executable.

In v0.6.1, an eligible TCP listener whose evidence is no more than five
minutes old and whose selected host is unscoped can create typed HTTP, gRPC, next-hop, and Publish
drafts. A wildcard bind derives a same-family loopback host as an explicitly inferred draft. UDP
rows never become service drafts. A scoped IPv6 listener remains visible evidence and may produce
gRPC or next-hop drafts, but the current contract rejects browser HTTP URL and Publish-origin forms.
Link-local IPv6 evidence with no observed interface zone produces no draft because ProtoPeek will
not guess the missing scope.
Creating, navigating to, or consuming any draft performs no DNS resolution, probe, connection,
request, service control, config write, or publishing action; the destination action remains
explicit.

<a id="follow-a-local-listener-current-source"></a>
### Follow a local listener

Filter by port or process. In the TCP listener row, expand **Open draft**. Choose **HTTP** or
**gRPC** to keep the port, or **Route** for the address alone. A wildcard such as `0.0.0.0:8080`
produces `127.0.0.1` for Route; `[::]:8443` produces `::1`. Those are inferred loopback targets,
not evidence of reachability from a different machine. A scoped IPv6 listener offers **Open
gRPC / Route draft** when its zone is known.

**Diagnostics** opens a [connection check](https://protopeek.shreyam1008.com.np/connection-check/) for the
unscoped TCP address and port. This one-time handoff stays in memory. Port 443, 8443 or 9443
suggests TLS; change that setting if your listener uses another transport. Choose **Run diagnostic**
to test the connection from the machine running ProtoPeek.

Next hop focuses the destination and identifies the source of the draft. Choose **Look up route**
to read the kernel selection or **Prepare path** to review a [path draft](https://protopeek.shreyam1008.com.np/network-workbench/#network-path).
If the snapshot is stale, choose **Inspect again**. No observed listeners means none were returned
in this snapshot; check filters, platform support and any partial-observation notes first.

## One-shot interface load

`POST /api/this-pc/traffic/sample` accepts exactly a 500, 1,000, or 2,000 ms wait between two local
interface-counter reads. Linux uses `/proc/net/dev`; Windows reads each enumerated interface through
native `GetIfEntry2`. Stable v0.6.1 reports macOS sampling as unsupported; v0.7.0 reads native
`NET_RT_IFLIST2` counters for each selected interface through bounded sysctl queries, without shell
commands or process attribution. The result timestamps the midpoint of each counter read and
reports the measured interval between those representative observations,
which can differ from the selected wait. Displayed rates use that measured interval. No monitor is
left running.

Complete reads preserve interface-appeared, interface-disappeared, and counter-reset states. If a
platform read returns usable counters plus an error, ProtoPeek compares only interface names present
in both reads, omits lifecycle-only rows that partial evidence cannot classify safely, and returns
bounded notes. If either read has no usable counters, or two partial reads have no interface in
common, the operation fails rather than inventing deltas. Counter rollback and unavailable values
never become negative or fabricated rates.

The displayed receive/transmit rate is aggregate interface activity during that interval. It is not
per-process bandwidth, and adding traffic from physical, VPN, bridge, container, and loopback
interfaces can count one packet more than once. Accurate per-process bytes remain a later
privileged-helper problem: eBPF on Linux, ETW on Windows, and an entitled Network Extension on
macOS.

## Public identity

Public IP cannot be derived reliably behind NAT without an external observer. The user must choose
**Check public identity** and acknowledge the provider disclosure before
`POST /api/this-pc/public` runs.

The v1 adapter contacts only fixed provider endpoints:

- `api.ipify.org` for an IPv4 observation;
- `api6.ipify.org` for an IPv6 observation; and
- Team Cymru's fixed IP-to-ASN DNS service for best-effort BGP-origin enrichment after an address
  has been observed.

IPv4 and IPv6 are independent. An unavailable IPv6 request means only that the public IPv6 path to
that provider was unavailable for this observation; it does not prove that IPv6 is disabled. The
IP response is size-bounded, parsed as one address of the requested family, and never follows a
redirect, uses a proxy, sends cookies or credentials, or accepts a caller-supplied provider URL.

Team Cymru data is labelled **provider-reported BGP origin network**, not **verified ISP** and not
GeoIP. A prefix may be multi-origin or belong to a transit, hosting, enterprise, VPN, or carrier
network rather than the retail provider on a bill. The configured DNS resolver can observe that
lookup. Origin lookup failure preserves the public-IP result and adds a warning.

ProtoPeek does not persist the full hostname/interface snapshot, public addresses, process/PID
evidence, socket table, remote endpoints, origin result, or benchmark result in browser storage.
When the user explicitly opens a listener draft, its selected address/port and bounded provenance
may be mirrored as the one pending handoff in same-tab `sessionStorage`. It is removed when consumed,
cancelled, replaced, or expired (five minutes by default, never more than fifteen); process owners,
remote endpoints, headers, credentials, and request bodies are never included.

## Bounded Cloudflare connection-quality run

The benchmark is a browser-only, route-lazy use of the official MIT-licensed
`@cloudflare/speedtest` engine. Constructing the page does not load or start it. The user sees the
provider, exact selected measurement plan, maximum synthetic payload, upload choice, and privacy
copy before starting.

This is the one part of the page observed from the browser rather than the Go process. A container,
browser proxy, VPN, or deliberately remote browser can make the browser's network path differ from
the ProtoPeek process's interfaces and public address. The UI labels that perspective instead of
silently combining the two.

Both plans are deliberately smaller than the package default. Quick is selected first; Standard is
an explicit higher-data choice for faster connections.

| Profile | Unloaded latency | Download plan | Optional upload plan | Maximum payload | UI wall |
|---|---:|---|---|---:|---:|
| Quick | 5 requests | 100 KB × 2, 1 MB × 2, 5 MB × 1 | 100 KB × 1, 1 MB × 1 | 7.2 MB download-only; 8.3 MB with upload | 20 s |
| Standard | 10 requests | 1 MB × 2, 10 MB × 2, 25 MB × 1 | 1 MB × 2, 5 MB × 2 | 47 MB download-only; 59 MB with upload | 45 s |

One run is allowed at a time, every plan stays below a hard 64 MB configured-body cap, and neither
plan contains a packet-loss measurement. The displayed body budget excludes HTTP/TLS overhead and
zero-byte unloaded/loaded-latency probes. Upload remains separately disabled by default. When even
the largest selected download is too brief for a stable sample, ProtoPeek reports low confidence
instead of inflating the estimate.

The library exposes pause rather than a hard abort. ProtoPeek's stop action therefore prevents
later measurements after the current bounded item; it does not claim that an already in-flight
request vanished. Closing the result does not create a hidden scheduled test.

Cloudflare receives the public address and synthetic traffic and can retain ordinary service logs
under its own policy. The upstream engine normally uses a dedicated final-results endpoint and its
official documentation says completed results are collected for aggregate connection-quality
insights. ProtoPeek explicitly sets both engine logging endpoints to `null`, so it does not request
that separate per-measurement or final-results submission. ProtoPeek does not add the collected
hostname, interface addresses, listener/process evidence, files, or request history to the
measurement payload. The browser can still send ordinary HTTP metadata such as `Origin` or
`Referer` under its own policy; that metadata can identify the local ProtoPeek web origin.

Results are labelled **single-flow HTTPS connection quality to Cloudflare edge**. Throughput is not
the ISP plan maximum. Jitter is the engine's observed variation between latency samples. Packet
loss, a universal quality score, and destination-independent performance are not reported.

<a id="platform-capability-matrix-current-source-22-october-2026"></a>
## Platform capability matrix

| Capability | Linux v1 | macOS v1 | Windows v1 |
|---|---|---|---|
| Identity and interface addresses | Available | Available | Available |
| Public IPv4/IPv6 and BGP-origin lookup | Explicit external action | Explicit external action | Explicit external action |
| Bounded Cloudflare quality run | Explicit browser action | Explicit browser action | Explicit browser action |
| Interface counters and one-shot load | `/proc/net/dev` | Native `NET_RT_IFLIST2`; native acceptance gate | Native `GetIfEntry2` |
| Local listeners and connections | `/proc/net/{tcp,tcp6,udp,udp6}` | Unavailable | Native IP Helper TCP4/TCP6/UDP4/UDP6 owner-PID tables |
| PID/process attribution | Best effort, same effective user | Unavailable | Best-effort basename with limited query rights |
| Elevation or shell fallback | Never | Never | Never |

The Windows backend has real-host and synthetic acceptance recorded in the v0.6.1 overhaul guide.
macOS counters still require the same capability, permission, truncation and real-host
acceptance; socket activity and process ownership remain outside the implemented macOS contract.
This matrix is separate from Network Path: stable active-hop probing supports Linux UDP and Windows
IPv4/IPv6 ICMP, while v0.7.0 adds unprivileged macOS ICMP with its own native acceptance gate.

## Deliberate next slices

1. **Native platform acceptance:** finish real-host Windows release QA and verify the current
   macOS counters/ICMP on native hosts and exact-commit CI. macOS socket/process ownership still
   needs a separate reviewed native implementation; no shell fallback is added.
2. **Connected-workbench completion:** keep the listener flow as the typed reference, add only
   provenance-backed address/discovery producers with real consumers, and finish bounded recents and
   receipts under the v0.7 contract.
3. **Optional load timeline:** consider a visibly timed, explicitly started bounded graph only after
   the current one-shot sampler is proven on real hosts. It must keep a fixed memory/point budget and
   avoid a per-process-byte claim.
4. **Optional ownership helper:** consider eBPF, ETW, or a macOS Network Extension only as a
   separately installed, permissioned component with preview, teardown, and redaction contracts.
   The core binary remains useful without it.
5. **Evidence export:** add a versioned, user-triggered JSON report with explicit redaction choices;
   never auto-export hostnames, private/public addresses, PIDs, process names, or remote endpoints.

An external reachability check, router/firewall verdict, or automatic port scan is not a later mode
of the local-listener table. If added elsewhere, it needs its own observer, target authorization,
request budget, and result label.

## Permanent non-goals for this slice

- no public port scanner or external reachability claim;
- no firewall/router security verdict;
- no packet capture, payload inspection, browser history, or DNS history;
- no command-line, environment, credential, Wi-Fi-secret, or file collection;
- no per-process byte estimate from socket counts;
- no automatic reverse DNS;
- no city/geolocation;
- no scheduled/background benchmark or hidden polling;
- no Ookla bundling or automatic licence acceptance;
- no single green/red network-health score.

## Verification contract

Backend tests must prove that construction, capabilities, and the initial snapshot perform no
external request; local enumeration and provider responses remain bounded; malformed socket and
counter evidence degrades safely; Windows exercises all four owner-PID table shapes, limited process
query, interface-counter mapping, partial reads, and cooperative cancellation; permissions produce
partial attribution; public observations require acknowledgement and fixed providers; one
address-family failure retains the other; and remote-browser mode never exposes machine/process
APIs. Linux, Darwin, and Windows builds must keep their explicit capability truth.

Frontend tests must prove that first render calls only local GET endpoints; every activity,
identity, and benchmark operation requires a visible action and disclosure; upload is off by
default; the maximum data amount is visible; no sensitive result reaches localStorage or
IndexedDB; unsupported/restricted states remain useful; fresh unscoped TCP listener drafts are
consume-once and perform no automatic action; stale, UDP, and scoped URL/Publish cases are refused;
and the route remains keyboard-accessible, dark/light compatible, responsive, and within its
independent bundle budgets.

## Primary references

- [Go network interfaces](https://pkg.go.dev/net#Interfaces) and
  [hostname](https://pkg.go.dev/os#Hostname) for the portable local baseline.
- [Linux interface statistics](https://www.kernel.org/doc/html/latest/networking/statistics.html)
  for native counter semantics.
- [Linux `/proc/net/tcp` documentation](https://www.kernel.org/doc/html/v5.17/networking/proc_net_tcp.html)
  for the procfs evidence boundary and the kernel's recommendation to prefer socket diagnostics
  for future native depth.
- [ipify API documentation](https://www.ipify.org/) for independent IPv4 and IPv6 reflectors.
- [Team Cymru IP-to-ASN mapping](https://www.team-cymru.com/ip-asn-mapping) for the BGP-origin
  evidence and its non-GeoIP boundary.
- [Cloudflare's official speed-test engine](https://github.com/cloudflare/speedtest) for endpoint,
  measurement, logging, loaded-latency, pause, and packet-loss contracts.
- [Windows `GetExtendedTcpTable`](https://learn.microsoft.com/en-us/windows/win32/api/iphlpapi/nf-iphlpapi-getextendedtcptable),
  [`GetExtendedUdpTable`](https://learn.microsoft.com/en-us/windows/win32/api/iphlpapi/nf-iphlpapi-getextendedudptable),
  and [`GetIfEntry2`](https://learn.microsoft.com/en-us/windows/win32/api/netioapi/nf-netioapi-getifentry2)
  for the native Windows backend.

<a id="local-socket-table-current-source"></a>
### Local socket table

Listeners and Activity put the local port first, with numeric ascending/descending
sorting or process-name sorting. Search matches port, address, state, protocol,
process name and PID, and combines with the TCP/UDP filter. Summary counts cover
the entire observed snapshot; the result count reflects the filters. Wildcard binds
are local binding evidence, not proof of Internet reachability. Results are shown
in batches of 50. Use Clear filters to recover from an empty search.

## Task guides

- [Find the process using a local port](https://protopeek.shreyam1008.com.np/local-listeners/) — Stable · v0.10.0
