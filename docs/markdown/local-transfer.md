# Local transfer: send files over a LAN or VPN

> Send files directly between devices with local discovery, TLS encryption and receiver approval. Compare SHA-256 or a raw IPFS content ID after delivery.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/local-transfer/)

**Stable · v0.13.0.** Select files and a destination device on an existing LAN or VPN. The recipient reviews the offer before an encrypted transfer starts.

Send a file directly between devices on a LAN or an existing VPN. Use the
workbench, a [terminal](#send-and-receive-from-a-terminal) or one of each.

Open **Files → Local transfer** on both devices. Each sharing session
lasts one hour; **Stop sharing** ends it immediately and cancels unfinished jobs.
The workbench controls require a direct loopback browser connection.

1. On the sender, select or drop up to 32 files. Remove any you don't want to send.
2. On both devices, review the suggested name and receive folder. An existing
   `Downloads` folder is suggested when available. Choose **Enable local transfer**.
   Leave the receiving view open to answer incoming offers.
3. On the sender, select a device under **Nearby devices**. Use **Find nearby** to refresh or connect
   using the receiver's address and fingerprint as described below.
4. Expand **Compare fingerprint** and check it against the receiver's **Connection details**. Names
   and discovery announcements are self-reported, not authenticated identities.
   Review the names, sizes and recipient, then select **Send**. Keep the sending view open.
5. The receiver checks the sender, file name, size and destination before choosing
   **Accept file** or **Decline** for each offer. An offer expires after two minutes.
6. Watch progress, recent speed and time remaining. Speed starts after approval
   and disappears if the transfer stalls. Completed sends include a SHA-256 match
   against the receiver's streamed digest. Incoming files show their saved path
   and a button to open the folder.

On a phone, incoming offers appear above the file picker. **Connection details**
shows the receive folder, connection text and fingerprint. The host wakes a
visible workbench when an offer arrives. Returning from a hidden tab refreshes
the list immediately. The offer timer keeps running while the tab is hidden.

You can also start from a completed file or [media download](https://protopeek.shreyam1008.com.np/media-downloads/).
Choose **Share** on the completed row in Downloads and select the
actual files in your browser. The selection stays in that tab for review. Navigating
to Local transfer does not start sharing, choose a peer or send any bytes.

Files stream directly over TLS 1.3 without staging the whole file in memory or
using the Downloader/aria2 engine. There is no bandwidth throttle. The network,
VPN route, encryption, and storage determine throughput; unlimited speed is not
possible. Four transfers may be active, and the session retains 64 recent jobs.

## Send and receive from a terminal

Use `pp share` on either device. Start on the receiving computer:

```sh
pp share receive -name Notebook -dir "$HOME/Downloads"
```

Use an existing folder. The receiver prints one `IP:port#fingerprint` per
available address. The default is TCP 53318; use `-port` to choose another.
On the sender, look for nearby receivers or use the connection text directly:

```sh
pp share nearby
pp share send -name Desktop -to "$CONNECTION" report.pdf photos.zip
```

Set `CONNECTION` to the reachable address **and** fingerprint from the receiver.
Compare the full fingerprint before sending. `nearby` listens for three seconds
and asks for nearby receivers on the LAN. For older builds or a VPN,
copy the connection from the receiving device. Neither `nearby` nor `send`
starts a file receiver.

The receiver shows a numbered offer with the sender, name and size. Type
`accept 1` or `decline 1` for offer 1. Use `cancel 1` during that transfer or
`quit` to end the session. Closing standard input also ends reception.
The sender streams up to 32 regular files in order, stopping on the first
unconfirmed delivery. Each side prints a SHA-256 and its local path on success.
Progress and prompts go to standard error. Ctrl+C stops the command.

For a paired **workbench** session, [CLI and MCP](https://protopeek.shreyam1008.com.np/ai-agents/) can check
`local_transfer_status` or cancel one job with `local_transfer_cancel` and
write access. File selection and approval stay on the participating devices.

## Compare a raw IPFS content ID

See [direct transfer and IPFS receipts](https://protopeek.shreyam1008.com.np/ipfs-content-ids/) for a worked
example, a Kubo comparison and the difference between a session fingerprint
and a content ID.

Open **SHA-256** on a completed
transfer of up to 2 MiB. Choose **Copy raw CID**. You can share this identifier
separately from the file. Compare it over a trusted channel: a match identifies
the bytes, while anyone with those bytes can generate the same ID.

To reproduce an example on a Unix shell, create a file containing exactly `abc`
without a newline. On Windows, use `[IO.File]::WriteAllBytes("$PWD/example.txt", [byte[]](97,98,99))`
for the first line. Use an empty directory to avoid replacing a file.

```sh
printf abc > example.txt
pp share cid example.txt
pp share cid -expect bafkreif2pall7dybz7vecqka3zo24irdwabwdi4wc55jznaq75q7eaavvu example.txt
```

Both commands print the same lowercase base32 CIDv1. A mismatch exits 1.
The command reads one local file. It doesn't start a receiver, contact an IPFS
gateway, advertise a block or pin content. The receipt reuses the transfer's
SHA-256. For larger files use [SHA-256 verification](https://protopeek.shreyam1008.com.np/file-checksums/).

This is a single raw block, with a `sha2-256` multihash. IPFS tools can chunk
files or attach UnixFS metadata, producing a different root CID. Compare like
with like. See [IPFS content IDs](https://docs.ipfs.tech/concepts/content-addressing/)
and [Bitswap block sizes](https://specs.ipfs.tech/bitswap-protocol/).

## LAN discovery and private networks

Nearby discovery uses IPv4 multicast `224.0.0.168:53318`; transfers use TCP 53318.
Allow those ports for ProtoPeek on the intended network if the firewall blocks
them. Guest Wi-Fi isolation and multicast filtering can prevent discovery.
ProtoPeek discovers participating transfer devices, not people or every LAN host.

For a VPN or discovery failure, open the receiver's **Connection details** and
copy a reachable `IP:port#fingerprint` connection. Open **Connect manually**, paste it into **Receiver
connection** on the sender and choose **Connect device**. IPv6 uses
`[address]:53318#fingerprint`. If the recipient disappears, find it again or
copy its latest connection and recheck the fingerprint. **Sharing on** with
a discovery warning does not mean nearby devices can discover you.
Installed Tailscale devices are available under **Extensions → Tailscale** in the
v0.7.0 layout. Earlier releases placed that workbench under Network.

Both devices need this ProtoPeek implementation. Existing Tailscale or WireGuard
routes can carry it, subject to their firewall and access policy. Multicast usually
does not cross those routes. ProtoPeek does not set up a VPN, punch through NAT,
or provide a relay. This is independent of Tailscale Taildrop and is not a
LocalSend-compatible client. LocalSend's [protocol](https://github.com/localsend/protocol)
informed the discovery → offer → streaming flow; the implementation is native Go.

## Storage, cancellation, and identity

The receiver accepts metadata before any file is saved. A single-use random token
authorizes that file's upload; unsolicited uploads are refused. Offers expire in
two minutes. TLS certificates are temporary and change when sharing restarts;
sender connections pin the selected fingerprint and reject changed certificates.

Files are written to private temporary files inside the chosen folder, flushed,
and published without overwriting an existing file. Collisions receive a suffix.
On filesystems without hard-link support, the file goes into a newly reserved
`ProtoPeek-…` subfolder. Paths are confined to the receive directory. Incomplete
and cancelled files are removed; already completed files remain. Interrupted
transfers restart from the beginning; resuming partial files is not implemented.
After an interrupted batch, confirmed files leave the sender's selection.
Review what remains before sending again. If delivery was unconfirmed, check
the receiver's saved files before retrying to avoid a duplicate.
Closing the sending view cancels its sends. A receiving session remains enabled
until stopped or expired; keep its view open to answer incoming offers.

Real two-device LAN discovery and VPN throughput still depend on the actual
interfaces, firewalls, and route and should be tested on each deployment.

## Development verification

The transport tests use real TLS listeners and real files on the test OS. They
cover accepted and empty files, collisions, rejection, cancellation and cleanup,
certificate pinning, invalid tokens, path validation, and restart. CI runs these
on Windows, Linux, and macOS, plus the Go race detector on Linux.

A single 64 MiB loopback benchmark on the development Windows machine on
15 September 2026 measured
261.85 MB/s with approximately 1.03 MB allocated during the operation (the source
buffer was allocated before timing). This is local test evidence, not a LAN/VPN
speed promise. Run `go test ./internal/localshare -run '^$' -bench
BenchmarkStreamingTransfer -benchtime=1x` to measure your machine.

The frontend remains route-lazy, without new package dependencies or an increased
startup ceiling. Dedicated feature caps and a measured aggregate allowance keep
growth visible; the current production build reports the actual chunk sizes.

## Task guides

- [Verify SHA-256 when sharing files](https://protopeek.shreyam1008.com.np/file-checksums/) — Stable · v0.13.0
- [IPFS content IDs for peer-to-peer transfers](https://protopeek.shreyam1008.com.np/ipfs-content-ids/) — Stable · v0.13.0
- [rclone folder comparisons](https://protopeek.shreyam1008.com.np/rclone/) — Stable · v0.13.0
