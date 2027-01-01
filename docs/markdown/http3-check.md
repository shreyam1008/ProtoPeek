# Check HTTP/3 over QUIC

> Test HTTP/3 without TCP fallback. Read the QUIC handshake, TLS version, h3 negotiation and HEAD status separately, including redirects and 405 responses.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/http3-check/)

Overview: [Network diagnostics](https://protopeek.shreyam1008.com.np/network-diagnostics/)

**Stable · v0.13.0.** The diagnostic sends HEAD /, even for a URL with another path. It does not follow redirects or fall back to TCP.

[HTTP/3](https://www.rfc-editor.org/rfc/rfc9114.html) maps requests and
responses onto [QUIC](https://www.rfc-editor.org/rfc/rfc9000.html) streams
over UDP. [HTTP/2](https://www.rfc-editor.org/rfc/rfc9113.html) multiplexes
streams on a TCP connection. The same host and port can therefore produce
different results on networks with different UDP policies.

An ordinary HTTPS request can succeed over TCP while the same service fails over QUIC.
Use **Network → Diagnostics → HTTP/3 over QUIC** when you need a result that cannot silently
fall back to HTTP/2 or HTTP/1.1.

## Test one origin

1. Enter your own HTTP/3 origin, for example `https://jobs.lab.test:8443`.
   Use the port where you configured QUIC. Reaching TCP port 8443 does not establish that
   UDP traffic reaches a QUIC listener on the same number.
2. Review **TLS identity and trust**.
   The target name is the default identity. If your lab uses a private CA, supply its PEM
   certificate for this check. HTTP/3 uses TLS 1.3 and offers `h3`.
3. Choose **Run diagnostic**.
   Inspect **Remote / socket bind**, the QUIC and TLS versions, ALPN, handshake time and
   HTTP status. The local bind may be unspecified. It is not the selected route's source IP.

ProtoPeek pins one resolved destination, opens one verified QUIC connection and sends
**`HEAD /`** on it. Even if you enter `/v1/jobs/42`, only the root is checked. There is no
0-RTT request, automatic redirect or TCP fallback. Response headers and body are not retained.

## Read a 405 as two results

Imagine the result shows `h3`, a completed handshake and HTTP `405`. Your service returned
an HTTP/3 response. It did not allow `HEAD` at `/`. Those findings are compatible.

| Result | Next step |
| --- | --- |
| No negotiated version | Check the resolved address, the UDP listener on your server and the configured TLS identity. A timeout alone cannot identify the cause. |
| Verified handshake, no complete response | Compare the time with your server's request log and check how it handles `HEAD /`. |
| `301` or `302` | The origin responded. The redirect destination was not tested. |
| `200` or `204` | The root answered this method. A different path or authenticated operation remains untested. |

## Choose a useful comparison

For the actual application path use [Inspect → HTTP](https://protopeek.shreyam1008.com.np/http-workbench/) and record the
protocol it reports. That request is independent; it does not reuse this QUIC connection.
For HTTPS over TCP, [TLS certificates](https://protopeek.shreyam1008.com.np/tls-certificate-check/) can show `h2` negotiation.

## Check a cleartext HTTP/2 endpoint

If your development server deliberately uses HTTP/2 without TLS, choose **Cleartext HTTP/2**
and enter its host and port, for example `localhost:8081`. This mode assumes h2c prior
knowledge. It starts with the HTTP/2 preface instead of negotiating an HTTP/1.1 Upgrade.

Look for the server's SETTINGS and a matching PING acknowledgement. A server configured
only for HTTPS or Upgrade can reject this exchange even if it supports HTTP/2 in that
configuration. No request stream is opened, so there is no HTTP status to compare with
the HTTP/3 `HEAD /` result.
