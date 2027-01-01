# FFmpeg audio, video and container formats

[FFmpeg](https://ffmpeg.org/ffmpeg.html) processes media streams. A container
such as MP4 can hold separate video and audio tracks. Joining compatible
tracks in one container is called muxing. Re-encoding changes the media data.

## Check the download stage

When you choose a media format, ProtoPeek shows any missing helpers. Check
**Extensions → FFmpeg** on the machine doing the work. Review the selected
output directory and ensure it has space for intermediate files and the final
result. Use a source you have permission to save.

## Diagnose a silent or incomplete file

Check whether the chosen format included audio, whether both components
finished and whether the merge step reported an error. A player may also
lack support for a particular codec. Renaming a file extension leaves the
actual container and codecs unchanged.

Compare [yt-dlp format selection](yt-dlp.md) with the
[media job details](../media-downloads.md). Removing FFmpeg from the managed
library does not change the files already saved.
