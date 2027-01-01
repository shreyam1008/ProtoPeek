# Look up DNS records and compare resolvers

> Compare your system DNS answers with a chosen resolver. Read A and AAAA differences, alias limits, TTLs and response codes for a service you operate.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/dns-lookup/)

Overview: [Network diagnostics](https://protopeek.shreyam1008.com.np/network-diagnostics/)

**Stable · v0.13.0.** Explicit queries send the name to the chosen DNS server. The system resolver does not expose raw TTLs or response codes.

The [Domain Name System](https://www.rfc-editor.org/rfc/rfc1034.html) stores
typed records under names. A resolver finds those records and can cache them
for a limited time. A service name can intentionally have a private answer
inside a VPN and a public one outside it.

When a service works on one development machine but another connects to the old deployment,
compare the answers **for the same name and record type**. Start on the machine running
ProtoPeek. Its system resolver can differ from the browser's, especially with a VPN or container.

## Check the system answer first

1. Open **Network → Diagnostics → DNS records**.
   Enter the full DNS name of your service, without a scheme, port or path. For example, use
   `jobs.lab.test` for a name configured in your own test zone.
2. Select **A**, leave **DNS server** blank and choose **Run diagnostic**.
   Record the observation time and IPv4 addresses. Use **Export evidence** before changing
   modes if you need the result later. Exports can contain internal names and addresses.
3. Repeat for **AAAA** if the service has IPv6.
   A correct IPv4 answer says nothing about the IPv6 target. For a reverse lookup, choose
   **PTR** and enter an IP address instead of a name.

The OS/Go path can return addresses without exposing a TTL, response code or upstream resolver.
An unavailable TTL does not mean zero. A system `not-found` result alone cannot distinguish a
missing name from a name with no records of the requested type.

## Compare with your DNS server

Select **Compare resolvers**. Keep the name and record type fixed. Enter an approved resolver's
numeric IP, optionally with a port, such as `10.20.0.53:53` in this example lab. This sends the
question to that server as well as the system path, so keep private names within your own DNS
infrastructure. The explicit query uses UDP with TCP fallback for a truncated response.

| Example A answers | Interpretation |
| --- | --- |
| System `.21, .22`; server `.22, .21` in the same subnet | Same observed answer set. Order and TTL differences do not change that comparison. |
| System `10.20.0.21`; server `10.20.0.42` | Different observed answer sets. Compare the intended split-DNS views and recent record changes before blaming a cache. |
| System `10.20.0.21`; server times out | Inconclusive. A missing response is not an empty answer set. |

## Interpret aliases and TTLs

For **CNAME**, the system API supplies a canonical name rather than the actual alias records.
ProtoPeek marks the comparison inconclusive. Use **DNS records** with an explicit server to
inspect an alias, **SOA** or a returned TTL. The TTL is what that server reported at that time;
it is not a countdown to agreement across all caches.

If both resolvers agree, [compare IPv4 and IPv6 connections](https://protopeek.shreyam1008.com.np/connection-check/) to the
service's actual port. If they disagree, [look up the route](https://protopeek.shreyam1008.com.np/route-evidence/) for the intended
address before comparing application responses.
