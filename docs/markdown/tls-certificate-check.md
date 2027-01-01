# Check a TLS certificate chain

> Check certificate names, issuer, expiry and SHA-256 fingerprint. Compare received and verified chains, test SNI by IP and use a private CA for one run.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/tls-certificate-check/)

Overview: [Network diagnostics](https://protopeek.shreyam1008.com.np/network-diagnostics/)

**Stable · v0.13.0.** Verification stays enabled. The private CA input is held in memory and never installed or exported.

[TLS](https://www.rfc-editor.org/rfc/rfc8446.html) protects data in transit.
During the handshake a client can authenticate a server by checking its
certificate against a trusted issuer and the intended service name. A
development certificate for `localhost` may lack an entry for `127.0.0.1`,
even when both destinations reach the same listener.

Use **Network → Diagnostics → TLS certificates** to check a service's identity and trust
before sending an HTTP request or RPC. The important distinction is between **what the server
sent** and **what the client could verify**.

## Check a development certificate by name

Suppose your HTTPS service is configured for `jobs.lab.test` on port `8443`. Enter
`jobs.lab.test:8443`, then choose **Run diagnostic**. Check the remote address and the
reported identity. Leave **Server name** blank to use the target host.

To check a particular instance listening locally, enter `127.0.0.1:8443` and set **TLS identity
and trust → Server name** to `jobs.lab.test`. This connects to the selected IP while supplying
the DNS name for TLS server name indication (SNI) and certificate verification. Without the
override, the certificate would need an IP address entry matching `127.0.0.1`.

## Compare the two chains

Open **Received certificates** and **Verified chain**. Compare the leaf certificate's names,
issuer, validity dates, serial and SHA-256 fingerprint with your deployment record.

| What you see | What it can mean |
| --- | --- |
| Received leaf and intermediate; verified chain also includes a root | The verifier found a trust anchor locally. The server normally need not send the root. |
| A leaf is visible but the verified chain is empty | Read the verification error. A missing intermediate, untrusted issuer, wrong name or expired certificate can all prevent a verified chain. |
| No received certificate | Check the TCP result and TLS handshake error first. The exchange may have ended before a certificate was available. |

A display-limit warning means the rendered certificate details are incomplete. It does not
mean verification used a shortened chain.

## Test a private CA without installing it

For a service issued by your organization's CA, first record the system-trust result. Add its
trusted **CA certificate** in PEM format under **TLS identity and trust**, keep the target
and name fixed, and run again. Use the certificate, never a private key. This augments trust
for the check without installing the CA. Clear the input before a system-only comparison.
An exported result omits the CA input but can still disclose internal names.

## Interpret the negotiated protocol

`h2` in ALPN means the peers agreed on HTTP/2 over TLS. It does not show that a gRPC method
exists. No negotiated ALPN alone is not a certificate error. Check [gRPC schema access](https://protopeek.shreyam1008.com.np/grpc-reflection/)
or the [actual HTTP response](https://protopeek.shreyam1008.com.np/http-workbench/). For QUIC, use the separate
[HTTP/3 check](https://protopeek.shreyam1008.com.np/http3-check/).
