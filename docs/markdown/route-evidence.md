# Next hop vs network path

> Check the source IP, interface and next hop selected by your kernel. Compare that decision with a bounded trace, silent hops and round-trip times.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/route-evidence/)

Overview: [Network workbench: devices, packets and latency](https://protopeek.shreyam1008.com.np/network-workbench/)

**Stable · v0.13.0.** Next hop reads the kernel. Network path sends active probes and measures round trips from the source, not per-link delays.

Use **Next hop** to answer "Which interface would my machine choose for this address?"
Use **Network path** to answer "Which hops replied during this trace?" The first reads a
local routing decision. The second sends traffic. Neither measures the return route.

## Read a kernel route

In **Network → Next hop**, enter the address of your own service, select **Resolution family**
and choose **Look up route**. A hostname can trigger DNS queries. A literal IP avoids that
step. The lookup sends no route probes and does not change the routing table.

For example, suppose you expect `10.20.0.42` to use your lab VPN:

| Field | Example | Interpretation |
| --- | --- | --- |
| Source IP | `10.8.0.6` | Address the kernel selected for this destination |
| Interface | `lab-vpn` | Outgoing interface in the network environment of the ProtoPeek process |
| Next hop | `On-link` | The kernel treats the destination as directly reachable through that interface; no separate gateway is reported |

If the result instead names the office LAN, compare the target IP with your intended VPN
prefix. For a hostname, inspect each returned address: IPv4 and IPv6 can select different
interfaces. A proxy can also be the actual destination of an application connection.
See [DNS comparison](https://protopeek.shreyam1008.com.np/dns-lookup/) and [proxy checks](https://protopeek.shreyam1008.com.np/proxy-check/).

## Read a trace to the same address

If you need hop replies on a path you operate, open **Network → Network path** and enter
the same numeric address. Review **Probe plan and limits** before choosing **Trace path**.
Auto uses native UDP on Linux and ICMP on Windows and macOS, subject to host support.
Record the method, destination and observation time with the result.

Routers can send an [ICMP Time Exceeded](https://www.rfc-editor.org/rfc/rfc792.html)
message when a probe reaches its hop limit. Routers can also limit these replies.
Select a column in **Median RTT by hop** to inspect each responding IP and
its missing replies. Multiple addresses at one hop can reflect different paths.
The chart keeps their timings separate. For optional country pins, review the
[location lookup and its privacy limits](https://protopeek.shreyam1008.com.np/network-workbench/#optional-provider-and-location-labels).

Imagine hop 1 replies in 3 ms, hop 2 times out, hop 3 replies in 22 ms and the destination
replies in 15 ms. That is a consistent result:

- Hop 2 supplied no matching response before the deadline. Later responses show why the gap
  alone is not proof of a broken link.
- The 22 ms and 15 ms values are independent round trips from the source. Subtracting them
  would produce a meaningless negative link delay.
- A destination median needs replies from the exact pinned target. The last router to
  answer cannot stand in for a silent destination.

## Compare before and after

Use **Save trace** and [compare snapshots](https://protopeek.shreyam1008.com.np/network-snapshots/) after a route change.
Keep the same source machine, network namespace, destination and method. Report silent hops
and multiple responders as observed, without drawing conclusions about physical links.
For a service problem, follow up with a [connection check](https://protopeek.shreyam1008.com.np/connection-check/) on its port.
See the [platform-specific route limits](https://protopeek.shreyam1008.com.np/route-and-nmap-evidence/#platform-boundary).
