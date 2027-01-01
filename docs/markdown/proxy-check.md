# Test HTTP CONNECT and SOCKS5 proxies

> Check your development proxy and distinguish a local DNS failure, a refused proxy connection, a handshake error and an accepted tunnel to your service.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/proxy-check/)

Overview: [Network diagnostics](https://protopeek.shreyam1008.com.np/network-diagnostics/)

**Stable · v0.13.0.** ProtoPeek resolves the destination locally. Proxy handshakes use plaintext to the proxy and send no application data through the tunnel.

An [HTTP CONNECT](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.3.6)
request asks a proxy to open a tunnel to a destination.
[SOCKS5](https://www.rfc-editor.org/rfc/rfc1928.html) negotiates an
authentication method before asking for a connection. A proxy can accept
the first step and decline the second.

Separate the connection to your proxy from its answer about the destination. In
**Network → Diagnostics**, the **HTTP proxy** and **SOCKS5 proxy** checks stop at the
tunnel handshake. They do not configure a system proxy or route subsequent requests through it.

## Set the two addresses

Suppose you run a local development proxy and an internal test API. Use the mode that matches
the proxy you configured, then enter the two endpoints in their respective fields.

| Field | HTTP proxy example | SOCKS5 proxy example |
| --- | --- | --- |
| Target | `jobs.lab.test:443` | `jobs.lab.test:443` |
| Proxy address | `127.0.0.1:8080` | `127.0.0.1:1080` |

`127.0.0.1` means the machine running ProtoPeek. Enter the proxy as a host and port, without
a URL scheme, path or embedded credentials. The connection **to the proxy** is plaintext
in both modes, even if the target uses HTTPS. Only supply optional credentials when that
connection is trusted. An HTTPS proxy transport is not supported by these checks.

## Locate the failed stage

Choose **Run diagnostic** and read the observations in order:

1. **Destination resolution.** ProtoPeek resolves the target locally and asks the proxy about
   one pinned numeric address. If resolution fails, a proxy that normally looks up private
   names for your application can still work. Compare [your local DNS view](https://protopeek.shreyam1008.com.np/dns-lookup/).
2. **Proxy TCP connection.** A refusal on the `proxy-tcp` row concerns the proxy address.
   Check that your proxy is running on that host and port before investigating the API.
3. **Tunnel negotiation.** An HTTP `407` is a response from the proxy, not a login prompt
   from your API. SOCKS5 uses its own greeting, authentication and connect replies. Read
   the reported stage rather than interpreting a SOCKS status as an HTTP code.

## Explain an accepted tunnel and a failed request

An accepted tunnel means the proxy reported acceptance for the displayed address. No
application payload, TLS handshake with the target or request to `/health` went through it.
If your application still fails, compare its destination, name-resolution policy and TLS
error with the test. A proxy policy for names can differ from a policy for numeric addresses.

For a separate direct observation from this host, use [Connection check](https://protopeek.shreyam1008.com.np/connection-check/).
Keep the proxy and direct results labelled when sharing them. **Export evidence** omits proxy
credentials, but the addresses can identify internal infrastructure.
