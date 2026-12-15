# Downloader

> Paste a link to download a file, choose media from a page or capture links from Chrome or Edge. Track progress and verify SHA-256 in one local queue.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/downloader/)

**Stable · v0.10.0.** Pasting stays local. Check link requests the page. Some sites need an optional media tool.

## Download a file

1. **Paste a link.** Press Enter for one direct file or Ctrl/⌘ + Enter for up to 32 links, one per line.
2. **Pick files from a page.** Check link lists images, video, audio and files. Filter the list, select the items you want and choose Download selected.
3. **Find the result.** Expand a completed job to see its path and optional SHA-256 result. Open the folder or select a file to share.

One URL per line creates independent jobs, not mirrors. File naming and expected SHA-256 are single-job options. Closing the browser leaves jobs running while ProtoPeek remains open.

The built-in engine uses one connection per download. Safe resume requires a strong ETag. A configured or installed aria2 enables advanced connection settings. Review [host settings](https://protopeek.shreyam1008.com.np/settings/#configure-downloader-on-the-host) before changing engines.

Check the active engine beside New download. Select a job to review its destination and integrity result before [sending the file to another device](https://protopeek.shreyam1008.com.np/file-checksums/).

Pasting stays local. Check link requests the page. Use Save as to choose the format. For links loaded in Chrome or Edge, try [Capture from a tab](https://protopeek.shreyam1008.com.np/media-downloads/#capture-from-a-tab). Choose a desktop folder, watch speed and ETA in one queue, then Open folder or Share. Each media job gets a folder named by host, date and ID. Standard Windows x64 and Linux x64, arm64 and x86 builds include aria2. Choose Use built-in HTTP only to skip extraction.

## One-shot CLI

```sh
pp download "$URL"
pp download -inspect "$PAGE"
pp download -as images -start 1 -end 3 "$PAGE"
pp download -as audio "$VIDEO"
```

This command runs its own HTTP(S) download session. It writes progress to stderr and the completed path to stdout. See the [pp manual](https://protopeek.shreyam1008.com.np/man/pp.1).

Use `-dir`, `-choose-folder`, `-open-folder` and [media and webpage modes](https://protopeek.shreyam1008.com.np/media-downloads/) with `-as`. Control a running queue via `download_inspect` and `download_add` in the [paired CLI or MCP](https://protopeek.shreyam1008.com.np/ai-agents/).

For [direct file sharing](https://protopeek.shreyam1008.com.np/local-transfer/) enable Local transfer on both devices and [compare the checksums](https://protopeek.shreyam1008.com.np/file-checksums/). In the terminal run `pp share receive` on the receiver. On the sender, use `pp share nearby`, check the receiver's fingerprint, then run `pp share send -to "$CONNECTION" build.zip`. Approve each offer on the receiver.

## Task guides

- [Choose aria2 or built-in downloads](https://protopeek.shreyam1008.com.np/aria2-downloads/) — Stable · v0.10.0
- [Send a completed download to another device](https://protopeek.shreyam1008.com.np/download-and-share/) — Stable · v0.10.0
