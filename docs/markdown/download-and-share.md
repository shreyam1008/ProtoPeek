# Send a completed download to another device

> Retry an HTTP download, check the saved path and SHA-256, then send the file directly to another device on your LAN or VPN with the recipient’s approval.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/download-and-share/)

Overview: [Downloader](https://protopeek.shreyam1008.com.np/downloader/)

**Stable · v0.9.0.** Select the saved file in your browser and confirm the intended device. The recipient must approve the transfer.

In current source, open **Files → Downloads**, paste an HTTP(S) link and press
Enter. Files, videos, audio, galleries and webpages share the same destination
control and queue. Opening Downloads reads local state. In v0.9.0, use the separate
**File downloads** and **Media, galleries & webpages** views.

## Choose what to save

Pasting does not contact the site. Direct files start on Enter, including images,
video and audio. **Auto detect** suggests video for supported sites and `.m3u8`
or `.mpd` streams, audio for music links, and gallery for recognized albums.
Change **Save as** to override it. For a one-use link, choose **Original file**
and download directly: checking a link makes a separate GET.

For obvious HTML or directory links, Enter runs **Check link**. For other pages,
choose it yourself. Filter by type, tick the files you want, then choose
**Download … selected**. Selected links use the destination folder but do not
inherit custom headers, User-Agent, name or checksum. **Use video** opens a
stream in video setup. **Use HTML** switches to saving the page itself.

Missing something that appears after the page loads? Open **Missing media? →
Capture from a tab** or get the [optional browser helper](https://protopeek.shreyam1008.com.np/media-downloads/#capture-from-a-tab)
from Extensions.

## Save a file

1. Paste a direct link without a username or password. Check **Save to**.
   Keep the default, enter an absolute path, or use **Browse folders** to pick a
   directory on the computer running ProtoPeek. If the system picker is unavailable,
   the workbench lists local folders. **Open folder** opens the destination in the
   desktop file manager. On a completed row it opens that job’s folder.
2. For a single file, open **Options** to rename it or enter the
   publisher's 64-character **Expected SHA-256**. To queue several files instead,
   paste up to 32 links, one per line. Each is a separate job. Request headers and
   the User-Agent override apply to every link in that batch.
3. Press Enter for one link or Ctrl/⌘ + Enter for a batch. Shift + Enter adds
   another line. You can also select **Download** or **Queue**.
   Check the engine beside **New download** and expand a row to see the path, progress, connection
   count and **SHA-256** result. If only some links were queued, the others remain
   in the form. Re-enter any required headers before submitting them again.

On a desktop the queue stays beside the form. On a phone the form folds down
after submission. Tap **Paste a link** to bring back the format and folder controls.
Use **Find file** to narrow the list by name, then filter by state. The totals
above the filters still describe all work in progress.

The graph shows the last 30 combined speed readings. The queue estimates time
left from the slowest concurrent job. It omits that estimate while jobs are
queued, processing, stalled or missing a reliable estimate. Each active row reports its
own speed and estimated time left when known. For separate video and audio streams,
Downloads counts both toward the current item, then shows **Processing** while
merging or extracting. Some tools only report a final size. Keep ProtoPeek running
for work to continue after you leave.

## Use aria2 or automatic selection

Standard current-source builds for Windows x64 and Linux x64, arm64 and x86 include
aria2. **aria2 included** means it is available, not running. Automatic selection checks
your configured executable, then PATH, then the embedded copy. If none is available,
a new queue uses built-in HTTP(S) with one connection per transfer. Unfinished built-in jobs
stay on that engine. When it starts, the label shows the actual engine.

- Select the engine label, then **Manage aria2** to inspect or repair the cache.
  Use **Download settings** to limit connections per host. The server can also limit connections.
- **Use built-in HTTP only** skips aria2 lookup and extraction. Stop the file engine
  first and finish any saved aria2 jobs before switching. This preserves your custom path.
- To require an installed executable, finish or remove unfinished built-in jobs.
  Open the engine label and choose **Save queue and stop** if running. Use `aria2c` on
  the host's PATH or enter its full executable path and choose **Require aria2**.
  Saving the preference alone does not launch it.
- **Use automatic** clears the explicit path. It does not force the built-in engine.
  An existing aria2 session still needs aria2. If the explicit path conflicts with
  unfinished built-in jobs, switch back to automatic and **Restore saved queue** to
  finish them first.

## Recover a transfer

**Live progress** refreshes active work about once a second while the view is visible.
Unchanged history stays in the current view. Hidden tabs pause observation and
refresh on return. Use **Refresh
Downloader state** for a manual check. A read failure can leave the last known jobs
visible; retry the connection before acting on them.

Filter by **Paused** to resume jobs or **Failed** to review errors. A built-in
**Retry** can resume when safe or preserve the old partial and start over. If exact
options are unavailable, enter a new link and any required headers. **Remove job**
removes a failed job from the queue. **Remove history** on a completed job and
**Forget record only** under **Preserved partial files** keep files on disk.

## Download from a terminal

These examples use the current-source `pp` alias. Replace the variables with your links.

```sh
pp download -inspect "$PAGE"
pp download -as file-links -start 1 -end 3 "$PAGE"
pp download -dir "$HOME/Downloads" "$URL1" "$URL2"
pp download -choose-folder -open-folder -output build.zip -sha256 "$DIGEST" "$URL"
pp download -as images -start 2 -end 5 "$PAGE"
pp download -as audio "$VIDEO"
pp download -engine built-in
pp download -engine allow-aria2
```

`-inspect` reports the response kind and link counts as JSON. `-dir` takes an
existing absolute directory. `-choose-folder` opens the desktop picker and
`-open-folder` opens the result. `-engine` saves a preference without starting
the engine. `allow-aria2` respects any configured executable.

Downloads report progress on stderr and write a path per completed file or
media job folder to stdout. A batch uses direct file mode. Use `-output` and
`-sha256` with a single file only. Install any required extractor separately.
If the workbench owns the queue, use the [paired CLI or MCP](https://protopeek.shreyam1008.com.np/ai-agents/)
to control it. A standalone command needs its own session.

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
