# Choose aria2 or built-in downloads

> Choose a local HTTP download engine, configure aria2c without losing an existing queue and understand strong ETags, byte ranges and preserved partial files.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/aria2-downloads/)

Overview: [Downloader](https://protopeek.shreyam1008.com.np/downloader/)

**Stable · v0.8.0.** The built-in engine uses one connection per file. Existing queues are not silently converted between engines.

For a normal HTTP or HTTPS download, start in **Files → Downloader**. ProtoPeek
v0.8.0 includes a single-connection engine. Use `aria2c` when you need controls such as
multiple connections per host or when you already have an aria2 queue to resume.

## Identify the active engine

After starting a job, check the engine label at the bottom of the v0.8.0 queue. In the
[v0.9.0 workbench](https://protopeek.shreyam1008.com.np/download-and-share/), open **File downloads** and look at the top of the page.
**Automatic** describes how a new queue will start. **Built-in engine** or **aria2** and its
version tell you which engine is running. Installing aria2 does not migrate an existing queue.

| Need | What to use |
| --- | --- |
| One archive with a published SHA-256 | Either engine. Enter a single URL and its [expected checksum](https://protopeek.shreyam1008.com.np/file-checksums/). |
| Several separate files | Enter one URL per line, up to 32 jobs. These are independent downloads, not mirrors of one file. |
| Several connections for one file | Use aria2 and review **Connections per host**. Server support and limits still apply. |
| A page containing media links | Choose [Media, galleries & webpages](https://protopeek.shreyam1008.com.np/media-downloads/). Installing aria2 does not add a site extractor. |

Only HTTP(S) URLs are accepted for these file jobs. Other protocols supported by a standalone
aria2 installation do not become Downloader inputs.

## Use an installed aria2c

1. Finish outstanding built-in jobs before switching. Installing aria2 does not convert
   their partial files. If Downloader is running, use **Settings → Downloads → Save queue
   and stop Downloader** before editing host settings.
2. Set **aria2 executable/path** to your installed `aria2c` on the machine running ProtoPeek,
   or leave it blank for automatic selection. A blank field does not force the built-in
   engine. Windows x64 also offers a [verified aria2 companion](https://protopeek.shreyam1008.com.np/extensions/#manage-a-local-companion).
3. Save the settings. Return to Downloader and restore the saved queue if offered, or
   start a new job. Confirm the engine label and inspect **Connections** on the job.

In current source, **Set up aria2** opens the extension instructions. To choose a specific
executable from Downloader, use **Save queue and stop** if running, then **Choose engine**.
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

If you are using current source for v0.9, you can also
[select the completed file for local transfer](https://protopeek.shreyam1008.com.np/download-and-share/#send-the-result).
