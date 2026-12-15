import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { suggestedSave } from './download-source';
import FileDownloader from './FileDownloader';

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
  useNavigate: () => vi.fn(),
}));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const directory = '/tmp/Downloads';
const link = 'https://example.org/page?token=link-secret';
const mediaID = 'a'.repeat(24);
const direct = { id: 'b'.repeat(16), status: 'paused', name: 'app.zip', directory };
const job = {
  id: mediaID,
  status: 'downloading',
  name: 'example.org/movie',
  directory,
  source: link,
  media: { engine: 'yt-dlp', format: 'video', files: 0 },
  totalBytes: 1024,
  completedBytes: 512,
  bytesPerSecond: 256,
  etaSeconds: 2,
  progressPercent: 50,
};
function snapshot(jobs: unknown[] = []) {
  return Response.json({
    config: { downloadDirectory: directory },
    health: { status: 'stopped' },
    hasSavedQueue: false,
    jobs,
    metrics: { activeCount: jobs.length ? 1 : 0, bytesPerSecond: 256 },
  });
}
function tools(installed = false) {
  return Response.json({
    jobs: [],
    tools: [
      {
        name: 'yt-dlp',
        path: installed ? '/managed/yt-dlp' : '',
        canInstall: !installed,
        installBytes: 20971520,
        helpers: installed ? [] : ['deno'],
      },
      { name: 'deno', path: '', canInstall: true, installBytes: 1024, help: 'Runtime for video' },
      { name: 'ffmpeg', path: '/managed/ffmpeg', canRemove: true },
      { name: 'gallery-dl', path: '/managed/gallery-dl', canRemove: true },
    ],
  });
}
function load(
  handle: (path: string, init?: RequestInit) => Promise<Response> | Response,
  initialTool?: string
) {
  const fetch = vi.fn(async (url: string, init?: RequestInit) =>
    handle(new URL(url).pathname, init)
  );
  vi.stubGlobal('fetch', fetch);
  render(<FileDownloader initialTool={initialTool} />);
  return fetch;
}
const source = () => screen.getByLabelText(/HTTP\(S\) URLs/);
const enter = (value: string) => fireEvent.change(source(), { target: { value } });
const mode = (value: string) =>
  fireEvent.change(screen.getByLabelText('Save as'), { target: { value } });
const button = (name: string | RegExp) => screen.getByRole('button', { name });

it('matches media hosts and manifests without following links or guessing from query text', () => {
  expect(suggestedSave('https://on.soundcloud.com/track')).toBe('audio');
  expect(suggestedSave('https://artist.bandcamp.com/album/a')).toBe('audio');
  expect(suggestedSave('https://imgur.com/gallery/a')).toBe('gallery');
  expect(suggestedSave('https://www.instagram.com/reel/x')).toBe('video');
  expect(suggestedSave('https://www.instagram.com/p/x')).toBe('gallery');
  for (const url of [
    'https://youtu.be/1',
    'https://m.youtube.com/watch?v=1',
    'https://cdn.example.org/x.M3U8?sig=1',
  ])
    expect(suggestedSave(url)).toBe('video');
  for (const url of [
    'https://notyoutube.com/',
    'https://notsoundcloud.com/',
    'https://youtube.com.test/',
    'https://example.test/?q=.mpd',
    'https://cdn.example.org/file.mp4',
    'https://vimeo.com/movie.mp4',
    'https://i.imgur.com/a/cover.webp?private',
    'https://name:pwd@youtube.com/',
  ])
    expect(suggestedSave(url)).toBe('file');
});

it('suggests video locally, gets the missing engine once and queues audio in the shared folder', async () => {
  let installed = false;
  const fetch = load((path) => {
    if (path.endsWith('/install')) installed = true;
    if (path.endsWith('/add')) return Response.json({ id: mediaID });
    return path.includes('/media/') ? tools(installed) : snapshot();
  });
  await screen.findByText('No downloads yet');
  const video = 'https://www.youtube.com/watch?v=fixture';
  enter(video);
  await screen.findByText('Includes Deno.');
  expect(button('Start download')).toBeDisabled();
  expect(fetch.mock.calls.every(([url]) => new URL(url).pathname.endsWith('/snapshot'))).toBe(true);
  fireEvent.click(button('Get yt-dlp · 20.0 MiB'));
  await waitFor(() => expect(button('Start download')).toBeEnabled());
  mode('audio');
  expect(source()).toHaveValue(video);
  fireEvent.change(screen.getByLabelText('Destination folder'), {
    target: { value: '/save here' },
  });
  fireEvent.click(button('Start download'));
  await screen.findByText('Queued 1 download.');
  expect(
    fetch.mock.calls
      .filter(([, init]) => init?.method === 'POST')
      .map(([, init]) => JSON.parse(String(init?.body)))
  ).toEqual([
    { engine: 'yt-dlp' },
    { engine: 'yt-dlp', url: video, format: 'audio', start: 1, end: 1, directory: '/save here' },
  ]);
  expect(source()).toHaveValue('');
});

