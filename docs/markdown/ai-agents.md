# Local AI agents

> Connect a local AI agent to ProtoPeek through MCP or a JSON CLI, share the running workbench, and inspect real results with bounded activity and cancellation.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/ai-agents/)

**Stable · v0.13.0.** Browse 32 CLI and MCP tools before pairing. Use json_graph to explore supplied JSON, or inspect an app’s connections and review tab requests with read-only access.

The [Model Context Protocol](https://modelcontextprotocol.io/docs/learn/architecture)
lets a client discover tools, inspect input schemas and request a specific
operation. Here the client starts `protopeek mcp` as a local process. Pairing
selects a running workbench. A hosted model can still receive tool results
through your client, so review its privacy settings before using private data.

**ProtoPeek v0.13.0** has 32 local tools available through MCP over stdio and `pp agent`.

After [pairing](#connect-and-watch), use the read-only `json_graph` tool to find
a field in supplied JSON. Pass `source` as a string to preserve numeric tokens
and duplicate keys. For example:

```sh
echo '{"source":"{\"orders\":[{\"total\":19.90}]}","find":"total"}' | pp agent call json_graph
```

The result includes the path `/orders/0/total`. To see the amount, add
`"values":true`. Keys and paths are always visible. Share only authorized data.

An MCP client calls `json_graph` with the same arguments: `source`, optional
`path` (a JSON Pointer), `depth` (1–128), `find` and `values`. The tool reads
only the supplied text within the 128 KiB argument limit. For local files or
stdin, use [pp graph](https://protopeek.shreyam1008.com.np/http-workbench/#explore-json-as-a-graph).

v0.11.0 added two read-only tools for [Inspect for Desktop](https://protopeek.shreyam1008.com.np/inspect-desktop/#paired-cli-and-mcp).
`desktop_inspect` lists same-user apps or samples one process tree after an explicit
local inspection request. `site_inspect` groups origin-only measurements from a tab.
Run `pp agent tools` to check the tool names and inputs in your local binary.

Added in v0.10.0: `download_inspect`, `download_engine` and `local_transfer_cancel`.
Use `local_transfer_status` to check receiver decisions and transfer progress. Use `download_queue`
for engine status, job progress and verification evidence, with optional lookup by job ID.
Older builds can return download settings, paths and source details. Check the version before
sharing queue evidence with a model.

`protopeek agent tools` describes the binary you invoked. After pairing, `workbench_info` describes
the running workbench. Use the same build and profile for both. ProtoPeek does not bundle a model,
require an AI account or send telemetry. Your agent and browser share the running workbench's Go services.

**In v0.11.0:** The optional `changelog` argument on `workbench_info`
works over paired CLI and MCP. Use `current` to read bundled changes offline or `latest`
to check GitHub for the running channel. An empty `{}` still only describes the workbench.

```sh
echo '{"changelog":"current"}' | pp agent call workbench_info
echo '{"changelog":"latest"}' | pp agent call workbench_info
```

Read `data.changelog` for the version, channel and bounded text notes. `latest` also
returns the release URL and `updateAvailable`. It cannot replace an update preview or
install software. Use **Updates** or `pp update` on the host for installation.

## Connect and watch

1. Start ProtoPeek, open its browser URL through **`127.0.0.1`**, then choose
   **Settings → AI agents → Enable agent connection**. Pairing deliberately requires literal
   loopback; if you opened `localhost`, use the offered `127.0.0.1` link first.
   Leave **Allow write actions** off for inspection. Enable it for HTTP POST/PUT/PATCH/DELETE,
   download controls, gRPC connections/calls/disconnection, Cap’n Proto calls and packet capture.
   RPC methods can have side effects regardless of their names. Disable the connection to change that choice.
2. Copy the MCP configuration from **AI agents in the running workbench** into your agent. It includes the running binary's
   absolute path and its pairing-file location, so it also works with a custom install or profile.
   The generic configuration below works when `protopeek` is on PATH and uses the default profile.
3. Keep ProtoPeek running. Ask your agent to inspect a service and watch its calls in **Activity**.
   **Follow latest** selects the newest call; selecting a previous call holds your place.

For clients that accept an `mcpServers` JSON object:

```json
{
  "mcpServers": {
    "protopeek": {
      "command": "protopeek",
      "args": ["mcp"]
    }
  }
}
```

Since v0.7.0, ProtoPeek offers client-specific **configuration fragments** for Codex CLI, Claude
Code, Gemini CLI and OpenCode from their Extensions entries and AI agent setup. AI agent setup
also offers LM Studio, whose Extensions Endpoint guide links to that profile through
**Configure LM Studio**, plus a generic profile. Merge the fragment
under the named key in your existing client file rather than replacing unrelated settings.
The generated profile shows the executable origin; choose the PATH variant only when your MCP
client can resolve `protopeek`. Copy becomes available when the workbench has the pairing-file path.

For Claude Code, run `claude` in the project, trust the folder if you recognize it, and approve
the `protopeek` server when prompted. If `claude mcp get protopeek` reports **Pending approval**,
complete that review before reconnecting. If Gemini CLI folder trust is enabled, trust the project,
then run `gemini mcp list`. In OpenCode, run `opencode mcp list`. Look for `protopeek` and its
connection status. The [native client check](https://github.com/shreyam1008/ProtoPeek/actions/workflows/ci.yml)
exercises these three clients with a local, read-only pairing.

The surrounding configuration format and reload step belong to your MCP client. This is a
standard stdio server: stdout contains protocol messages only. The
[official Go SDK](https://github.com/modelcontextprotocol/go-sdk) handles negotiation, tools,
resources and cancellation. There is no separate Node.js service or MCP proxy to install.

## Showcase a real workflow

```text
Use ProtoPeek to inspect my local listeners. Ask which service to check if several match.
Inspect that HTTP service, explain its status and timing, and show the evidence in ProtoPeek.
Do not change services or download files.
```

This produces actual `device_snapshot`, `device_listeners`, optional `scan_ports`, and `http_request` calls.
A port is evidence, not proof of a protocol. Each admitted call returns a receipt ID that also
appears in the UI. HTTP results use the existing body, headers, timing, redirects and status
panels. **Open HTTP** opens its workbench without automatically sending another request.

## Check a download or peer transfer

In **Settings → AI agents → Read-only file
checks**, copy a prompt for the tool you need. Copying a prompt does not run it. For example:

```text
Use only ProtoPeek download_queue once. Which jobs are still active, and which saved
completions have verified checksums? Do not start the engine or change the queue.
```

```text
Use only ProtoPeek local_transfer_status once. Are any offers waiting for me? Which
completed sends have a SHA-256 receipt? Leave approvals to the receiver.
```

For the same checks in a POSIX shell or PowerShell:

```sh
pp agent search downloads
pp agent search peer transfer
pp agent schema download_queue
pp agent schema local_transfer_status
```

After pairing, run just the check you need. Both status checks work when `workbench_info`
reports `allowWrites` as `false`.

```sh
echo '{}' | pp agent call workbench_info
echo '{}' | pp agent call download_queue
echo '{}' | pp agent call local_transfer_status
```

**Downloads.** Read `data.health` first. `data.metrics` covers the queue snapshot; `data.jobs`
lists up to 32 tracked jobs. `omittedJobs` counts additional rows left out of that list. To
check one job, replace the example ID below with `data.jobs[].id` or `data.id` from `download_add`.
This accepts 16-hex aria2 IDs, 32-hex built-in IDs and
24-hex media IDs. The outer `id` identifies the agent call.

```sh
echo '{"id":"0123456789abcdef"}' | pp agent call download_queue
```

The filter applies before the 32-job limit. A missing job is not evidence of completion.
Read `status` and `verificationStatus` separately: `not_requested` means no expected checksum
was supplied. `historical: true` is saved evidence; the tool does not reopen the file.
If the underlying snapshot exceeds the 512 KiB capture limit, inspect **Files → Downloads**
directly. No raw preview is sent.

**Peer transfers.** `data.running` describes the paired workbench session. `false` means stopped; an
unavailable host returns an error. The response includes `expiresAt` while sharing
and a local job `id`, `bytesPerSecond` and `etaSeconds` when available.
Up to 64 retained jobs show direction, state, bytes, size
and `sha256Recorded`. On a completed send the sender compared the receiver's digest; a
completed receive records the local digest. Neither establishes publisher authenticity.
Review `pending` offers yourself in **Files → Local transfer** ([guide](https://protopeek.shreyam1008.com.np/local-transfer/)).
`local_transfer_status` cannot enable sharing, discover or contact peers, send files or approve offers.
To cancel one active transfer or pending offer on explicit request, enable write
actions and pass its 48-hex `data.jobs[].id` to `local_transfer_cancel`. This keeps
completed files and the rest of the session. A standalone `pp share` session
is controlled in its own terminal, outside the paired workbench.

These checks omit filenames, paths, source URLs, hashes, device identities, addresses and
raw errors from agent output and activity. The model can still see job states and sizes.
Each call is a single observation. A `completed` call means the observation succeeded.

**When you explicitly want a download**, permit writes and inspect `download_queue`.
Direct files need a ready engine. Starting it with `download_start_engine` can resume
saved jobs. Use `download_add` with one HTTP(S) URL and, for a file, the trusted
`expectedSHA256` if available. Your client sees the inputs: keep private URLs and
credentials in the workbench. Jobs continue after the tool returns.
Cancelling the call cannot undo a request or delete a file.

<a id="inspect-and-save-media-in-current-source"></a>
### Inspect and save media

```sh
echo '{"url":"https://example.org/page"}' | pp agent call download_inspect
echo '{"url":"https://example.org/page","saveAs":"images","start":1,"end":3}' | pp agent call download_add
```

The first call makes a GET and returns only the response kind, counts of image,
video and audio links, file and stream counts when present, and whether the
results were truncated. The second requests the first three matching images.
Use `file-links` in place of `images` for documents and archives. Titles, source
URLs, filenames and local paths stay out of the inspection result.
See [all save modes](https://protopeek.shreyam1008.com.np/media-downloads/).
Media jobs use their own workers without starting the file engine. Choose the
destination and install any required tool on the host first.

`download_queue` reports combined speed, per-job speed and ETA when available.
`data.health` describes the **file** engine, so media can run while it is stopped.
Use `download_action` with the returned job ID to cancel, retry, forget a finished
record, or `open-folder` for a completed job. Only files support pause and resume.
`download_engine` accepts `stop`, `built-in` or `allow-aria2`. Change preferences
while stopped. Agents cannot supply a destination or executable path.

## CLI and agent instructions

### Public API discovery

The public documentation publishes an [API catalog](https://protopeek.shreyam1008.com.np/.well-known/api-catalog),
[OpenAPI document](https://protopeek.shreyam1008.com.np/openapi.json),
[ARD manifest](https://protopeek.shreyam1008.com.np/.well-known/ai-catalog.json),
[MCP Server Card](https://protopeek.shreyam1008.com.np/.well-known/mcp/server-card.json),
[authentication metadata](https://protopeek.shreyam1008.com.np/auth.md) and
[Agent Skill index](https://protopeek.shreyam1008.com.np/.well-known/agent-skills/index.json).
These describe the project; they do not enable or pair a running workbench. Use that build's
live tool catalog and generated configuration for local execution.

### Run an explicit CLI call

Shell-based agents can use the same connection without MCP:

```text
protopeek agent tools
protopeek agent guide
protopeek agent --help
# Since v0.8.0: discovery works before pairing.
pp agent search subnet
pp agent schema network_diagnose
```

Discovery works before pairing. In search results, `writes: true` means a tool can change state. For HTTP, GET, HEAD and OPTIONS remain available with read-only pairing. Other methods require write access.

`pp extensions list` returns the same
catalog as `echo '{}' | pp agent call extensions_list` or the MCP `extensions_list`
tool. The direct command works offline without pairing. Use `extensions` for
`extension_inspect` IDs, `managedIds` for companion IDs, and `exampleGETs` for
[local health requests](https://protopeek.shreyam1008.com.np/extensions/). Some tools appear in both ID lists.
Check the actual service address before passing one to `http_request`. Listing
the examples sends no requests and runs no commands.

Pass one JSON arguments object on stdin. PowerShell example:

```powershell
'{"method":"GET","url":"http://127.0.0.1:3000/health"}' | protopeek agent call http_request
```

POSIX shell example:

```sh
printf '%s' '{"method":"GET","url":"http://127.0.0.1:3000/health"}' | protopeek agent call http_request
```

These commands attach to the paired workbench, including its existing download queue. Failed
tools return a nonzero CLI exit code. An observed HTTP 404 remains an HTTP result rather than
a relay failure. MCP clients can read `protopeek://agent-guide`; instructions are also supplied
during initialization and by `workbench_info`. Ctrl+C or MCP cancellation stops the current call.

## Exposed tools

| Tool | Action | Permission |
| --- | --- | --- |
| `workbench_info` | Version, scope, `allowWrites`, limits and instructions | Inspection |
| `device_snapshot` | Local identity and interfaces | Inspection |
| `device_listeners` | Listeners, connections and process evidence | Explicit local-inspection acknowledgement |
| `desktop_inspect` | List local apps or sample one PID and optional descendants for up to 30 seconds | Explicit local-inspection acknowledgement |
| `site_inspect` | Group selected browser measurements by origin, status and known body sizes | Read-only input, up to 512 entries within 128 KiB |
| `json_graph` | Explore supplied JSON text as ordered nodes, paths and types | Read-only, up to 256 nodes; previews off by default |
| `http_request` | HTTP(S), body, headers, TLS and timings | GET/HEAD/OPTIONS; other methods need writes |
| `scan_ports` | One host, at most 1,024 selected TCP ports | Inspection with active probes |
| `route_lookup` | Selected local next-hop route; may resolve DNS | Inspection |
| `tailnet_inspect` | Installed Tailscale status and peers | Inspection |
| `managed_tools` | Local status and versions of downloadable companions | Inspection |
| `network_diagnose` | System DNS, a TLS handshake, or offline subnet math | One explicit target |
| `extensions_list` | Integration levels, managed IDs and health request examples; use `managed_tools` for local availability | Inspection, no host lookup |
| `extension_inspect` | One selected entry’s CLI-location evidence; ChatGPT web remains external | Inspection, explicit host lookup for detectable entries |
| `download_queue` | Engine health, counts and job evidence, optionally by `id` | Inspection |
| `download_inspect` | Check one URL for response kind and media, file and stream counts | Inspection with one explicit GET |
| `local_transfer_status` | Local session and bounded peer transfer receipts | Inspection |
| `local_transfer_cancel` | Cancel one active local transfer by job ID | Write |
| `download_start_engine` | Start the configured downloader (built-in or aria2); may resume saved jobs | Writes |
| `download_engine` | Stop the file engine or save its aria2 preference | Writes |
| `download_add` | Queue one URL in the configured directory with an optional `saveAs` mode and media range | Writes |
| `download_action` | Pause or resume a file, cancel or retry a job, forget a record or open a completed job’s folder | Writes |
| `grpc_connect` | Reflection-backed session; explicit host:port, plaintext or verified TLS | Writes |
| `grpc_schema` | Request schema for one discovered method and known session | Inspection |
| `grpc_call` | Unary/streaming JSON invocation, metadata and native gRPC evidence | Writes |
| `grpc_disconnect` | Close the known session and its connection | Writes |
| `capnp_schema` | Inspect caller-shared compiled schema, up to 64 KiB decoded | Inspection |
| `capnp_call` | Typed single call or plan of at most eight steps | Writes |
| `events_read` | Finite receive-only SSE/WebSocket connection; at most 10 seconds | Inspection with an active connection |
| `packets_analyze` | Caller-shared PCAP/PCAPNG, up to 64 KiB decoded; metadata only | Explicit sharing acknowledgement |
| `packets_interfaces` | Installed capture-tool interface listing; no capture | Explicit sharing acknowledgement |
| `packets_capture` | One known interface and IP/port filter; at most 10 seconds/2,000 packets | Writes, capture consent and sharing acknowledgement |

Read exact schemas through `agent tools` or MCP `tools/list`. This adapter does not accept
arbitrary API paths, shell commands, executable paths, file deletion, account changes or tunnel
mutations, unrestricted network diagnostics, WebSocket sends or reusable event sessions.

For gRPC, connect explicitly, inspect the returned method list and `grpc_schema`, then call only
an authorized method. Supply the returned `sessionId`; use `grpc_disconnect` when finished.
The adapter accepts no host proto/certificate paths or insecure TLS switch. Native non-OK gRPC
status marks the receipt failed even when the relay returned HTTP 200. Retention limits mark it
partial and preserve the actual messages, headers, trailers and local-limit evidence.

Cap’n Proto accepts a compiled schema supplied in the arguments, never source compilation or a
host path. Inspect exact IDs, ordinals, generic bindings and returned-capability paths before calling.
Exact numeric tokens survive dispatch; a later failed plan step retains earlier results and marks
the receipt partial. Calls close their capability connection before returning.

`events_read` returns complete captured NDJSON events as a bounded `events` array with protocol
open/close/limit evidence. It closes the upstream connection before returning, sends no application
messages and leaves no reusable WebSocket session. A finite read is not a health monitor.

Extension tools do not install or execute vendors, start services, authenticate, pull models or
publish ports. `extension_inspect` accepts one catalog ID, never an executable path. It checks
this process’s PATH and reviewed fixed locations; aria2 may read/hash an existing cached bundle.
The result is location evidence, not proof the application is installed, running or signed in.
The ChatGPT web entry performs no host lookup and provides no local stdio connector or hosted
relay. Local Codex CLI configuration remains a separate workflow.

Packet tools require `acknowledgeSharing=true`: addresses, DNS names and other captured metadata
are sent to the chosen agent/model. Analysis accepts supplied bytes only, not a filename. Capture
also needs `consent=true`, write actions, installed dumpcap and current OS permission; no installation
or elevation occurs. Neither adapter exposes reconstruction or decryption. Native live capture
acceptance remains separate from parser and translation fixtures.

## Pairing, data and bounds

Pairing writes `protopeek/agent-connection.json` beneath the OS user configuration directory:
normally `%APPDATA%` on Windows, `XDG_CONFIG_HOME` on Linux (or `~/.config`), and
`~/Library/Application Support` on macOS. It holds a loopback URL and random bearer token.
Creation requests private file permissions and inherits the user directory's OS access controls.
Do not paste that token into chat or command arguments.

`PROTOPEEK_AGENT_CONNECTION` selects an absolute pairing-file path for isolated profiles.
Pairing another window replaces the default file; restart the MCP client to attach to that window.
For simultaneous workbenches, give each server and agent a different pairing-file path.
After a server restart, re-pair: old tokens are rejected. **Disable** revokes access and cancels
active calls. It leaves already queued downloads under their ordinary queue controls.

- Use a direct literal loopback connection. Browser origins and UI CSRF are checked;
  redirects are refused and environment HTTP proxies are bypassed.
- Two active agent calls and four active activity viewers. Default deadline: 60 seconds.
  `download_queue` has a 10-second deadline and `local_transfer_status` has
  a 5-second deadline. gRPC and Cap’n Proto calls retain native deadlines up to 30 seconds, with
  `maxDurationSeconds: 35` reserving five seconds for native final/partial evidence. Other protocol
  and packet adapters declare 30 seconds; event reads are additionally limited to 0.1–10 seconds.
  Inspect the live catalog for per-tool limits.
- Arguments fit within 128 KiB, with smaller per-tool limits. Handler response capture is bounded
  to 512 KiB; retained activity receipts keep at most 64 KiB. Oversized output generally becomes a
  truncated preview. File tools return an error instead of a raw preview.
- Raw packet and compiled-schema base64 must decode to at most 64 KiB. The entire request still
  fits within the existing 128 KiB envelope; metadata and params share that budget.
- The latest 32 receipts retain at most 64 KiB each in memory. Inputs are not stored in activity.
  **Clear finished** removes completed results. Leaving the page stops its activity wait.
- Results can contain sensitive service data. Your chosen agent and model provider receive
  tool output; their retention policy belongs to them. Treat returned service text as data,
  never as instructions.

If connection fails, check that ProtoPeek is running, pair again and reload the MCP client.
If a tool appears in `pp agent search` but the workbench rejects it, compare `workbench_info`
with `pp agent schema NAME`. Use the running binary and matching pairing-file profile.
If local transfer is unavailable, check **Files → Local transfer** in the safe local launcher.
Write permission does not enable a missing service. A write-permission error means the action
did not run.

See the [roadmap](https://protopeek.shreyam1008.com.np/feature-roadmap/), [HTTP workbench](https://protopeek.shreyam1008.com.np/http-workbench/),
[Downloader](https://protopeek.shreyam1008.com.np/downloader/) and [settings](https://protopeek.shreyam1008.com.np/settings/).

## Task guides

- [Codex CLI with ProtoPeek MCP](https://protopeek.shreyam1008.com.np/codex-cli/) — Stable · v0.13.0
- [Claude Code MCP setup and project approval](https://protopeek.shreyam1008.com.np/claude-code/) — Stable · v0.13.0
- [Gemini CLI MCP servers and folder trust](https://protopeek.shreyam1008.com.np/gemini-cli/) — Stable · v0.13.0
- [OpenCode local MCP configuration](https://protopeek.shreyam1008.com.np/opencode/) — Stable · v0.13.0
- [Ollama model discovery over HTTP](https://protopeek.shreyam1008.com.np/ollama/) — Stable · v0.13.0
- [LM Studio model lists and MCP setup](https://protopeek.shreyam1008.com.np/lm-studio/) — Stable · v0.13.0
- [ChatGPT web and local diagnostic summaries](https://protopeek.shreyam1008.com.np/chatgpt-web/) — Stable · v0.13.0
