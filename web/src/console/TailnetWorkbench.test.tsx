import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import {
  clearPendingHandoff,
  consumePendingHandoff,
  storePendingHandoff,
} from './app/handoff-store';
import { TailnetWorkbench } from './TailnetWorkbench';
import type { TailSnapshot } from './tailnet-api';

const openScan = vi.fn();
vi.mock('./ProtocolShellContext', () => ({
  useProtocolShell: () => ({ openScan, openHandoff: storePendingHandoff }),
}));
afterEach(() => {
  vi.unstubAllGlobals();
  openScan.mockClear();
  clearPendingHandoff();
  localStorage.clear();
});
const snapshot: TailSnapshot = {
  available: true,
  path: '/usr/bin/tailscale',
  observedAt: '2026-09-06T12:00:00Z',
  revision: 'revision1',
  version: '1.fixture',
  state: 'Running',
  tailnet: 'example.test',
  magicDNS: 'fixture.ts.net',
  self: null,
  peers: [
    {
      id: 'peer1',
      name: 'Dev peer',
      dnsName: 'dev.fixture.ts.net',
      os: 'linux',
      ips: ['100.64.0.2'],
      routes: [],
      online: true,
      active: false,
      connection: 'idle',
      endpoint: '',
      relay: 'nyc',
      exitNode: false,
      exitNodeOption: true,
      taildropAvailable: false,
      fileSharingReason: '',
      lastSeen: '',
      lastHandshake: '',
      keyExpiry: '',
      rxBytes: '10',
      txBytes: '20',
    },
  ],
  profiles: [
    {
      id: 'work',
      nickname: 'Work',
      account: 'user@example.test',
      tailnet: 'example.test',
      selected: true,
    },
  ],
  warnings: [],
};

it('stays quiet until inspection and prepares a service handoff without probing it', async () => {
  const fetch = vi.fn(async () => Response.json(snapshot));
  vi.stubGlobal('fetch', fetch);
  render(<TailnetWorkbench />);
  expect(fetch).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Inspect Tailscale' }));
  await screen.findByRole('button', { name: 'Dev peer' });
  fireEvent.click(screen.getByRole('button', { name: 'Inspect peer service' }));
  expect(openScan).toHaveBeenCalledWith({ initialTarget: '100.64.0.2:80' });
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('keeps presence, reported connection and roles independent, with no hidden peer target', async () => {
  const fetch = vi.fn(async () =>
    Response.json({
      ...snapshot,
      peers: [
        ...snapshot.peers,
        {
          ...snapshot.peers[0],
          id: 'edge',
          name: 'Edge device',
          dnsName: 'store.example.test',
          ips: ['fd7a:115c:a1e0::17'],
          online: null,
          exitNodeOption: false,
          routes: ['10.42.0.0/24'],
          lastSeen: '2026-10-20T11:00:00Z',
        },
        {
          ...snapshot.peers[0],
          id: 'via-derp',
          name: 'Relay device',
          active: true,
          connection: 'DERP relay',
        },
      ],
    })
  );
  vi.stubGlobal('fetch', fetch);
  render(<TailnetWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect Tailscale' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Unknown 1' }));
  const details = screen.getByRole('complementary', { name: 'Device Edge device' });
  expect(details).toHaveTextContent('Unknown · idle');
  expect(details).toHaveTextContent('nyc · assignment alone does not prove relay use');
  expect(details).toHaveTextContent('2026-10-20T11:00:00Z');
  expect(within(details).queryByRole('button', { name: 'Review exit node' })).toBeNull();
  fireEvent.change(screen.getByLabelText('Find a Tailscale device'), {
    target: { value: '  STORE 10.42 ' },
  });
  fireEvent.change(screen.getByLabelText('Filter by peer feature'), {
    target: { value: 'Routes' },
  });
  expect(screen.getByText('1 of 3 shown')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Inspect peer service' }));
  expect(openScan).toHaveBeenCalledExactlyOnceWith({ initialTarget: '[fd7a:115c:a1e0::17]:80' });
  fireEvent.change(screen.getByLabelText('Filter by connection'), {
    target: { value: 'DERP relay' },
  });
  expect(screen.getByText('No matching peers in this snapshot.')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Inspect peer service' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Check peer connection' })).toBeNull();
  expect(localStorage.getItem('protopeek.tailnet.view.v1')).not.toContain('STORE');
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(screen.getByText('3 of 3 shown')).toBeVisible();
  expect(fetch).toHaveBeenCalledOnce();
});

