import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { BootstrapResponse } from '@/shared/types';

import { getCompatibilityRouteTargets } from './app/feature-registry';
import { emptyHTTPDraft } from './http-draft-store';
import { saveHTTPRecipe } from './http-library';
import { diagnosticModes, diagnosticsSearch } from './network-diagnostics';
import { createProtoPeekRouter } from './router';

it('keeps every diagnostic mode and target in the actual router search contract', () => {
  const router = createProtoPeekRouter(createMemoryHistory());
  for (const [mode] of diagnosticModes) {
    const search = { mode, target: 'http://[::1]:8080' };
    expect(router.buildLocation({ to: '/network/diagnostics', search }).search).toEqual(
      diagnosticsSearch(search)
    );
  }
});

const bootstrap: BootstrapResponse = {
  appName: 'ProtoPeek',
  version: 'test',
  target: 'Choose a gRPC target',
  launcherMode: true,
  initialScanTarget: '',
  basePath: '/',
  docsURL: '',
  repoURL: '',
  learnURL: '',
  grpcWebURL: '',
  debuggingURL: '',
  authorName: '',
  authorURL: '',
  defaultMetadata: [],
  targetDefaults: {
    address: '',
    plaintext: true,
    insecure: false,
    authority: '',
    cacertPath: '',
    certPath: '',
    keyPath: '',
    schemaSource: 'reflection',
    protoFiles: [],
    importPaths: [],
    protosets: [],
  },
  grpcurlOptions: '',
  services: [],
};

