# OpenSSL and TLS certificate checks

[OpenSSL](https://openssl-library.org/) includes a TLS client called `s_client`.
It helps explain which certificate chain a server sends and which trust store a
particular client uses. The ProtoPeek TLS check works independently of OpenSSL.

## Compare the same connection

Start with [TLS certificate diagnostics](../tls-certificate-check.md). Record
the hostname, selected address, port, certificate names and verification result.
Then open **Extensions → OpenSSL** and use `openssl version` to identify the
external CLI before reviewing its example.

## Separate server selection from verification

In [s_client](https://docs.openssl.org/master/man1/openssl-s_client/),
`-servername` supplies the name for server selection. `-verify_hostname`
checks the identity in the certificate. A completed handshake alone can coexist
with a verification error. Check the final verification result.

When the two clients disagree, compare the IP family, hostname, chain, local
clock and trusted roots. One client can use a separate CA bundle. Keep
verification enabled while resolving the discrepancy.
