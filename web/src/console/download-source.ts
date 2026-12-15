export function validFileSource(source: string) {
  if (source.length > 8192 || !/^https?:\/\/[^/]/i.test(source)) return false;
  try {
    const url = new URL(source);
    return !url.username && !url.password;
  } catch {
    return false;
  }
}

// Hints only. Pasting a signed URL must not make a request or consume it.
export function suggestedSave(source: string) {
  if (!validFileSource(source)) return 'file';
  const url = new URL(source);
  const path = url.pathname.toLowerCase();
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const is = (domain: string) => host === domain || host.endsWith(`.${domain}`);
  if (/\.(m3u8|mpd)$/.test(path)) return 'video';
  if (
    directKind(path) !== 'File' ||
    /\.(pdf|epub|zip|tar|gz|xz|7z|rar|docx?|pptx?|xlsx?|csv|srt|vtt)$/.test(path)
  )
    return 'file';
  if (is('soundcloud.com') || (is('bandcamp.com') && /^\/(track|album)\//.test(path)))
    return 'audio';
  if (
    [
      'youtube.com',
      'youtu.be',
      'youtube-nocookie.com',
      'vimeo.com',
      'tiktok.com',
      'twitch.tv',
      'dailymotion.com',
      'dai.ly',
    ].some(is) ||
    (is('instagram.com') && path.startsWith('/reel/'))
  )
    return 'video';
  if (
    (is('imgur.com') && /^\/(a|gallery)\//.test(path)) ||
    (is('flickr.com') && path.startsWith('/photos/')) ||
    (is('pixiv.net') && path.includes('/artworks/')) ||
    (is('instagram.com') && path.startsWith('/p/'))
  )
    return 'gallery';
  return 'file';
}

export function directKind(path: string) {
  if (/\.(jpe?g|png|gif|webp|avif|svg|bmp|tiff?|heic|heif|jxl|apng|ico)$/i.test(path))
    return 'Image';
  if (/\.(mp4|mov|webm|mkv|avi|m4v|mpe?g|wmv|ogv|3gp|flv)$/i.test(path)) return 'Video file';
  if (/\.(mp3|aac|m4a|wav|flac|opus|wma|aiff|ogg|oga)$/i.test(path)) return 'Audio file';
  return 'File';
}

// Mobile share sheets often put the title and link on separate lines.
// Preserve ordinary batches and raw signed links byte for byte.
export function sharedLink(data: DataTransfer) {
  const uris = data.getData('text/uri-list').split(/\r?\n/).filter(validFileSource);
  if (uris.length) return uris.slice(0, 33).join('\n');
  const text = data.getData('text/plain').trim();
  const match = /^[^:\n]+\s+(https?:\/\/\S+)$/i.exec(text);
  return match && validFileSource(match[1]) ? match[1] : '';
}

export function mediaEngine(mode: string) {
  if (mode === 'file') return '';
  if (mode === 'gallery') return 'gallery-dl';
  if (mode === 'archive') return 'archivebox';
  return ['video', '720', 'audio'].includes(mode) ? 'yt-dlp' : 'native-go';
}

export function safeSourceLabel(source: string) {
  if (!source) return 'Source hidden until the engine reports it.';
  try {
    const url = new URL(source);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return 'Source hidden because the engine returned an unsupported URL.';
    }
    url.username = '';
    url.password = '';
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    return 'Source hidden because the engine returned an invalid URL.';
  }
}

// Transport and extractor errors can quote the full source URL. Keep host retry
// state intact and redact these URLs only when presenting the message.
export function safeDownloadMessage(message: string) {
  return message.replace(/https?:\/\/[^\s"'<>]+/gi, (source) => safeSourceLabel(source));
}
