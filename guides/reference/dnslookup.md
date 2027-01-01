# dnslookup and encrypted DNS transports

[dnslookup](https://github.com/ameshkov/dnslookup) can send DNS questions over
several transports, including DNS over HTTPS and DNS over TLS. It's useful
when a browser and an operating system appear to resolve a name differently.

## Establish a baseline

Use [Compare resolvers](../dns-lookup.md) to check your system answer and a
specific DNS server. Record the query name, type, time and address set.
Install **dnslookup** under **Extensions** and check the command's options with
`pp extensions run dnslookup --help`.

## Vary one transport

If your own test resolver listens on loopback, `pp extensions run dnslookup api.test 127.0.0.1`
queries it directly. For a resolver you administer with a documented HTTPS
endpoint, use its full HTTPS URL as the second argument. Keep private names
off public resolvers. Check the trust chain if HTTPS fails before a DNS answer.

Compare the reply codes as well as the records. A transport error differs
from `NXDOMAIN`, which is an answer about the name. See [DNS over HTTPS](https://www.rfc-editor.org/rfc/rfc8484.html)
and [TLS certificate checks](../tls-certificate-check.md).
