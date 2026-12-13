import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import {
  clearPendingHandoff,
  consumePendingHandoff,
  storePendingHandoff,
} from './app/handoff-store';
import { NetBirdWorkbench } from './NetBirdWorkbench';
import type { NetBirdSnapshot } from './netbird-api';

const openScan = vi.fn();
vi.mock('./ProtocolShellContext', () => ({
  useProtocolShell: () => ({ openScan, openHandoff: storePendingHandoff }),
}));
const snapshot: NetBirdSnapshot = {
  available: true,
  path: '/fixture/netbird',
  observedAt: '2026-10-22T12:00:00Z',
  revision: 'fresh',
  cliVersion: '0.81.3',
  daemonVersion: '0.81.3',
  state: 'Connected',
  profile: 'Work',
  ips: ['100.64.0.1'],
  fqdn: 'this.test',
  management: { url: 'https://management.test', connected: true, hasError: false },
  signal: { url: 'https://signal.test', connected: true, hasError: false },
  peers: [
    {
      id: 'peer',
      name: 'peer.test',
      ips: ['100.64.0.2'],
      state: 'Connected',
      connectionType: 'P2P',
      ice: { local: 'host', remote: 'srflx' },
      endpoints: { local: '192.0.2.1:123', remote: '198.51.100.1:456' },
      relay: '',
      latencyMs: 12.5,
      received: '9223372036854775807',
      sent: '0',
      networks: [],
    },
  ],
  peerTotal: 1,
  relays: [{ uri: 'rels://relay.test', available: true, transport: 'quic', hasError: false }],
  dns: [{ servers: ['100.64.0.1:53'], domains: ['private.test'], enabled: true, hasError: false }],
  warnings: [],
  connectAllowed: false,
  disconnectAllowed: true,
  controlReason: '',
  environment: [],
};
afterEach(() => {
  vi.unstubAllGlobals();
  openScan.mockClear();
  clearPendingHandoff();
});