afterEach(() => {
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe('protocol routes', () => {
  it('finds saved HTTP requests globally and loads them without invoking the endpoint', async () => {
    saveHTTPRecipe('QA reusable health', {
      ...emptyHTTPDraft(),
      url: 'http://127.0.0.1:43111/echo',
      method: 'POST',
      bodyMode: 'json',
      body: '{"fixture":true}',
      rememberBody: true,
    });
    const fetchMock = vi.fn(async (_url: RequestInfo | URL) => Response.json(bootstrap));
    vi.stubGlobal('fetch', fetchMock);
    render(
      <RouterProvider
        router={createProtoPeekRouter(createMemoryHistory({ initialEntries: ['/'] }))}
      />
    );
    fireEvent.click(await screen.findByRole('button', { name: /^Find anything/ }));
    const search = await screen.findByRole('combobox', { name: 'Search commands' });
    fireEvent.change(search, { target: { value: 'reusable health' } });
    fireEvent.click(
      await screen.findByRole('option', { name: /Load HTTP request: QA reusable health/ })
    );
    await waitFor(() =>
      expect(screen.getByRole('textbox', { name: 'Request URL' })).toHaveValue(
        'http://127.0.0.1:43111/echo'
      )
    );
    expect(screen.getByRole('combobox', { name: 'HTTP method' })).toHaveValue('POST');
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('http/request'))).toBe(false);
    expect(await screen.findByRole('complementary', { name: 'Saved HTTP requests' })).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Request name' })).toHaveValue('QA reusable health');
    expect(screen.getByRole('button', { name: 'Update selected' })).toBeEnabled();
  });
  it.each(getCompatibilityRouteTargets())('redirects $route to $target', async ({
    route,
    target,
  }) => {
    const router = createProtoPeekRouter(createMemoryHistory({ initialEntries: [route] }));

    await router.load();

    expect(router.state.location.pathname).toBe(target);
  });

  it('ignores malformed recent-discovery storage while rendering the dashboard', async () => {
    window.localStorage.setItem('protopeek.discoveries.v1', JSON.stringify({ invalid: true }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(bootstrap))
    );
    const router = createProtoPeekRouter(createMemoryHistory({ initialEntries: ['/'] }));

    render(<RouterProvider router={router} />);

    expect(
      await screen.findByRole('heading', { name: 'What do you need to check?' })
    ).toBeInTheDocument();
    const recent = screen.getByRole('region', { name: 'Recent services' });
    expect(within(recent).getByText('Services you discover appear here.')).toBeVisible();
    expect(recent.querySelectorAll('article')).toHaveLength(0);
  });

  it('owns the HTTP query boundary inside the lazy HTTP route', async () => {
    const router = createProtoPeekRouter(
      createMemoryHistory({ initialEntries: ['/protocols/http'] })
    );

    render(<RouterProvider router={router} />);

    expect(await screen.findByText('Request workbench')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/protocols/http');
  });

  it('gives Ctrl+K to one global command dialog while keeping gRPC actions button-only', async () => {
    const grpcBootstrap: BootstrapResponse = {
      ...bootstrap,
      target: 'localhost:50051',
      launcherMode: false,
      services: [
        {
          name: 'demo.Echo',
          description: '',
          methods: [
            {
              name: 'Echo',
              fullName: 'demo.Echo/Echo',
              description: '',
              clientStreaming: false,
              serverStreaming: false,
              requestType: 'demo.EchoRequest',
              responseType: 'demo.EchoResponse',
            },
          ],
        },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const path = new URL(String(input)).pathname;
        if (path.endsWith('/api/bootstrap')) return Response.json(grpcBootstrap);
        if (path.endsWith('/examples')) return Response.json([]);
        if (path.endsWith('/metadata')) {
          return Response.json({
            requestType: 'demo.EchoRequest',
            requestStream: false,
            messageTypes: { 'demo.EchoRequest': [] },
            enumTypes: {},
          });
        }
        if (path.endsWith('/api/protos')) return Response.json({ files: [] });
        throw new Error(`Unexpected request: ${path}`);
      })
    );
    const router = createProtoPeekRouter(
      createMemoryHistory({ initialEntries: ['/protocols/grpc'] })
    );
    render(<RouterProvider router={router} />);
    await screen.findByRole('region', { name: 'Echo call workspace' });

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const dialogs = await screen.findAllByRole('dialog', { name: 'ProtoPeek commands' });
    expect(dialogs).toHaveLength(1);
    expect(within(dialogs[0]).getByRole('option', { name: 'Open Home' })).toBeVisible();
    expect(within(dialogs[0]).queryByRole('option', { name: /Invoke current method/ })).toBeNull();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'ProtoPeek commands' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open gRPC actions' }));
    const grpcActions = screen.getByRole('dialog', { name: 'ProtoPeek commands' });
    expect(
      within(grpcActions).getByRole('option', { name: /Invoke current method/ })
    ).toBeVisible();
  });

  it('uses the dashboard at root and preserves lazy workbench, network, and roadmap routes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const path = new URL(String(input)).pathname;
        const body = path.endsWith('/examples') || path.endsWith('/api/scan') ? [] : bootstrap;
        return {
          ok: true,
          json: async () => body,
          text: async () => JSON.stringify(body),
        } as Response;
      })
    );
    const router = createProtoPeekRouter(createMemoryHistory({ initialEntries: ['/'] }));
    render(<RouterProvider router={router} />);

    expect(
      await screen.findByRole('heading', { name: 'What do you need to check?' })
    ).toBeInTheDocument();
    const quickStarts = screen.getByRole('region', { name: 'Quick starts' });
    expect(within(quickStarts).getByRole('link', { name: /^HTTP request/ })).toHaveAttribute(
      'href',
      '/protocols/http'
    );
    expect(within(quickStarts).getByRole('link', { name: /^gRPC call/ })).toHaveAttribute(
      'href',
      '/protocols/grpc'
    );
    expect(within(quickStarts).getByRole('link', { name: /^Send or receive/ })).toHaveAttribute(
      'href',
      '/files/local'
    );
    const moreTools = screen.getByRole('region', { name: 'More tools' });
    expect(within(moreTools).getByRole('link', { name: 'Nearby devices' })).toHaveAttribute(
      'href',
      '/network/local'
    );
    expect(within(quickStarts).getByRole('link', { name: /^Download a file/ })).toHaveAttribute(
      'href',
      '/downloader'
    );
    expect(screen.getByRole('link', { name: 'Trace a network path' })).toHaveAttribute(
      'href',
      '/network/path'
    );
    expect(screen.getByRole('link', { name: 'Add optional tools' })).toHaveAttribute(
      'href',
      '/extensions'
    );
    expect(screen.getByRole('link', { name: 'Check this device' })).toHaveAttribute(
      'href',
      '/this-pc'
    );
    expect(within(moreTools).getByRole('link', { name: 'Check a website' })).toHaveAttribute(
      'href',
      '/security'
    );

    fireEvent.click(screen.getByRole('button', { name: /Find a service/ }));
    expect(
      await screen.findByRole('dialog', { name: 'Scan target' }, { timeout: 5000 })
    ).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Close scan target dialog' })[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Inspect target' }));
    expect(
      await screen.findByRole('dialog', { name: 'Scan target' }, { timeout: 5000 })
    ).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Close scan target dialog' })[1]);

    await act(async () => {
      await router.navigate({ to: '/security' });
    });
    expect(await screen.findByRole('heading', { name: 'Security' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open Inspect' })).toHaveAttribute(
      'aria-current',
      'page'
    );

    await act(async () => {
      await router.navigate({ to: '/network' });
    });
    expect(
      await screen.findByRole('heading', { name: 'Nearby devices', level: 1 })
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/network/local');
    expect(screen.getByRole('link', { name: 'Open Network' })).toHaveClass('is-active');

    await act(async () => {
      await router.navigate({ to: '/network/map' });
    });
    expect(
      await screen.findByRole('heading', { name: 'Network evidence map' })
    ).toBeInTheDocument();
    expect(screen.getByText(/logical evidence.*not physical cabling/i)).toBeVisible();

    await act(async () => {
      await router.navigate({ to: '/this-pc' });
    });
    expect(await screen.findByRole('heading', { name: 'This Device' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/this-pc');
    expect(screen.getByRole('link', { name: 'Open Network' })).toHaveClass('is-active');
    expect(screen.getByRole('link', { name: 'Open Network' })).toHaveAttribute(
      'aria-current',
      'page'
    );

    await act(async () => {
      await router.navigate({ to: '/tunnels' });
    });
    expect(await screen.findByRole('heading', { name: 'Tunnel operations' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/tunnels');
    expect(screen.getByRole('link', { name: 'Open Extensions' })).toHaveClass('is-active');

    await act(async () => {
      await router.navigate({ to: '/downloader' });
    });
    expect(await screen.findByRole('heading', { name: 'Downloader' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Open Files' })).toHaveClass('is-active');

    await act(async () => {
      await router.navigate({ to: '/roadmap' });
    });
    expect(await screen.findByRole('heading', { name: 'Product roadmap' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Settings' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(screen.getByText('Owned package channels')).toBeInTheDocument();
    expect(
      screen.getByText(/install checksum-pinned stable archives, declare aria2/)
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Downloader', level: 3 })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Security evidence', level: 3 })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'GoBarryGo bridge', level: 3 })).toBeInTheDocument();
    expect(screen.getByText('WinGet package')).toBeInTheDocument();
    expect(screen.getByText('Bundled Nmap execution')).toBeInTheDocument();
    expect(screen.getByText('Network Path · native platforms')).toBeInTheDocument();
    expect(screen.getByText('Native installed-tool acceptance')).toBeInTheDocument();
    expect(screen.getByText('Broader/public range discovery')).toBeInTheDocument();
  });

  it('opens an HTTP service found by the gRPC launcher in the HTTP workbench', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input)).pathname;
      if (path.endsWith('/api/scan')) {
        return Response.json([
          {
            address: '127.0.0.1:8080',
            alive: true,
            tcp: true,
            grpc: false,
            http: true,
            protocols: ['tcp', 'http'],
            reflection: 'not-checked',
            transport: 'plaintext',
            services: [],
            httpTransport: 'plaintext',
            httpProtocol: 'HTTP/1.1',
            httpStatus: '200 OK',
            httpStatusCode: 200,
            httpServer: '',
            failure: '',
            error: null,
            details: ['http plaintext: HTTP/1.1 200 OK'],
            latencyMs: 2,
          },
        ]);
      }
      if (path.endsWith('/examples')) return Response.json([]);
      return Response.json(bootstrap);
    });
    vi.stubGlobal('fetch', fetchMock);
    const router = createProtoPeekRouter(createMemoryHistory({ initialEntries: ['/grpc'] }));
    render(<RouterProvider router={router} />);

    await screen.findByRole('heading', { name: 'Open a gRPC target.' });
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes('/api/scan'))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Scan common local' }));
    fireEvent.click(await screen.findByRole('button', { name: 'HTTP' }));

    expect(await screen.findByRole('heading', { name: 'Request workbench' })).toBeVisible();
    expect(screen.getByLabelText('Request URL')).toHaveValue('http://127.0.0.1:8080/');
    expect(router.state.location.pathname).toBe('/protocols/http');
    expect(
      fetchMock.mock.calls.filter(([input]) => String(input).includes('/api/scan'))
    ).toHaveLength(1);
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes('/http/request'))).toBe(
      false
    );
  });

  it.each([
    'http',
    'grpc',
  ] as const)('restores sparse %s discoveries after the shell remounts and opens an unsent workbench', async (protocol) => {
    // Match standalone.ScanResult's omitempty output, rather than a fully populated TS fixture.
    const shared = {
      alive: true,
      tcp: true,
      transport: 'plaintext',
      latencyMs: 2,
      httpProtocolTruncated: false,
      httpStatusTruncated: false,
      httpServerTruncated: false,
      errorTruncated: false,
      detailsTruncated: false,
      servicesTruncated: false,
    };
    const scanResult =
      protocol === 'http'
        ? {
            ...shared,
            address: '127.0.0.1:8080',
            grpc: false,
            http: true,
            protocols: ['tcp', 'http'],
            reflection: 'not-checked',
            httpTransport: 'plaintext',
            httpProtocol: 'HTTP/1.1',
            httpStatus: '204 No Content',
            httpStatusCode: 204,
            details: ['http plaintext: HTTP/1.1 204 No Content'],
          }
        : {
            ...shared,
            address: '127.0.0.1:18086',
            grpc: true,
            http: false,
            protocols: ['tcp', 'grpc'],
            reflection: 'available',
            services: ['grpc.health.v1.Health'],
          };
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input)).pathname;
      if (path.endsWith('/api/scan')) return Response.json([scanResult]);
      if (path.endsWith('/examples')) return Response.json([]);
      return Response.json(bootstrap);
    });
    vi.stubGlobal('fetch', fetchMock);
    const router = createProtoPeekRouter(createMemoryHistory({ initialEntries: ['/'] }));
    const first = render(<RouterProvider router={router} />);

    await screen.findByRole('heading', { name: 'What do you need to check?' });
    fireEvent.click(screen.getByRole('button', { name: /Find a service/ }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Scan target' }), {
      target: { value: scanResult.address },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Scan target' }));
    if (protocol === 'http')
      expect(await screen.findByText('HTTP/1.1 · 204 No Content')).toBeInTheDocument();
    let observedAt = '';
    await waitFor(() => {
      const stored = JSON.parse(window.localStorage.getItem('protopeek.discoveries.v1') ?? '[]');
      expect(stored).toHaveLength(1);
      expect(stored[0]).toMatchObject(scanResult);
      observedAt = stored[0].discoveredAt;
      expect(Number.isFinite(Date.parse(observedAt))).toBe(true);
    });
    fireEvent.click(screen.getAllByRole('button', { name: 'Close scan target dialog' })[1]);
    expect(
      within(screen.getByRole('region', { name: 'Recent services' })).getByText(scanResult.address)
    ).toBeVisible();
    first.unmount();

    const restoredRouter = createProtoPeekRouter(createMemoryHistory({ initialEntries: ['/'] }));
    render(<RouterProvider router={restoredRouter} />);
    const recent = await screen.findByRole('region', { name: 'Recent services' });
    const open = within(recent).getByRole('button', {
      name: `Open ${scanResult.address} in ${protocol === 'http' ? 'HTTP' : 'gRPC'}`,
    });
    expect(open).toBeVisible();
    expect(
      JSON.parse(window.localStorage.getItem('protopeek.discoveries.v1') ?? '[]')[0].discoveredAt
    ).toBe(observedAt);
    fireEvent.click(open);
    if (protocol === 'http') {
      expect(await screen.findByLabelText('Request URL')).toHaveValue('http://127.0.0.1:8080/');
      expect(restoredRouter.state.location.pathname).toBe('/protocols/http');
    } else {
      expect(await screen.findByLabelText('Address')).toHaveValue('127.0.0.1:18086');
      expect(screen.getByLabelText('gRPC transport')).toHaveValue('plaintext');
      expect(restoredRouter.state.location.pathname).toBe('/protocols/grpc');
    }
    expect(
      fetchMock.mock.calls.filter(([input]) => String(input).includes('/api/scan'))
    ).toHaveLength(1);
    expect(
      fetchMock.mock.calls.some(([input]) => /http\/request|workspace\/connect/.test(String(input)))
    ).toBe(false);
  });
});
