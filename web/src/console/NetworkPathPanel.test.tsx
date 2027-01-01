import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { type AnchorHTMLAttributes, type ReactNode, StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearPendingHandoff } from './app/handoff-store';
import { clearOperationReceipts, readOperationReceipts } from './app/operation-receipts';
import { NetworkPathPanel } from './NetworkPathPanel';
import { normalizePathTrace } from './network-path';
import { preparePathTarget, takePathTarget } from './network-path-draft';
import { protocolShellEvents } from './ProtocolShellContext';

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    search,
    children,
    ...properties
  }: AnchorHTMLAttributes<HTMLAnchorElement> & {
    to: string;
    search?: Record<string, string>;
    children: ReactNode;
  }) => (
    <a href={`${to}${search ? `?${new URLSearchParams(search)}` : ''}`} {...properties}>
      {children}
    </a>
  ),
}));

const capabilities = {
  perspective: 'protopeek-process',
  os: 'linux',
  capabilities: [
    {
      backend: 'linux-udp-error-queue',
      method: 'udp',
      families: ['ipv4', 'ipv6'],
      available: true,
      privilege: 'none',
      install: 'built-in',
      reason: '',
      limitations: ['Routers may decline to reply.'],
    },
  ],
  limits: {
    maxDestinationBytes: 253,
    maxResolvedAddresses: 8,
    defaultMaxHops: 24,
    maxHops: 32,
    defaultProbesPerHop: 3,
    maxProbesPerHop: 4,
    maxTotalProbes: 96,
    defaultProbeTimeoutMs: 750,
    minProbeTimeoutMs: 100,
    maxProbeTimeoutMs: 2000,
    defaultWallTimeoutMs: 20000,
    maxWallTimeoutMs: 30000,
    maxProbesPerSecond: 20,
    defaultUdpPort: 33434,
  },
  warnings: ['Capability checks do not send path probes.'],
};

const trace = {
  perspective: 'protopeek-process',
  observedAt: '2026-08-21T12:00:00.000Z',
  status: 'complete',
  termination: 'reached',
  reached: true,
  resolution: {
    input: '1.1.1.1',
    source: 'literal',
    network: 'ipv4',
    durationMs: 0.2,
    answers: [{ address: '1.1.1.1', family: 'ipv4' }],
    pinnedAddress: '1.1.1.1',
    pinnedFamily: 'ipv4',
  },
  route: {
    destination: '1.1.1.1',
    family: 'ipv4',
    status: 'ok',
    sourceIp: '192.168.1.20',
    interfaceIndex: 2,
    interfaceName: 'wlan0',
    nextHop: '192.168.1.1',
    onLink: false,
    local: false,
    prefix: 24,
    routeMetric: 600,
    table: 254,
    backend: 'linux-netlink',
    notes: [],
    error: '',
  },
  backend: 'linux-udp-error-queue',
  method: 'udp',
  parameters: {
    family: 'ipv4',
    method: 'udp',
    destinationPort: 33434,
    maxHops: 24,
    probesPerHop: 3,
    perProbeTimeoutMs: 750,
    wallTimeoutMs: 20000,
  },
  hops: [
    {
      ttl: 1,
      responders: ['192.168.1.1'],
      samples: [
        { sequence: 1, status: 'reply', responder: '192.168.1.1', rttMs: 1.1 },
        { sequence: 2, status: 'reply', responder: '192.168.1.1', rttMs: 1.3 },
        { sequence: 3, status: 'reply', responder: '192.168.1.1', rttMs: 1.2 },
      ],
    },
    {
      ttl: 2,
      responders: [],
      samples: [
        { sequence: 1, status: 'timeout', rttMs: null },
        { sequence: 2, status: 'timeout', rttMs: null },
        { sequence: 3, status: 'timeout', rttMs: null },
      ],
    },
    {
      ttl: 3,
      responders: ['1.1.1.1', '1.0.0.1'],
      samples: [
        { sequence: 1, status: 'reply', responder: '1.1.1.1', rttMs: 18 },
        { sequence: 2, status: 'reply', responder: '1.0.0.1', rttMs: 22 },
        { sequence: 3, status: 'timeout', rttMs: null },
      ],
    },
  ],
  warnings: [
    'Each hop RTT is measured from the ProtoPeek process to that responder; it is not per-link latency.',
    'A timeout does not prove that a router or destination is down.',
  ],
  durationMs: 2450,
};

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
  clearPendingHandoff();
  clearOperationReceipts();
});

