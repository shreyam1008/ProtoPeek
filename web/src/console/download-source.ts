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
  const { hostname, pathname } = new URL(source);
  if (/(^|\.)soundcloud\.com\.?$/i.test(hostname)) return 'audio';
  return /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com|vimeo\.com|tiktok\.com|twitch\.tv)\.?$/i.test(
    hostname
  ) || /\.(m3u8|mpd)$/i.test(pathname)
    ? 'video'
    : 'file';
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
