# yt-dlp video formats and downloads

> Choose a media format in ProtoPeek and find out when yt-dlp needs FFmpeg or Deno. Check missing audio, extraction errors and the destination folder.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/yt-dlp/)

Overview: [Media and webpages](https://protopeek.shreyam1008.com.np/media-downloads/)

**Stable · v0.13.0.** Use sources you have permission to save. Media support varies by source, host and available helpers.

[yt-dlp](https://github.com/yt-dlp/yt-dlp) reads supported media pages and
selects streams to download. A page URL may describe several video and audio
tracks. Selecting the highest video resolution alone can produce silent video.

## Review the requested format

Use a video you own or have permission to save. In **Files → Downloads**,
select a media format and review which helpers the workbench needs. **Get**
shows the combined size of missing components on supported hosts. Check
the destination and review the job after it finishes.

## When a job needs another helper

Separate video and audio tracks may require [FFmpeg](https://protopeek.shreyam1008.com.np/ffmpeg/) for merging.
Some supported pages also require a [JavaScript runtime](https://protopeek.shreyam1008.com.np/deno/). Inspect
the first reported failure before reinstalling components. If the page needs
an account, use the publisher's authorized download option.

For an ordinary direct file URL, the [built-in downloader](https://protopeek.shreyam1008.com.np/download-and-share/)
can save the response without a media extractor.
