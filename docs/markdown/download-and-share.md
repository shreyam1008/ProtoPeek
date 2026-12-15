# Send a completed download to another device

> Retry an HTTP download, check the saved path and SHA-256, then send the file directly to another device on your LAN or VPN with the recipient’s approval.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/download-and-share/)

Overview: [Downloader](https://protopeek.shreyam1008.com.np/downloader/)

**Stable · v0.9.0.** Select the saved file in your browser and confirm the intended device. The recipient must approve the transfer.

Open **Files → Downloader → Downloads** for an HTTP or HTTPS file.
These steps describe current source. In v0.9.0, **Downloads** is called **File downloads**,
**Options** is **Advanced per-job options** and **Download** is **Start download**.
Opening the queue reads local state. Starting a download or restoring a saved queue starts the engine.

## Save a file

1. Paste a direct link without a username or password. Check **Save to**.
   Keep the default, enter an absolute path, or **Browse folders**
   on the machine running ProtoPeek.
2. For a single file, open **Options** to rename it or enter the
   publisher's 64-character **Expected SHA-256**. To queue several files instead,
   paste up to 32 links, one per line. Each is a separate job. Request headers and
   the User-Agent override apply to every link in that batch.
3. Select **Download** (or **Queue** for several links), or press Ctrl/⌘ + Enter.
   Check the engine beside **Options** and expand a row to see the path, progress, connection
   count and **SHA-256** result. If only some links were queued, the others remain
   in the form. Re-enter any required headers before submitting them again.

For a video, gallery or webpage, switch to [Media](https://protopeek.shreyam1008.com.np/media-downloads/).
The two views have separate queues. Drafts survive switching between them while you
stay in Downloader. Keep ProtoPeek running for downloads to continue after you leave.

## Use aria2 or automatic selection

Standard current-source builds for Windows x64 and Linux x64, arm64 and x86 include
aria2. **aria2 included** means it is available, not running. Automatic selection checks
your configured executable, then PATH, then the embedded copy. If none is available,
a new queue uses built-in HTTP(S) with one connection per transfer. Unfinished built-in jobs
stay on that engine. When it starts, the label shows the actual engine.

- Select the engine label, then **Manage aria2** to inspect or repair the cache.
  Use **Download settings** to limit connections per host. The server can also limit connections.
- To require an installed executable, finish or remove unfinished built-in jobs.
  Open the engine label and choose **Save queue and stop** if running. Use `aria2c` on
  the host's PATH or enter its full executable path and choose **Require aria2**.
  Saving the preference alone does not launch it.
- **Use automatic** clears the explicit path. It does not force the built-in engine.
  An existing aria2 session still needs aria2. If the explicit path conflicts with
  unfinished built-in jobs, switch back to automatic and **Restore saved queue** to
  finish them first.

## Recover a transfer

**Live progress** refreshes moving jobs while the view is visible. Use **Refresh
Downloader state** for a manual check. A read failure can leave the last known jobs
visible; retry the connection before acting on them.

Filter by **Paused** to resume jobs or **Failed** to review errors. A built-in
**Retry** can resume when safe or preserve the old partial and start over. If exact
options are unavailable, enter a new link and any required headers. **Remove job**
removes a failed job from the queue. **Remove history** on a completed job and
**Forget record only** under **Preserved partial files** keep files on disk.

## Send the result

Check the selected file's **SHA-256** result and path. A saved completion describes an
earlier download; it does not recheck the file on disk. A checksum marked as not
requested is not publisher verification.

Use **Share** on the completed row, then select the
file in your browser. The picker opens [Local transfer](https://protopeek.shreyam1008.com.np/local-transfer/) with a
selection for review. It cannot read the displayed path for you. Enable sharing on
both devices, confirm the recipient's fingerprint and choose **Send**. The other
device must accept each file. Compare its received SHA-256 with the publisher's
digest if you need to verify the exact release.
