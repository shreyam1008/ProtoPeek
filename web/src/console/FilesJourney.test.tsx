import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { createProtoPeekRouter } from './router';

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

const directory = '/home/qa/private';
const source = 'https://example.test/files/app.zip?token=file-secret';
const movie = 'https://example.test/watch?token=media-secret';
const peer = { id: 'c'.repeat(64), name: 'Laptop', address: '192.168.1.5:53318' };

function openFiles(media = false) {
  let queued = false;
  const fetcher = vi.fn(async (url: string, _init?: RequestInit) => {
    if (url.endsWith('/transfers/snapshot')) {
      return Response.json({
        aria2Included: true,
        hasSavedQueue: false,
        health: queued
          ? { status: 'running', ready: true, engine: 'native', message: 'Downloader is ready.' }
          : { status: 'stopped' },
        config: { downloadDirectory: directory, maxActiveJobs: 2 },
        jobs: media
          ? [
              {
                id: 'a'.repeat(24),
                name: 'example.test/watch',
                source: movie,
                status: 'completed',
                directory,
                outputPath: directory,
                media: { engine: 'native-go', files: 2 },
              },
            ]
          : queued
            ? [
                {
                  id: 'a1',
                  name: 'app.zip',
                  source,
                  status: 'completed',
                  outputPath: `${directory}/app.zip`,
                  verificationStatus: 'verified',
                },
              ]
            : [],
      });
    }
    if (url.endsWith('/transfers/start')) return new Response(null, { status: 204 });
    if (url.endsWith('/transfers/batch')) {
      queued = true;
      return Response.json({ results: [{ index: 0, id: 'a1', queued: true }] });
    }
    if (url.endsWith('/media/snapshot')) {
      return Response.json({
        directory,
        tools: [{ name: 'native-go', path: 'Built in', help: 'Page media' }],
        jobs: [
          {
            id: 'm1',
            request: { url: movie, engine: 'native-go' },
            status: 'completed',
            directory,
            files: 2,
          },
        ],
      });
    }
    if (url.endsWith('/local-share/snapshot')) {
      return Response.json({
        running: true,
        name: 'Workstation',
        directory,
        fingerprint: 'a'.repeat(64),
        addresses: [],
        peers: [peer],
        jobs: [],
      });
    }
    if (url.includes('/local-share/send?')) return Response.json({ sent: true });
    return Response.json({});
  });
  vi.stubGlobal('fetch', fetcher);
  const router = createProtoPeekRouter(createMemoryHistory({ initialEntries: ['/downloader'] }));
  render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>
  );
  return {
    router,
    requests: () => fetcher.mock.calls.map(([url]) => new URL(url).pathname),
    sends: () => fetcher.mock.calls.filter(([url]) => url.includes('/local-share/send?')),
  };
}

