import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearPendingHandoff } from './app/handoff-store';
import { communityCatalog } from './community-catalog';
import { catalogIds, type ExtensionId, type SingleExtensionSnapshot } from './extension-catalog';
import type { ExtensionPack } from './extension-pack';
import { extensionPreferencesKey } from './extension-preferences';
import { httpDraftStorageKey } from './http-draft-store';
import { mediaIds } from './media-packs';
import { createProtoPeekRouter } from './router';

const mocks = vi.hoisted(() => ({ loadPack: vi.fn() }));
vi.mock('./extension-pack-loader', () => ({ loadExtensionPack: mocks.loadPack }));
const pack: ExtensionPack = {
  tool: 'caddy',
  download: 'https://caddyserver.com/docs/install',
  guide: 'https://caddyserver.com/docs/api',
  setup: { windows: 'Windows setup', darwin: 'macOS setup', linux: 'Linux setup' },
  afterSetup: 'Start the tool separately.',
  notes: ['Keep the admin port private on loopback.'],
  endpoint: {
    url: 'http://127.0.0.1:2019/reverse_proxy/upstreams',
    notice: 'Example only. No request is sent.',
  },
  commands: [{ label: 'Read version', text: 'caddy version' }],
};
function snapshot(id: ExtensionId = 'caddy'): SingleExtensionSnapshot {
  return {
    schemaVersion: 2,
    platform: 'windows',
    architecture: 'amd64',
    observedAt: '2026-10-23T00:00:00Z',
    extensions: [
      {
        id,
        status: 'detected',
        source: 'path',
        path: 'C:/Tools/caddy.exe',
        message: 'Executable located; readiness has not been checked.',
        bundled: false,
        bundledBytes: 0,
      },
    ],
  };
}
function show(path = '/extensions') {
  const router = createProtoPeekRouter(createMemoryHistory({ initialEntries: [path] }));
  return { ...render(<RouterProvider router={router} />), router };
}
const communityCount = communityCatalog.filter(
  (entry) => !(catalogIds as readonly string[]).includes(entry.id)
).length;

const inventory = {
  schemaVersion: 1,
  platform: 'linux',
  tools: ['cloudflared', 'aria2', ...communityCatalog.map(({ id }) => id), ...mediaIds].map(
    (id) => ({
      id,
      status: 'unavailable',
      version: '',
      installBytes: 0,
      canInstall: false,
      canRemove: false,
      message: 'No package.',
      ...(id === 'aria2' ? { status: 'available', canInstall: true } : {}),
      ...(id === 'jq' || id === 'grpcurl'
        ? {
            status: 'available',
            version: '1.2.3',
            installBytes: 1048576,
            canInstall: true,
          }
        : {}),
    })
  ),
};

function stubLegacyFetch(legacy: (url: string, init: RequestInit) => unknown) {
  const managed = vi.fn(async () =>
    Response.json({
      id: 'caddy',
      status: 'available',
      version: '1.0',
      installBytes: 42,
      canInstall: true,
      canRemove: false,
      message: 'Available.',
      sourceUrl: 'https://github.com/example/project/releases/download/v1/file',
    })
  );
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
    if (String(url).includes('/api/extensions/managed?id=caddy')) return managed();
    if (String(url).endsWith('/api/extensions/managed?view=library'))
      return Promise.resolve(Response.json(inventory));
    return legacy(url, init ?? {});
  });
  return managed;
}
beforeEach(() => {
  mocks.loadPack.mockReset().mockResolvedValue(pack);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
  clearPendingHandoff();
});

