# Find the process using a local port

> Diagnose an address already in use on Linux or Windows. Match local ports to PIDs, distinguish TCP listeners from UDP bindings and read wildcard addresses.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/local-listeners/)

Overview: [This Device evidence](https://protopeek.shreyam1008.com.np/this-pc/)

**Stable · v0.11.0.** Linux and Windows owner details depend on permissions. macOS socket ownership is unavailable in this release.

If your development server reports "address already in use", check the local socket table
on the machine where it tried to start. A TCP connection from another device cannot identify
the process that owns a socket.

## Match a port to a process

On Linux or Windows, open **Network → This Device → Listeners** and choose **Inspect local
listeners**. This reads a local snapshot without sending packets. Search by port, process
name, PID or address. For a conflict on `8080`, confirm the exact local port, transport and
address on the matching row before acting.

| Example row | What it tells you |
| --- | --- |
| TCP `127.0.0.1:8080` | A listener on IPv4 loopback. It does not establish an IPv6 listener on `[::1]`. |
| TCP `0.0.0.0:8080` | A wildcard IPv4 bind. It can overlap a more specific bind, but does not prove Internet reachability. |
| TCP `10.20.0.42:8080` | A listener bound to that local address. A loopback connection may reach a different service or none. |
| UDP `127.0.0.1:8080` | A bound UDP endpoint. Sharing the same number does not by itself explain a TCP conflict. |

Use **Activity** for current connections. An outgoing connection with remote port `8080`
is different from a local listener on `8080`. Choose **Inspect again** after restarting your
own development service. The table is a snapshot and PIDs can be reused.

To follow your app over time, open [Inspect for Desktop](https://protopeek.shreyam1008.com.np/inspect-desktop/#watch-an-app),
select **Show apps** and search for the PID. Include child processes to see connections
owned by helpers.

## If the owner is missing

Linux reports from the process's network namespace, with best-effort ownership for the same
effective user. In a container the host process that publishes a port can be outside that
view. Windows can report a PID without permission to read the process name. Check the
observation notes for restricted, partial or truncated results.

ProtoPeek does not offer socket or process ownership on macOS. Interface counters measure
aggregate traffic and cannot fill that gap. See the [This Device platform details](https://protopeek.shreyam1008.com.np/this-pc/#local-listeners-and-current-connections).

## Verify the service separately

Select **Open draft → Diagnostics** on a recent, unscoped TCP listener.
For `0.0.0.0:8080`, this suggests `127.0.0.1:8080`. Check the address and TLS choice, then select
**Run diagnostic**. A successful TCP connection confirms a listener accepted a connection locally.
Use the protocol workbench to check what that service returns.

An eligible recent TCP row can prefill an [HTTP request](https://protopeek.shreyam1008.com.np/http-workbench/) or
[gRPC target](https://protopeek.shreyam1008.com.np/grpc-workbench/). A wildcard listener can suggest loopback as a local
destination. Confirm the host, protocol and TLS choice before sending or connecting. To check
whether two clients are choosing different address families, [compare IPv4 and IPv6](https://protopeek.shreyam1008.com.np/connection-check/).
