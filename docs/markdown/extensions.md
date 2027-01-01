# Extensions and setup

> Find a built-in tool, install a verified CLI or media engine, or follow system setup instructions. Check what is installed and remove managed copies.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/extensions/)

**Stable · v0.13.0.** Find 40 entries, six native workbenches and 21 managed companions. Install verified tools on demand or get the optional Chrome and Edge helper.

## Find an extension

[aria2](https://protopeek.shreyam1008.com.np/aria2-downloads/) · [Caddy](https://protopeek.shreyam1008.com.np/caddy/) · [ChatGPT web](https://protopeek.shreyam1008.com.np/chatgpt-web/) · [Claude Code](https://protopeek.shreyam1008.com.np/claude-code/) · [Cloudflare Tunnel](https://protopeek.shreyam1008.com.np/cloudflare-tunnels/) · [Codex CLI](https://protopeek.shreyam1008.com.np/codex-cli/) · [Deno](https://protopeek.shreyam1008.com.np/deno/) · [dnslookup](https://protopeek.shreyam1008.com.np/dnslookup/) · [Docker](https://protopeek.shreyam1008.com.np/docker/) · [doggo](https://protopeek.shreyam1008.com.np/doggo/) · [FFmpeg](https://protopeek.shreyam1008.com.np/ffmpeg/) · [gallery-dl](https://protopeek.shreyam1008.com.np/gallery-dl/) · [Gemini CLI](https://protopeek.shreyam1008.com.np/gemini-cli/) · [Grafana](https://protopeek.shreyam1008.com.np/grafana/) · [gRPC health probe](https://protopeek.shreyam1008.com.np/grpc-health-probe/) · [grpcurl](https://protopeek.shreyam1008.com.np/grpcurl/) · [jq](https://protopeek.shreyam1008.com.np/jq/) · [k6](https://protopeek.shreyam1008.com.np/k6/) · [kubectl](https://protopeek.shreyam1008.com.np/kubectl/) · [LM Studio](https://protopeek.shreyam1008.com.np/lm-studio/) · [NATS CLI](https://protopeek.shreyam1008.com.np/nats-cli/) · [NetBird](https://protopeek.shreyam1008.com.np/netbird-connection/) · [ngrok](https://protopeek.shreyam1008.com.np/ngrok/) · [Nmap](https://protopeek.shreyam1008.com.np/nmap/) · [oha](https://protopeek.shreyam1008.com.np/oha/) · [Ollama](https://protopeek.shreyam1008.com.np/ollama/) · [OpenCode](https://protopeek.shreyam1008.com.np/opencode/) · [OpenSSH](https://protopeek.shreyam1008.com.np/openssh/) · [OpenSSL](https://protopeek.shreyam1008.com.np/openssl/) · [OpenTelemetry Collector](https://protopeek.shreyam1008.com.np/opentelemetry-collector/) · [Podman](https://protopeek.shreyam1008.com.np/podman/) · [Prometheus](https://protopeek.shreyam1008.com.np/prometheus/) · [rclone](https://protopeek.shreyam1008.com.np/rclone/) · [Tailscale](https://protopeek.shreyam1008.com.np/tailscale/) · [Vegeta](https://protopeek.shreyam1008.com.np/vegeta/) · [websocat](https://protopeek.shreyam1008.com.np/websocat/) · [Wireshark capture](https://protopeek.shreyam1008.com.np/wireshark/) · [xh](https://protopeek.shreyam1008.com.np/xh/) · [yq](https://protopeek.shreyam1008.com.np/yq/) · [yt-dlp](https://protopeek.shreyam1008.com.np/yt-dlp/)

**ProtoPeek v0.13.0** has **40 entries**, six native workbenches and
**21 managed companions**, including kubectl. Availability depends on the host
operating system and architecture. Native-client/account acceptance remains separate.

## Start with what you need

Use the [extension index](https://protopeek.shreyam1008.com.np/docs/#extension-index)
to look up a name, read a worked example and check the vendor documentation.
For example, compare [Docker port mappings](https://protopeek.shreyam1008.com.np/docker/) with
[Podman](https://protopeek.shreyam1008.com.np/podman/), check a [Prometheus target](https://protopeek.shreyam1008.com.np/prometheus/)
or try [jq on a local JSON response](https://protopeek.shreyam1008.com.np/jq/).

Open **Extensions** or use **Find anything**. Try `filter JSON`, `gallery album`
or `get kubectl`. Search results take you to a tool without installing it.

**In v0.11.0:** The Extension store shows versions, download sizes
and actions together on each card. Exact names come first in search. Pin favorites to
move them to the top when browsing, or select **Pinned** to see just those tools.
**On PATH** means ProtoPeek found an external copy. **Installed** filters to the
copies you can remove here. In a managed tool's details, expand **Manage in the terminal**
to copy the corresponding `pp extensions` commands.

For a webpage that loads files after opening, search for `browser` in **Extensions**.
Expand **Capture from a tab** to get the optional [Chrome or Edge helper](https://protopeek.shreyam1008.com.np/media-downloads/#capture-from-a-tab).
Use its popup for download links or its [DevTools panel](https://protopeek.shreyam1008.com.np/inspect-desktop/#record-one-tab)
to record request status, timing and known body sizes for one tab.
The browser manages this helper separately from the host's tool inventory.

1. **Built-in tools** opens shortcuts to tasks that work straight away. **Included** means
   a companion is already supplied. For example, start a download to prepare included aria2 offline.
2. Filter by **Managed** and check the size next to **Get**. Select **Get** once to download
   and verify that package on the ProtoPeek host. **Details** shows its version and source.
3. Choose **Open** or **Open in Files** to use a workbench. For a standalone CLI, choose
   **Use in terminal** and copy the command. ProtoPeek keeps your PATH unchanged.
4. To free space, select **Installed**, choose **Remove** and **Confirm remove**. This checks
   the managed copy before deleting it. Stop jobs using the tool first. Downloads and external
   installations stay in place.

Use **Setup** for tools with an external installer, daemon, driver or account. Pin the
entries you use to keep them at the top. Pins and manual setup-platform choices store
only catalog and platform IDs in this browser, without addresses, credentials, pairing data or results.

The current library makes **one local inventory request**. It reads installation metadata,
checks the aria2 cache when present and looks for supported helpers on PATH. It does not
open the media queue, poll, fetch packages or load every guide. Use **Refresh local status**
after changing tools outside the app. An **Installed** row shows presence; opening a
standalone tool's details verifies the executable. Use **Check PATH** to look for a separate
Caddy or kubectl installation. Choose **Check this host** on a guided entry for a local availability observation.
It checks this process’s PATH and reviewed fixed locations without executing the selected tool.
aria2 may also read and verify an existing cached bundle checksum. Detection does not start a process,
scan, capture, sign-in flow, model download or service. Cancelling a slow check detaches the browser;
an OS filesystem lookup already waiting may still finish.

Choose **Guide** to walk through the controls and prerequisites of the selected tool.
Standard v0.13.0 builds include aria2 on Windows x64 and Linux x64, arm64 and x86.
Start a download to prepare it offline. For earlier lightweight Windows
releases such as v0.9.0, the Store package builder included the verified
offline ZIP inside the MSIX. See the
[offline build instructions](https://github.com/shreyam1008/ProtoPeek/blob/master/internal/bundledaria2/README.md#optional-windows-x64-lightweight-local-preview).

Setup applies to the **machine running ProtoPeek**, which may differ from the machine displaying
your browser. A remote server or container needs its own accessible tools. Guidance uses the host
operating system and points to official installation instructions.

## Manage a local companion

In **Downloads**, choose a media format and use **Get** for yt-dlp, gallery-dl, Deno or FFmpeg where supported.
Video setup lists the missing helpers included in its combined size. Installations continue
as you filter or move between workbenches in the same tab. **Cancel download** stops the
request. Refresh to see what finished, including helpers that installed first. Each helper
has its own **Remove** action. See [Media downloads](https://protopeek.shreyam1008.com.np/media-downloads/).

In **Cloudflare Tunnel**, **Get** installs the pinned cloudflared connector on Windows x64,
Linux amd64/arm64 or macOS amd64/arm64. Open the workbench to inspect it. Starting a Quick
Tunnel is a separate action on Windows and Linux. Temporary publishing remains unavailable on macOS.

Open **aria2** to inspect its cache. Stop Downloader before choosing **Remove cache**.
Removing a verified extraction keeps the embedded copy available for next use.
To skip extraction, choose [Use built-in HTTP only](https://protopeek.shreyam1008.com.np/aria2-downloads/#use-only-built-in-http).
**Repair** quarantines changed files and prepares a verified copy. A
lightweight Windows x64 build may download a replacement archive. Files offers
**Repair setup** for partial media installations when the remaining files can be verified.

The terminal uses the same local installation; status, install and remove return JSON:

```sh
pp extensions status --json
pp extensions status jq
pp extensions install jq
pp extensions run jq --version
pp extensions remove jq
```

The library offers 15 standalone tools: grpcurl, Caddy, jq, yq, doggo, k6, xh, rclone,
Vegeta, NATS CLI, websocat, oha, dnslookup, gRPC health probe and kubectl. The other six
managed companions are aria2, cloudflared and the four media tools.

For Kubernetes, **Get** installs only the pinned kubectl client (1.37.4).
`pp extensions run kubectl version --client` checks its version without a cluster.
Choose a version compatible with your cluster and configure access separately.

Inventory covers all managed companions. Run a standalone tool with `pp extensions run grpcurl --help`, replacing `grpcurl` with its ID. This forwards the companion's input, output and exit status. Media installs can add missing supported helpers for yt-dlp. CLI media changes require the Files queue to be free. If the workbench owns the queue, use Files there or close the workbench before the CLI operation. A paired agent can inspect this inventory with `managed_tools`.

To contribute a standalone companion, submit a pull request to the [community catalog](https://github.com/shreyam1008/ProtoPeek/tree/master/internal/communitytools). Its JSON Schema defines the entry format, and the contribution guide explains pinned packages, licensing and platform verification.

## Six native workbenches

**Native workbench** means a bounded operational adapter with its own evidence and action
controls. It does not prove that your installed tool, account, permissions or endpoint are ready.

| Group | Tool | What it enables | Existing workbench |
| --- | --- | --- | --- |
| Optional services | Tailscale | Installed-client peers, accounts, connection diagnostics, reviewed local controls and Taildrop | `/network/tailnet` |
| Optional services | Cloudflare Tunnel | Local `cloudflared` service, configuration and route evidence, with guarded service controls | `/tunnels` |
| Optional services | NetBird | Native installed-client evidence and bounded reviewed actions; account setup stays in NetBird | `/extensions/netbird` |
| Network tools | Wireshark capture | A bounded live capture through the installed `dumpcap` executable | `/network/packets?mode=live` |
| Network tools | Nmap | Bounded TCP connect or light service detection with explicit scope | `/network/nmap` |
| Transfers | aria2 | An optional engine for resumable HTTP(S) downloads and advanced connection settings | `/downloader` |

Choose the tool name to see requirements and supported actions. For a VPN client, capture driver or externally managed CLI, use the listed vendor installer or host package manager, then return to the entry and check the host.

<a id="fourteen-guided-entries"></a>
## Guided tools and clients

These entries are setup and handoff paths.
Command examples are static text to review, copy and run yourself; opening a guide does not start
services or authenticate with vendors. Caddy and kubectl work with either the managed CLI or an
external installation on PATH.

| Entry | Integration level | Useful next step |
| --- | --- | --- |
| [Caddy](https://caddyserver.com/docs/install) | Command guide | Inspect existing loopback reverse-proxy upstreams through an unsent HTTP draft; no Caddy config writes |
| [ngrok](https://ngrok.com/download) | Command guide | Review a public endpoint recipe requiring your vendor account; no ProtoPeek-owned tunnel |
| [OpenSSH](https://www.openssh.org/portable.html) | Command guide | Start your own authorized loopback-only forward, then inspect its local HTTP endpoint |
| [Docker](https://docs.docker.com/get-started/get-docker/) | Command guide | Find an existing container’s host-mapped port, then prepare an HTTP request |
| [Podman](https://podman.io/docs/installation) | Command guide | Inspect your own container mapping; macOS/Windows also need their native Podman machine |
| [kubectl](https://kubernetes.io/docs/tasks/tools/) | Command guide | Review an authorized loopback port-forward; cluster/context/namespace stay user-owned |
| [OpenSSL](https://docs.openssl.org/master/man1/openssl/) | Command guide | Compare native certificate/TLS observations; built-in TLS diagnostics remain available |
| [Codex CLI](https://learn.chatgpt.com/docs/codex/cli) | MCP setup | Merge a generated local MCP fragment from AI agent setup |
| [Claude Code](https://code.claude.com/docs/en/mcp) | MCP setup | Merge the fragment, then review and approve `protopeek` in your trusted project |
| [Gemini CLI](https://geminicli.com/docs/tools/mcp-server/) | MCP setup | Merge the `mcpServers` fragment; if folder trust is enabled, trust your project before connecting |
| [OpenCode](https://opencode.ai/docs/mcp-servers/) | MCP setup | Merge the local command-array and `environment` fragment |
| [Ollama](https://docs.ollama.com/api/introduction) | Endpoint guide | Prepare an unsent loopback `/api/tags` request for your running local server |
| [LM Studio](https://lmstudio.ai/docs/developer/openai-compat) | Endpoint guide | Prepare an unsent loopback `/v1/models` request for your running local server |
| [ChatGPT web](https://help.openai.com/en/articles/11487775-connected-apps-in-chatgpt) | External link | Open a companion guide and fixed prompt containing no service evidence |

Every example endpoint is an **unsent draft**. Verify the actual host port before Send; a
forwarded, guest or container port can differ from its host mapping. **Never publish the Caddy
admin port or the Ollama/LM Studio model-server ports.** Caddy’s example reads
`GET /reverse_proxy/upstreams`, not the full `/config/` document. The guide does not create a
reverse proxy or change its configuration. Use the existing reviewed publishing workbench for
supported exposure operations, with its explicit audience and native acceptance requirements.

For AI clients, [pair the local workbench](https://protopeek.shreyam1008.com.np/ai-agents/) through `127.0.0.1`, choose the client
format, and merge the generated fragment into its named configuration file. Do not replace
unrelated settings or paste a pairing token into chat. Formats were checked against vendor docs
on 23 October 2026; actual installed-client and account acceptance remain separate.

ChatGPT **web** does not read local Codex configuration, and this library supplies no direct
web stdio connector, hosted account or public MCP relay. Its fixed companion prompt contains no
addresses, headers or results. The Codex CLI entry covers the separate local stdio workflow;
ChatGPT web does not read that configuration. Ollama/LM Studio installation, model download/loading
and server startup are separate native actions; no model is downloaded by opening this library.

## Check a local service

These three endpoint guides prepare local HTTP requests. Search for the tool, choose **Set up**, check the
host, port and path, then **Open HTTP draft**. Only **Send** contacts the service.

| Tool | Example GET | What to look for |
| --- | --- | --- |
| Prometheus | `http://127.0.0.1:9090/-/ready` | HTTP 200 means the server can serve queries. Check scrape targets separately. |
| Grafana | `http://127.0.0.1:3000/api/health` | Check the JSON `database` field. Data sources have their own checks. |
| OpenTelemetry Collector | `http://127.0.0.1:13133/` | Requires the `health_check` extension under `service.extensions`. Check telemetry delivery separately. |

`pp extensions list` prints these examples and the catalog offline. The three services
use external installations; **Check this host** only locates their CLI.

## Read the status accurately

| Status | Meaning |
| --- | --- |
| Not checked | No availability observation was requested for this entry. |
| Detected | An executable was found in a supported location. It has not been run by this check. |
| Included | This build supplies the tool as a fallback; another installation may take priority. |
| Installed | A managed copy is present. ProtoPeek checks its contents before use or removal. |
| On PATH | An external executable was found. ProtoPeek cannot remove that copy. |
| Needs attention | Inspect the affected files. Repair is offered only for supported recovery paths. |
| Not found | The named CLI was not found on this process’s PATH or the listed locations; this is not proof the application is uninstalled. |
| Unavailable | Detection could not be completed on this host. Read the reported reason. |

**Detected does not mean ready.** Tailscale can still need sign-in, a service can be stopped, and
dumpcap can lack capture permission. Open the relevant workbench for its actual capabilities and
observations. Installation detection and operational evidence remain separate.

Checks describe the CLI and locations searched. If you installed a tool after starting ProtoPeek,
restart ProtoPeek so its process receives the updated PATH, then check again. LM Studio checks
the `lms` CLI rather than declaring whether its desktop app is installed. ChatGPT web is an
external link and has no executable check.

Slow filesystem lookups share two slots, including the legacy six-tool API. A busy host check
returns HTTP `429` with retry guidance. Cancel stops waiting (`499`); a lookup already inside
the OS retains its slot until it returns. Static catalog metadata and ChatGPT’s external
guidance remain available without filesystem slots. On macOS, native workbenches retain their
own supported executable locations; keeping Homebrew’s `bin` directory on ProtoPeek’s PATH
lets the native tool and its availability check use the same command.

## Tailscale and Cloudflare Tunnel

Install Tailscale using its [official download page](https://tailscale.com/download) and the
[Windows](https://tailscale.com/docs/install/windows), [macOS](https://tailscale.com/docs/install/mac),
or [Linux](https://tailscale.com/docs/install/linux) instructions. Complete sign-in through the
installed Tailscale client, then open its ProtoPeek workbench and choose **Inspect Tailscale**.
ProtoPeek uses the installed client; it does not provide the private-network service itself.

Use Cloudflare's [cloudflared downloads](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/)
for the tunnel connector. Its ProtoPeek workbench inspects the local host and canonical service.
Use the pinned cloudflared companion from Extensions or your installed connector. Sign-in and
account setup take place in Cloudflare. Configuration writes require the supported user-owned
canonical file, a fresh revision and explicit review.
See the [Cloudflare Tunnel guide](https://protopeek.shreyam1008.com.np/cloudflare-tunnels/) for supported controls and configuration
authority. Wrangler and Docker availability are diagnostic details, not additional working adapters.

The Tailscale workbench retains its separate Headscale HTTPS login-server flow; this library
does not administer a Headscale server. Use [NetBird’s official installation guide](https://docs.netbird.io/get-started/install)
for its native client and daemon, complete sign-in there, then inspect it through the NetBird
workbench. Temporary Serve/Funnel/Quick Tunnel sessions have their own reviewed audience and
lifecycle controls. v0.7.0 foreground publishing uses its guarded Windows/Linux path;
macOS foreground publishing remains unavailable.

## Capture setup

Install [Wireshark](https://www.wireshark.org/download.html), which supplies the
[dumpcap capture utility](https://www.wireshark.org/docs/man-pages/dumpcap.html). ProtoPeek uses
dumpcap for bounded local captures; Wireshark remains useful for deeper analysis of original files.

- **Windows:** live capture needs [Npcap](https://npcap.com/#download). The
  [Wireshark installer includes Npcap setup](https://www.wireshark.org/docs/wsug_html_chunked/ChBuildInstallWinInstall.html).
  Capture access can still depend on the driver's permission settings.
- **macOS:** follow Wireshark's [ChmodBPF installation instructions](https://www.wireshark.org/docs/wsug_html_chunked/ChBuildInstallOSXInstall.html)
  for capture access, and make dumpcap accessible to the ProtoPeek host.
- **Linux:** use the distribution's Wireshark packages and the official
  [capture permission guidance](https://wiki.wireshark.org/CaptureSetup/CapturePrivileges).

ProtoPeek does not install drivers or change capture permissions. After setup, open the capture
workbench to inspect available interfaces. An explicit **Start capture** action begins a bounded
run. It observes traffic visible to the selected interface, not every packet on the network.
Live capture acceptance still depends on the host's driver and permission setup.

## Nmap and aria2

Use the [official Nmap download and installation guide](https://nmap.org/download.html), then open
its workbench and review the target and ports. ProtoPeek supports bounded TCP connect and light
service detection. These modes use ordinary TCP sockets; executable detection does not run a scan.
See [Nmap scope and evidence limits](https://protopeek.shreyam1008.com.np/network-workbench/#installed-nmap-in-current-source).

Advanced downloads use [aria2](https://aria2.github.io/) from a configured executable or PATH
when available, then the included engine. Lightweight builds on Windows x64 can install a verified companion or use its adjacent offline ZIP.
[Official aria2 releases](https://github.com/aria2/aria2/releases).

Check **Files → Downloads** for the selected engine. The built-in HTTP(S) engine uses one
connection per download and cannot overwrite existing files. Safe resume requires a strong ETag;
when unavailable, partial data is preserved. Existing aria2 sessions remain separate, with their
advanced connection and allocation options.

### Recovering interrupted or changed files

Stop active jobs and close other ProtoPeek processes before repairing or removing a companion. If a media file fails verification, Files and the CLI give the affected version folder. Move that folder to a location you control after inspecting its contents, then retry setup. Repair keeps modified aria2 data in a separate quarantine location. An interrupted install can leave staging files in the tool's cache or configuration folder. You can review these manually after closing ProtoPeek. Keep unknown files until you identify them.

## What stays in the core

HTTP and gRPC inspection, this-device evidence, Nearby devices, built-in TCP port checks,
supported native hop tracing, saved network maps and bounded capture-file reading work without
these optional tools. Opening a PCAP/PCAPNG file stays under **Network → Packets** and does not
require Wireshark, dumpcap or Npcap.

Headscale administration and integrated sign-in/elevation remain outside these adapters. Managed
companions are installed only when requested. Existing [AI agent setup](https://protopeek.shreyam1008.com.np/ai-agents/) remains under Settings; a setup
entry does not require a new ProtoPeek plugin or background service.

## Task guides

- [Add a Headscale account in Tailscale](https://protopeek.shreyam1008.com.np/tailscale-headscale/) — Stable · v0.13.0
- [Check a NetBird peer connection](https://protopeek.shreyam1008.com.np/netbird-connection/) — Stable · v0.13.0
- [From a private peer to a service](https://protopeek.shreyam1008.com.np/private-networks/) — Stable · v0.13.0
- [Tailscale, TailScout and MagicDNS](https://protopeek.shreyam1008.com.np/tailscale/) — Stable · v0.13.0
- [Prometheus readiness and scrape health](https://protopeek.shreyam1008.com.np/prometheus/) — Stable · v0.13.0
- [Grafana health and data sources](https://protopeek.shreyam1008.com.np/grafana/) — Stable · v0.13.0
- [OpenTelemetry Collector health checks](https://protopeek.shreyam1008.com.np/opentelemetry-collector/) — Stable · v0.13.0
- [Caddy reverse proxy upstreams](https://protopeek.shreyam1008.com.np/caddy/) — Stable · v0.13.0
- [Docker published ports and localhost](https://protopeek.shreyam1008.com.np/docker/) — Stable · v0.13.0
- [Podman ports and rootless containers](https://protopeek.shreyam1008.com.np/podman/) — Stable · v0.13.0
- [kubectl port-forward for Kubernetes Services](https://protopeek.shreyam1008.com.np/kubectl/) — Stable · v0.13.0
- [ngrok endpoints for a local demo](https://protopeek.shreyam1008.com.np/ngrok/) — Stable · v0.13.0
- [OpenSSH local port forwarding](https://protopeek.shreyam1008.com.np/openssh/) — Stable · v0.13.0
- [NATS CLI subjects and subscriptions](https://protopeek.shreyam1008.com.np/nats-cli/) — Stable · v0.13.0