describe('optional extension library', () => {
  it('refreshes the returning library if an install fails after visiting another tool', async () => {
    let finish!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => {
      finish = resolve;
    });
    const fetch = vi.fn(async (_url: string, init: RequestInit) =>
      init.method === 'POST' ? pending : Response.json(inventory)
    );
    vi.stubGlobal('fetch', fetch);
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Get jq' }));
    fireEvent.click(screen.getByRole('link', { name: 'grpcurl' }));
    await screen.findByRole('heading', { level: 1, name: 'grpcurl' });
    expect(screen.getByRole('button', { name: 'Cancel download' })).toBeEnabled();
    fireEvent.click(screen.getByRole('link', { name: /Extension store/ }));
    await screen.findByRole('searchbox');
    await act(async () => finish(new Response('Package unavailable', { status: 502 })));
    expect(await screen.findByRole('alert')).toHaveTextContent('jq: Package unavailable');
    expect(screen.getByRole('button', { name: 'Installed (0)' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Get jq' })).toBeEnabled();
    expect(fetch.mock.calls.map(([, init]) => init.method ?? 'GET')).toEqual([
      'GET',
      'POST',
      'GET',
    ]);
  });

  it('keeps unrelated operations usable after cancellation and ignores the late install result', async () => {
    let finish!: (response: Response) => void;
    let signal: AbortSignal | null | undefined;
    const fetch = vi.fn(async (_url: string, init: RequestInit) => {
      if (init.method !== 'POST') return Response.json(inventory);
      signal = init.signal;
      return new Promise<Response>((resolve) => {
        finish = resolve;
      });
    });
    vi.stubGlobal('fetch', fetch);
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Get jq' }));
    fireEvent.click(screen.getByRole('button', { name: 'Setup' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel download' }));
    expect(signal?.aborted).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    await act(async () =>
      finish(
        Response.json({
          ...inventory.tools.find((t) => t.id === 'jq'),
          status: 'installed',
          canRemove: true,
          canInstall: false,
          installBytes: 0,
        })
      )
    );
    expect(screen.queryByRole('button', { name: 'Remove jq' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Get grpcurl' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Check companion status' }));
    expect(await screen.findByRole('button', { name: 'Get jq' })).toBeEnabled();
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it('keeps a busy tool visible in Installed until its status can be rechecked', async () => {
    const tools = inventory.tools.map((tool) =>
      tool.id === 'jq'
        ? { ...tool, status: 'installed', canInstall: false, canRemove: true, installBytes: 0 }
        : tool
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) =>
        init.method === 'POST'
          ? new Response('Companion is running', { status: 409 })
          : Response.json({ ...inventory, tools })
      )
    );
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Installed (1)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove jq' }));
    const confirm = screen.getByRole('button', { name: 'Confirm remove' });
    await waitFor(() => expect(confirm).toHaveFocus());
    fireEvent.click(confirm);
    expect(await screen.findByRole('alert')).toHaveTextContent('Companion is running');
    await waitFor(() => expect(screen.getByRole('link', { name: 'jq' })).toHaveFocus());
    expect(screen.queryByText('No installed tools to remove.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Check companion status' }));
    expect(await screen.findByRole('button', { name: 'Remove jq' })).toBeEnabled();
  });
  it('rejects an inventory with duplicate identities but keeps the setup guides usable', async () => {
    const tools = [...inventory.tools.slice(1), inventory.tools[1]];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ ...inventory, tools }))
    );
    show();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not read companion status');
    expect(screen.queryByRole('button', { name: /^Get / })).toBeNull();
    expect(screen.getByRole('link', { name: 'Docker' })).toHaveAttribute(
      'href',
      '/extensions?extension=docker'
    );
  });
  it('combines category and installation filters across the library', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(inventory))
    );
    show();
    const category = await screen.findByRole('combobox', { name: 'Category' });
    fireEvent.click(screen.getByRole('button', { name: 'Managed' }));
    expect(screen.getByRole('button', { name: 'Managed' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByRole('article')).toHaveLength(communityCatalog.length + 6);
    fireEvent.change(category, { target: { value: 'Media' } });
    expect(category).toHaveValue('Media');
    expect(screen.getAllByRole('article')).toHaveLength(4);
    expect(screen.getByRole('link', { name: 'yt-dlp' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Get / })).toBeNull();
  });

  it('distinguishes an installed managed Caddy from a missing PATH installation', async () => {
    const external = snapshot();
    external.extensions[0].status = 'missing';
    external.extensions[0].source = 'none';
    external.extensions[0].path = '';
    external.extensions[0].message = 'Caddy was not located on PATH.';
    vi.stubGlobal('fetch', async (url: string) =>
      String(url).includes('/api/extensions/managed?id=caddy')
        ? Response.json({
            id: 'caddy',
            status: 'installed',
            version: '1.0',
            installBytes: 42,
            canInstall: false,
            canRemove: true,
            message: 'Installed.',
            path: 'C:/isolated/caddy.exe',
          })
        : Response.json(external)
    );
    show('/extensions?extension=caddy');
    expect(await screen.findByText('C:/isolated/caddy.exe')).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Check PATH' }));
    expect(await screen.findByText('Not found on PATH')).toBeInTheDocument();
    expect(screen.getByText('Installed')).toBeInTheDocument();
  });

  it('finds each managed companion once and opens a local install path', async () => {
    const fetch = vi.fn(async (url: string) =>
      url.endsWith('?view=library')
        ? Response.json(inventory)
        : Response.json({
            id: 'grpcurl',
            status: 'available',
            version: '1.0',
            installBytes: 42,
            canInstall: true,
            canRemove: false,
            message: 'Available.',
            sourceUrl: 'https://github.com/example/project/releases/download/v1/file',
          })
    );
    vi.stubGlobal('fetch', fetch);
    show();
    fireEvent.click(await screen.findByRole('button', { name: 'Managed' }));
    expect(screen.getAllByRole('article')).toHaveLength(communityCatalog.length + 6);
    expect(screen.getAllByRole('link', { name: 'Caddy' })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: 'kubectl' })).toHaveLength(1);
    fireEvent.change(screen.getByRole('combobox', { name: 'Category' }), {
      target: { value: 'Inspect traffic & services' },
    });
    expect(screen.getByRole('link', { name: 'grpcurl' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search extensions' }), {
      target: { value: 'grpcurl' },
    });
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(await screen.findByRole('button', { name: 'Get grpcurl' })).toBeEnabled();
    fireEvent.click(screen.getByRole('link', { name: 'Details' }));
    expect(await screen.findByRole('heading', { name: 'grpcurl', level: 1 })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Get grpcurl' })).toHaveClass(
      'pp-button-primary'
    );
    expect(screen.getByRole('button', { name: 'Get grpcurl' })).toBeEnabled();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('prepares the full endpoint as an unsent memory-only HTTP draft', async () => {
    const fetch = vi.fn();
    const managed = stubLegacyFetch(fetch);
    const draftWrites = vi.spyOn(Storage.prototype, 'setItem');
    const rendered = show('/extensions?extension=caddy');
    await screen.findByRole('button', { name: 'Open HTTP draft' });
    await waitFor(() => expect(managed).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText('Endpoint URL'), {
      target: { value: 'http://127.0.0.1:8080/private?access_token=sentinel' },
    });
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Open HTTP draft' }));
    expect(await screen.findByRole('textbox', { name: 'Request URL' })).toHaveValue(
      'http://127.0.0.1:8080/private?access_token=sentinel'
    );
    expect(fetch).not.toHaveBeenCalled();
    expect(JSON.stringify(Object.entries(sessionStorage))).not.toContain('sentinel');
    expect(JSON.stringify(Object.entries(localStorage))).not.toContain('sentinel');
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem(httpDraftStorageKey) ?? '{}').url).toContain(
        '/private'
      )
    );
    const writes = () => draftWrites.mock.calls.filter(([key]) => key === httpDraftStorageKey);
    const assertPrivate = () => {
      expect(localStorage.getItem(httpDraftStorageKey)).not.toContain('sentinel');
      expect(JSON.stringify(Object.entries(sessionStorage))).not.toContain('sentinel');
    };
    assertPrivate();
    const autosaves = writes().length;
    expect(autosaves).toBeGreaterThan(0);
    fireEvent(window, new Event('pagehide'));
    expect(writes()).toHaveLength(autosaves + 1);
    assertPrivate();
    rendered.unmount();
    expect(writes()).toHaveLength(autosaves + 2);
    assertPrivate();
    expect(writes().every(([, raw]) => !raw.includes('sentinel'))).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });
  it('cancels waiting without accepting a late result as a current observation', async () => {
    let resolve: (value: Response) => void = () => {};
    let signal: AbortSignal | undefined;
    stubLegacyFetch(
      vi.fn((_url: string, init: RequestInit) => {
        signal = init.signal as AbortSignal;
        return new Promise<Response>((done) => {
          resolve = done;
        });
      })
    );
    show('/extensions?extension=caddy');
    await screen.findByRole('button', { name: 'Check PATH' });
    await screen.findByRole('button', { name: 'Get Caddy' });
    fireEvent.click(screen.getByRole('button', { name: 'Check PATH' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel check' }));
    expect(signal?.aborted).toBe(true);
    expect(screen.getByRole('status')).toHaveTextContent('Stopped waiting');
    await act(async () => resolve(Response.json(snapshot())));
    expect(screen.queryByText('Executable located')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Check PATH' })).toBeEnabled();
  });
  it('filters and pins with just one local inventory read, no preload or download', async () => {
    const fetch = vi.fn(async () => Response.json(inventory));
    vi.stubGlobal('fetch', fetch);
    show();
    await screen.findByRole('heading', { name: 'Extension store', level: 1 });
    expect(screen.getAllByRole('article')).toHaveLength(catalogIds.length + 4 + communityCount);
    expect(screen.getByRole('link', { name: 'Open live capture' })).toHaveAttribute(
      'href',
      '/network/packets?mode=live'
    );
    expect(screen.getByRole('link', { name: 'Open XML import' })).toHaveAttribute(
      'href',
      '/network/map#import-nmap-xml'
    );
    expect(screen.getByRole('link', { name: 'Open packet reader' })).toHaveAttribute(
      'href',
      '/network/packets?mode=file'
    );
    fireEvent.click(screen.getByText('Built-in tools'));
    expect(screen.getByRole('link', { name: 'Read a packet file' })).toHaveAttribute(
      'href',
      '/network/packets?mode=file'
    );
    for (const link of screen.getAllByRole('link', { name: /Set up|Details/ }))
      fireEvent.mouseEnter(link);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search extensions' }), {
      target: { value: 'docker' },
    });
    expect(screen.getAllByRole('article')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Pin Docker' }));
    expect(screen.getByRole('button', { name: 'Unpin Docker' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(JSON.parse(localStorage.getItem(extensionPreferencesKey) ?? '{}')).toEqual({
      pinned: ['docker'],
    });
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pinned (1)' }));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(mocks.loadPack).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/\/api\/extensions\/managed\?view=library$/),
      expect.objectContaining({ cache: 'no-store' })
    );
  });
  it('recovers empty filters and shows preference failures without losing the in-memory selection', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(inventory))
    );
    show();
    await screen.findByRole('heading', { name: 'Extension store', level: 1 });
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'nothing-matches' } });
    expect(screen.getByRole('heading', { name: 'No matching extensions.' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getAllByRole('article')).toHaveLength(catalogIds.length + 4 + communityCount);
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    fireEvent.click(screen.getByRole('button', { name: 'Pin Docker' }));
    expect(screen.getByRole('alert')).toHaveTextContent('could not be saved');
    expect(screen.getByRole('button', { name: 'Unpin Docker' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    set.mockRestore();
  });
  it('loads only the selected setup; a local check is explicit and does not imply readiness', async () => {
    const fetch = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) =>
      Response.json(snapshot())
    );
    stubLegacyFetch(fetch);
    show('/extensions?extension=caddy');
    await screen.findByRole('button', { name: 'Check PATH' });
    await screen.findByRole('button', { name: 'Get Caddy' });
    expect(mocks.loadPack).toHaveBeenCalledExactlyOnceWith('caddy');
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Setup instructions for'), {
      target: { value: 'windows' },
    });
    expect(screen.getByText('Windows setup')).toBeVisible();
    expect(
      within(screen.getByLabelText('Setup instructions for')).queryByRole('option', {
        name: 'Choose a system',
      })
    ).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Check PATH' }));
    await screen.findByText('Executable located');
    expect(screen.queryByText('Ready')).not.toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0][0])).toMatch(/\/api\/extensions\?id=caddy$/);
    expect(fetch.mock.calls[0][1]).not.toHaveProperty('method', 'POST');
    fireEvent.change(screen.getByLabelText('Setup instructions for'), {
      target: { value: 'linux' },
    });
    expect(screen.getByText('Linux setup')).toBeVisible();
    expect(screen.getByLabelText('Setup instructions for')).toHaveValue('linux');
    expect(
      within(screen.getByLabelText('Setup instructions for')).getAllByRole('option')
    ).toHaveLength(3);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('keeps failure recovery usable and rejects a mismatched single-tool response', async () => {
    const fetch = vi
      .fn()
      .mockRejectedValueOnce(new Error('Host unavailable'))
      .mockResolvedValueOnce(Response.json(snapshot('docker')))
      .mockResolvedValueOnce(Response.json(snapshot()));
    stubLegacyFetch(fetch);
    show('/extensions?extension=caddy');
    await screen.findByRole('button', { name: 'Check PATH' });
    await screen.findByRole('button', { name: 'Get Caddy' });
    fireEvent.click(screen.getByRole('button', { name: 'Check PATH' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Host unavailable');
    expect(screen.getByRole('link', { name: 'Official guide' })).toHaveAttribute(
      'href',
      pack.guide
    );
    fireEvent.click(screen.getByRole('button', { name: 'Check PATH' }));
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('Could not read local tool status')
    );
    expect(screen.queryByText('Executable located')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Check PATH' }));
    await screen.findByText('Executable located');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
  it('aborts and ignores a late host observation after leaving the selected setup', async () => {
    let resolve: (value: Response) => void = () => {};
    let signal: AbortSignal | undefined;
    stubLegacyFetch(
      vi.fn((_url: string, init: RequestInit) => {
        signal = init.signal as AbortSignal;
        return new Promise<Response>((done) => {
          resolve = done;
        });
      })
    );
    const { router } = show('/extensions?extension=caddy');
    await screen.findByRole('button', { name: 'Check PATH' });
    await screen.findByRole('button', { name: 'Get Caddy' });
    fireEvent.click(screen.getByRole('button', { name: 'Check PATH' }));
    await act(async () => {
      await router.navigate({ to: '/extensions', search: {} });
    });
    expect(signal?.aborted).toBe(true);
    await act(async () => resolve(Response.json(snapshot())));
    await screen.findByRole('heading', { name: 'Extension store', level: 1 });
    expect(screen.queryByText(/Last checked/)).not.toBeInTheDocument();
  });
  it('leaves unknown extensions inert and does not load a package or contact the host', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    show('/extensions?extension=not-supported');
    await screen.findByRole('heading', { name: 'Extension not found.' });
    expect(fetch).not.toHaveBeenCalled();
    expect(mocks.loadPack).not.toHaveBeenCalled();
  });
  it('offers retry for a failed lazy setup load and keeps ChatGPT external without a host check', async () => {
    mocks.loadPack
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ ...pack, endpoint: undefined });
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    show('/extensions?extension=chatgpt');
    await screen.findByRole('button', { name: 'Retry setup' });
    fireEvent.click(screen.getByRole('button', { name: 'Retry setup' }));
    await screen.findByRole('link', { name: 'Open ChatGPT web' });
    expect(screen.queryByRole('button', { name: 'Check this host' })).not.toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });
});
