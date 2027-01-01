# Compare TCP and UDP replies

Use **Network → Diagnostics** for a small exchange with a test service whose wire format
you know. A TCP service reads a stream of bytes. A UDP service receives individual datagrams.
Even when both use the same port number, they are separate endpoints.

[TCP](https://www.rfc-editor.org/rfc/rfc9293.html) preserves byte order but
leaves message boundaries to the application. One write can arrive in
several reads. [UDP](https://www.rfc-editor.org/rfc/rfc768.html) preserves
datagram boundaries; delivery and ordering are up to the application.

## Check a local echo fixture

Suppose you run two echo fixtures on your own computer: a TCP server on `127.0.0.1:9001`
that echoes one line and closes, and a UDP server on `127.0.0.1:9002` that echoes one datagram.
Use the ports configured for your fixtures. ProtoPeek does not start the servers.

1. Choose **TCP exchange** and enter `127.0.0.1:9001` as the target.
   Use `host:port`, without a URL scheme. These exchanges do not negotiate TLS or construct
   an HTTP request.
2. Choose **Hex bytes** under **Payload encoding**, enter `48 69 0a` and select **Run diagnostic**.
   This sends the two letters `Hi` followed by a line feed. A matching echo shows three bytes
   sent, three received and `48690a` under **Hexadecimal bytes**.
3. Switch to **UDP exchange** and use `127.0.0.1:9002`.
   Check the encoding and payload again before running. The same three bytes now make up
   one datagram. ProtoPeek reads one reply.

In **UTF-8 text** mode, entering the literal characters `48 69 0a` sends eight bytes, including
the spaces. Use hex pairs for exact binary data. The text view replaces invalid UTF-8, so
compare hex when the reply contains bytes outside your expected encoding.

## Explain a partial or missing reply

| Observation | Interpretation |
| --- | --- |
| TCP connected, no reply | A line-based service may still be waiting for its delimiter. Check the last byte in your fixture. |
| TCP `partial`, expected bytes visible | The server may have kept the stream open. The reader saw bytes but did not observe completion before the read ended. |
| UDP `socket-open`, then timeout | The local socket opened. UDP has no delivery acknowledgement, so silence does not establish a closed port. |
| Empty payload | TCP connects and waits. UDP listens without sending even a zero-length datagram. An echo service has nothing to echo. |

Each run uses one selected address, up to 4 KiB of outgoing data and a 64 KiB reply limit.
TCP reads until the peer closes, a deadline expires or the read limit is reached. A truncation
notice means the displayed bytes are incomplete. **Export evidence** leaves out the raw request
and reply; addresses and byte counts can still identify the test.

## Choose the right next check

For address-family differences, [compare TCP connections](connection-check.md). For an
encrypted service, [check its TLS certificate](tls-certificate-check.md) before using the
[HTTP client](http-workbench.md) or [gRPC client](grpc-workbench.md). A matching echo proves
only what your echo fixture returned.
