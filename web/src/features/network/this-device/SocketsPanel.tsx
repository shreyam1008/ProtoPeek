import { Activity, Radio } from 'lucide-react';
import { useMemo, useState } from 'react';

import type { ThisPCActivity, ThisPCCapabilities, ThisPCSocket } from '@/console/this-pc-api';

import type { IdleResource, Resource } from './device-state';
import { type ListenerHandoffKind, listenerIPv6ScopeMissing } from './listener-handoff';

const handoffActions = [
  ['http-url-draft', 'HTTP'],
  ['grpc-target-draft', 'gRPC'],
  ['next-hop-target-draft', 'Route'],
  ['diagnostic-target-draft', 'Diagnostics'],
  ['publish-origin-draft', 'Plan Cloudflare route'],
] as const satisfies readonly [ListenerHandoffKind, string][];

function formatEndpoint(endpoint: ThisPCSocket['local']) {
  const address = endpoint.address || (endpoint.wildcard ? '*' : 'not reported');
  const host = address.includes(':') && address !== '*' ? `[${address}]` : address;
  return `${host}:${endpoint.port}`;
}

function processLabel(socket: ThisPCSocket) {
  if (socket.processes.length) {
    const owners = socket.processes.map((process) => `${process.comm} (PID ${process.pid})`);
    return `${owners.join(', ')}${socket.ownersTruncated ? ', more owners omitted' : ''}`;
  }
  if (socket.ownerStatus === 'restricted') return 'Restricted by the host';
  if (socket.ownerStatus === 'unsupported') return 'Unsupported on this platform';
  return 'No owner found';
}

function listenerExposure(socket: ThisPCSocket) {
  const labels: Record<ThisPCSocket['exposure'], string> = {
    'loopback-only': 'Loopback only',
    'interface-bound': 'Interface bound',
    'all-interfaces': 'All interfaces',
    unknown: 'Unknown',
  };
  return labels[socket.exposure];
}

