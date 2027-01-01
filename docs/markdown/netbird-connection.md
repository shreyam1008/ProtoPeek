# Check a NetBird peer connection

> Compare a NetBird peer’s connection type, ICE candidates and relay with Management and Signal status. Find out why reconnect may be unavailable.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/netbird-connection/)

Overview: [Extensions and setup](https://protopeek.shreyam1008.com.np/extensions/)

**Stable · v0.13.0.** Inspect the installed NetBird client on demand. Reconnect requires an eligible saved profile. Enrollment stays in the native client.

[NetBird](https://docs.netbird.io/) connects devices with an encrypted
WireGuard network. A management service distributes peer information and
access rules. The local client reports how it reaches each peer. For example,
a database may have a private address that remains stable as its host moves
between Wi-Fi networks.

The NetBird client can report a working connection to Management while a particular peer
is disconnected. It can also list an available relay while your traffic goes directly to
that peer. Check the peer's own **Connection** value to tell these cases apart.

## Read one client snapshot

1. Open **Extensions → NetBird** and choose **Inspect NetBird**.
   Use a direct loopback browser connection. ProtoPeek reads the installed client on
   the computer running ProtoPeek. Use the [official client](https://docs.netbird.io/get-started/install)
   for installation and sign-in.
2. Check the daemon state, profile, assigned address and observation time.
   **Management** describes the client's connection to the service that distributes network
   configuration. **Signal** helps peers establish connections. Neither reports the result
   of a request to your application.
3. Under **Peers**, find your device by name or assigned IP and select its row.
   Compare **State** and **Connection** with the selected peer's ICE candidates, endpoints,
   relay and latency. Choose **Refresh NetBird** after a change; inspection does not poll.

## Tell a direct path from a relayed path

Suppose `build.lab.test` has an assigned NetBird address of `100.64.0.2`. Here are three
possible observations of that same peer:

| Peer evidence | What it tells you |
| --- | --- |
| Connected, `P2P`, ICE `host` / `srflx` | The client reports a direct path. One candidate is a local interface address and the other is an address observed by a server during connection setup. A relay marked Available elsewhere is not evidence of relay use. |
| Connected, relayed, a relay endpoint reported | The client reports a path through a relay. Compare the native latency before and after a network change. This value is not HTTP response time. |
| Disconnected or connection type not reported | Leave the current path unknown. A previous byte count or an available relay cannot fill in the missing observation. |

Use the peer's assigned IP or service name for application checks. ICE endpoints describe
how the clients communicate and can include unrelated ports. If an IP works but the name
does not, check **DNS groups** for the expected domain and enabled servers, then
[compare DNS answers](https://protopeek.shreyam1008.com.np/dns-lookup/) using resolvers intended for that private name.

## Why is reconnect unavailable?

**Review reconnect** is for an **Idle** daemon with a reported saved profile and stable
NetBird CLI and daemon versions of at least `0.81.3`. For example, a `0.81.3` CLI paired
with a `0.81.2` daemon does not qualify. If the daemon is already **Connected** or
**Connecting**, the available action is **Review disconnect**. Disconnecting interrupts
this computer's private connections.

If ProtoPeek lists excluded `NB_*` or `WT_*` environment variables, it read the default
local daemon without those overrides and disabled both controls. Verify the intended
profile in the native client. For the default daemon, restart ProtoPeek without the
overrides and inspect again.

For an eligible profile, confirm **Reconnect saved profile**, then refresh and check that
specific peer again. If you cancel while waiting, inspect before retrying: the daemon
may already have accepted the operation.

To check your own application, use its known address in the [HTTP workbench](https://protopeek.shreyam1008.com.np/http-workbench/).
You can also [prepare an unsent draft from a peer](https://protopeek.shreyam1008.com.np/private-networks/).
