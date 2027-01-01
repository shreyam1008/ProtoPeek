# Deno for media downloads

> Check Deno availability in ProtoPeek and identify when yt-dlp needs a JavaScript runtime. Separate extraction failures from a later audio merge error.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/deno/)

Overview: [Media and webpages](https://protopeek.shreyam1008.com.np/media-downloads/)

**Stable · v0.13.0.** The managed runtime supports media extraction. Ordinary direct HTTP downloads work without it.

[Deno](https://docs.deno.com/) runs JavaScript and TypeScript outside a browser.
ProtoPeek can use it as a companion to yt-dlp when a supported source requires
JavaScript processing. A plain HTTP download does not need a script runtime.

## Check which component is missing

In **Files → Downloads**, select the media mode for an authorized source.
Review the missing helpers and sizes. In **Extensions**, search for Deno
and refresh local status. `pp extensions status deno` checks the managed
installation from a terminal.

## Distinguish runtime and merge failures

If extraction stops before any streams appear, review the helper versions
and the [yt-dlp runtime documentation](https://github.com/yt-dlp/yt-dlp/wiki/EJS).
If both audio and video arrived but the final file is missing, inspect
[FFmpeg](https://protopeek.shreyam1008.com.np/ffmpeg/) instead. Keep the original job error when reporting
compatibility problems and omit private URLs.

The [media workflow](https://protopeek.shreyam1008.com.np/media-downloads/) uses the companion for its own
jobs. Installing it doesn't add a general script editor to the workbench.
