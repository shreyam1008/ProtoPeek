import { fetchJSON } from './api';

export type Action = 'install' | 'remove';
export type Operation = { id: string; action?: Action; abort: AbortController };

// Only the in-flight operation survives navigation. Each returning view reads
// its own status rather than treating a library response as a Files snapshot.
export let pendingChange: (Operation & { media: boolean; result: Promise<unknown> }) | undefined;

export function startChange(id: string, action: Action, target: 'files' | 'media' | 'managed') {
  const abort = new AbortController();
  const media = target !== 'managed';
  const endpoint = media
    ? `api/media/${action}${target === 'files' ? '' : '?view=library'}`
    : `api/extensions/managed/${action}`;
  function clear() {
    if (pendingChange?.abort === abort) pendingChange = undefined;
  }
  abort.signal.addEventListener('abort', clear, { once: true });
  const result = fetchJSON<unknown>(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(media ? { engine: id } : { id }),
    signal: abort.signal,
  }).finally(clear);
  pendingChange = { id, action, media, abort, result };
  return pendingChange;
}

export function toolName(id: string) {
  return id === 'deno' ? 'Deno' : id === 'ffmpeg' ? 'FFmpeg' : id;
}
