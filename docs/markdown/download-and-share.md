# Send a completed download to another device

> Recover a failed HTTP download, review the saved path and checksum, then use the current-source file picker to prepare a direct transfer to another device.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/download-and-share/)

Overview: [Downloader](https://protopeek.shreyam1008.com.np/downloader/)

**Current source · v0.9 target.** Stable v0.8.0 includes both workflows. The file picker that connects Downloader to Local transfer is in current source. Sending still requires a recipient and approval.

These steps describe the current source workbench. Open **Files → Downloader → File
downloads** for an HTTP or HTTPS file. Opening the queue reads local state. The engine
starts when you choose **Start download** or **Restore saved queue**.

## Save a file

1. Paste a direct link without a username or password. Leave **Destination folder**
   blank to use the displayed default, enter an absolute path, or **Browse folders**
   on the machine running ProtoPeek.
2. For a single file, open **Advanced per-job options** to rename it or enter the
   publisher's 64-character **Expected SHA-256**. To queue several files instead,
   paste up to 32 links, one per line. Each is a separate job. Request headers and
   the User-Agent override apply to every link in that batch.
3. Select **Start download** or **Queue … downloads**. Check the engine reported at
   the top and select a row under **Transfers** to see the path, progress, connection
   count and **Integrity** evidence. If only some links were queued, the others remain
   in the form. Re-enter any required headers before submitting them again.

For a video, gallery or webpage, switch to [Media, galleries & webpages](https://protopeek.shreyam1008.com.np/media-downloads/).
The two views have separate queues. Drafts survive switching between them while you
stay in Downloader. Keep ProtoPeek running for downloads to continue after you leave.

## Use aria2 or automatic selection

On a **new queue**, automatic selection uses aria2 when available. If it is absent,
the built-in HTTP(S) engine uses one connection per transfer. No installation is
needed for that path. A stopped queue shows the preference; a running queue shows
the engine actually selected.

- **Set up aria2** opens its extension in a new tab. Use **Download settings** for
  host controls such as connections per host. The server can limit actual connections.
- To require an installed executable, finish or remove unfinished built-in jobs.
  Choose **Save queue and stop** if running, then **Choose engine**. Use `aria2c` on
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

Check the selected file's **Integrity** and path. A saved completion describes an
earlier download; it does not recheck the file on disk. A checksum marked as not
requested is not publisher verification.

Use **Choose file for local transfer…** beside **Copy path**, then select the
file in your browser. The picker opens [Local transfer](https://protopeek.shreyam1008.com.np/local-transfer/) with a
selection for review. It cannot read the displayed path for you. Enable sharing on
both devices, confirm the recipient's fingerprint and choose **Send**. The other
device must accept each file. Compare its received SHA-256 with the publisher's
digest if you need to verify the exact release.
