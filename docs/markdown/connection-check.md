# Check IPv4 and IPv6 connectivity

> Compare TCP reachability by address, reproduce a localhost IPv6 refusal, and interpret timeouts, median and p95 timings from a finite connection sample.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/connection-check/)

Overview: [Network diagnostics](https://protopeek.shreyam1008.com.np/network-diagnostics/)

**Stable · v0.10.0.** Connection samples time successful TCP setup on one address. Failure counts and application health are separate.

An HTTPS request can succeed even when one of the service's addresses is unreachable. In
**Network → Diagnostics**, start with **Connection check** for the first failing stage. Use
**IPv4 / IPv6 reachability** when you need a separate TCP result for each address.

## Reproduce a localhost mismatch

Suppose your development server listens on `127.0.0.1:8080`. Enter `http://localhost:8080`
and choose **Run diagnostic**. The HTTP scheme tells the connection check to skip TLS.
It does not send an HTTP request. With a bare host and port, choose whether to verify TLS
after connecting.

The connection check stops after the first successful TCP connection, even if subsequent TLS
verification fails. Change to **IPv4 / IPv6 reachability**, enter `localhost:8080` and run
again. If your system resolves both loopback addresses, you might see:

| Address | TCP outcome | What to check |
| --- | --- | --- |
| `127.0.0.1:8080` | Connected | The IPv4 listener accepted a connection. Confirm the application with its own request. |
| `[::1]:8080` | Refused | Compare the IPv6 bind with your server configuration. This result is consistent with an IPv4-only listener. |

If only IPv4 is listed, there is no IPv6 connection observation. Check the [DNS answers](https://protopeek.shreyam1008.com.np/dns-lookup/)
before diagnosing a family failure. A timeout means the attempt did not complete by its
deadline; an unreachable result reflects a network or host error reported by the OS.

## Measure intermittent connection failures

Choose **Connection samples** for one known address and port. Set five samples and an interval
of 250 ms. This example uses deliberately small numbers: three successful connections at
4, 7 and 12 ms, one refusal and one timeout give a median of **7 ms** and p95 of **12 ms**.
The timing statistics exclude failures. Reporting just the median would hide two failed attempts.

Sampling uses one pinned address, not a rotation through all answers. Up to 20 attempts are
allowed, and the 15-second operation limit can end the run early. Check how many samples
actually finished. This is a short connection test, not an uptime monitor.

## Follow the failing stage

- **No resolution:** inspect the name on the ProtoPeek host. More than four addresses per
  family requires choosing an explicit address for a narrower test.
- **TCP failure:** compare [local listeners](https://protopeek.shreyam1008.com.np/local-listeners/) on the service host or the
  [selected route](https://protopeek.shreyam1008.com.np/route-evidence/) on the client.
- **TCP succeeds:** check [TLS identity](https://protopeek.shreyam1008.com.np/tls-certificate-check/) or issue the intended
  [HTTP request](https://protopeek.shreyam1008.com.np/http-workbench/). A connected socket alone provides no response status.
- **A local echo fixture accepts connections but stays silent:** compare the delimiter and
  [reply bytes in TCP and UDP](https://protopeek.shreyam1008.com.np/tcp-udp-exchange/).
