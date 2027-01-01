import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { appStorageKeys } from '@/shared/runtime';
import { clearPendingHandoff, peekPendingHandoff } from './app/handoff-store';
import { createProtoPeekRouter } from './router';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  clearPendingHandoff();
  localStorage.clear();
  sessionStorage.clear();
});

it.each([
  ['Tailscale', '/network/tailnet', 'HTTPS draft', 'Request URL', '/protocols/http'],
  ['NetBird', '/extensions/netbird', 'gRPC draft', 'Address', '/protocols/grpc'],
  ['Tailscale', '/network/tailnet', 'Diagnostics draft', 'Target', '/network/diagnostics'],
  ['NetBird', '/extensions/netbird', 'Diagnostics draft', 'Target', '/network/diagnostics'],
  [
    'Tailscale',
    '/network/tailnet',
    'HTTPS draft',
    'Request URL',
    '/protocols/http',
    'api.lab.ts.net',
  ],
  [
    'Tailscale',
    '/network/tailnet',
    'Diagnostics draft',
    'Target',
    '/network/diagnostics',
    'api.lab.ts.net',
  ],
  ['Tailscale', '/network/tailnet', 'gRPC draft', 'Address', '/protocols/grpc', 'api.lab.ts.net'],
])('opens a selected %s service in the real workbench without sending', async (provider, path, button, field, destination, dns = '') => {
  const tail = provider === 'Tailscale';
  const inspect = tail ? '/api/tailnet/inspect' : '/api/netbird/inspect';
  const ip = 'fd7a:115c:a1e0::42';
  const peer = {
    name: 'Chosen peer',
    id: 'opaque-private-peer-id',
    ips: ['100.64.0.11', ip],
    ...(tail
      ? {
          online: true,
          connection: 'idle',
          os: 'linux',
          routes: [],
          serviceDNS: 'api.lab.ts.net',
          lastProtocol: 'wg-v1',
        }
      : { state: 'Connected', connectionType: 'P2P', networks: [], ice: {}, endpoints: {} }),
  };
  const requests: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: RequestInfo | URL) => {
      const route = new URL(String(url)).pathname;
      requests.push(route);
      if (route === inspect)
        return Response.json({
          available: true,
          observedAt: new Date().toISOString(),
          warnings: [],
          peers: [{ ...peer, id: 'other', name: 'Other peer', ips: ['100.64.0.12'] }, peer],
          ...(tail
            ? { profiles: [], state: 'Running' }
            : {
                ips: [],
                peerTotal: 2,
                management: {},
                signal: {},
                relays: [],
                dns: [],
                environment: [],
              }),
        });
      if (route === '/api/bootstrap')
        return Response.json({
          version: 'fixture',
          appName: 'ProtoPeek',
          target: 'Choose a gRPC target',
          launcherMode: true,
          initialScanTarget: 'localhost:9000',
          targetDefaults: {
            address: '',
            plaintext: true,
            schemaSource: 'reflection',
            protoFiles: [],
            importPaths: [],
            protosets: [],
          },
          services: [],
          defaultMetadata: [],
        });
      throw new Error(`Unexpected request: ${route}`);
    })
  );
  const writes = vi.spyOn(Storage.prototype, 'setItem');
  const router = createProtoPeekRouter(createMemoryHistory({ initialEntries: [path] }));
  render(<RouterProvider router={router} />);
  fireEvent.click(await screen.findByRole('button', { name: `Inspect ${provider}` }));
  fireEvent.click(await screen.findByRole('button', { name: peer.name }));
  fireEvent.change(screen.getByLabelText('Peer address'), { target: { value: ip } });
  fireEvent.change(screen.getByLabelText(/peer service port/i), { target: { value: '8443' } });
  fireEvent.change(screen.getByLabelText('Transport'), { target: { value: 'tls' } });
  if (tail) {
    expect(screen.getByText(/wg-v1 · most recent connection/)).toBeVisible();
    const useDNS = screen.getByLabelText(/Use MagicDNS/);
    expect(useDNS).not.toBeChecked();
    if (dns) fireEvent.click(useDNS);
  } else expect(screen.queryByLabelText(/Use MagicDNS/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: button }));

  const target = await screen.findByLabelText(field);
  const host = dns || `[${ip}]`;
  await waitFor(() =>
    expect(target).toHaveValue(field === 'Request URL' ? `https://${host}:8443/` : `${host}:8443`)
  );
  if (field === 'Address') expect(screen.getByLabelText('gRPC transport')).toHaveValue('tls');
  if (field === 'Target') {
    expect(screen.getByLabelText('Verify TLS after connecting')).toBeChecked();
    expect(screen.getByText(/Handoff kept in memory/)).toBeVisible();
    expect(target).toHaveFocus();
  }
  expect(router.state.location.href).toBe(destination);
  expect(
    peekPendingHandoff(['http-url-draft', 'grpc-target-draft', 'diagnostic-target-draft'])
  ).toBeNull();
  expect(writes.mock.calls.some(([key]) => key === appStorageKeys.pendingHandoff)).toBe(false);
  expect(writes.mock.calls.some(([, value]) => value.includes(peer.id))).toBe(false);
  expect(requests.filter((route) => route !== '/api/bootstrap')).toEqual([inspect]);
});
