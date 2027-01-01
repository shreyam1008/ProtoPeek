# From a private peer to a service

> Find a Tailscale, Headscale or NetBird peer, compare direct and relay evidence, and open its address in Diagnostics, HTTP, gRPC or a route draft.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/private-networks/)

Overview: [Extensions and setup](https://protopeek.shreyam1008.com.np/extensions/)

**Stable · v0.13.0.** Filter peers and choose an address to prepare a connection or route draft. Sign-in stays with the installed client.

A private network gives devices addresses and rules for reaching one another.
Start with the client that manages the connection:
[Tailscale and TailScout](https://protopeek.shreyam1008.com.np/tailscale/),
[Tailscale with Headscale](https://protopeek.shreyam1008.com.np/tailscale-headscale/) or
[NetBird](https://protopeek.shreyam1008.com.np/netbird-connection/). Then carry a single peer address into the
workbench that can answer your question.

Use the installed Tailscale or NetBird client to find a device, then check a specific service
on that device. You can filter the peer list and carry a selected address
into a connection check, HTTP request or gRPC connection without retyping it.

## Find the right peer

1. Open **Extensions → Tailscale** or **Extensions → NetBird**. Choose **Inspect** for that
   client. The client must be installed on the computer running ProtoPeek. See
   [extension setup](https://protopeek.shreyam1008.com.np/extensions/) if the executable or daemon is unavailable.
2. Check **This device**, the tailnet or profile, and **Observed**. These are snapshots.
   Refresh after a change. ProtoPeek does not poll either client.
3. Under **Devices** (Tailscale) or **Peers** (NetBird), combine search terms with a state,
   connection or feature filter. For example, `linux 10.42` can match an OS and a Tailscale
   route on the same device. NetBird search includes networks and ICE candidates. Counts
   describe the peer details returned; the NetBird client can report a larger total.
4. Select a row and check the name and address in the detail pane. Filtering or changing pages
   keeps the selection on a visible peer. **Clear filters** returns to the full snapshot.

Tailscale **Online** describes presence. An idle peer can have an assigned DERP region without
using a relay. Check the reported connection, endpoint, last handshake and routes separately.
On NetBird, read the peer's connection type, ICE candidates and latency alongside the separate
Management, Signal, relay and DNS observations. Neither client's status proves access to a service.

## Prepare one unsent draft

Choose a reported IPv4 or IPv6 address. **Copy IP** copies only that address. A missing peer IP
cannot be replaced by an ICE endpoint, DNS name, advertised route or relay.

| Question | Shortcut | What to review next |
| --- | --- | --- |
| Which interface would carry traffic? | **Next-hop draft** | Review the bare IP and choose **Look up route**. |
| What path could traffic take? | **Path draft** | Review the destination, method, limits and probe consent before tracing. |
| Can I reach this port? | **Diagnostics draft** | Review the selected IP, port and TLS choice. Choose **Run diagnostic** to test the connection. |
| Can I call a known service? | **HTTP draft**, **HTTPS draft** or **gRPC draft** | Set the port (1–65535) and choose Plaintext or TLS. Check the address before **Send** or **Connect**. |
| Which protocol does one service speak? | **Inspect peer service** | Review the single IP and port in the inspection dialog before starting a check. |

For example, a selected `fd7a:115c:a1e0::42` on port `8443` with TLS becomes
`https://[fd7a:115c:a1e0::42]:8443/` in HTTP or `[fd7a:115c:a1e0::42]:8443` with TLS in gRPC.
The port and transport are your choices. A certificate may require a matching DNS name; review
it in the destination workbench.

The five protocol and network draft types use a one-time, in-memory handoff with the provider
and observation time. No account, key, command output or peer list goes with it. Refresh if the
observation is more than five minutes old. Opening a draft does not contact the peer. Once open,
the destination's own draft-saving settings apply. Peer searches are not saved.

## Use a MagicDNS name in a service draft

If a certificate covers a name such as
`api.lab.ts.net`, connecting by IP alone can fail hostname verification.
Under **Extensions**, search for **TailScout** to open Tailscale. Inspect the
client and filter **Devices** by **MagicDNS**. Pick the device, set `443`
and **TLS**, then select **Use MagicDNS for service drafts**. Check the
complete name before choosing **HTTPS draft**, **gRPC draft** or **Diagnostics draft**.

This option requires an assigned IP, enabled [MagicDNS](https://tailscale.com/docs/features/magicdns)
and a device name under the reported tailnet suffix. Your OS still needs to resolve it
when you connect. Check local DNS settings if that fails. The selected IP remains
the target for route drafts and peer inspection. **Last protocol**, when reported,
describes the most recent connection and can remain visible while idle.

## Client actions

- **Tailscale:** **Check peer connection** actively sends up to three native pings to the
  displayed client target. It is separate from the draft address selector. **Review exit node**
  and **Choose file for Taildrop** appear only for eligible peers. Check the recipient, path and
  effect before confirming. Cancel can stop waiting after a change or transfer has already begun.
- **Headscale:** use **Tailscale → Accounts → Headscale / custom control server**. Refresh the
  account list first. Review a separate HTTPS login without credentials, query or fragment.
  Complete registration in the native client, then refresh and verify the active account.
  Switching back also requires review. This flow does not administer the server.
- **NetBird:** use its installed client for enrollment. Reconnect and disconnect require
  a reviewed operation and an eligible daemon snapshot. If controls are disabled, follow the
  displayed client, profile, version or environment guidance.

Sign-in and elevation stay with the installed client and operating system. The two providers'
peer lists, permissions and control planes remain separate.
