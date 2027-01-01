# Network workbench: devices, packets and latency

> Inspect TCP ports, PCAP/PCAPNG files, nearby devices and measured paths. Use optional dumpcap/Nmap with explicit scope and source-labelled evidence.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/network-workbench/)

**Stable · v0.13.0.** Find a nearby IP by advertised name or service. Select a hop to see each responder’s median round trip. Country and provider labels require an optional lookup.

Follow one service from a local listener or private peer to a connection check, route and
response. Each tool answers a different question. For example, a selected route tells you
where the host would send traffic; it cannot tell you whether a service is healthy.

## Choose the evidence you need

| Question | Start here | Required tools and boundary |
| --- | --- | --- |
| What does the service return? | [HTTP](https://protopeek.shreyam1008.com.np/http-workbench/), [gRPC](https://protopeek.shreyam1008.com.np/grpc-workbench/), [WebSocket/SSE](https://protopeek.shreyam1008.com.np/event-streams/) or [Cap’n Proto](https://protopeek.shreyam1008.com.np/capnp-workbench/) | Built-in protocol clients; an explicit Send or Connect starts work |
| Which connection stage failed? | [Network diagnostics](https://protopeek.shreyam1008.com.np/network-diagnostics/) | 13 bounded modes, including DNS, TLS, TCP/UDP, proxies and offline subnet planning |
| Which interface and gateway would this host use? | **Next hop** | Kernel selection per destination address; a hostname may require DNS |
| Which hops replied? | [Network path](#network-path) | Native capability and a user-started, bounded trace to one pinned IP |
| Is my local service listening? | [This Device](https://protopeek.shreyam1008.com.np/this-pc/#local-listeners-and-current-connections) | One local socket snapshot where supported |
| Which TCP ports answer? | [Port scanner](#current-source-host-port-scanner) | Built-in TCP checks on one host; full-range selections use bounded batches |
| What is in a saved capture? | [Packets](#current-source-packet-inspection) | Core PCAP/PCAPNG/.cap reader; no Wireshark install or contact with captured endpoints |
| What traffic can this host see now? | [Capture this host](#explicit-capture-through-installed-dumpcap) | Optional installed dumpcap, capture support and OS permissions; no decryption |
| Which nearby services were observed? | [Nearby devices](#start-with-nearby-devices) | Cached neighbors first; fresh private-scope discovery starts explicitly |
| What did Nmap identify? | [Installed Nmap](#installed-nmap-in-current-source) or [XML import](#nmap-remains-optional-external-evidence) | Nmap is optional for scans; previously saved XML can be read without it |
| What changed between observations? | [Saved maps and snapshots](#save-tag-and-map) | Source-labelled logical evidence, not physical cabling or a complete inventory |

## Start with nearby devices

The system's neighbor cache records recent address associations. A service
can also advertise a name with [multicast DNS](https://www.rfc-editor.org/rfc/rfc6762.html)
and a type and port with [DNS Service Discovery](https://www.rfc-editor.org/rfc/rfc6763.html).
Treat the advertiser's description as a clue. Two interfaces can have
different views of the same address.

Open **Network** or choose **Nearby devices** on Home. ProtoPeek selects an available private
IPv4 interface and immediately reads this computer's identity and operating-system neighbor cache.
Use the network selector to switch interfaces. The interface name is primary; its address and scope
remain visible. A custom range is available in the advanced scan settings.

The first map is local network membership, with an equivalent device list. Select an address to see
its identity evidence, device-role clues, advertised services, and observed open ports. Cached
neighbors can be stale; they are not a complete census or a claim that those devices are online.
Opening the page sends no discovery probes. If the default Internet route uses a VPN outside the
available private scopes, the first eligible local interface is selected instead.

Choose the Wi-Fi interface, then use **Filter devices**
to find an IP, MAC, advertised name, service or observed TCP port. Try `phone` or `tablet`.
For example, `studio-iphone.local` suggests a possible phone. Anyone can change that name.
Sleeping phones, private addresses and client isolation can leave gaps. The map groups
up to 16 addresses by interface; **List** shows all matches. **Replies via the OS route**
keeps addresses seen only through TCP separate. A VPN can route the same IP to another machine.

Choose **Scan network** to inspect the selected network. The explicit action runs the displayed
bounded TCP profile and a short mDNS/DNS-SD browse on its local interface. Names, service types,
ports, and device-role clues retain their source. A device that does not answer these probes stays
unknown; it is not marked offline. Expand the scan settings to change the profile or enter a custom
private `/24` or smaller scope. The scan plan shows the exact selected ports and work limits.

**Scan ports on** carries a device address into the host scanner. An open port's **Capture traffic**
link prepares a local capture IP/port filter without starting capture; eligible local socket rows can
prepare a local-port filter. These typed handoffs preserve their source and never send probes or
start a recording by themselves. Review the new tool's target and explicit action before continuing.
Save a discovery snapshot or a trace to continue in **Network evidence map**, annotate it, and
export it. Map lines describe evidence relationships, not physical cables.

<a id="current-source-packet-inspection"></a>
## Packet inspection

This originally source-labelled checkpoint is included in published v0.7.0. Its heading is
retained for existing guide links; optional capture/native prerequisites still apply.

**Network → Packets** reads `.pcap`, `.pcapng` and `.cap` files without installing Wireshark.
These are capture files produced by tools such as Wireshark, not a claim of equivalent dissector
coverage or a complete Wireshark replacement. ProtoPeek exports metadata JSON, not a new capture file.
Select a file and click **Inspect file**. The file is sent to the local ProtoPeek server for
analysis; captured endpoints are never contacted. The table shows endpoints, ports, packet sizes,
DNS questions, HTTP method/status, TCP flags or TLS record signatures where decoding is possible.
Filter by protocol, IP, port or decoded text; select a packet for its recorded UTC timestamp and
details. v0.7.0 groups conversations by capture section/interface,
underlying transport and endpoint pair, keeping TCP and UDP distinct even when both have a DNS
label. Summaries show direction counts, observed bytes and timestamps. **Save metadata** exports
this report without retained payload; **Clear results** leaves the original file intact.

The reader accepts 16 MiB, parses at most 20,000 packet records and retains the first 2,000 rows.
Counters describe parsed records, and a limit notice identifies a stopped prefix. Tables paginate
50 rows at a time. PCAP supports little/big endian and micro/nanosecond timestamps. PCAPNG supports
multiple sections, interface timestamp resolution/offsets, enhanced, simple and legacy packet
blocks. Unknown block types are skipped with a notice. Link decoding covers Ethernet with up to
two VLAN tags, raw IPv4/IPv6, loopback, Linux cooked v1/v2, ARP, TCP, UDP and ICMP.

Default analysis remains metadata-only, with no checksum validation, decryption, process
attribution or raw payload export. Non-initial IP fragments are labeled without invented ports.
HTTP request targets and headers are omitted; DNS question names remain visible. v0.7.0
also decodes bounded DHCP and QUIC-like version-header metadata; a QUIC/TLS signature does not establish
the application inside encryption. Files, decoded rows and capture settings are session-only.

<a id="optional-tcp-payload-evidence-current-source"></a>
### Optional TCP payload evidence

Before **Inspect file**, select **Reconstruct TCP payload evidence** to retain captured TCP bytes.
This opt-in is off by default and does not apply to live capture. **View TCP payload evidence**
shows directional segments, gaps and conflicting overlap; choose UTF-8 or hex display. Bounds are
32 flows, 512 segments, 64 KiB per flow and 256 KiB total. Fragments are excluded and a new SYN can
separate reuse of an endpoint tuple. Missing bytes are not invented and conflicting bytes are not
silently chosen. This is captured sequence evidence, not a complete or decrypted application stream.
**Forget retained payload** drops these bytes; metadata export omits them. Use the original capture
in Wireshark for deeper analysis. This reconstruction feature ships in v0.7.0. The older v0.6.1 metadata reader and parser tests
do not establish native live-capture acceptance.

### Explicit capture through installed dumpcap

**Capture this host** uses Wireshark's separately installed `dumpcap`. Opening capture reads available
interfaces; a single available interface is selected automatically. Choose a local interface,
enter one IP and/or port, choose 1–30 seconds, and click
**Start capture**. Both filters combine with AND. The adapter requests non-promiscuous mode,
at most 2,000 packets, 512 bytes per packet and a 1 MiB capture buffer. Output travels through a
bounded pipe into the reader; ProtoPeek creates no capture file. Results appear after the run ends.
Cancel or navigation kills this invocation and discards the interrupted run while retaining any
earlier displayed result. Permission and driver failures remain errors; ProtoPeek does not elevate
or install a driver. See [Wireshark's capture guide](https://www.wireshark.org/docs/wsug_html_chunked/ChapterCapture.html)
and the [dumpcap manual](https://www.wireshark.org/docs/man-pages/dumpcap.html).

Interfaces belong to the machine running ProtoPeek. Choose Wi-Fi/Ethernet for network traffic or
loopback for this machine's local connections. On a switched network this normally exposes another
device's traffic only when it is visible to this host; it is not a recording of every LAN device.
Port filters include TCP and UDP. Capture generates no service traffic, and encrypted traffic stays
encrypted. Native installed-driver/permission acceptance remains separate from packet-file tests.

Parser, typed arguments, cancellation and output limits have automated coverage. Browser testing
on the current Windows host confirmed the real missing-tool state and a clearly labeled generated
packet fixture; native live capture with installed OS capture support remains a platform acceptance
gap. It is not a claim that this machine's real traffic has been captured successfully.

<a id="current-source-host-port-scanner"></a>
## Host port scanner

Included in published v0.7.0; the heading remains compatible with existing deep links.

Network → Port scanner checks one hostname or IP on explicitly chosen TCP ports. Common-service
and development presets are editable, and ranges such as `8000-8010` are supported. **All ports
(1–65535)** selects the complete TCP range. Up to 1,024 selected ports use one bounded request;
larger selections run sequentially in 256-port batches, with at most 32 concurrent connections and
a 30-second deadline per batch. There is no 30-second whole-run cutoff: a full range can take
several minutes. Later batches reuse the first resolved IP; Auto initially prefers IPv4, and IPv6
can be selected explicitly. Results retain the original host and pinned address. Two backend scan
requests can run per server.

Open means TCP connected. Closed means a refusal. No response means a timeout, not proof of a closed
port; routing and other errors remain unreachable. Cancel stops further batches and keeps completed
results visible; remaining ports are marked not scanned. Navigation also aborts remaining work.
Service names are port-number hints. **Inspect service** opens a separate protocol probe before
handing confirmed HTTP/gRPC into Inspect. No application payload is sent during the port scan.
This is a TCP scan, not a UDP-state check. Scan only hosts you own or are authorized to inspect.

The scanner saves settings and results of at most 1,024 rows in bounded browser storage. Larger
results remain in this tab only. Restored results retain their observation time and are not
automatically refreshed. Clear results removes the retained scan. These built-in batches do not
change the separate Nmap or nearby-device scope limits.

<a id="windows-path-probes-in-current-source"></a>
## Windows path probes

Windows now uses the built-in IP Helper ICMP echo APIs for IPv4 and IPv6 hop tracing. Auto selects ICMP on
Windows and UDP on Linux. No traceroute executable, packet-capture driver, or elevation is requested.
The same per-hop, probe-count, rate, and wall-time limits apply. Cancellation stops after the current
native call returns (within its chosen per-probe timeout, at most two seconds). Scoped link-local
IPv6 destinations remain unavailable. Native IPv4 and IPv6 loopback tests run on Windows. Stable
v0.6.1 reports macOS active probes as unsupported; v0.7.0 adds the backend described below.

Windows reply status and millisecond RTT are retained as native evidence. A timeout has no invented
responder or latency. Hop RTT includes the path from this PC to that responder and back; it cannot
identify per-link latency, prove the return path, or locate a datacenter by itself.

## Optional provider and location labels

After tracing, review responding IPs and choose **Look up hop labels**. Only public addresses go
to IPWHOIS (`ipwho.is`); private, loopback, link-local, carrier NAT and reserved addresses are skipped
locally. This uses at most 32 unique IPs, two concurrent requests and 30 seconds total. Successful
labels have a bounded 128-entry, 15-minute in-process cache. Nothing polls in the background.

Labels retain the provider source and observation time. They can include ASN, organization, ISP,
country, region and city. Anycast addresses may be registered far from the responding machine;
these are approximate IP labels, not measured datacenter locations or return-route evidence.
When the provider supplies valid coordinates, an offline geographic view plots those reported
locations. Unlocated and silent hops remain explicit gaps. Dashed connectors are sequence guides,
not measured physical links, cable routes, or a claim that packets crossed the intervening places.
Select a pin or a **Located hops** button to see the IP, country, provider and measured RTT.
The buttons also distinguish responders with overlapping coordinates.
**Save trace** carries labels into the map as separate inferred provenance, while path replies
remain observed evidence. Export/import preserves both. Cancel leaves existing hop measurements intact.

ProtoPeek's network workbench answers four different questions without blending their evidence:

1. What did the system resolver return for this target?
2. Which source, interface, and next hop did this ProtoPeek process's kernel select?
3. Which routers or endpoints answered a bounded set of active path probes?
4. Which selected TCP services answered inside one explicitly authorized private IPv4 scope?

The resulting topology is a local evidence notebook. It is not a claim that ProtoPeek discovered
the physical network, a VLAN design, device ownership, or the only route packets can take.

## Fast path

Start the local console:

```sh
pp
```

The everyday defaults avoid unnecessary typing:

- A new gRPC target starts at `localhost:50051`.
- A new HTTP request starts at `http://localhost:8080/`.
- HTTP accepts scheme-less shorthand only for exact loopback hosts: `localhost`, `127.0.0.1`, and `[::1]`. For example, `localhost:8080/health` becomes `http://localhost:8080/health`. A non-loopback host must include `http://` or `https://` so ProtoPeek never guesses or silently downgrades its transport.
- HTTP history shows the newest 12 entries first, including total observed time. Auth values and request bodies are not retained in automatic history. Loading an entry resets settings that were not deliberately persisted.
- JSON formatting is optional. Invalid JSON is labeled and can still be sent verbatim when that is the intended test.

Open **Network Path** to trace one hostname or IP. Loading the page checks local capabilities but
does not send a path probe. Review the visible plan and choose **Trace path** to send those probes.

Open **Nearby devices** to see an automatically selected local network and cached addresses.
Switch available networks by name. To gather fresh service evidence, review the selected scope
and choose **Scan network**; advanced settings expose the profile and optional custom CIDR.

<a id="follow-one-destination-in-current-source"></a>
## Follow one destination

Start with [Diagnostics](https://protopeek.shreyam1008.com.np/network-diagnostics/) for a service you own. Use the same workflow for
an internal host or a public endpoint. For a local listener, start with **This Device → Listeners →
Open draft → Route**. All three network views describe the host running ProtoPeek, which may be
inside a container or using a VPN.

1. **Prepare next hop** opens `#/network/route` with the destination focused. **Look up route**
   asks the kernel for its choice. Review the selected count and each address separately: an
   unsupported family or a failed lookup can sit beside a usable route. Local delivery, an on-link
   route and an unreported gateway are distinct. An empty response is not a successful lookup.
2. **Prepare path** opens `#/network/path` for the chosen destination, not its gateway. You can
   also switch between these drafts before running either operation. Opening Network path checks
   local capabilities only. For a literal IP, choose **Auto** or the matching address family.
   Review the plan and choose **Trace path** to send probes.
3. Read the pinned IP, family, method and stop reason. No samples means there are no measured hops
   to draw. Timeouts mean probes had no matching reply; a timed unreachable response is still an
   unreachable response. Neither a route nor a completed trace verifies the service.
4. From a trace, **Prepare next hop** uses its pinned IP. **Prepare connection check** opens the
   Diagnostics URL draft for the original host or HTTP(S) authority, without a resource path or
   query. A hostname can resolve differently on a later run. Review the service port; the path
   probe port is never used as the service port.

Path and next-hop handoffs from these views are one-use, in-memory drafts. Forwarding an unedited
draft preserves its source and timestamp. If the broker rejects evidence older than five minutes,
refresh the observation. Cancelling releases the controls immediately; late results cannot replace
a new draft or retry.

## Read the evidence in order

| Evidence | What it means | What it does not mean |
|---|---|---|
| DNS answers | Bounded answers returned by this process's system resolver and the one numeric address pinned for the operation | The recursive resolver or cache that ultimately produced every answer |
| Kernel route | One route selected for the pinned address from the ProtoPeek process perspective | A future packet's guaranteed path, proxy path, VPN path, or every ECMP choice |
| Hop replies | ICMP error evidence caused by bounded active probes at a given TTL | The latency of the link between two adjacent hops |
| Silent hop | No matching reply arrived before that probe's timeout | Proof that a router or the destination is down |
| Multiple responders | More than one address answered probes at the same TTL | Proof of a stable physical branch or a complete load-balancer topology |
| Saved trace placeholder | A silent TTL or unconfirmed pinned destination represented so the logical trace stays readable; its provenance is `inferred` | An observed router, endpoint, physical segment, or proof that forwarding stopped |
| Local service evidence | A selected TCP port answered from the ProtoPeek process; profile-declared application ports may add bounded gRPC reflection and non-following HTTP `HEAD /` evidence | Operating system, hardware model, ownership, VLAN, physical cable, whole-device availability, or application evidence on a TCP-connect-only port |
| Manual annotation | A label, tag, note, group, or position entered by the user | An automatically observed fact |

Keep the provenance badge with the value when sharing evidence. ProtoPeek distinguishes
`observed`, `inferred`, `manual`, and `unknown` records rather than making every label look equally
certain.

## Network Path

Choose **Trace path** for a service you are authorized to test. Select a numbered column
in **Median RTT by hop** to bring its replies into view. Each bar represents a single
responder. A dash means there was no timed reply. A value below `0.01 ms` displays as
`<0.01 ms`. These are round trips from this machine, so subtracting adjacent values
cannot measure the link between them.

If two addresses answer at one hop, compare their samples separately. Traffic can
follow different paths. To see country and provider estimates, review the public
addresses before [looking up hop labels](#optional-provider-and-location-labels).

### What one trace does

`GET /api/path/capabilities` reports the running platform's native methods and fixed limits. It is a
no-probe endpoint. `POST /api/path/trace` is same-origin and CSRF-protected and performs one active,
bounded observation:

1. Validate the target and explicit consent.
2. Resolve the hostname once through the system resolver, retain at most eight unique answers, and
   pin one numeric address for the rest of the operation.
3. Ask the kernel for its selected route to that pinned address.
4. Run one native path backend with the reviewed hop, probe, timeout, and wall limits.
5. Preserve every bounded sample, including timeouts, ICMP type/code, multiple responders, partial
   termination, and cancellation.

Public targets require both active-probe consent and public-target consent. Path traces share a
small two-operation process admission budget, so saturation returns an explicit error instead of
queuing hidden work.

### Linux backend

Linux uses a built-in unprivileged UDP backend. It opens a UDP socket, enables the kernel's IPv4 or
IPv6 asynchronous error queue, and reads matching ICMP evidence there. It does not shell out to
`traceroute`, `tracepath`, Nmap, or another executable, and it does not request root.

The backend keeps one stable UDP five-tuple where possible so load balancing is less likely to turn
probe-port changes into an artificial route change. The default destination port is `33434`.
ICMP-only and TCP path methods are not implemented in this slice.

<a id="macos-native-evidence-current-source-22-october-2026"></a>
### macOS native evidence

v0.7.0 adds unprivileged native ICMP echo probing for IPv4/IPv6 on Darwin. Auto chooses
this backend on macOS; no traceroute executable, capture driver or elevation is requested. Reply
matching checks probe identity and the pinned destination, preserving timeouts and per-responder
source RTT. The fixed rate/wall limits apply, and cancellation closes the owned socket.

This Device also reads aggregate native interface counters; socket/process ownership remains
unavailable on macOS. Native macOS CI includes loopback, cancellation and traffic-counter checks.
Cross-compilation and portable fixtures do not prove those checks ran: exact-commit macOS CI and
real intermediate-router acceptance remain separate gates. Kernel next-hop lookup remains a
separate cross-platform feature. The stable v0.6.1 Darwin limitation is unchanged in old binaries.

### Fixed trace limits

| Limit | Default | Maximum |
|---|---:|---:|
| Destination text | — | 253 UTF-8 bytes |
| Retained DNS answers | — | 8 unique addresses |
| Hops | 24 | 32 |
| Probes per hop | 3 | 4 |
| Total probes | 72 | 96 |
| Timeout per probe | 750 ms | 2,000 ms; minimum 100 ms |
| Whole trace | 20 s | 30 s; minimum 1 s |
| Accepted returned total duration | Selected wall + 2 s | Resolver-sized return allowance; not extra probe time |
| Probe rate | — | 20 probes/s |

The normal default plan is therefore 24 hops × 3 probes, not an open-ended traceroute. The client
accepts returned `durationMs` only up to the echoed `wallTimeoutMs + 2,000 ms`, allowing the bounded
resolver deadline and local response work to unwind. It does not reinterpret those two seconds as
another active-probe budget or as network latency.

### RTT is from this machine

Every displayed hop RTT is the elapsed round trip from the ProtoPeek process to that responder.
It is cumulative source-to-responder timing. Subtracting the RTT of hop 5 from hop 6 does not
produce trustworthy link latency: queues, return paths, control-plane prioritization, rate limits,
and load balancing can differ between samples.

ProtoPeek summarizes source RTT independently for each responder at a TTL with minimum, median, and
maximum values. It does not blend multiple ECMP responders into one hop statistic. The destination
median is shown only when the trace reached the target and reply samples came from the exact numeric
address pinned after resolution; a last responding router is never substituted for the destination.
A timeout stays a timeout. It is never converted into zero latency, an offline label, or an invented
route segment.

When a trace is saved, every actual responder becomes `observed` evidence. A TTL with no responder
becomes an `inferred` silent-hop placeholder. If the exact pinned destination did not answer, the
separate destination placeholder is also `inferred`. Every saved TTL-adjacency edge is inferred
logical sequence, including the final edge to that placeholder; none is observed cabling. A reply
from the exact pinned address remains an observed destination.

### DNS, regions, and datacenters

A literal IP is recorded as literal input. A hostname records bounded system-resolver answers and
the pinned address. The ordinary system resolver API does not reveal which local cache or upstream
recursive resolver supplied each answer, so ProtoPeek says that directly.

Short codes need context. `SIN`, `BOM`, and `IAD` can be useful metro or airport aliases;
`us-east-1` is an AWS provider-region identifier. None of those strings proves a datacenter,
provider, or current physical location by itself. ProtoPeek does not bundle a GeoIP database. Add
region or provider context as manual or explicitly sourced evidence, and retain that provenance.

Scoped IPv6 source and responder identities such as `fe80::1%eth0` can be retained in a saved path.
The interface zone is bounded to 1–64 portable characters, starts with a letter or digit, and may
otherwise contain letters, digits, `_`, `.`, or `-`. Empty zones, repeated `%`, whitespace, path
characters, malformed IPv6, and XML 1.0-invalid controls are rejected instead of entering storage.

## Local network discovery

### Authorization and scope

`GET /api/network/capabilities` reads private interface metadata and returns suggested scopes. It
does not probe the network. At most 32 deduplicated suggestions are returned. Both the configured
interface prefix and its suggestion must be wholly inside one RFC 1918 block; invalid or partly
public prefixes are omitted, not rewritten. A valid broad interface is narrowed to the containing
`/24` suggestion.

`POST /api/network/discover` is same-origin and CSRF-protected. It accepts only:

- an explicit RFC 1918 private IPv4 CIDR;
- a prefix of `/24` or narrower;
- one exact built-in TCP profile; and
- explicit authorization for that plan.

Loopback, public, multicast, IPv6, a bare address without a prefix, and a scope broader than `/24`
are rejected. For `/30` and broader host subnets, the traditional network and broadcast addresses
are skipped; `/31` and `/32` retain every address.

### Exact profiles

Every capability profile exposes its full `ports` list and an ordered-subset
`applicationProbePorts` list. This split is part of the authorization preview.

| Profile | All selected TCP ports | `applicationProbePorts` | TCP connect only |
|---|---|---|---|
| Quick services | `80, 443, 50051, 8080` | `80, 443, 50051, 8080` | None |
| gRPC common | `443, 6565, 7000, 7443, 9090, 50051` | `443, 6565, 7000, 7443, 9090, 50051` | None |
| Web and API | `80, 443, 3000, 4000, 5000, 8000, 8080, 8443` | `80, 443, 3000, 4000, 5000, 8000, 8080, 8443` | None |
| Expanded services | `22, 53, 80, 443, 445, 631, 1883, 3000, 3306, 3389, 5432, 6379, 8000, 8080, 8443, 9090, 9100, 50051` | `80, 443, 3000, 8000, 8080, 8443, 9090, 50051` | `22, 53, 445, 631, 1883, 3306, 3389, 5432, 6379, 9100` |

An application-probe port may receive the existing bounded gRPC reflection attempt plus an HTTP
`HEAD /` attempt with redirects disabled. Every other selected port receives one TCP connect and
close only—no gRPC reflection and no HTTP request. In particular, raw and legacy service ports in
the Expanded profile do not inherit application probing merely because they are selected.

The expanded profile is still not a full port scan. The fixed process limits are 18 ports, 4,572
TCP attempts, 32 workers, a 15-second wall, and one active local-network discovery at a time. A
full `/24` uses 254 host candidates: 1,016 attempts for Quick services and 4,572 for Expanded
services.

`attemptsCompleted` means selected endpoint probe calls returned to the ProtoPeek process, including
a call that returned because its context was cancelled. It does not count open ports, successful
connections, or targets reached. Planned calls that were never dispatched after cancellation do
not become completed attempts.

The result retains only positive selected-TCP evidence. An address absent from the result was not
observed on those ports before the operation ended; it is not declared offline. A 64 KiB aggregate
verbose-evidence budget covers retained protocol names, reflection state, service names, HTTP
fields, and evidence notes. Reaching it can omit additional verbose detail, but every observed open
TCP port still retains its port/state record and the result says evidence was truncated.

Each open port reports `probeDurationMs`. For a TCP-connect-only port this is the full elapsed TCP
connect attempt. For an application port it covers the complete bounded probe, including the TCP,
gRPC, and HTTP work that ran. It is process-observed wall duration—not network latency, one-way
delay, a clean RTT, or server-processing time—and timings from the two probe classes should not be
treated as equivalent latency measurements. Device-role suggestions are low-confidence inferences
from observed ports and protocols and remain editable.

ProtoPeek does not infer operating system, hardware type, ownership, physical links, or VLAN
membership. VLAN and subnet groups can be added manually when the user has authoritative context.

## Save, tag, and map

A discovery or path result can become a named network workspace with editable labels, tags, notes,
groups, and positions. A saved snapshot embeds a complete, deep-copied view of its nodes, edges, and
groups. Later workspace edits do not mutate that historical snapshot.

When a later observation is appended to the same path or private scope, ProtoPeek matches observed
nodes by stable identity and preserves saved manual labels, tags, notes, device type, pinned
positions, group assignments, manual groups, manually sourced services, and manual relationships.
Fresh observed evidence can update the current view without rewriting the earlier snapshot or
silently erasing operator context.

Map edits are session state until explicitly saved. A visible dirty state guards workspace
switching, import, new path or scan saves, snapshot restore, deletion, browser unload, and navigation
out of the network workbench. The user can save or deliberately discard; an asynchronous save also
detects newer concurrent edits and leaves those newer edits marked unsaved.

The topology canvas is an infinite drafting surface for arranging logical evidence. Observed paths
are represented as TTL adjacency, not asserted physical links. A branch at one TTL represents the
responders seen in the sampled probes, not a promise that the route is stable or exhaustive. The
interactive map remains available through 160 nodes, 640 logical relationships, and 64 groups. If
any count is larger, ProtoPeek disables the interactive map to stay responsive and shows the
complete node, group, and relationship inventory in independent 100-record pages; no record is
dropped. The list view also keeps the same evidence useful on narrow screens without relying on the
visual map.

Keep different questions in different groups when that improves legibility—for example, a user
defined `Office`, `Lab`, or `VLAN 20` group. A group name is manual organization unless separate
evidence establishes it.

Restoring history is deliberately two-step: **Use as current map** first arms a confirmation, then
**Confirm restore** replaces the editable current map. The immutable snapshot timeline remains
available. Dirty edits must be saved or deliberately discarded before restore.

<a id="compare-observations-current-source"></a>
### Compare observations

In History, use **Compare observations** to choose **Observation A** and **Observation B**.
The immutable snapshots stay unchanged. The comparison labels added, changed, ambiguous and
**not observed** evidence, ignores layout/time-only changes, and keeps source enrichment visible.
Only conservative unique identities are matched; ambiguity is not silently resolved. A host absent
from B is not declared offline, and an observed change is not proof of its cause.

## Local storage and exchange formats

The canonical lossless format is `protopeek-network` JSON version 1. Import validates the whole
document before use and caps one serialized workspace or import file at 4 MiB. The model also has
explicit collection and string limits; unsupported fields or versions are rejected rather than
silently reinterpreted.

Browser persistence uses IndexedDB with these fixed application limits:

- at most 20 workspaces;
- at most 4 MiB serialized per workspace; and
- at most 32 MiB serialized across all workspaces.

ProtoPeek refuses a new workspace when a limit is reached; it never silently evicts older evidence.
Restore walks an IndexedDB cursor only through the 20-record application bound and detects an
additional record as overflow; it never performs an unbounded bulk restore. Invalid or overflow
records trigger a visible quarantined/session-only state while usable bounded records remain in the
current session. IndexedDB unavailable, denied, or over-quota states likewise tell the user to
export before leaving the page.

Persistent writes and deletes compare the exact previously loaded workspace inside one IndexedDB
transaction. If another tab changed it first, ProtoPeek reports a conflict and overwrites nothing.
If a persistent delete fails, the workspace stays visibly listed so it cannot appear deleted and
then silently return after reload. A session-only store also refuses to hide a workspace whose
persistent copy cannot be removed.

| Format | Direction | Contract |
|---|---|---|
| `protopeek-network` JSON v1 | Import and export | Canonical, bounded, lossless ProtoPeek workspace including identities, services, provenance, groups, positions, and immutable snapshots |
| GraphML | Import and export | Portable logical graph; lossy by design |
| CSV inventory | Export | Flat node/identity/port/service inventory for spreadsheets; not a round-trip topology format |

GraphML export omits node identities, ports, services, original evidence provenance, and immutable
snapshots. ProtoPeek tags, notes, and grouping metadata use custom GraphML keys that other tools may
discard. GraphML import cannot recover ProtoPeek protocol evidence or snapshots and marks imported
records as `graphml-import`. Import accepts exactly one flat graph with `edgedefault="directed"`.
It rejects undirected or mixed edges, nested graphs, hyperedges, node ports or edge port references,
duplicate node/group/edge/key/data identifiers or data keys, unsupported topology structures,
DOCTYPE/entities, malformed XML, and XML 1.0-invalid control characters rather than guessing at
their meaning. Unsupported third-party data keys can be ignored with a loss notice. The UI must
disclose those losses before a user treats GraphML as a backup.

## Nmap remains optional external evidence

ProtoPeek accepts bounded XML previously produced by `nmap -oX`. Existing XML import works
without Nmap installed and never executes an imported command. The stable v0.5.0 workflow is
offline import. v0.7.0 also includes the explicit installed-tool workflow below.

Imported Nmap service and device labels are untrusted hints. A literal open TCP endpoint must be
verified through ProtoPeek's bounded scanner before opening gRPC or HTTP.

<a id="review-xml-as-a-saved-map-current-source"></a>
### Review XML as a saved map

In the Network workspace, choose **Import Nmap XML** for a file of at most 8 MiB. **Review imported
map** shows retained hosts/ports, exact omitted host/identity/port/service counts, unsupported state
conversions and partial-source warnings before **Save imported map**. Commands, scripts, OS guesses
and traces are omitted. Import time is recorded; the source scan time remains unknown.

Saving creates a new workspace and immutable snapshot with imported provenance and no inferred
links. It does not overwrite another map, run Nmap, verify services or contact captured hosts.
The existing Scan-dialog XML inventory import remains available separately.

<a id="installed-nmap-in-current-source"></a>
### Installed Nmap

Included in published v0.7.0; the heading remains compatible with existing deep links.

Open **Network → Nmap** (or search for Nmap). ProtoPeek checks PATH and, on Windows, the standard
Program Files Nmap directories. It does not install Nmap or Npcap. Missing-engine guidance links to
the official download and the built-in port scanner. The availability check never starts a scan.

Enter a literal IPv4/IPv6 address or an RFC 1918 IPv4 `/24`-or-smaller subnet and selected TCP ports.
The preview shows the canonical subnet, address count and host-port count before authorization.
Nmap's `-Pn` visits every address in the selected CIDR, including network/broadcast endpoints.
Limits are 1,024 distinct ports, 4,096 host-port pairs, 32 parallel connections, 15 seconds per host
and 30 seconds for the command. Broad subnets can return partial evidence; narrow the scope when
that happens. DNS hostnames, arbitrary flags and scripts are not accepted.

**TCP connect** uses `-sT -Pn -n --unprivileged`. **Light service detection** additionally sends
application probes through `-sV --version-light`; it can return unknown or uncertain service labels.
Both modes use ordinary TCP sockets and do not require raw capture privileges. The executed
argument list remains available with the result. Nmap's service database guesses are marked
separately from probed service evidence. An open port alone does not identify its application.

Cancel or navigating away aborts the request and terminates its process. XML is capped at 8 MiB
and stderr at 16 KiB. Only complete host elements can be shown after an interrupted command;
an absent host is not proof it is offline. Search and 50-row pagination keep large results usable.
**Inspect service** prepares the selected endpoint for explicit protocol verification.

Target and port preferences are bounded browser-local drafts. Scans never resume automatically;
results remain in memory until cleared or exported as JSON. No packet capture, firewall changes,
OS fingerprinting, vulnerability scripts or hidden follow-up scans are included in this adapter.

## Now, soon, and later

### Shipped in v0.4.0

- Refined gRPC and HTTP loopback defaults, strict remote URL schemes, optional JSON formatting, and clearer secret-safe HTTP history.
- Linux-native unprivileged UDP path tracing with separate DNS, kernel route, per-TTL sample, per-responder source RTT, inferred silent/destination placeholders, inferred trace edges, scoped-IPv6 validation, and a returned-duration bound of the selected wall plus 2 seconds.
- Explicit public-target consent, fixed trace budgets, cancellation, silent-hop preservation, and multiple responders at one TTL.
- Authorized RFC 1918 IPv4 `/24`-or-smaller selected-TCP discovery with at most 32 wholly-private interface suggestions, exact per-profile `applicationProbePorts` allowed bounded reflection plus non-following `HEAD /`, all other ports connect-only, a 64 KiB verbose-detail budget, returned-call attempt counts, and full-probe duration without latency claims.
- Versioned network workspaces, immutable snapshots, two-step current-map restore, manual-field preservation, unsaved-edit and stale-tab guards, a 160-node/640-relationship/64-group logical map with complete paged fallback, cursor-bounded IndexedDB persistence, canonical JSON, strict disclosed-loss GraphML, and CSV inventory.

### Soon — deepen evidence without pretending certainty

- Exact-commit native macOS and real intermediate-hop acceptance for the v0.7.0 backend.
- More source-labelled enrichment beyond the current neighbor cache and mDNS records; aliases remain suggestions, not automatic datacenter claims.
- Further source-labelled comparison/enrichment beyond the current immutable A/B snapshot diff.
- Better topology grouping and manual subnet/VLAN documentation without scan-derived VLAN claims.

### Later — optional integrations after safety and size review

- Broader optional external inventory mappings after the current reviewed Nmap XML conversion; Nmap stays separately installed.
- Additional path methods such as native TCP only with reliable unprivileged implementations and the same consent/cancellation contract.
- Richer geographic views beyond the current offline outline and optional IP-provider locations, keeping download, privacy, and bundle costs explicit.
- Additional packet dissectors and capture integrations beyond the current bounded file reader and optional local dumpcap capture; privilege, visibility, lifecycle, and teardown boundaries remain explicit.

See [Route, path, discovery, and Nmap evidence boundaries](https://protopeek.shreyam1008.com.np/route-and-nmap-evidence/) for the lower
level API and trust contracts, and [the feature roadmap](https://protopeek.shreyam1008.com.np/feature-roadmap/) for the wider protocol
direction.

<a id="scan-a-device-or-ip-current-source"></a>
### Scan a device or IP

The port scanner offers entry points for loopback, a private network, and one IP
or hostname. “What can I scan?” explains built-in TCP checks, local discovery,
HTTP/gRPC inspection and optional Nmap service detection. Discovery results have
“Scan ports on” links that prefill that device's IP without starting a scan.
Incoming targets reset the IP-family selector to Auto and do not reuse old results.
Results show their original host and resolved IP even if the next scan's input changes.

Local process owners and UDP bindings are available through This Device where the
host supports them. Remote TCP scans cannot identify PIDs or establish UDP state.
Subnet discovery still requires an explicit plan and start; selecting a target does
not generate network probes. All existing scan bounds remain in force.

<a id="all-tcp-ports-current-source"></a>
### All TCP ports

The [host port scanner](#current-source-host-port-scanner) documents the complete range,
sequential batch limits, pinned address, cancellation and large-result storage behavior.
Its **All ports (1–65535)** selection is separate from Nmap and nearby-device discovery.

<a id="starting-and-cancelling-work-current-source"></a>
### Starting and cancelling work

Routine scanning, path tracing, packet capture and website inspection use the
explicit action button as the acknowledgement. The plan and external-request
disclosures remain visible; there is no additional permission checkbox. Choosing
a target or editing a plan does not start probes. Explicit service inspection can
reach the entered private or link-local target; ambient discovery remains loopback-only.

Active operations show elapsed time and an indeterminate progress indicator when
the backend cannot report a total. TCP batches show the number of ports actually
checked. Existing cancel actions abort their requests. Completed port batches remain
available after cancellation; other tools report the evidence they actually received.
Device benchmark and public-identity plan reviews retain their start buttons but
no longer require an extra acknowledgement checkbox. Feature switches such as upload
sampling, access grants, and consequential install/rollback confirmations remain distinct.

## Task guides

- [Next hop vs network path](https://protopeek.shreyam1008.com.np/route-evidence/) — Stable · v0.13.0
- [Read a PCAP or PCAPNG file](https://protopeek.shreyam1008.com.np/pcap-reader/) — Stable · v0.13.0
- [Compare network snapshots](https://protopeek.shreyam1008.com.np/network-snapshots/) — Stable · v0.13.0
- [Wireshark capture and saved packets](https://protopeek.shreyam1008.com.np/wireshark/) — Stable · v0.13.0
- [Nmap results and local listeners](https://protopeek.shreyam1008.com.np/nmap/) — Stable · v0.13.0