it('uses only the selected IP for one-use network drafts, even when the service port is invalid', async () => {
  const time = new Date(Date.now() - 1000).toISOString();
  const ip = 'fd7a:115c:a1e0::9';
  const fetch = vi.fn(async () =>
    Response.json({
      ...snapshot,
      observedAt: time.replace('Z', '123456Z'),
      peers: [{ ...snapshot.peers[0], ips: ['100.64.0.2', ip] }],
    })
  );
  vi.stubGlobal('fetch', fetch);
  render(<TailnetWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect Tailscale' }));
  fireEvent.change(await screen.findByLabelText('Peer address'), { target: { value: ip } });
  for (const value of ['0', '-1', '2e3', '65536', '22:80']) {
    fireEvent.change(screen.getByLabelText('Peer service port'), { target: { value } });
    expect(screen.getByRole('button', { name: 'HTTP draft' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'gRPC draft' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Inspect peer service' })).toBeDisabled();
  }
  for (const [name, kind] of [
    ['Next-hop draft', 'next-hop-target-draft'],
    ['Path draft', 'path-target-draft'],
  ] as const) {
    fireEvent.click(screen.getByRole('button', { name }));
    const pending = consumePendingHandoff(kind);
    expect(pending?.storage).toBe('memory');
    expect(pending?.provenance).toEqual({
      source: 'tailscale-status',
      path: '/network/tailnet',
      quality: 'observed',
      observedAt: time,
    });
    expect(pending?.draft.target).toEqual({ kind: 'next-hop-target', target: ip });
    expect(consumePendingHandoff(kind)).toBeNull();
  }
  expect(openScan).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledOnce();
});

it('takes a selected recipient or exit node to review and invalidates an edited transfer', async () => {
  const fetch = vi.fn(async () =>
    Response.json({
      ...snapshot,
      peers: [
        ...snapshot.peers,
        {
          ...snapshot.peers[0],
          id: 'files',
          name: 'File server',
          ips: ['100.64.0.11'],
          taildropAvailable: true,
        },
      ],
    })
  );
  vi.stubGlobal('fetch', fetch);
  render(<TailnetWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect Tailscale' }));
  fireEvent.click(await screen.findByRole('button', { name: 'File server' }));
  fireEvent.click(screen.getByRole('button', { name: 'Review exit node' }));
  const review = await screen.findByRole('region', { name: 'Review Tailscale operation' });
  expect(review).toHaveTextContent('Use exit node');
  expect(review).toHaveTextContent('File server · 100.64.0.11');
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss operation' }));
  fireEvent.click(screen.getByRole('button', { name: 'Devices' }));
  fireEvent.click(screen.getByRole('button', { name: 'File server' }));
  fireEvent.click(screen.getByRole('button', { name: 'Choose file for Taildrop' }));
  expect(screen.getByLabelText('Taildrop recipient')).toHaveValue('files');
  fireEvent.change(screen.getByLabelText('Taildrop local path'), {
    target: { value: '/file.txt' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send file to File server' }));
  expect(
    await screen.findByRole('region', { name: 'Review Tailscale operation' })
  ).toHaveTextContent('File server · 100.64.0.11');
  fireEvent.change(screen.getByLabelText('Taildrop local path'), { target: { value: '/other' } });
  expect(screen.queryByRole('button', { name: 'Send with Taildrop' })).toBeNull();
  expect(fetch).toHaveBeenCalledOnce();
});

it('requires an explicit reviewed action and sends the observed revision', async () => {
  const fetch = vi.fn(async (url: string, _init?: RequestInit) =>
    Response.json(url.endsWith('/action') ? { output: 'done', arguments: ['down'] } : snapshot)
  );
  vi.stubGlobal('fetch', fetch);
  render(<TailnetWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect Tailscale' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Accounts' }));
  fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
  const disconnect = await screen.findByRole('button', { name: 'Disconnect Tailscale' });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  fireEvent.click(disconnect);
  await screen.findByText('done');
  const init = fetch.mock.calls[1][1] as RequestInit;
  expect(JSON.parse(String(init.body))).toEqual({
    action: 'disconnect',
    target: '',
    path: '',
    revision: 'revision1',
    consent: true,
  });
});

it('aborts inspection and discards its late response', async () => {
  let finish!: (response: Response) => void;
  let signal: AbortSignal | undefined;
  vi.stubGlobal(
    'fetch',
    vi.fn((_url, init) => {
      signal = init.signal;
      return new Promise<Response>((resolve) => {
        finish = resolve;
      });
    })
  );
  render(<TailnetWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect Tailscale' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel operation' }));
  expect(signal?.aborted).toBe(true);
  await act(async () => finish(Response.json(snapshot)));
  expect(screen.queryByRole('button', { name: 'Dev peer' })).not.toBeInTheDocument();
});

it('explains a missing client without showing available network controls', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({ ...snapshot, available: false, warnings: ['Tailscale was not found.'] })
    )
  );
  render(<TailnetWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect Tailscale' }));
  expect(await screen.findByRole('link', { name: 'Install Tailscale' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Accounts' })).not.toBeInTheDocument();
});

it('retires the old peer and pending review if a refresh loses permission', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(snapshot))
    .mockResolvedValueOnce(
      new Response('Check the installed client permissions.', { status: 403 })
    );
  vi.stubGlobal('fetch', fetch);
  render(<TailnetWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect Tailscale' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Review exit node' }));
  await screen.findByRole('button', { name: 'Use exit node' });
  fireEvent.click(screen.getByRole('button', { name: 'Refresh Tailscale' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('permissions');
  expect(screen.queryByRole('button', { name: 'Use exit node' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Devices' })).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(2);
});

it('previews a separate HTTPS Headscale login and offers a reviewed switch back', async () => {
  const accounts = [
    ...snapshot.profiles,
    {
      id: 'custom',
      nickname: 'Headscale',
      account: 'headscale-user',
      tailnet: 'private.test',
      selected: true,
    },
  ];
  const fetch = vi.fn(async (url: string, _init?: RequestInit) =>
    Response.json(
      url.endsWith('/action')
        ? {
            outcome: 'completed',
            output: 'Login completed privately.',
            observedAt: snapshot.observedAt,
            previousProfileId: 'work',
            snapshot: {
              ...snapshot,
              accountsObserved: true,
              profiles: accounts.map((profile) => ({
                ...profile,
                selected: profile.id === 'custom',
              })),
            },
          }
        : { ...snapshot, accountsObserved: true }
    )
  );
  vi.stubGlobal('fetch', fetch);
  render(<TailnetWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect Tailscale' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Accounts' }));
  const server = await screen.findByLabelText('Control-server URL');
  fireEvent.change(server, { target: { value: 'https://headscale.example.test' } });
  fireEvent.click(screen.getByRole('button', { name: 'Review custom login' }));
  expect(fetch).toHaveBeenCalledOnce();
  const login = await screen.findByRole('button', { name: 'Add custom control-server account' });
  expect(screen.getByText('Finish sign-in on this computer')).toBeInTheDocument();
  expect(screen.getByText(/native terminal prints the private browser/)).toBeInTheDocument();
  expect(screen.getByText(/On Linux, login may require sudo/)).toBeInTheDocument();
  expect(
    screen.getAllByText("tailscale login '--login-server=https://headscale.example.test/'")
  ).toHaveLength(2);
  fireEvent.click(login);
  expect(
    await screen.findByRole('button', { name: 'Review switch back to previous account' })
  ).toBeInTheDocument();
  expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toMatchObject({
    action: 'login-server',
    target: 'https://headscale.example.test/',
    revision: 'revision1',
    consent: true,
  });
  fireEvent.click(screen.getByRole('button', { name: 'Review switch back to previous account' }));
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(await screen.findByRole('button', { name: 'Switch account' })).toBeEnabled();
});

it('normalizes Unicode control-server URL quotes before showing shell-safe native commands', async () => {
  const fetch = vi.fn(async () => Response.json({ ...snapshot, accountsObserved: true }));
  vi.stubGlobal('fetch', fetch);
  render(<TailnetWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect Tailscale' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Accounts' }));
  fireEvent.change(await screen.findByLabelText('Control-server URL'), {
    target: { value: "https://headscale.example.test/it’s/o'neal" },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Review custom login' }));
  await screen.findByText('Finish sign-in on this computer');
  expect(
    screen.getByText(
      "tailscale login '--login-server=https://headscale.example.test/it%E2%80%99s/o''neal'"
    )
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "tailscale login '--login-server=https://headscale.example.test/it%E2%80%99s/o'\"'\"'neal'"
    )
  ).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledOnce();
});

it('refuses Headscale review with an unknown account, credentials, or an edited target', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        ...snapshot,
        accountsObserved: true,
        profiles: [{ ...snapshot.profiles[0], selected: false }],
      })
    )
    .mockResolvedValueOnce(Response.json({ ...snapshot, accountsObserved: true }));
  vi.stubGlobal('fetch', fetch);
  render(<TailnetWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect Tailscale' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Accounts' }));
  const server = await screen.findByLabelText('Control-server URL');
  fireEvent.change(server, { target: { value: 'https://headscale.example.test' } });
  const review = screen.getByRole('button', { name: 'Review custom login' });
  expect(review).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Refresh Tailscale' }));
  await screen.findByText('Local client snapshot refreshed.');
  fireEvent.click(review);
  await screen.findByRole('button', { name: 'Add custom control-server account' });
  for (const value of [
    'https://user:secret@headscale.example.test',
    'http://headscale.example.test',
    'https://headscale.example.test?key=secret',
    'https://headscale.example.test#secret',
  ]) {
    fireEvent.change(server, { target: { value } });
    fireEvent.click(review);
    expect(screen.queryByRole('button', { name: 'Add custom control-server account' })).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('without credentials');
  }
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(localStorage)).not.toContain('secret');
});
it('retains the failed409 outcome and newly observed daemon state without reporting success', async () => {
  const fetch = vi.fn(async (url: URL | string) =>
    String(url).endsWith('/action')
      ? Response.json(
          {
            action: 'disconnect',
            outcome: 'failed',
            output: 'The native client reported a permission restriction.',
            observedAt: snapshot.observedAt,
            snapshot: { ...snapshot, state: 'Stopped', revision: 'revision2' },
          },
          { status: 409 }
        )
      : Response.json(snapshot)
  );
  vi.stubGlobal('fetch', fetch);
  render(<TailnetWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect Tailscale' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Accounts' }));
  fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Disconnect Tailscale' }));
  expect(
    await screen.findByText(
      'Operation did not complete. Review the observed state before retrying.'
    )
  ).toBeVisible();
  expect(screen.getByText('Stopped')).toBeVisible();
  expect(screen.getByText('The native client reported a permission restriction.')).toBeVisible();
  expect(
    screen.queryByText('CLI completed. Current daemon state was observed again.')
  ).not.toBeInTheDocument();
});

it('clears stale controls but retains failed409 output when native reobservation is unavailable', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: URL | string) =>
      String(url).endsWith('/action')
        ? Response.json(
            {
              action: 'disconnect',
              outcome: 'failed',
              output: 'The native client reported a permission restriction.',
              observedAt: snapshot.observedAt,
            },
            { status: 409 }
          )
        : Response.json(snapshot)
    )
  );
  render(<TailnetWorkbench />);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect Tailscale' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Accounts' }));
  fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Disconnect Tailscale' }));
  expect(
    await screen.findByText('The native client reported a permission restriction.')
  ).toBeVisible();
  expect(screen.getByRole('status')).toHaveTextContent('Operation did not complete');
  expect(screen.queryByRole('button', { name: 'Accounts' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Inspect Tailscale' })).toBeEnabled();
});
