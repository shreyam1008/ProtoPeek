# Downloader

> Queue HTTP(S) downloads locally with resume and SHA-256 checks. Use the built-in engine or add aria2 for advanced transfer options.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/downloader/)

**Stable · v0.9.0.** In v0.9.0, HTTP(S) downloads work without aria2. Use an installed engine for advanced options or add the verified companion on Windows x64.

## Download a file

1. **Add one or several jobs.** Set an explicit destination and bounded per-job request options.
2. **Keep every state visible.** Pause, resume, retry, or cancel one job or the whole queue.
3. **Finish with local evidence.** See the completed path and optional expected SHA-256 result for a single job.

One URL per line creates independent jobs, not mirrors. File naming and expected SHA-256 are single-job options. Closing the browser leaves jobs running while ProtoPeek remains open.

The built-in engine uses one connection per download. Safe resume requires a strong ETag. A configured or installed aria2 enables advanced connection settings. Review [host settings](https://protopeek.shreyam1008.com.np/settings/#configure-downloader-on-the-host) before changing engines.

Check the active engine at the top of File downloads. Select a job to review its destination and integrity result before [sending the file to another device](https://protopeek.shreyam1008.com.np/file-checksums/).

**Current source:** Standard Windows x64 and Linux x64, arm64 and x86 builds include aria2. Paste a link in Downloads, check Save to and select Download. Use Share to choose the file and review the recipient.

## One-shot CLI

```sh
pp download [--output NAME] [--sha256 64_HEX] URL
```

This command runs its own HTTP(S) download session. It writes progress to stderr and the completed path to stdout. See the [pp manual](https://protopeek.shreyam1008.com.np/man/pp.1).

For [media and webpages](https://protopeek.shreyam1008.com.np/media-downloads/) choose the media view. For [direct file sharing](https://protopeek.shreyam1008.com.np/local-transfer/) enable Local transfer on both devices and [compare the checksums](https://protopeek.shreyam1008.com.np/file-checksums/).

## Task guides

- [Choose aria2 or built-in downloads](https://protopeek.shreyam1008.com.np/aria2-downloads/) — Stable · v0.9.0
- [Send a completed download to another device](https://protopeek.shreyam1008.com.np/download-and-share/) — Stable · v0.9.0
