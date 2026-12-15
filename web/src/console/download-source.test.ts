import { describe, expect, it } from 'vitest';
import { safeDownloadMessage, suggestedSave } from './download-source';

it.each([
  ['https://i.imgur.com/a/pic.AVIF?download', 'file'],
  ['https://youtu.be/clip.webm', 'file'],
  ['https://soundcloud.com/post/show.mp3?key=abc', 'file'],
  ['https://band.bandcamp.com/track/one', 'audio'],
  ['https://instagram.com/reel/123/', 'video'],
  ['https://www.instagram.com/p/123/', 'gallery'],
  ['https://imgur.com/a/demo', 'gallery'],
  ['https://cdn.test/media.M3U8?key=123', 'video'],
  ['https://notyoutube.com/watch', 'file'],
])('recognizes %s without a network request', (source, mode) => {
  expect(suggestedSave(source)).toBe(mode);
});

describe('Download message display', () => {
  it.each([
    [
      'Get "https://name:password@example.org/file?token=private#part": connection refused',
      'Get "https://example.org/file": connection refused',
    ],
    [
      'ERROR: Unable to download https://cdn.example.org/media?Signature=private (HTTP 403)',
      'ERROR: Unable to download https://cdn.example.org/media (HTTP 403)',
    ],
    [
      "fetch('http://[::1]:8080/file?secret=one'); source https://example.org/second?token=two failed",
      "fetch('http://[::1]:8080/file'); source https://example.org/second failed",
    ],
    [
      'Source returned HTTP 403; partial files remain.',
      'Source returned HTTP 403; partial files remain.',
    ],
  ])('redacts embedded URLs without changing the stored message', (message, expected) => {
    expect(safeDownloadMessage(message)).toBe(expected);
  });
});
