# Media and webpages

> Save direct media and original HTML with native Go, or choose verified optional site engines. Review formats, bounded queues and local storage behavior.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/media-downloads/)

**Stable · v0.13.0.** Save media or pages with native Go or optional site engines. Review the result and select a saved file before sharing it.

Paste a link in **Files → Downloads**. The [same queue](https://protopeek.shreyam1008.com.np/download-and-share/)
shows ordinary files and media.
The aria2 file engine does not install media tools.
Direct exchange between ProtoPeek devices has its own [Local transfer](https://protopeek.shreyam1008.com.np/local-transfer/) workspace.

For a collection see [gallery-dl](https://protopeek.shreyam1008.com.np/gallery-dl/). For video, check
[yt-dlp format selection](https://protopeek.shreyam1008.com.np/yt-dlp/), [Deno for JavaScript processing](https://protopeek.shreyam1008.com.np/deno/)
and [FFmpeg for combining tracks](https://protopeek.shreyam1008.com.np/ffmpeg/). Start with the helper
named in the job error.

<a id="queue-retry-and-send-in-the-current-source-workbench"></a>
## Queue, retry and send

1. Check the suggestion under **Save as** or choose a format below.
   **Check link** requests the page and lists the links it finds. Filter by kind
   and choose **Download … selected** for up to 32 direct files. Use a page
   option to download a range instead, or **Use video** for a stream.
2. Choose **Save to**. For ranges, expand **Item 1** and enter the first and
   last position. Set up any missing tool, then select **Download**.
3. If the queue cannot be read, choose **Refresh**. If a failed job needs a
   missing tool, choose **Review … setup**. Install or repair it if offered,
   or follow its platform instructions. Check availability, then choose **Retry**
   on the original job. Reviewing setup does not retry the download.
4. For a completed job, select the folder icon to open its folder. Use **Share**
   and select files from its output folder in the browser. Review them in
   **Local transfer**, check the receiver's fingerprint and choose **Send**.
   The receiver approves each file separately.

## What each option saves

| Save as | CLI `-as` / MCP `saveAs` | What it saves |
| --- | --- | --- |
| Auto detect | `auto` | Prefers direct files. Suggests video for recognized sites and manifests, audio for SoundCloud and Bandcamp music links, gallery for recognized albums such as Imgur |
| Original file | `file` | Direct HTTP(S) response with optional file name and SHA-256 |
| Best video, Video ≤ 720p, Audio only | `video`, `720`, `audio` | Supported sites including YouTube, via optional yt-dlp |
| Page media, Page images, Video links, Audio links | `media`, `images`, `video-links`, `audio-links` | Direct links in HTML, in page order, using built-in Go support |
| File links | `file-links` | Documents, archives, captions and other file download links, separate from page media |
| Original HTML | `page` | Original response plus a source record, with linked assets left external |
| Image gallery | `gallery` | Supported galleries and albums via optional gallery-dl |
| Page archive | `archive` | A separate ArchiveBox collection with title, HTML, screenshot and PDF extractors, subject to installed dependencies |

Go inspection reads at most 4 MiB of HTML and returns the first 100 unique
links. It checks responsive and lazy images, posters, sources, tracks, metadata,
some JSON-LD media objects and download links. Width and density labels distinguish
image variants. It does not execute JavaScript, unlock protected content, render a page or
discover every image a browser could load. Original HTML snapshots leave linked
assets external. They are not self-contained offline archives. Use ArchiveBox
when a rendered webpage capture is needed.

## Capture from a tab

1. In **Extensions**, search for `browser` and expand **Capture from a tab**.
   Choose **Get browser helper · ZIP** and extract it to a folder you can keep.
2. Open `chrome://extensions` or `edge://extensions`, enable **Developer mode**
   and choose **Load unpacked**. Select the folder containing `manifest.json`.
3. Open a webpage. Start playback if needed. Click **ProtoPeek Capture** in the
   browser's Extensions menu or press Alt+Shift+D if the shortcut is available.
4. Filter the results. Copy up to 32 files or one stream and paste into
   **Downloads**. Use **Copy page link** to try the page with a site engine instead.

The popup reads the active tab when you open it. It looks at rendered links,
media elements and recent stream manifest URLs, up to 100 results. It has no
background listener or remote service. The list hides query strings, but the
clipboard includes them so signed links can work. Browser cookies are not copied.
Remove the helper from the browser's Extensions page.

For a tab’s request timing, status and body sizes, the v0.11.0 helper also adds
a [ProtoPeek panel in DevTools](https://protopeek.shreyam1008.com.np/inspect-desktop/#record-one-tab). Open that
panel and start recording before you repeat the action.

## Storage and retry

The default is the first matching item. Select positions 1–10000, at most 100 items per
job. Page links are limited to the first 100 discovered. Each media job gets a
`ProtoPeek - host - YYYY-MM-DD - id` folder under **Save to**. Built-in captures
use names such as `002 - lake.jpg`. Two jobs can run concurrently. At 128 records,
the oldest completed entry makes room for the next job. If all entries are active
or stopped, remove a stopped record first. Removing history preserves files.
Downloads continue while ProtoPeek
is running, including after closing the page. Cancel stops native requests or the
external process tree. Retry preserves completed files; native incomplete files
restart, while external engines may resume their own partial formats. An app
restart leaves interrupted work stopped until explicitly retried.

Normal cancellation and application shutdown ask the OS to stop the owned process
group or tree. An abrupt process kill or OS crash can leave external helpers alive;
an interrupted job shown after restart does not prove those helpers were stopped.

## One-click setup

Choose **Get** in **Extensions** or **Files → Downloads**.
ProtoPeek fetches the pinned upstream distribution, checks its exact byte
count and SHA-256 digest, and stores it with license notices and a provenance receipt
in the private ProtoPeek media tools directory. No terminal, separate Python setup
or administrator prompt is needed for a supported managed build. Installed engines
are used only for explicit jobs.

In the current **Extensions** library, choose the **Media** category and **Open in Files**
for a specific tool. An install continues if you change views in the same tab. Choose
**Cancel download** to stop it. Helpers already installed can be removed individually.
With a video or audio mode selected, use **Video tool** to manage yt-dlp, Deno or FFmpeg
without clearing the link or changing the download type.

Before a managed job starts, ProtoPeek verifies the selected executable and required managed helpers. To uninstall, stop active jobs, choose **Remove** in the tool’s setup and confirm. Removal checks the pinned files and notices, and refuses modified or unexpected files. An interrupted installation with verified partial files offers **Repair setup**. Your downloads, external installations and older versions stay in place.

Current managed builds and approximate compressed download sizes:

| Engine | Windows x64 | Linux x64 | macOS |
| --- | ---: | ---: | ---: |
| yt-dlp 2026.12.12 | 23 MiB | 40 MiB | 36 MiB |
| gallery-dl 1.32.12 | 21.5 MiB | 23 MiB | Install separately |
| Deno | 41 MiB | 40 MiB | 37–40 MiB |
| FFmpeg + ffprobe 9.0.2 | 110 MiB | Install separately | Install separately |

Managed versions are pinned. If you installed an older build, choose **Get yt-dlp**
to install this version alongside it. No download runs on upgrade.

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
limited to a combined format and audio needs an audio-only stream. With FFmpeg,
yt-dlp can also extract audio from a combined file. There is no implicit MP3
conversion. Node must meet yt-dlp's supported runtime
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
Go dependency. Downloads loads inspection and tool setup on demand. Merely viewing
saved history does not start media workers or take ownership of the queue.
Neither optional Python engine is embedded into the application binary.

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

## Task guides

- [yt-dlp video formats and downloads](https://protopeek.shreyam1008.com.np/yt-dlp/) — Stable · v0.13.0
- [gallery-dl image collections](https://protopeek.shreyam1008.com.np/gallery-dl/) — Stable · v0.13.0
- [Deno for media downloads](https://protopeek.shreyam1008.com.np/deno/) — Stable · v0.13.0
- [FFmpeg audio, video and container formats](https://protopeek.shreyam1008.com.np/ffmpeg/) — Stable · v0.13.0