function SocketTable({
  sockets,
  kind,
  onHandoff,
  query,
  setQuery,
}: {
  sockets: ThisPCSocket[];
  kind: 'listeners' | 'connections';
  onHandoff?: (socket: ThisPCSocket, kind: ListenerHandoffKind) => void;
  query: string;
  setQuery: (query: string) => void;
}) {
  const [shown, setShown] = useState(50);
  const [protocol, setProtocol] = useState('all');
  const [sort, setSort] = useState('port');
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return sockets
      .filter(
        (socket) =>
          (protocol === 'all' || socket.protocol.startsWith(protocol)) &&
          [
            socket.protocol,
            socket.state,
            formatEndpoint(socket.local),
            formatEndpoint(socket.remote),
            socket.exposure,
            socket.ownerStatus,
            ...socket.processes.flatMap((process) => [process.comm, String(process.pid)]),
          ].some((value) => value.toLowerCase().includes(needle))
      )
      .sort((a, b) =>
        sort === 'process'
          ? processLabel(a).localeCompare(processLabel(b)) || a.local.port - b.local.port
          : sort === 'port-desc'
            ? b.local.port - a.local.port
            : a.local.port - b.local.port
      );
  }, [query, sockets, protocol, sort]);

  if (!sockets.length) {
    return (
      <p className="this-pc-empty">
        No {kind === 'listeners' ? 'local listeners' : 'current connections'} observed in this
        namespace.
      </p>
    );
  }
  const visible = filtered.slice(0, shown);
  const keyOccurrences = new Map<string, number>();
  const keyedVisible = visible.map((socket) => {
    const base = `${socket.protocol}-${formatEndpoint(socket.local)}-${formatEndpoint(socket.remote)}-${socket.state}-${socket.processes.map((process) => `${process.pid}:${process.comm}`).join(',')}`;
    const occurrence = keyOccurrences.get(base) ?? 0;
    keyOccurrences.set(base, occurrence + 1);
    return { key: `${base}-${occurrence}`, socket };
  });
  return (
    <div className="this-pc-table-region">
      <div className="this-pc-socket-summary">
        {[
          [new Set(sockets.map((socket) => socket.local.port)).size, 'local ports'],
          [
            new Set(sockets.flatMap((socket) => socket.processes.map((owner) => owner.pid))).size,
            'observed processes',
          ],
          [
            sockets.filter((socket) => socket.exposure === 'all-interfaces').length,
            'wildcard binds',
          ],
        ].map(([count, label]) => (
          <span key={label}>
            <strong>{count}</strong> {label}
          </span>
        ))}
      </div>
      <div className="this-pc-table-tools">
        <label>
          <span className="sr-only">Filter {kind}</span>
          <input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setShown(50);
            }}
            placeholder="Search port, process, PID or address"
          />
        </label>
        {[
          {
            label: 'Protocol filter',
            value: protocol,
            change: setProtocol,
            options: [
              ['all', 'TCP + UDP'],
              ['tcp', 'TCP only'],
              ['udp', 'UDP only'],
            ],
          },
          {
            label: 'Sort sockets',
            value: sort,
            change: setSort,
            options: [
              ['port', 'Port: low to high'],
              ['port-desc', 'Port: high to low'],
              ['process', 'Process name'],
            ],
          },
        ].map((control) => (
          <select
            key={control.label}
            aria-label={control.label}
            value={control.value}
            onChange={(event) => {
              control.change(event.target.value);
              setShown(50);
            }}
          >
            {control.options.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        ))}
        <span role="status">
          Showing {visible.length} of {filtered.length}
          {filtered.length !== sockets.length ? ` filtered from ${sockets.length}` : ''}
        </span>
      </div>
      <div className="this-pc-table-wrap">
        <table className="this-pc-table">
          <thead>
            <tr>
              <th>Port</th>
              <th>Protocol</th>
              <th>Local endpoint</th>
              {kind === 'connections' ? <th>Remote endpoint</th> : null}
              <th>State</th>
              <th>Process</th>
              {kind === 'listeners' ? <th>Bind scope</th> : null}
              {kind === 'listeners' && onHandoff ? <th>Use in</th> : null}
              <th>Traffic</th>
            </tr>
          </thead>
          <tbody>
            {keyedVisible.map(({ key, socket }) => (
              <tr key={key}>
                <td data-label="Port">
                  <strong className="this-pc-socket-port">{socket.local.port}</strong>
                </td>
                <td data-label="Protocol">
                  <code>{socket.protocol.toUpperCase()}</code>
                </td>
                <td data-label="Local endpoint">
                  <code>{formatEndpoint(socket.local)}</code>
                </td>
                {kind === 'connections' ? (
                  <td data-label="Remote endpoint">
                    <code>{formatEndpoint(socket.remote)}</code>
                  </td>
                ) : null}
                <td data-label="State">
                  <span className="this-pc-socket-state">{socket.state || 'Not reported'}</span>
                </td>
                <td data-label="Process">{processLabel(socket)}</td>
                {kind === 'listeners' ? (
                  <td data-label="Bind scope">{listenerExposure(socket)}</td>
                ) : null}
                {kind === 'listeners' && onHandoff ? (
                  <td data-label="Use in">
                    {listenerIPv6ScopeMissing(socket) ? (
                      <span className="this-pc-handoff-unavailable">IPv6 scope missing</span>
                    ) : socket.protocol === 'tcp4' || socket.protocol === 'tcp6' ? (
                      <details className="this-pc-handoff-menu">
                        <summary>
                          {socket.local.address.includes('%')
                            ? 'Open gRPC / Route draft'
                            : 'Open draft'}
                        </summary>
                        <fieldset aria-label={`Use ${formatEndpoint(socket.local)}`}>
                          {(socket.local.address.includes('%')
                            ? handoffActions.slice(1, 3)
                            : handoffActions
                          ).map(([draft, label]) => (
                            <button
                              type="button"
                              key={draft}
                              onClick={() => onHandoff(socket, draft)}
                            >
                              {label}
                            </button>
                          ))}
                        </fieldset>
                      </details>
                    ) : (
                      <span className="this-pc-handoff-unavailable">UDP evidence only</span>
                    )}
                  </td>
                ) : null}
                <td data-label="Traffic">
                  {socket.local.port > 0 ? (
                    <a
                      className="this-pc-button is-quiet"
                      href={`#/network/packets?mode=live&port=${socket.local.port}`}
                      aria-label={`Capture traffic on port ${socket.local.port}`}
                    >
                      Capture traffic
                    </a>
                  ) : (
                    'Port not reported'
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!filtered.length ? (
        <div className="this-pc-empty" role="status">
          <p>No sockets match your filters.</p>
          <button
            type="button"
            className="this-pc-button is-quiet"
            onClick={() => {
              setQuery('');
              setProtocol('all');
              setShown(50);
            }}
          >
            Clear filters
          </button>
        </div>
      ) : null}
      {visible.length < filtered.length ? (
        <button
          type="button"
          className="this-pc-button is-quiet this-pc-show-more"
          onClick={() => setShown((current) => Math.min(current + 50, filtered.length))}
        >
          Show 50 more
        </button>
      ) : null}
    </div>
  );
}

function ActivityNotes({ activity }: { activity: ThisPCActivity }) {
  return (
    <aside className="this-pc-notes">
      <details>
        <summary>
          Observation details · {activity.listeners.length + activity.connections.length} of at most{' '}
          {activity.limits.maxSockets} sockets{activity.truncated ? ' · partial result' : ''}
        </summary>
        {activity.truncated ? (
          <p>
            Bounded to {activity.limits.maxSockets} sockets under a {activity.limits.wallTimeMs} ms
            processing budget.
          </p>
        ) : null}
        {activity.notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
      </details>
    </aside>
  );
}

export function SocketsPanel({
  kind,
  capabilities,
  activity,
  handoffError,
  onOpen,
  onCancel,
  onHandoff,
}: {
  kind: 'listeners' | 'connections';
  capabilities: Resource<ThisPCCapabilities>;
  activity: IdleResource<ThisPCActivity>;
  handoffError?: string;
  onOpen: () => void;
  onCancel: () => void;
  onHandoff?: (socket: ThisPCSocket, kind: ListenerHandoffKind) => void;
}) {
  const [query, setQuery] = useState('');
  const listeners = kind === 'listeners';
  const capability = capabilities.status === 'ready' ? capabilities.value.activity : null;
  const title = listeners ? 'Local listeners' : 'Current connections';
  const action =
    activity.status === 'ready'
      ? listeners
        ? 'Inspect again'
        : 'Observe again'
      : listeners
        ? 'Inspect local listeners'
        : 'Inspect current connections';
  return (
    <section
      className="this-pc-panel this-pc-workspace-panel"
      aria-labelledby={listeners ? 'listeners-title' : 'connections-title'}
    >
      <header>
        <div>
          <h2 id={listeners ? 'listeners-title' : 'connections-title'}>{title}</h2>
          <p>
            {listeners
              ? 'Ports bound in the local process/network namespace at observation time.'
              : 'A local socket snapshot. Refresh to observe changes.'}
          </p>
        </div>
        {activity.status === 'loading' ? (
          <button type="button" className="this-pc-button" onClick={onCancel}>
            Cancel observation
          </button>
        ) : (
          <button
            type="button"
            className="this-pc-button"
            disabled={!capability?.supported}
            onClick={onOpen}
          >
            {listeners ? <Radio aria-hidden="true" /> : <Activity aria-hidden="true" />}
            {action}
          </button>
        )}
      </header>
      {activity.status === 'ready' ? (
        <>
          {listeners && onHandoff ? (
            <p className="this-pc-handoff-guidance">
              TCP binds can prefill drafts. Protocol and TLS remain inferred until run.
            </p>
          ) : null}
          {handoffError ? (
            <p className="this-pc-inline-error" role="alert">
              {handoffError}
            </p>
          ) : null}
          <SocketTable
            query={query}
            setQuery={setQuery}
            sockets={listeners ? activity.value.listeners : activity.value.connections}
            kind={kind}
            onHandoff={listeners ? onHandoff : undefined}
          />
          <ActivityNotes activity={activity.value} />
          <p className="this-pc-limitation">
            Capture traffic opens an interface and port filter for TCP and UDP. Choose an interface,
            then start a short capture to see packets visible to this host.
          </p>
          {listeners ? (
            <p className="this-pc-limitation">
              A wildcard local bind does not prove reachability beyond this machine.
            </p>
          ) : null}
        </>
      ) : activity.status === 'loading' ? (
        <p className="this-pc-empty" role="status">
          Reading one local socket snapshot…
        </p>
      ) : activity.status === 'error' ? (
        <p className="this-pc-inline-error" role="alert">
          {activity.error}
        </p>
      ) : (
        <p className="this-pc-empty">
          {listeners
            ? 'Inspect to read local listeners and owners.'
            : 'Inspect to read current connections and owners.'}
          {listeners && !capability?.supported && capability?.reason ? ` ${capability.reason}` : ''}
        </p>
      )}
    </section>
  );
}
