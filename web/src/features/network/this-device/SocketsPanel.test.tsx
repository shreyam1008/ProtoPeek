import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import type { ThisPCActivity, ThisPCCapabilities, ThisPCSocket } from '@/console/this-pc-api';

import { SocketsPanel } from './SocketsPanel';

const tcp: ThisPCSocket = {
  protocol: 'tcp4',
  state: 'LISTEN',
  local: { address: '0.0.0.0', port: 8080, wildcard: true },
  remote: { address: '0.0.0.0', port: 0, wildcard: true },
  exposure: 'all-interfaces',
  ownerStatus: 'observed',
  processes: [{ pid: 7, comm: 'demo' }],
  ownersTruncated: false,
};

const udp: ThisPCSocket = {
  ...tcp,
  protocol: 'udp4',
  state: 'UNCONNECTED',
  local: { address: '127.0.0.1', port: 5353, wildcard: false },
  exposure: 'loopback-only',
};

const capabilities = {
  status: 'ready' as const,
  value: {
    schemaVersion: 1,
    scope: 'process-network-namespace',
    scopeNotice: 'Local process/network namespace.',
    snapshot: { supported: true, reason: '' },
    activity: { supported: true, reason: '', requiresAcknowledgement: true },
    trafficSample: { supported: true, reason: '', durationsMs: [500, 1000, 2000] },
    publicIdentity: {
      supported: true,
      reason: '',
      requiresAcknowledgement: true,
      provider: 'ipify',
      bgpOriginProvider: 'Team Cymru',
      dnsResolverDisclosure: 'A DNS lookup may occur.',
    },
  } satisfies ThisPCCapabilities,
};

const activity = {
  status: 'ready' as const,
  value: {
    schemaVersion: 1,
    status: 'ok',
    scope: 'process-network-namespace',
    scopeNotice: 'Local process/network namespace.',
    observedAt: '2026-09-03T12:00:00Z',
    listeners: [tcp, udp],
    connections: [],
    truncated: false,
    limits: { maxSockets: 4096, maxProcesses: 512, maxFileDescriptors: 16384, wallTimeMs: 2000 },
    notes: [],
  } satisfies ThisPCActivity,
};

it('offers draft-only destinations for TCP listeners and leaves UDP as evidence', () => {
  const onHandoff = vi.fn();
  render(
    <SocketsPanel
      kind="listeners"
      capabilities={capabilities}
      activity={activity}
      onOpen={vi.fn()}
      onCancel={vi.fn()}
      onHandoff={onHandoff}
    />
  );

  expect(screen.getByText(/TCP binds can prefill drafts/i)).toBeVisible();
  expect(screen.getByText('UDP evidence only')).toBeVisible();
  expect(screen.getByRole('link', { name: 'Capture traffic on port 8080' })).toHaveAttribute(
    'href',
    '#/network/packets?mode=live&port=8080'
  );
  expect(screen.getByRole('link', { name: 'Capture traffic on port 5353' })).toHaveAttribute(
    'href',
    '#/network/packets?mode=live&port=5353'
  );
  const menu = screen.getByText('Open draft').closest('details');
  expect(menu).not.toBeNull();
  if (!menu) return;
  fireEvent.click(within(menu).getByText('Open draft'));

  for (const [label, kind] of [
    ['HTTP', 'http-url-draft'],
    ['gRPC', 'grpc-target-draft'],
    ['Route', 'next-hop-target-draft'],
    ['Diagnostics', 'diagnostic-target-draft'],
    ['Plan Cloudflare route', 'publish-origin-draft'],
  ] as const) {
    fireEvent.click(within(menu).getByRole('button', { name: label }));
    expect(onHandoff).toHaveBeenLastCalledWith(tcp, kind);
  }
  expect(onHandoff).toHaveBeenCalledTimes(5);
});

