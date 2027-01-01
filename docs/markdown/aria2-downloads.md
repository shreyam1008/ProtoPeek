# Choose aria2 or built-in downloads

> Choose a local HTTP download engine, configure aria2c without losing an existing queue and understand strong ETags, byte ranges and preserved partial files.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/aria2-downloads/)

Overview: [Downloader](https://protopeek.shreyam1008.com.np/downloader/)

**Stable · v0.13.0.** The built-in HTTP(S) engine uses one connection per file. Unfinished downloads stay with their original engine.

[aria2](https://aria2.github.io/manual/en/html/aria2c.html) is a download
engine that can use multiple connections for a file. ProtoPeek manages
HTTP and HTTPS jobs, their destination and progress. A server must support
the relevant ranges for splitting or resuming a transfer to work.

For a normal HTTP or HTTPS download, paste a link in **Files → Downloads**.
Standard v0.13.0 builds include aria2 1.37.0 on Windows x64 and Linux x64,
arm64 and x86. There is no separate installation. On first use ProtoPeek checks
your configured executable, then PATH, then the included engine, which it verifies
and extracts into the user cache. Opening the page does not extract or start it.

**Earlier releases:** Windows x64 used a separate companion in v0.8.0 and
v0.9.0. On Linux those versions used an installed `aria2c` or built-in HTTP(S).
The single-connection fallback also works in lightweight builds without aria2.

## Identify the active engine

Check the label beside **Options** in [Downloads](https://protopeek.shreyam1008.com.np/download-and-share/). **Automatic** and
**aria2 included** describe a stopped queue. **Built-in HTTP** or **aria2** and its
version tell you which engine is running. After an upgrade, finish or remove any
unfinished built-in jobs before switching. Completed records move to local history
before the included engine takes over; files stay in place.

| Need | What to use |
| --- | --- |
| One archive with a published SHA-256 | Either engine. Enter a single URL and its [expected checksum](https://protopeek.shreyam1008.com.np/file-checksums/). |
| Several separate files | Enter one URL per line, up to 32 jobs. These are independent downloads, not mirrors of one file. |
| Several connections for one file | Use aria2 and review **Connections per host**. Server support and limits still apply. |
| A page containing media links | Use **Check link** or choose [Page media](https://protopeek.shreyam1008.com.np/media-downloads/) under **Save as**. |

Only HTTP(S) URLs are accepted for these file jobs. Other protocols supported by a standalone
aria2 installation do not become Downloader inputs.

## Use only built-in HTTP

Finish or remove any unfinished aria2 jobs, then use **Save queue and stop**.
Select **Use built-in HTTP only** or run `pp download -engine built-in`. This
skips lookup and extraction even if aria2 is installed. It keeps the custom path.
Use `pp download -engine allow-aria2` to restore the prior preference or **Use
automatic** to clear the custom path. Removing the extracted cache in Extensions
alone does not turn off the included engine.

## Use an installed aria2c

1. Finish outstanding built-in jobs before switching. Installing aria2 does not convert
   their partial files. If Downloader is running, use **Settings → Downloads → Save queue
   and stop Downloader** before editing host settings.
2. Set **aria2 executable/path** to your installed `aria2c` on the machine running ProtoPeek,
   or leave it blank for automatic selection. A blank field does not force the built-in
   engine. Check the [aria2 companion](https://protopeek.shreyam1008.com.np/extensions/#manage-a-local-companion) in Extensions.
3. Save the settings. Return to Downloader and restore the saved queue if offered, or
   start a new job. Confirm the engine label and inspect **Connections** on the job.

To choose a specific executable from Downloads, open the engine label and use
**Save queue and stop** if running.
Enter its full path and select **Require aria2**. The next start will report an unavailable
engine if it cannot use that executable.

If an explicit path conflicts with unfinished built-in jobs, clear it while stopped and
finish those jobs first. An existing aria2 session needs its compatible engine back; the
built-in engine will not silently take it over.

## Why a built-in download will not resume

Suppose you pause `build.zip` after 8 MiB. To append bytes, the built-in engine needs a
strong ETag such as `"build-42"`, the same final URL, and a valid range response starting
at byte `8388608`. A weak tag like `W/"build-42"` or a modification date alone is insufficient.
Changing a redirect target can also make resume unsafe.

Read the job error before choosing **Retry**. A retry can preserve the old partial separately
and restart from zero. Check **Preserved partial files** for paths; forgetting a record does
not delete the file. Keep ProtoPeek running if you close the browser during a download.
See the [host settings and storage rules](https://protopeek.shreyam1008.com.np/settings/#configure-downloader-on-the-host).

Once verification succeeds, you can
[select the completed file for local transfer](https://protopeek.shreyam1008.com.np/download-and-share/#send-the-result).