it('opens a requested helper, resets removal on tool change and preserves the shared draft', async () => {
  const fetch = load((path) => (path.includes('/media/') ? tools() : snapshot()), 'deno');
  await screen.findByText('Runtime for video');
  enter(link);
  expect(screen.getByText(/Helper for yt-dlp/)).toBeVisible();
  const select = screen.getByLabelText('Video tool');
  fireEvent.change(select, { target: { value: 'ffmpeg' } });
  fireEvent.click(button('Remove FFmpeg'));
  fireEvent.change(select, { target: { value: 'deno' } });
  expect(screen.queryByText('Confirm remove')).toBeNull();
  expect(button(/Get Deno/)).toBeEnabled();
  fireEvent.click(button('Set up yt-dlp'));
  expect(select).toHaveValue('yt-dlp');
  expect(source()).toHaveValue(link);
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('confirms removing only the selected tool and explains an in-use refusal', async () => {
  load((path, init) => {
    if (path.endsWith('/remove')) {
      expect(JSON.parse(String(init?.body))).toEqual({ engine: 'gallery-dl' });
      return new Response('Stop active media downloads before removing this tool', { status: 409 });
    }
    return path.includes('/media/') ? tools() : snapshot();
  }, 'gallery-dl');
  fireEvent.click(await screen.findByText('Remove gallery-dl'));
  expect(screen.getByText(/Downloaded media and other tools remain/)).toBeVisible();
  fireEvent.click(button('Confirm remove'));
  expect(await screen.findByRole('alert')).toHaveTextContent(/Stop active media/);
});

it('submits the selected range to the built-in capture without starting a direct engine', async () => {
  const fetch = load((path) =>
    path.endsWith('/add') ? Response.json({ id: mediaID }) : snapshot()
  );
  await screen.findByText('No downloads yet');
  enter(link);
  mode('images');
  fireEvent.click(await screen.findByText('Item 1'));
  fireEvent.change(screen.getByLabelText('First item'), { target: { value: 3 } });
  fireEvent.change(screen.getByLabelText('Last item'), { target: { value: 10 } });
  fireEvent.click(button('Start download'));
  await screen.findByText('Queued 1 download.');
  const posts = fetch.mock.calls.filter(([, init]) => init?.method === 'POST');
  expect(posts).toHaveLength(1);
  expect(posts[0][0]).toMatch(/media\/add$/);
  expect(JSON.parse(String(posts[0][1]?.body))).toEqual({
    url: link,
    engine: 'native-go',
    format: 'images',
    directory,
    start: 3,
    end: 10,
  });
});

it.each([
  'edit',
  'close',
  'switch',
])('cancels inspection on %s and ignores a late result', async (action) => {
  let signal: AbortSignal | undefined;
  let finish!: (r: Response) => void;
  const response = new Promise<Response>((resolve) => {
    finish = resolve;
  });
  load((path, init) => {
    if (path.endsWith('/inspect')) {
      signal = init?.signal ?? undefined;
      return response;
    }
    return path.includes('/media/') ? tools() : snapshot();
  });
  await screen.findByText('No downloads yet');
  enter(link);
  fireEvent.click(button('Check link'));
  await waitFor(() => expect(signal).toBeDefined());
  if (action === 'edit') enter('https://example.org/other');
  else if (action === 'switch') mode('video');
  else fireEvent.click(button('Close check'));
  expect(signal?.aborted).toBe(true);
  await act(async () => {
    finish(Response.json({ title: 'Stale result', isPage: true, items: [] }));
    await response;
  });
  expect(screen.queryByText('Stale result')).toBeNull();
});

it('queues a page selection in place without forwarding private options or exposing signed links', async () => {
  const picked = 'https://cdn.test/art.jpg?sig=preview-secret#private';
  const fetch = load((path) =>
    path.endsWith('/inspect')
      ? Response.json({
          title: 'Page',
          isPage: true,
          items: [
            { kind: 'image', url: picked },
            { kind: 'video', url: 'https://cdn.test/skip.mp4' },
          ],
        })
      : path.endsWith('/batch')
        ? Response.json({
            requestedCount: 1,
            queuedCount: 1,
            failedCount: 0,
            results: [{ index: 0, queued: true, id: 'abc123' }],
          })
        : snapshot()
  );
  await screen.findByText('No downloads yet');
  enter(link);
  fireEvent.click(button('Options'));
  fireEvent.click(await screen.findByRole('button', { name: 'Add header' }));
  fireEvent.change(screen.getByLabelText('Header 1 value'), { target: { value: 'secret' } });
  fireEvent.click(button('Check link'));
  fireEvent.click(await screen.findByText('art.jpg'));
  expect(document.body.textContent).not.toMatch(/preview-secret|#private/);
  expect(source()).toHaveValue(link);
  fireEvent.click(button('Download 1 selected'));
  await screen.findByText('Queued 1 download.');
  const batch = fetch.mock.calls.find(([url]) => url.endsWith('/batch'));
  expect(JSON.parse(String(batch?.[1]?.body))).toEqual({ jobs: [{ sources: [picked] }] });
  expect(source()).toHaveValue('');
});

it('checks HTML only on Enter, filters variants, caps a batch and routes streams to video setup', async () => {
  const stream = 'https://video.example/watch?token=private';
  const fetch = load((path) =>
    path.endsWith('/inspect')
      ? Response.json({
          title: 'Album',
          isPage: true,
          items: [
            { url: stream, kind: 'stream' },
            ...Array.from({ length: 33 }, (_, i) => ({
              url: `https://cdn.test/hero.jpg?w=${i}`,
              kind: 'image',
              variant: `${i + 1}w`,
            })),
          ],
        })
      : path.includes('/media/')
        ? tools()
        : snapshot()
  );
  await screen.findByText('No downloads yet');
  fireEvent.paste(source(), {
    clipboardData: {
      getData: (type: string) =>
        type === 'text/plain' ? 'My album\nhttps://example.org/album.html' : '',
    },
  });
  expect(source()).toHaveValue('https://example.org/album.html');
  expect(fetch).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(source(), { key: 'Enter' });
  const filter = await screen.findByLabelText('Filter links');
  fireEvent.change(filter, { target: { value: 'image' } });
  expect(screen.queryByText('Use video')).toBeNull();
  fireEvent.click(button('Select 32'));
  expect(button('Download 32 selected')).toBeEnabled();
  expect(screen.getByRole('checkbox', { name: /33w/ })).toBeDisabled();
  fireEvent.click(button('Clear'));
  fireEvent.change(filter, { target: { value: 'stream' } });
  expect(document.body.textContent).not.toContain('private');
  fireEvent.click(button(/Use video/));
  expect(await screen.findByRole('button', { name: /Get yt-dlp/ })).toBeEnabled();
  expect(source()).toHaveValue(stream);
  expect(fetch.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
  enter('https://cdn.test/report.pdf');
  expect(screen.getByLabelText('Save as')).toHaveValue('auto');
  expect(button('Start download')).toBeEnabled();
});

it('mixes direct and media work, keeps progress live while the direct engine is off, and stops after completion', async () => {
  vi.useFakeTimers();
  let reads = 0;
  load(() =>
    snapshot([direct, { ...job, status: ['downloading', 'processing', 'completed'][reads++] }])
  );
  await act(async () => vi.advanceTimersByTimeAsync(0));
  expect(button('All 2')).toBeVisible();
  expect(button('Resume app.zip')).toBeVisible();
  expect(button(/Cancel example/)).toBeEnabled();
  expect(screen.getByText('256 B/s')).toBeVisible();
  expect(screen.getByText('2s')).toBeVisible();
  await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(screen.getByText('Processing…')).toBeVisible();
  expect(screen.getByRole('progressbar', { name: /example.org/ })).not.toHaveAttribute('value');
  await act(async () => vi.advanceTimersByTimeAsync(1000));
  await act(async () => vi.advanceTimersByTimeAsync(5000));
  expect(reads).toBe(3);
  expect(button('Completed 1')).toBeVisible();
});

it('recovers observation errors without losing a rejected media action or exposing signed URLs', async () => {
  vi.useFakeTimers();
  let reads = 0;
  load((path, init) => {
    if (path.endsWith('/action')) {
      expect(JSON.parse(String(init?.body))).toEqual({ id: mediaID, action: 'cancel' });
      return new Response('Get "https://example.org/stop?token=secret": refused', { status: 409 });
    }
    if (++reads === 2) return new Response('Queue temporarily unavailable.', { status: 503 });
    return snapshot([job]);
  });
  await act(async () => vi.advanceTimersByTimeAsync(0));
  await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(screen.getByRole('alert')).toHaveTextContent(/temporarily unavailable/);
  await act(async () => vi.advanceTimersByTimeAsync(1000));
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.click(button(/Cancel example/));
  await act(async () => vi.advanceTimersByTimeAsync(2000));
  expect(screen.getByRole('alert')).toHaveTextContent('Get "https://example.org/stop": refused');
  expect(document.body.textContent).not.toContain('secret');
});

it('links failed media to setup and redacts extractor messages and preview failures', async () => {
  load((path) => {
    if (path.endsWith('/inspect'))
      return new Response('Failed at https://cdn.test/a?token=inspect-secret', { status: 400 });
    if (path.includes('/media/')) return tools();
    return snapshot([
      {
        ...job,
        status: 'failed',
        errorMessage: 'Extractor https://cdn.test/b?token=vendor-secret',
        retryUnavailableReason: 'Set up yt-dlp before retrying this download.',
      },
    ]);
  });
  fireEvent.click(await screen.findByText('example.org/movie'));
  const details = within(screen.getByRole('complementary'));
  expect(details.getByText('Extractor https://cdn.test/b')).toBeVisible();
  expect(details.getByRole('button', { name: 'Retry' })).toBeDisabled();
  fireEvent.click(button('Review yt-dlp setup'));
  expect(await screen.findByRole('region', { name: 'Engine setup' })).toHaveFocus();
  enter(link);
  fireEvent.click(button('Check link'));
  expect(await screen.findByRole('alert')).toHaveTextContent('Failed at https://cdn.test/a');
  expect(document.body.textContent).not.toMatch(/inspect-secret|vendor-secret/);
});