it('uses a website handoff once without tracing until the user runs it, including in StrictMode', async () => {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) =>
    Response.json(new URL(String(input)).pathname.endsWith('/capabilities') ? capabilities : trace)
  );
  vi.stubGlobal('fetch', fetchMock);
  preparePathTarget('https://example.com/some-page');
  render(
    <StrictMode>
      <NetworkPathPanel />
    </StrictMode>
  );
  await screen.findByText('Built in · no elevation');
  expect(screen.getByLabelText('Hostname or IP')).toHaveValue('example.com');
  expect(screen.getByLabelText('Hostname or IP')).toHaveFocus();
  expect(takePathTarget()).toBe('');
  expect(fetchMock.mock.calls.every(([input]) => String(input).endsWith('/capabilities'))).toBe(
    true
  );
  expect(readOperationReceipts()).toEqual([]);
  fireEvent.change(screen.getByLabelText('Hostname or IP'), {
    target: { value: `https://example.com:8443/health?token=secret${'x'.repeat(1024)}#private` },
  });
  fireEvent.keyDown(screen.getByLabelText('Hostname or IP'), { key: 'Enter' });
  await screen.findByRole('region', { name: 'Measured hop map' });
  const check = screen.getByRole('link', { name: 'Prepare connection check' }) as HTMLAnchorElement;
  expect(new URL(check.href).searchParams.get('target')).toBe('https://example.com:8443');
  expect(check.href).not.toMatch(/secret|private|33434/);
  const request = fetchMock.mock.calls.find(([input]) => String(input).endsWith('/trace'));
  expect(request).toBeDefined();
  expect(readOperationReceipts()).toMatchObject([
    { operation: 'path', outcome: 'success', count: 3 },
  ]);
});

it('retains bounded, source-labelled attribution when saving a measured trace', async () => {
  const attribution = {
    source: 'https://ipwhois.io/documentation',
    entries: [
      {
        ip: '1.1.1.1',
        status: 'observed',
        country: 'Australia',
        asn: 13335,
        isp: 'Cloudflare',
        latitude: -33.87,
        longitude: 151.21,
        observedAt: '2026-09-06T12:00:00Z',
        cached: false,
      },
    ],
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const path = new URL(String(input)).pathname;
      return Response.json(
        path.endsWith('/capabilities')
          ? capabilities
          : path.endsWith('/attribution')
            ? attribution
            : trace
      );
    })
  );
  const save = vi.fn();
  render(<NetworkPathPanel onSaveTrace={save} />);
  await screen.findByText('Built in · no elevation');
  await screen.findByRole('button', { name: 'Trace path' });
  fireEvent.click(screen.getByRole('button', { name: 'Trace path' }));
  const controls = await screen.findByRole('region', { name: 'Optional hop attribution' });
  expect(within(controls).queryByRole('checkbox')).not.toBeInTheDocument();
  fireEvent.click(within(controls).getByRole('button', { name: 'Look up hop labels' }));
  expect((await screen.findAllByText(/AS13335 · Cloudflare · Australia/)).length).toBeGreaterThan(
    0
  );
  expect(
    await screen.findByRole('img', { name: 'Approximate world locations of responding hops' })
  ).toBeVisible();
  expect(screen.getByRole('button', { name: 'Locate hop 3, 1.1.1.1' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  expect(screen.getByText(/1 country · 1 located/)).toBeVisible();
  const peak = screen.getByRole('button', { name: /Hop 3 · 1.1.1.1 18.0 ms, 1.0.0.1 22.0 ms/ });
  fireEvent.click(peak);
  expect(peak).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: 'Hop 2 · No timed reply' })).toBeVisible();
  expect(
    screen.getByText(
      /CDN, VPN, and anycast IPs may show a provider’s registered location rather than where packets traveled/
    )
  ).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Save trace' }));
  const saved = normalizePathTrace(save.mock.calls[0]?.[0]);
  expect(saved.attribution?.source).toBe('https://ipwhois.io/documentation');
  expect(saved.attribution?.entries[0]?.asn).toBe(13335);
  expect(saved.attribution?.entries[0]?.latitude).toBe(-33.87);
  expect(saved.hops[0]?.samples[0]?.rttMs).toBe(1.1);
});

