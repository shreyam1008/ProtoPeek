# Tailscale, TailScout and MagicDNS

> Find a Tailscale device, distinguish direct and relayed paths, and open an HTTPS or gRPC draft using the peer’s MagicDNS name in ProtoPeek.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/tailscale/)

Overview: [Extensions and setup](https://protopeek.shreyam1008.com.np/extensions/)

**Stable · v0.13.0.** Inspect the installed client and prepare a service request. TailScout remains available as a standalone native app.

[Tailscale](https://tailscale.com/docs/) connects devices in a private network called a tailnet.
The coordination service helps devices find each other and distributes network policy.
Traffic between peers is encrypted with WireGuard. Two devices can be online while a
particular application is down or a policy prevents it from accepting connections.

## Start with the device

Install the [Tailscale client](https://tailscale.com/download) on the machine running
ProtoPeek. Sign in there. In **Extensions → Tailscale**, choose **Inspect Tailscale**.
Check the account, tailnet, local addresses and observation time. Use **Devices** to
find the destination by its name, IP, OS or an advertised route.

| Connection shown | What the client observed | What to do next |
| --- | --- | --- |
| Direct | Packets travel between the two peers over UDP. | Check the service port. |
| Peer relay | Another device in the tailnet forwards the traffic. | Compare the path with a later observation. |
| DERP relay | A Tailscale relay forwards encrypted packets. | Use Diagnostics to check local connectivity. |
| Idle | There is no active path to classify. | Choose **Check peer connection** if you want to send pings. |

An assigned DERP region alone says nothing about the current path. **Last protocol**,
when present, describes the last session. See [Tailscale connection types](https://tailscale.com/docs/reference/connection-types).

## Take the service name into HTTPS

Suppose the peer has `100.64.0.25` and serves a certificate for `api.lab.ts.net`.
Select port `443`, **TLS**, then **Use MagicDNS for service drafts** if available.
Open **HTTPS draft**, check the host and add the path your service expects.
Only **Send** makes the request. **Next-hop draft** keeps the IP so you can
check the route even if name resolution is broken.

If the name fails but the IP connects, check [MagicDNS](https://tailscale.com/docs/features/magicdns)
and the OS resolver. Keep certificate verification on. If both fail, confirm the
service is listening on a reachable interface and the tailnet policy permits it.

## Coming from TailScout

[TailScout](https://tailscout.shreyam1008.com.np/) is a standalone native Tailscale
app. Search **TailScout** in ProtoPeek to find the related workbench.
Both use the installed client. No account import is needed.

| In TailScout | In ProtoPeek |
| --- | --- |
| Selected Device | **Devices** → choose a peer, then open an HTTP, gRPC or diagnostic draft |
| Accounts and Tailnets | **Accounts** → review the current profile or [add Headscale](https://protopeek.shreyam1008.com.np/tailscale-headscale/) |
| Exit Node | **Exit nodes** → review the effect on this machine before changing routes |
| Taildrop | Choose an eligible peer and review the recipient and file |
| Diagnostics | Run a client check, then compare with [service diagnostics](https://protopeek.shreyam1008.com.np/connection-check/) |

Follow the [private peer workflow](https://protopeek.shreyam1008.com.np/private-networks/) to compare service and route drafts.
For a separate, receiver-approved transfer over an existing VPN, use
[Local transfer](https://protopeek.shreyam1008.com.np/local-transfer/). For a temporary service, compare
[Serve, Funnel and Quick Tunnels](https://protopeek.shreyam1008.com.np/share-local-service/).
