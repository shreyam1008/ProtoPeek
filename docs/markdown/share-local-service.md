# Share a local service temporarily

> Choose a private tailnet demo or a public endpoint, review a loopback origin, check HTTPS and stop a temporary sharing session on Windows or Linux.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/share-local-service/)

Overview: [Manage Cloudflare Tunnel locally](https://protopeek.shreyam1008.com.np/cloudflare-tunnels/)

**Stable · v0.13.0.** Foreground sharing needs a compatible native client on Windows or Linux. Leaving the page does not stop an accepted session.

For a short review of your own development app, decide who should be able to reach it
before choosing a connector. In **Extensions → Share a local service**, Tailscale Serve is
private to your tailnet under its access policy. Tailscale Funnel and Cloudflare Quick Tunnel
create public endpoints.

Review the provider's requirements for [Serve](https://tailscale.com/docs/features/tailscale-serve),
[Funnel](https://tailscale.com/docs/features/tailscale-funnel) or
[Quick Tunnels](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/).
An existing named tunnel has its own lifecycle and configuration. See
[Cloudflare Tunnel](https://protopeek.shreyam1008.com.np/cloudflare-tunnels/) before changing a persistent route.

## Choose an audience

| Goal | Option | Prerequisite |
| --- | --- | --- |
| Let a teammate on your existing tailnet review a test page | Tailscale Serve | A signed-in Tailscale client and policy allowing the intended access |
| Share a deliberately public demo through Tailscale | Tailscale Funnel | A supported client and a tailnet configured to allow Funnel |
| Give a disposable public demo a temporary URL | Cloudflare Quick Tunnel | A compatible `cloudflared` executable and access to the provider |

Use a dedicated demo origin without private data or administrative controls. A temporary
URL does not add authentication. For a private review, check the existing tailnet policy
rather than switching to a public mode when a teammate cannot connect. The
[private peer guide](https://protopeek.shreyam1008.com.np/private-networks/) explains how to read client state and try a
connection from another device.

## Review a five-minute private session

1. Verify the demo locally in [Inspect → HTTP](https://protopeek.shreyam1008.com.np/http-workbench/). For example, check
   `http://127.0.0.1:8080/` on the machine running ProtoPeek. Review the whole origin,
   not just the page you plan to show.
2. Choose **Private · Tailscale Serve**, enter the loopback origin with an explicit port,
   and set the duration to five minutes. The supported range is 1–60 minutes. The published
   HTTPS port is separate from the app's local port.
3. Choose **Review session**. Check the audience, command, duration and origin TCP result.
   A TCP connection does not verify the app content. If the preview is correct, choose
   **Share with my tailnet** for the displayed duration.

## Verify and stop

Use **Check session** to observe startup. Once the session is running, **Check endpoint HTTPS**
makes a separate verified HEAD request without following redirects. A response confirms an
HTTPS exchange from this host. Check the intended view from the reviewer's authorized device
as well; its access policy can differ.

Leaving the page or cancelling a browser wait can leave an accepted session running.
Choose **Stop owned session**, then check cleanup. If cleanup is unconfirmed, verify the
remaining state with your native client before starting another session. ProtoPeek does
not own rules another process created.

## Check platform support

ProtoPeek supports these foreground sessions on Windows and Linux with compatible native
tools. Linux requires the direct vendor Go executable; wrapper scripts are not supported.
macOS foreground sharing is unavailable. Provider sign-in and policy changes stay with the
provider. See [native lifecycle requirements](https://protopeek.shreyam1008.com.np/cloudflare-tunnels/#temporary-sharing-with-an-explicit-audience)
and [local connector setup](https://protopeek.shreyam1008.com.np/extensions/#tailscale-and-cloudflare-tunnel).