it('keeps drafts in Files and stages only browser-selected bytes for a separate Send', async () => {
  const { router, requests, sends } = openFiles();
  await screen.findByText('No downloads yet');
  expect(requests()).not.toContain('/api/media/snapshot');
  expect(screen.queryByRole('button', { name: 'Restore saved queue' })).not.toBeInTheDocument();
  const engine = screen.getByRole('button', { name: 'Choose engine: aria2 included' });
  fireEvent.click(engine);
  expect(await screen.findByRole('link', { name: /Manage aria2/ })).toHaveAttribute(
    'href',
    expect.stringContaining('/extensions?extension=aria2')
  );
  expect(screen.getByRole('link', { name: 'Download settings' })).toHaveAttribute(
    'href',
    expect.stringContaining('/settings?section=downloads')
  );
  fireEvent.click(engine);
  fireEvent.change(screen.getByLabelText(/HTTP\(S\) URLs/), { target: { value: source } });
  fireEvent.change(screen.getByLabelText('Save as'), { target: { value: 'images' } });
  expect(screen.getByLabelText(/HTTP\(S\) URLs/)).toHaveValue(source);
  fireEvent.change(screen.getByLabelText('Save as'), { target: { value: 'file' } });
  const start = await screen.findByRole('button', { name: 'Start download' });
  await waitFor(() => expect(start).toBeEnabled());
  expect(screen.getByLabelText(/HTTP\(S\) URLs/)).toHaveValue(source);
  expect(requests()).not.toContain('/api/transfers/start');
  fireEvent.click(start);
  const picker = await screen.findByLabelText('Share · Choose file for local transfer…');
  expect(screen.queryByRole('complementary', { name: 'app.zip' })).not.toBeInTheDocument();
  expect(screen.getByText('Built-in HTTP')).toBeVisible();
  expect(requests()).not.toContain('/api/local-share/snapshot');
  expect(requests().filter((path) => path.endsWith('/start') || path.endsWith('/batch'))).toEqual([
    '/api/transfers/start',
    '/api/transfers/batch',
  ]);
  const file = new File(['picked bytes'], 'chosen.zip');
  fireEvent.change(picker, { target: { files: [file] } });
  expect(await screen.findByText('chosen.zip')).toBeVisible();
  expect(screen.queryByText('app.zip')).not.toBeInTheDocument();
  expect(router.state.location.href).toBe('/files/local');
  expect(JSON.stringify([router.state.location.state, localStorage, sessionStorage])).not.toMatch(
    /chosen\.zip|private|file-secret|media-secret|picked bytes/
  );
  expect(screen.getByRole('button', { name: 'Send 1 file' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: /Laptop 192/ }));
  expect(sends()).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'Send 1 file' }));
  await screen.findByText('Files received and checksums matched.');
  expect(sends()).toHaveLength(1);
  expect(sends()[0][1]?.body).toBe(file);
  expect(sends()[0][0]).toContain(`?peer=${peer.id}&name=chosen.zip`);
});

it('reopens the same helper from search after changing save intent, keeping the shared draft', async () => {
  const { requests } = openFiles();
  fireEvent.change(await screen.findByLabelText(/HTTP\(S\) URLs/), { target: { value: source } });
  async function openDeno() {
    fireEvent.click(screen.getByRole('button', { name: /^Find anything/ }));
    const field = await screen.findByRole('combobox', { name: 'Search commands' });
    fireEvent.change(field, { target: { value: 'get deno' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Video tool' })).toHaveValue('deno')
    );
  }
  await openDeno();
  expect(screen.getByLabelText(/HTTP\(S\) URLs/)).toHaveValue(source);
  fireEvent.change(screen.getByLabelText(/HTTP\(S\) URLs/), { target: { value: movie } });
  fireEvent.change(screen.getByLabelText('Video tool'), { target: { value: 'ffmpeg' } });
  fireEvent.change(screen.getByLabelText('Save as'), { target: { value: 'file' } });
  await openDeno();
  expect(screen.getByLabelText(/HTTP\(S\) URLs/)).toHaveValue(movie);
  expect(requests()).not.toContain('/api/media/install');
});

it('carries a media selection once and lets Local transfer reopen Downloads without URL data', async () => {
  const { router, sends } = openFiles(true);
  const picker = await screen.findByLabelText('Share · Choose files for local transfer…');
  const files = [new File(['a'], 'first.jpg'), new File(['b'], 'second.jpg')];
  fireEvent.change(picker, { target: { files } });
  await screen.findByRole('button', { name: 'Send 2 files' });
  const nav = () => within(screen.getByRole('navigation', { name: 'Files workflows' }));
  fireEvent.click(nav().getByRole('link', { name: 'Downloads' }));
  expect(await screen.findByRole('heading', { name: 'Downloader' })).toBeVisible();
  expect(router.state.location.href).toBe('/downloader');
  fireEvent.click(nav().getByRole('link', { name: /Local transfer/ }));
  expect(await screen.findByRole('button', { name: 'Send files' })).toBeDisabled();
  expect(screen.queryByText('first.jpg')).not.toBeInTheDocument();
  expect(sends()).toHaveLength(0);
});
