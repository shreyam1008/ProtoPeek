# yt-dlp media formats and downloads

[yt-dlp](https://github.com/yt-dlp/yt-dlp) reads supported media pages and
selects streams to download. A page URL may describe several video and audio
tracks. Selecting the highest video resolution alone can produce silent video.

## Review the requested format

Use a video you own or have permission to save. In **Files → Downloads**,
select a media format and review which helpers the workbench needs. **Get**
shows the combined size of missing components on supported hosts. Check
the destination and review the job after it finishes.

## When a job needs another helper

Separate video and audio tracks may require [FFmpeg](ffmpeg.md) for merging.
Some supported pages also require a [JavaScript runtime](deno.md). Inspect
the first reported failure before reinstalling components. If the page needs
an account, use the publisher's authorized download option.

For an ordinary direct file URL, the [built-in downloader](../downloader.md)
can save the response without a media extractor.