it('stays quiet and preserves separate native evidence with only an unsent peer handoff', async () => {
  const fetch = vi.fn(async () => Response.json(snapshot));
  vi.stubGlobal('fetch', fetch);
  render(<NetBirdWorkbench />);
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Inspect NetBird' }));
  await screen.findByRole('heading', { name: 'Management' });
  expect(screen.getByRole('heading', { name: 'Signal' })).toBeInTheDocument();
  expect(screen.getByText(/12.50 ms/)).toBeInTheDocument();
  expect(screen.getByText(/host \/ srflx/)).toBeInTheDocument();
  expect(screen.getByText(/quic/)).toBeInTheDocument();
  expect(screen.getByText(/private.test/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Inspect peer service' }));
  expect(openScan).toHaveBeenCalledWith({ initialTarget: '100.64.0.2:80' });
  expect(fetch).toHaveBeenCalledOnce();
});

it('keeps NetBird counts and native state distinct from missing details or a relay assignment', async () => {
  const peer = {
    ...snapshot.peers[0],
    id: 'vpn-2',
    name: 'other.example.test',
    state: 'Suspended',
    connectionType: '',
    relay: 'rels://assigned.example.test',
    networks: ['10.0.0.0/24'],
    latencyMs: null,
    ips: ['100.64.0.8'],
  };
  const fetch = vi.fn(async () =>
    Response.json({ ...snapshot, peerTotal: 9, peers: [...snapshot.peers, peer] })
  );
  vi.stubGlobal('fetch', fetch);
  render(<NetBirdWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect NetBird' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Suspended 1' }));
  fireEvent.change(screen.getByLabelText('Find NetBird peers'), {
    target: { value: '10.0.0.0 SRFLX' },
  });
  expect(screen.getByText('1 of 2 shown · 9 reported')).toBeVisible();
  const selected = screen.getByLabelText('Selected NetBird peer');
  expect(selected).toHaveTextContent('Suspended · Not reported');
  expect(selected).toHaveTextContent('rels://assigned.example.test');
  expect(selected).not.toHaveTextContent('ms · native client observation');
  expect(screen.queryByRole('button', { name: 'Check peer connection' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Inspect peer service' }));
  expect(openScan).toHaveBeenCalledExactlyOnceWith({ initialTarget: '100.64.0.8:80' });
  expect(fetch).toHaveBeenCalledOnce();
});

it('limits the actionable selection to the visible page and clears obsolete peer details', async () => {
  const peers = Array.from({ length: 51 }, (_, index) => ({
    ...snapshot.peers[0],
    id: String(index),
    name: `peer-${index}`,
    ips: [`100.64.0.${index + 2}`],
  }));
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ ...snapshot, peers, peerTotal: peers.length }))
    .mockResolvedValueOnce(Response.json({ ...snapshot, peers: [] }));
  vi.stubGlobal('fetch', fetch);
  render(<NetBirdWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect NetBird' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Next peers' }));
  expect(screen.getByLabelText('Selected NetBird peer')).toHaveTextContent('peer-50');
  fireEvent.click(screen.getByRole('button', { name: 'Inspect peer service' }));
  expect(openScan).toHaveBeenCalledExactlyOnceWith({ initialTarget: '100.64.0.52:80' });
  fireEvent.change(screen.getByLabelText('Find NetBird peers'), { target: { value: 'peer-23' } });
  expect(screen.getByLabelText('Selected NetBird peer')).toHaveTextContent('peer-23');
  fireEvent.click(screen.getByRole('button', { name: 'Refresh NetBird' }));
  expect(await screen.findByText('No peer details reported.')).toBeVisible();
  expect(screen.queryByLabelText('Selected NetBird peer')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Path draft' })).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('never forwards NetBird identity, ICE or relay details into a memory-only gRPC draft', async () => {
  const observedAt = new Date(Date.now() - 5000).toISOString();
  const fetch = vi.fn(async () => Response.json({ ...snapshot, observedAt }));
  vi.stubGlobal('fetch', fetch);
  render(<NetBirdWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect NetBird' }));
  fireEvent.change(await screen.findByLabelText('NetBird peer service port'), {
    target: { value: '65535' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'gRPC draft' }));
  const pending = consumePendingHandoff('grpc-target-draft');
  expect(pending?.storage).toBe('memory');
  expect(pending?.provenance).toEqual({
    source: 'netbird-status',
    path: '/extensions/netbird',
    quality: 'manual',
    observedAt,
  });
  expect(pending?.draft.target).toEqual({
    kind: 'grpc-target',
    address: '100.64.0.2:65535',
    plaintext: true,
  });
  expect(consumePendingHandoff('grpc-target-draft')).toBeNull();
  expect(openScan).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledOnce();
});

it('requires a literal assigned IP even if NetBird reports usable-looking ICE endpoints', async () => {
  const invalid = [
    'peer.test',
    'user:secret@100.64.0.2',
    '010.0.0.1',
    '300.12.34.56',
    '127.0.0.1',
    '0.0.0.0',
    '224.0.0.2',
    '192.0.2.1:8443',
    '100.64.0.2/24',
    '100.64.0.2?token=private',
    'fe80::2%en0',
    'fe80::2',
    'ff02::1',
    '::',
    '::1',
    '::ffff:7f00:1',
    '[fd01::1]:443',
    'fd01::1]@example.test',
    'fd01::1::2',
  ];
  const fetch = vi.fn(async () =>
    Response.json({ ...snapshot, peers: [{ ...snapshot.peers[0], ips: invalid }] })
  );
  vi.stubGlobal('fetch', fetch);
  render(<NetBirdWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect NetBird' }));
  expect(await screen.findByText(/No usable peer IP reported/)).toBeVisible();
  expect(screen.getByText(/198\.51\.100\.1:456/)).toBeVisible();
  expect(screen.queryByRole('button', { name: /draft|Copy IP|Inspect peer service/ })).toBeNull();
  expect(document.body.textContent).not.toContain('token=private');
  expect(fetch).toHaveBeenCalledOnce();
});

it('keeps the original time on expired evidence and asks for a new inspection', async () => {
  const fetch = vi.fn(async () =>
    Response.json({ ...snapshot, observedAt: new Date(Date.now() - 360000).toISOString() })
  );
  vi.stubGlobal('fetch', fetch);
  render(<NetBirdWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect NetBird' }));
  fireEvent.click(await screen.findByRole('button', { name: 'HTTP draft' }));
  expect(screen.getByRole('alert')).toHaveTextContent(/stale.*inspect again/i);
  expect(consumePendingHandoff('http-url-draft')).toBeNull();
  expect(openScan).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledOnce();
});

it('requires review and consent, sends the observed revision, and shows reobserved daemon state', async () => {
  const fetch = vi.fn(async (url: string) =>
    Response.json(
      url.endsWith('/action')
        ? {
            outcome: 'completed',
            message: 'Daemon observed after CLI completion.',
            snapshot: {
              ...snapshot,
              state: 'Idle',
              connectAllowed: true,
              disconnectAllowed: false,
            },
          }
        : snapshot
    )
  );
  vi.stubGlobal('fetch', fetch);
  render(<NetBirdWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect NetBird' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Review disconnect' }));
  expect(fetch).toHaveBeenCalledOnce();
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Disconnect this device' }));
  await screen.findByText('Daemon observed after CLI completion.');
  expect(
    JSON.parse(String((fetch.mock.calls[1] as unknown as [string, RequestInit])[1].body))
  ).toEqual({ action: 'disconnect', revision: 'fresh', consent: true });
  expect(screen.getByText('Idle')).toBeInTheDocument();
});

