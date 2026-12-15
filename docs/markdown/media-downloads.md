# Media and webpages

> Save direct media and original HTML with native Go, or choose verified optional site engines. Review formats, bounded queues and local storage behavior.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/media-downloads/)

**Stable · v0.9.0.** Save media or pages with native Go or optional site engines. Review the result and select a saved file before sharing it.

Open **Files → Downloader → Media** (**Media, galleries & webpages** in v0.9.0).
Ordinary file downloads use the separate Downloads queue. The aria2 engine included
in standard Windows x64 and Linux source builds does not install media tools.
Direct exchange between ProtoPeek devices has its own [Local transfer](https://protopeek.shreyam1008.com.np/local-transfer/) workspace.

<a id="queue-retry-and-send-in-the-current-source-workbench"></a>
## Queue, retry and send

1. Choose the media type and check the engine shown below it. **Direct & page media**
   uses the built-in media engine. Switching between the two Downloader views
   retains drafts for this visit.
2. Paste the link, check **Save to** and choose a format under **Save as**.
   Expand **Item 1** for a range where supported. For a page, **Find media**
   previews direct links. **Download** starts a separate job.
3. If the queue cannot be read, choose **Refresh**. If a failed job needs a
   missing tool, choose **Review … setup**. Install or repair it if offered,
   or follow its platform instructions. Check availability, then choose **Retry**
   on the original job. Reviewing setup does not retry the download.
4. For a completed job, open **Details** for its folder. Use **Share**
   and select files from its output folder in the browser. Review them in
   **Local transfer**, check the receiver's fingerprint and choose **Send**.
   The receiver approves each file separately.

## What each option saves

| Option | Implementation | Capability |
| --- | --- | --- |
| Direct & page media | Native Go, no installation | Direct HTTP(S) files; image, video, audio and Open Graph links in HTML; original HTML snapshots |
| Video & audio | Optional yt-dlp | Supported video sites, YouTube URLs and bounded playlist ranges; original audio or video |
| Images & galleries | Optional gallery-dl | Supported image sites, galleries and albums |
| Webpage archive | Separately installed ArchiveBox | A dedicated local collection with title, HTML, screenshot and PDF extractors, subject to installed dependencies |

Go inspection reads at most 4 MiB of HTML and returns the first 100 unique media
links. It does not execute JavaScript, unlock protected content, render a page or
discover every image a browser could load. Original HTML snapshots leave linked
assets external. They are not self-contained offline archives. Use ArchiveBox
when a rendered webpage capture is needed.

Select positions 1–10000, at most 100 items per job. Each job gets a separate
`ProtoPeek-<id>` output directory. Two jobs can run concurrently; history is capped
at 128 jobs. Removing history preserves files. Downloads continue while ProtoPeek
is running, including after closing the page. Cancel stops native requests or the
external process tree. Retry preserves completed files; native incomplete files
restart, while external engines may resume their own partial formats. An app
restart leaves interrupted work stopped until explicitly retried.

Normal cancellation and application shutdown ask the OS to stop the owned process
group or tree. An abrupt process kill or OS crash can leave external helpers alive;
an interrupted job shown after restart does not prove those helpers were stopped.

## One-click setup

In current source, choose **Get** in **Extensions** or **Files → Media**. In v0.9.0,
open the companion's setup in Files and choose **Install**. ProtoPeek fetches the pinned upstream distribution, checks its exact byte
count and SHA-256 digest, and stores it with license notices and a provenance receipt
in the private ProtoPeek media tools directory. No terminal, separate Python setup
or administrator prompt is needed for a supported managed build. Installed engines
are used only for explicit jobs.

In the current **Extensions** library, choose the **Media** category and **Open in Files**
for a specific tool. An install continues if you change views in the same tab. Choose
**Cancel download** to stop it. Helpers already installed can be removed individually.
In **Video & audio**, use the **Video tool** selector to manage yt-dlp, Deno or FFmpeg
without clearing the link or changing the download type.

Before a managed job starts, ProtoPeek verifies the selected executable and required managed helpers. To uninstall, stop active jobs, choose **Remove** in the tool’s setup and confirm. Removal checks the pinned files and notices, and refuses modified or unexpected files. An interrupted installation with verified partial files offers **Repair setup**. Your downloads, external installations and older versions stay in place.

Current managed builds and approximate compressed download sizes:

| Engine | Windows x64 | Linux x64 | macOS |
| --- | ---: | ---: | ---: |
| yt-dlp 2026.08.19 | 17 MiB | 39 MiB | 35 MiB |
| gallery-dl 1.32.12 | 21.5 MiB | 23 MiB | Install separately |
| Deno | 41 MiB | 40 MiB | 37–40 MiB |
| FFmpeg + ffprobe 9.0.2 | 110 MiB | Install separately | Install separately |

Video setup includes missing FFmpeg where a managed build is available. It adds Deno
where supported if neither Deno nor Node is on hand. The UI names the helpers and displays
their combined download size. **Get helpers** adds them to an existing yt-dlp installation.
The executable bundle is larger on disk after unpacking. No automatic update or
idle network check runs. `internal/media/tools.json` is the authoritative pinned
asset manifest. yt-dlp is also available on Windows ARM64 and 32-bit Windows.
Linux ARM64 yt-dlp and Deno, plus both macOS architectures, are also included. Other configurations show actual capability and installation help.

The Windows FFmpeg package is Gyan's versioned essentials build, linked from
[FFmpeg's download page](https://ffmpeg.org/download.html). Its archive license and
README identify the build configuration and source revision. yt-dlp standalone
executables have aggregate third-party notices in addition to the Unlicense source;
Deno and gallery-dl retain their own upstream notices. These are separate upstream
distributions, downloaded on request, and are not embedded in ProtoPeek.

FFmpeg enables separate video/audio merging. Without it, video selection is
limited to a combined format. Audio keeps the source's native audio format;
there is no implicit MP3 conversion. Node must meet yt-dlp's supported runtime
version requirements. TLS verification stays enabled. User config files, arbitrary
command flags, external yt-dlp plugins and remote components are not loaded.

ArchiveBox has a larger Python/browser/tool stack and does not officially support
native Windows. ProtoPeek can invoke a separately installed compatible CLI on
Linux/macOS, with no recursive crawl and no Internet Archive submission. On
Windows the UI links to upstream Docker/WSL setup; it does not claim to install
Docker or enable Windows features. Its collection index reports per-format
success/failure; a completed command does not prove every requested format saved.

## Architecture and size

Go owns request validation, HTML extraction, streaming, the local queue,
installer verification, process cancellation and saved history. It adds no new
Go dependency. Media and file views load independently; neither optional Python
engine is embedded into the application binary. The new route has an 18 KiB raw
JavaScript budget; the aggregate allowance grows by this route and 4 KiB of CSS,
while startup and existing file-view limits remain unchanged.

Reimplementing the common path in Go keeps it small. Retaining maintained site
extractors avoids pretending that generic HTML parsing covers YouTube signatures,
site APIs or frequent platform changes. Speed depends on bandwidth, source limits,
format and post-processing; there is no universal speed guarantee.

References: [yt-dlp](https://github.com/yt-dlp/yt-dlp),
[gallery-dl](https://github.com/mikf/gallery-dl) (active releases on Codeberg),
[ArchiveBox](https://github.com/ArchiveBox/ArchiveBox),
[Cobalt](https://github.com/imputnet/cobalt). No Cobalt extractor code is copied.
External executables keep their own upstream licenses: gallery-dl is GPL-2.0,
FFmpeg builds have GPL components, ArchiveBox is MIT, and yt-dlp standalone
executables contain third-party components beyond its Unlicense source.
