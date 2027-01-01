# Inspect for Desktop

> Watch an app’s TCP connections and UDP sockets on Linux or Windows. Review requests from one browser tab with DevTools, the CLI or MCP.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/inspect-desktop/)

**Stable · v0.13.0.** Watch a process tree on Linux or Windows. Use a DevTools recording to review individual tab requests on any platform.

Available in [ProtoPeek v0.13.0](https://github.com/shreyam1008/ProtoPeek/releases/tag/v0.13.0).

If a desktop app slows down when you click **Sync**, start with **Desktop app**.
If a website fails when you submit a form, use **Website**. A browser may reuse one
connection for several tabs, and many sites can share one IP. The two views answer
different questions.

Open the workbench on this PC at its local loopback address, for example
`http://127.0.0.1:8844/`. If you opened ProtoPeek from another device, run `pp`
on the computer you want to inspect.

## Watch an app

1. Open **Inspect → Inspect for Desktop → Show apps**. Search by process name or PID.
   If several names match, compare their parent PIDs. Parents with children appear first.
2. Leave **Include child processes** on to follow helpers. Choose a duration or
   **One snapshot**, then select the app. Selecting it starts the observation.
3. Reproduce the action and choose **Stop**. Filter by port, peer, process or state.
   Expand a row to compare the local address, peer and owner. **Earlier only** keeps
   sockets that disappeared between readings.
4. Choose [Graph](https://protopeek.shreyam1008.com.np/http-workbench/#explore-json-as-a-graph) to search a snapshot.
   **Save JSON** exports the full observation, including PIDs and IP addresses.
   **Clear**, changing views or leaving the workbench discards its in-memory results.

![Inspect for Desktop showing a Chromium helper receiving data on three connections](https://protopeek.shreyam1008.com.np/assets/protopeek-v0.13.0-desktop-20270101.webp)

In the screenshot, Chromium’s main process is PID `2029567`. The **Owner** column
shows PID `2029599` on all three connections to the local test server. That’s a
network helper. Watching only the main process would miss all three connections.

When you know only a port, start with [This Device](https://protopeek.shreyam1008.com.np/local-listeners/) to find the
listener. A listener is a local binding, not proof of reachability. In the app view,
**connecting** and **accepting** describe observed TCP handshake states. A **listener
match** means the local address and port fit a listener in the selected tree. It
suggests an incoming connection. **Peer** by itself does not say which side opened it.

### What the operating system can tell you

| Source | Identity | Traffic |
| --- | --- | --- |
| Linux | Effective user, PID, process start ticks, executable basename or thread label, socket inode and kernel cookie where available | TCP and UDP endpoints in the visible network namespace. Linux TCP counters where supported. Restricted systems can fall back to endpoint-only procfs. |
| Windows | User SID checked locally, PID, creation time and executable basename, native IP Helper owner tables | TCP endpoints and local UDP bindings. No per-process byte totals. A bound UDP socket may only send. |
| macOS | App ownership unavailable | Use a browser export for requests, or [This Device](https://protopeek.shreyam1008.com.np/this-pc/) for aggregate interface counters. |

On Linux, **Sent** and **Received** on a row are socket lifetime TCP counters.
Watch totals include only changes between consecutive readings of measured sockets.
If a counter disappears or resets, earlier measured changes stay in the total.
The next available reading starts a new baseline.
For example, 64 KiB at the first reading and 72 KiB at the next adds 8 KiB to
the watch. A dash means unavailable. Kernel TCP counters can include retransmissions
or protocol bookkeeping. They are not HTTP body sizes or billable network usage.
Loopback traffic can appear at both ends if both processes are selected.

The creation stamp guards against PID reuse. Child membership is checked each
sample; helpers outside the current tree are not inferred from a name. Shared
descriptors seen within the tree are counted once with a representative owner.
Other processes may also use that socket. Windows rows with identical endpoints
can be indistinguishable. Browser tabs are never guessed from these records.

The workbench runs only while requested. One observation samples roughly once a
second for at most 120 seconds, with a two-second budget per read. Short connections,
the final bytes before a close, inaccessible processes and other network namespaces
can be missed. Limits include 768 listed processes, 128 in one tree, 16,384 Linux
descriptors, 4,096 sockets per source table and 256 retained rows. Partial results
are marked. There is no packet payload capture, proxy, certificate installation,
decryption or background history.

## Record one tab

**Use an existing browser.** On the page, open DevTools → **Network**, clear
the log, reload and reproduce the problem. Export a sanitized HAR. In ProtoPeek,
choose **Website → Open HAR or JSON**. A HAR can still contain private data. Only
the projected measurements go to the local workbench. Keep the original file local.

**Watch live in Chrome or Edge.** Download the browser helper ZIP from **Website**
or **Extensions**, unzip it and load that folder from **Extensions → Developer
mode → Load unpacked**. If you installed the earlier Downloads helper, reload the
updated folder. Reopen DevTools on the target tab. Choose **ProtoPeek → Start
recording**, then reload or repeat the action. Choose **Stop → Save JSON**.
Open this file in **Website**. You can uninstall the helper in the browser’s Extensions page.

The DevTools panel listens only while recording. It stops after 120 seconds or
512 finished HTTP(S) requests. It can include requests from frames, third parties
and later navigations in the inspected tab. The panel cannot recover earlier
requests, unfinished streams or individual WebSocket messages. Import accepts
up to 2,000 entries in a 16 MiB file. Non-HTTP(S) entries are skipped.

Filter by origin, method or status. Sort by duration or response size. **Known out**
and **Known in** sum recorded request and response body sizes for matching rows.
Missing sizes are unknown; cached responses may report zero. Status zero means
no HTTP status was recorded. These measurements exclude headers and do not measure
wire traffic. The export retains origins, methods, status, duration and body sizes,
excluding URL paths, credentials, query strings, headers, cookies and content.

## Terminal

```sh
pp inspect --apps
pp inspect --pid 1234 --children --seconds 30
pp inspect --pid 1234 --instance 456789 --json
pp inspect --har capture.har --json
```

Replace the PID and optional start stamp with values from `--apps`. Without
`--seconds`, the command reads once. Text output follows each sample; `--json`
returns a final report including earlier sockets. `sent` and `received` are lifetime
byte counts; `up` and `down` are measured changes. All four are decimal strings.
`first` and `last` are sample numbers. Interrupt with Ctrl+C. `--har -` reads
standard input. The long command name `protopeek` works identically.

## Paired CLI and MCP

[Pair a local client](https://protopeek.shreyam1008.com.np/ai-agents/) and use the same read-only tools over stdio
or `pp agent call`. App names, addresses and request origins will be visible to
the client. The usual bounded, in-memory agent receipts apply.

```sh
echo '{"acknowledgeLocalInspection":true}' | pp agent call desktop_inspect
echo '{"acknowledgeLocalInspection":true,"pid":1234,"instance":"456789","children":true,"seconds":5}' | pp agent call desktop_inspect
echo '{"entries":[{"origin":"https://example.org","method":"GET","status":200,"received":1024,"ms":42}]}' | pp agent call site_inspect
```

Omit `pid` to list apps. A paired watch returns one report after up to 30 seconds.
`site_inspect` groups up to 512 selected measurements within the 128 KiB argument
limit. Use the `entries` from the helper export, never a raw HAR or file path.
`sentKnown` and `receivedKnown` count the sizes actually reported for each origin.

## Evidence sources

The Linux reader uses [socket diagnostics](https://man7.org/linux/man-pages/man7/sock_diag.7.html)
and [process start time](https://man7.org/linux/man-pages/man5/proc_pid_stat.5.html).
Windows uses [IP Helper](https://learn.microsoft.com/en-us/windows/win32/api/iphlpapi/nf-iphlpapi-getextendedtcptable)
and [process times](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-getprocesstimes).
Windows [extended TCP statistics](https://learn.microsoft.com/en-us/windows/win32/api/iphlpapi/nf-iphlpapi-getpertcpconnectionestats)
can require enabling collection. ProtoPeek leaves those settings alone.
The tab panel uses the browser’s [DevTools network API](https://developer.chrome.com/docs/extensions/reference/api/devtools/network)
and never requests response content.
