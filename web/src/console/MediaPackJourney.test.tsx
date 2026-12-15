import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { managedIds } from './extension-library';
import { mediaIds } from './media-packs';
import { createProtoPeekRouter } from './router';

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

it.each([
  'during',
  'after',
])('opens the gallery engine in Files %s a library install without starting another download', async (when) => {
  let installed = false;
  let complete!: () => void;
  const pending = new Promise<void>((resolve) => {
    complete = resolve;
  });
  function inventory(ids: readonly string[]) {
    return Response.json({
      schemaVersion: 1,
      tools: ids.map((id) => ({
        id,
        status: 'unavailable',
        version: '',
        message: '',
        canInstall: false,
        canRemove: false,
        installBytes: 0,
        ...(id === 'gallery-dl'
          ? {
              status: installed ? 'installed' : 'available',
              canInstall: !installed,
              canRemove: installed,
              version: '1',
              installBytes: installed ? 0 : 22541572,
              sourceUrl: 'https://github.com/example/gallery',
            }
          : {}),
      })),
    });
  }
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/api/extensions/managed?view=library')) return inventory(managedIds);
    if (url.endsWith('/api/media/install?view=library')) {
      expect(init?.method).toBe('POST');
      expect(JSON.parse(String(init?.body))).toEqual({ engine: 'gallery-dl' });
      if (when === 'during') await pending;
      expect(init?.signal?.aborted).toBe(false);
      installed = true;
      return inventory(mediaIds);
    }
    if (url.endsWith('/api/media/snapshot')) {
      return Response.json({
        tools: [
          {
            name: 'gallery-dl',
            path: installed ? '/managed/gallery-dl' : '',
            canRemove: installed,
            help: 'Gallery setup',
            canInstall: true,
            installBytes: 22541572,
          },
          {
            name: 'native-go',
            path: 'Built in',
            help: 'Direct media',
            canInstall: false,
            installBytes: 0,
          },
        ],
        jobs: [],
        directory: '/tmp/downloads',
      });
    }
    return Response.json({});
  });
  vi.stubGlobal('fetch', fetchMock);
  const router = createProtoPeekRouter(createMemoryHistory({ initialEntries: ['/extensions'] }));
  render(<RouterProvider router={router} />);
  await screen.findByRole('heading', { name: 'Extension library', level: 1 });
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search extensions' }), {
    target: { value: 'gallery album' },
  });
  expect(await screen.findByRole('link', { name: 'gallery-dl' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Pin gallery-dl' }));
  fireEvent.click(screen.getByRole('button', { name: 'Pinned (1)' }));
  expect(screen.getAllByRole('article')).toHaveLength(1);
  expect(screen.getByRole('button', { name: 'Unpin gallery-dl' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  expect(fetchMock).toHaveBeenCalledTimes(1);
  fireEvent.click(await screen.findByRole('button', { name: 'Get gallery-dl' }));
  if (when === 'after')
    expect(await screen.findByRole('button', { name: 'Remove gallery-dl' })).toBeVisible();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('link', { name: 'Open gallery-dl in Files' }));
  if (when === 'during') {
    await screen.findByRole('region', { name: 'Engine setup' });
    await screen.findByText('Gallery setup');
    expect(screen.getByRole('button', { name: /Get gallery-dl/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Cancel download' })).toBeEnabled();
    complete();
  }
  expect(await screen.findByText(/gallery-dl · Installed/)).toBeVisible();
  expect(router.state.location.pathname).toBe('/downloader');
  expect(screen.getByRole('region', { name: 'Engine setup' })).toHaveFocus();
  expect(router.state.location.search).toEqual({ mediaTool: 'gallery-dl' });
  expect(screen.getByRole('button', { name: /Images & galleries/ })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
});