it('aborts an action, invalidates controls and discards a late daemon response', async () => {
  let complete!: (value: Response) => void;
  let signal!: AbortSignal;
  const fetch = vi.fn((url: string, init: RequestInit) =>
    url.endsWith('/action')
      ? new Promise<Response>((resolve) => {
          complete = resolve;
          signal = init.signal as AbortSignal;
        })
      : Promise.resolve(Response.json(snapshot))
  );
  vi.stubGlobal('fetch', fetch);
  render(<NetBirdWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect NetBird' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Review disconnect' }));
  fireEvent.click(screen.getByRole('button', { name: 'Disconnect this device' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel operation' }));
  expect(signal.aborted).toBe(true);
  expect(screen.getByRole('status')).toHaveTextContent(
    'accepted daemon action may already have applied'
  );
  expect(screen.queryByRole('button', { name: 'Review disconnect' })).not.toBeInTheDocument();
  await act(async () =>
    complete(Response.json({ outcome: 'completed', message: 'stale-result', snapshot }))
  );
  expect(screen.queryByText('stale-result')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Inspect NetBird' })).toBeEnabled();
});

it('cancels inspection without implying a daemon action and ignores its late observation', async () => {
  let complete!: (value: Response) => void;
  let signal!: AbortSignal;
  const fetch = vi.fn((_url: string, init: RequestInit) => {
    signal = init.signal as AbortSignal;
    return new Promise<Response>((resolve) => {
      complete = resolve;
    });
  });
  vi.stubGlobal('fetch', fetch);
  render(<NetBirdWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect NetBird' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel operation' }));
  expect(signal.aborted).toBe(true);
  expect(screen.getByRole('status')).toHaveTextContent(
    'Inspection cancelled locally. No daemon action was requested.'
  );
  await act(async () => complete(Response.json(snapshot)));
  expect(screen.queryByRole('heading', { name: 'Management' })).not.toBeInTheDocument();
  expect(fetch).toHaveBeenCalledOnce();
});

it('keeps unavailable clients and environment-conflicted controls explicit', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({
        ...snapshot,
        connectAllowed: false,
        disconnectAllowed: false,
        environment: ['NB_DAEMON_ADDR'],
        controlReason: 'Restart without environment overrides.',
      })
    )
  );
  render(<NetBirdWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect NetBird' }));
  expect(await screen.findByRole('button', { name: 'Review disconnect' })).toBeDisabled();
  expect(screen.getByText('Restart without environment overrides.')).toBeInTheDocument();
  expect(screen.getByText(/NB_DAEMON_ADDR/)).toBeInTheDocument();
});

it('shows a real missing-client state without exposing connection controls', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => Response.json({ ...snapshot, available: false }))
  );
  render(<NetBirdWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect NetBird' }));
  expect(
    await screen.findByRole('link', { name: 'Install the official NetBird client' })
  ).toHaveAttribute('href', 'https://docs.netbird.io/get-started/install');
  expect(screen.queryByRole('button', { name: 'Review reconnect' })).not.toBeInTheDocument();
  expect(screen.getByText('NetBird client unavailable. No background refresh.')).toBeVisible();
  expect(screen.queryByText(/daemon observed/)).not.toBeInTheDocument();
});