it('does not offer URL-shaped drafts for a scoped IPv6 listener', () => {
  const scoped = {
    ...tcp,
    protocol: 'tcp6' as const,
    local: { address: 'fe80::1234%12', port: 8080, wildcard: false },
    remote: { address: '::', port: 0, wildcard: true },
    exposure: 'interface-bound' as const,
  };
  render(
    <SocketsPanel
      kind="listeners"
      capabilities={capabilities}
      activity={{ ...activity, value: { ...activity.value, listeners: [scoped] } }}
      onOpen={vi.fn()}
      onCancel={vi.fn()}
      onHandoff={vi.fn()}
    />
  );

  const menu = screen.getByText('Open gRPC / Route draft').closest('details');
  expect(menu).not.toBeNull();
  if (!menu) return;
  expect(within(menu).queryByRole('button', { name: 'HTTP' })).not.toBeInTheDocument();
  expect(within(menu).queryByRole('button', { name: 'Diagnostics' })).not.toBeInTheDocument();
  expect(
    within(menu).queryByRole('button', { name: 'Plan Cloudflare route' })
  ).not.toBeInTheDocument();
  expect(within(menu).getByRole('button', { name: 'gRPC' })).toBeInTheDocument();
  expect(within(menu).getByRole('button', { name: 'Route' })).toBeInTheDocument();
});

it('does not offer drafts when link-local IPv6 evidence lacks an interface scope', () => {
  const missingScope = {
    ...tcp,
    protocol: 'tcp6' as const,
    local: { address: 'fe80::1234', port: 8080, wildcard: false },
    remote: { address: '::', port: 0, wildcard: true },
    exposure: 'interface-bound' as const,
  };
  render(
    <SocketsPanel
      kind="listeners"
      capabilities={capabilities}
      activity={{ ...activity, value: { ...activity.value, listeners: [missingScope] } }}
      onOpen={vi.fn()}
      onCancel={vi.fn()}
      onHandoff={vi.fn()}
    />
  );

  expect(screen.getByText('IPv6 scope missing')).toBeVisible();
  expect(screen.queryByText('Open draft')).not.toBeInTheDocument();
  expect(screen.queryByText('Open gRPC / Route draft')).not.toBeInTheDocument();
});

it('combines search and protocol filters and recovers from no matches', () => {
  render(
    <SocketsPanel
      kind="listeners"
      capabilities={capabilities}
      activity={activity}
      onOpen={vi.fn()}
      onCancel={vi.fn()}
    />
  );
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'demo' } });
  fireEvent.change(screen.getByRole('combobox', { name: 'Protocol filter' }), {
    target: { value: 'udp' },
  });
  expect(screen.queryByText('8080')).not.toBeInTheDocument();
  expect(screen.getByText('5353')).toBeVisible();
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'missing' } });
  expect(screen.getByText('No sockets match your filters.')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(screen.getByText('8080')).toBeVisible();
  expect(screen.getByText('5353')).toBeVisible();
});

it('sorts ports numerically and keeps handoffs attached to their socket', () => {
  const lower = { ...tcp, local: { ...tcp.local, port: 90 } };
  const onHandoff = vi.fn();
  render(
    <SocketsPanel
      kind="listeners"
      capabilities={capabilities}
      activity={{ ...activity, value: { ...activity.value, listeners: [tcp, lower] } }}
      onOpen={vi.fn()}
      onCancel={vi.fn()}
      onHandoff={onHandoff}
    />
  );
  let rows = screen.getAllByRole('row').slice(1);
  expect(within(rows[0]).getByText('90')).toBeVisible();
  fireEvent.change(screen.getByRole('combobox', { name: 'Sort sockets' }), {
    target: { value: 'port-desc' },
  });
  rows = screen.getAllByRole('row').slice(1);
  expect(within(rows[0]).getByText('8080')).toBeVisible();
  fireEvent.click(within(rows[0]).getByText('Open draft'));
  fireEvent.click(within(rows[0]).getByRole('button', { name: 'HTTP' }));
  expect(onHandoff).toHaveBeenLastCalledWith(tcp, 'http-url-draft');
});