describe('NetworkPathPanel', () => {
  it('retires a pending trace before focusing a replacement draft and ignores a late failure', async () => {
    let fail!: (reason: Error) => void;
    const pending = new Promise<Response>((_, reject) => {
      fail = reject;
    });
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json(capabilities))
      .mockReturnValueOnce(pending);
    vi.stubGlobal('fetch', fetchMock);
    render(<NetworkPathPanel />);
    await screen.findByText('Built in · no elevation');
    fireEvent.change(screen.getByLabelText('Address family'), { target: { value: 'ipv4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Trace path' }));
    expect(screen.getByRole('button', { name: 'Cancel trace' })).toHaveFocus();
    preparePathTarget('2001:db8::5');
    fireEvent(window, new Event(protocolShellEvents.pendingHandoff));
    expect(fetchMock.mock.calls[1][1].signal.aborted).toBe(true);
    expect(screen.getByLabelText('Hostname or IP')).toHaveValue('2001:db8::5');
    expect(screen.getByLabelText('Hostname or IP')).toHaveFocus();
    expect(screen.getByLabelText('Address family')).toHaveValue('auto');
    await act(async () => fail(new Error('Old request failed')));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText(/No trace was started/)).toBeVisible();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(readOperationReceipts()).toMatchObject([{ operation: 'path', outcome: 'stale' }]);
  });

  it('distinguishes a deadline without samples from a silent hop and from a timed unreachable reply', async () => {
    const partial = {
      ...trace,
      status: 'partial',
      reached: false,
      route: { ...trace.route, status: 'unsupported', error: 'Route backend unavailable' },
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json(capabilities))
      .mockResolvedValueOnce(Response.json({ ...partial, termination: 'deadline', hops: [] }))
      .mockResolvedValueOnce(
        Response.json({ ...partial, termination: 'max-hops', hops: [trace.hops[1]] })
      )
      .mockResolvedValueOnce(
        Response.json({
          ...partial,
          termination: 'unreachable',
          hops: [
            {
              ttl: 1,
              responders: ['192.168.1.1'],
              samples: [
                { sequence: 1, status: 'unreachable', responder: '192.168.1.1', rttMs: 1.2 },
              ],
            },
          ],
        })
      );
    vi.stubGlobal('fetch', fetchMock);
    render(<NetworkPathPanel />);
    await screen.findByText('Built in · no elevation');
    const run = screen.getByRole('button', { name: 'Trace path' });
    fireEvent.click(run);
    expect(await screen.findByRole('region', { name: /Time limit reached/ })).toHaveFocus();
    expect(screen.getByText(/No hop samples returned/)).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Measured hop map' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Resolution and route details'));
    const details = screen.getByRole('region', { name: 'Network evidence spine' });
    expect(within(details).getByText(/Route backend unavailable/)).toBeVisible();
    expect(screen.queryByText(/wlan0 · 192.168.1.1/)).not.toBeInTheDocument();
    fireEvent.click(run);
    expect(await screen.findByRole('heading', { name: /Hop limit reached/ })).toBeVisible();
    const map = await screen.findByRole('region', { name: 'Measured hop map' });
    expect(within(map).getByText('Source address unavailable')).toBeVisible();
    expect(within(map).queryByText(trace.route.interfaceName)).not.toBeInTheDocument();
    expect(screen.getByText(/0\/1 responding hop slots · 3 samples/)).toBeVisible();
    expect(screen.getByText(/Missing replies do not prove an outage/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Look up hop labels' })).not.toBeInTheDocument();
    fireEvent.click(run);
    expect(await screen.findByRole('heading', { name: /Unreachable response/ })).toBeVisible();
    expect(screen.getByText(/#1 unreachable 1.20 ms/)).toBeVisible();
    expect(readOperationReceipts().map(({ outcome }) => outcome)).toEqual([
      'failed',
      'partial',
      'partial',
    ]);
  });

  it('does not show late results after the user cancels a trace', async () => {
    let finish!: (response: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).endsWith('/capabilities')
          ? Response.json(capabilities)
          : new Promise<Response>((resolve) => {
              finish = resolve;
            })
      )
    );
    render(<NetworkPathPanel />);
    await screen.findByText('Built in · no elevation');
    fireEvent.click(screen.getByRole('button', { name: 'Trace path' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel trace' }));
    expect(screen.getByText('Path trace cancelled.')).toBeVisible();
    expect(screen.getByLabelText('Hostname or IP')).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Trace path' })).toBeEnabled();
    expect(screen.queryByText('No active trace yet')).not.toBeInTheDocument();
    expect(readOperationReceipts()).toMatchObject([{ operation: 'path', outcome: 'cancelled' }]);
    await act(async () => finish(Response.json(trace)));
    expect(screen.queryByRole('region', { name: 'Measured hop map' })).not.toBeInTheDocument();
    expect(readOperationReceipts()).toHaveLength(1);
  });
  it('recovers from an unreadable local API without sending a trace', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('<html>development server</html>'))
      .mockResolvedValueOnce(Response.json(capabilities));
    vi.stubGlobal('fetch', fetchMock);
    render(<NetworkPathPanel />);
    fireEvent.click(await screen.findByRole('button', { name: 'Retry capability check' }));
    await screen.findByText('Built in · no elevation');
    expect(screen.getByRole('button', { name: 'Trace path' })).toBeEnabled();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.every(([input]) => String(input).endsWith('/capabilities'))).toBe(
      true
    );
  });
  it('selects native ICMP automatically on Windows and names the actual probe protocol', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          ...capabilities,
          os: 'windows',
          capabilities: [
            {
              ...capabilities.capabilities[0],
              backend: 'windows-icmp-echo',
              method: 'icmp',
              families: ['ipv4'],
            },
          ],
        })
      )
    );
    render(<NetworkPathPanel />);
    expect(await screen.findByText('Built in · no elevation')).toBeVisible();
    expect(screen.getByRole('option', { name: 'Auto · native ICMP' })).toBeInTheDocument();
    await screen.findByRole('button', { name: 'Trace path' });
    expect(screen.getByRole('button', { name: 'Trace path' })).toBeEnabled();
    expect(screen.getByRole('option', { name: 'UDP · unavailable' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Hostname or IP'), { target: { value: '2001:db8::9' } });
    expect(screen.getByRole('button', { name: 'Trace path' })).toBeDisabled();
    expect(screen.getByText(/No native path tracer is available for IPV6/i)).toBeVisible();
    fireEvent.change(screen.getByLabelText('Hostname or IP'), { target: { value: 'owned.test' } });
    fireEvent.change(screen.getByLabelText('Address family'), { target: { value: 'ipv6' } });
    expect(screen.getByRole('button', { name: 'Trace path' })).toBeDisabled();
    expect(screen.getByText(/No native path tracer is available for IPV6/i)).toBeVisible();
  });
  it('rejects a mismatched literal family before submitting and treats mapped IPv4 as IPv4', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json(capabilities));
    vi.stubGlobal('fetch', fetchMock);
    render(<NetworkPathPanel />);
    await screen.findByText('Built in · no elevation');
    const destination = screen.getByLabelText('Hostname or IP');
    const run = screen.getByRole('button', { name: 'Trace path' });
    fireEvent.change(screen.getByLabelText('Address family'), { target: { value: 'ipv4' } });
    fireEvent.change(destination, { target: { value: 'https://[2001:db8::1]:443/' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/does not match the selected family/);
    expect(run).toBeDisabled();
    fireEvent.keyDown(destination, { key: 'Enter' });
    fireEvent.change(destination, { target: { value: '::ffff:192.0.2.1' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(run).toBeEnabled();
    expect(fetchMock).toHaveBeenCalledOnce();
  });
  it('requires explicit probe consent, sends the exact bounded plan, and renders truthful hop evidence', async () => {
    // biome-ignore lint/suspicious/noDocumentCookie: jsdom does not implement the Cookie Store API
    document.cookie = '_protopeek_csrf_token=trace-token; path=/';
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) =>
      Response.json(
        new URL(String(input)).pathname.endsWith('/capabilities') ? capabilities : trace
      )
    );
    vi.stubGlobal('fetch', fetchMock);
    const onSaveTrace = vi.fn();
    render(<NetworkPathPanel onSaveTrace={onSaveTrace} />);

    expect(await screen.findByText('Built in · no elevation')).toBeVisible();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Trace path' })).toBeEnabled();
    expect(screen.getByText(/24 hops × 3 probes.*72 maximum probes.*20 s wall/i)).toBeVisible();
    fireEvent.click(screen.getByText('Example targets · Cloudflare / Google DNS'));
    expect(screen.getByText(/Anycast.*not a fixed datacenter/i)).toBeVisible();
    await screen.findByRole('button', { name: 'Trace path' });
    fireEvent.click(screen.getByRole('button', { name: 'Trace path' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body))).toEqual({
      destination: '1.1.1.1',
      family: 'auto',
      method: 'auto',
      destinationPort: 33434,
      maxHops: 24,
      probesPerHop: 3,
      perProbeTimeoutMs: 750,
      wallTimeoutMs: 20000,
      consent: { activeProbe: true, publicTarget: true },
    });

    fireEvent.click(await screen.findByText('Resolution and route details'));
    const spine = await screen.findByRole('region', { name: 'Network evidence spine' });
    expect(within(spine).getByText('Literal address')).toBeVisible();
    expect(within(spine).getByText('Kernel route')).toBeVisible();
    expect(within(spine).getByText('Active hop trace')).toBeVisible();
    expect(within(spine).getByText('Destination reached')).toBeVisible();
    expect(screen.getByText('wlan0 · 192.168.1.1')).toBeVisible();
    expect(screen.getByText(/No reply.*may still forward traffic/i)).toBeVisible();
    expect(screen.getByText('1.1.1.1 · 1.0.0.1')).toBeVisible();
    expect(screen.getAllByText(/RTT from this machine/i).length).toBeGreaterThan(0);
    expect(screen.getByText('18.0 ms median RTT')).toBeVisible();
    expect(screen.getByRole('list', { name: 'Hop 3 RTT by responder' })).toBeVisible();
    expect((await screen.findAllByText(/not per-link latency/i))[0]).toBeVisible();
    fireEvent.click(screen.getByText('How to read hops and region labels'));
    expect(screen.getByText('Multiple responders')).toBeVisible();
    const rawSummary = screen.getByText('Raw normalized evidence');
    expect(rawSummary.closest('details')?.querySelector('pre')).toBeNull();
    fireEvent.click(rawSummary);
    await waitFor(() => expect(rawSummary.closest('details')?.querySelector('pre')).toBeVisible());
    const rawEvidence = rawSummary.closest('details')?.querySelector('pre');
    expect(rawEvidence).toBeVisible();
    expect(JSON.parse(rawEvidence?.textContent ?? '')).toEqual(normalizePathTrace(trace));

    fireEvent.click(screen.getByRole('button', { name: 'Save trace' }));
    expect(onSaveTrace).toHaveBeenCalledWith(
      expect.objectContaining({ backend: 'linux-udp-error-queue' })
    );
  });

  it('shows a truthful unsupported state and never offers silent installation or elevation', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          ...capabilities,
          os: 'darwin',
          capabilities: [
            {
              ...capabilities.capabilities[0],
              backend: 'unsupported',
              available: false,
              install: 'not-offered',
              reason: 'No proven unprivileged native backend is available on this build.',
            },
          ],
        })
      )
    );
    render(<NetworkPathPanel />);

    expect(await screen.findByText(/No native path tracer is available/i)).toBeVisible();
    expect(
      screen.getByText('No proven unprivileged native backend is available on this build.')
    ).toBeVisible();
    expect(screen.queryByText('No active trace yet')).not.toBeInTheDocument();
    expect(
      screen.getByText(/ProtoPeek never runs a package manager or asks for root\/admin/i)
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Trace path' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: /install/i })).not.toBeInTheDocument();
  });

  it('cancels an active trace through AbortSignal and keeps cancellation visible', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      if (new URL(String(input)).pathname.endsWith('/capabilities')) {
        return Promise.resolve(Response.json(capabilities));
      }
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(new DOMException('Aborted', 'AbortError'))
        );
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(<NetworkPathPanel />);
    await screen.findByText('Built in · no elevation');
    await screen.findByRole('button', { name: 'Trace path' });
    fireEvent.click(screen.getByRole('button', { name: 'Trace path' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel trace' }));

    expect(await screen.findByText('Path trace cancelled.')).toBeVisible();
  });

  it('blocks a plan that exceeds the backend total-probe limit', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json(capabilities))
    );
    render(<NetworkPathPanel />);

    await screen.findByText('Built in · no elevation');
    fireEvent.change(screen.getByLabelText('Max hops'), { target: { value: '32' } });
    fireEvent.change(screen.getByLabelText('Probes / hop'), { target: { value: '4' } });
    await screen.findByRole('button', { name: 'Trace path' });

    expect(screen.getByText(/128-probe plan exceeds the 96-probe backend limit/i)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Trace path' })).toBeDisabled();
  });

  it('explains invalid plan fields and keeps the actual wall limit in milliseconds', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json(capabilities))
      .mockResolvedValueOnce(Response.json(trace));
    vi.stubGlobal('fetch', fetchMock);
    render(<NetworkPathPanel />);
    await screen.findByText('Built in · no elevation');
    fireEvent.click(screen.getByText('Probe plan and limits'));
    const wall = screen.getByLabelText(/Wall limit/);
    fireEvent.change(wall, { target: { value: '31' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/Wall limit.*1 to 30s/);
    expect(screen.getByRole('button', { name: 'Trace path' })).toBeDisabled();
    expect(fetchMock).toHaveBeenCalledOnce();
    fireEvent.change(wall, { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: 'Trace path' }));
    await screen.findByText('Hop evidence from this machine');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).wallTimeoutMs).toBe(12000);
  });

  it('keeps a late save completion attached to its own observation', async () => {
    let finish!: () => void;
    const save = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        })
    );
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json(capabilities))
        .mockResolvedValueOnce(Response.json(trace))
        .mockResolvedValueOnce(Response.json({ ...trace, observedAt: new Date().toISOString() }))
    );
    render(<NetworkPathPanel onSaveTrace={save} />);
    await screen.findByText('Built in · no elevation');
    const run = screen.getByRole('button', { name: 'Trace path' });
    fireEvent.click(run);
    fireEvent.click(await screen.findByRole('button', { name: 'Save trace' }));
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();
    fireEvent.click(run);
    await screen.findByRole('button', { name: 'Save trace' });
    await act(async () => finish());
    expect(screen.getByRole('button', { name: 'Save trace' })).toBeEnabled();
  });

  it('binds displayed evidence to one exact editable probe plan', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        Response.json(
          new URL(String(input)).pathname.endsWith('/capabilities') ? capabilities : trace
        )
      )
    );
    render(<NetworkPathPanel />);

    await screen.findByText('Built in · no elevation');
    expect(screen.queryByRole('checkbox', { name: /authorize/ })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Hostname or IP'), {
      target: { value: 'example.test' },
    });
    expect(screen.getByRole('button', { name: 'Trace path' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Trace path' }));
    expect(await screen.findByText('Hop evidence from this machine')).toBeVisible();

    fireEvent.change(screen.getByLabelText('Max hops'), { target: { value: '12' } });
    expect(screen.queryByText('Hop evidence from this machine')).not.toBeInTheDocument();
  });
});
