import { type ReactNode, useId, useMemo, useRef, useState } from 'react';
import { usePagination } from '@/shared/use-pagination';
import type { NetBirdPeer } from './netbird-api';
import { PrivatePeerDraft } from './PrivatePeerDraft';
import { peerRow } from './private-peer';
import type { TailPeer } from './tailnet-api';
import './private-peer.css';

const clear = { query: '', state: '', connection: '', tag: '' };

export function PrivatePeerExplorer<T extends TailPeer | NetBirdPeer>({
  provider,
  peers,
  reported = peers.length,
  observedAt,
  busy,
  children,
}: {
  provider: T extends TailPeer ? 'Tailscale' : 'NetBird';
  peers: T[];
  reported?: number;
  observedAt: string;
  busy: boolean;
  children: (peer: T) => ReactNode;
}) {
  const tail = provider === 'Tailscale';
  const plural = tail ? 'devices' : 'peers';
  const id = useId();
  const [selected, setSelected] = useState('');
  const [filters, setFilters] = useState(clear);
  const list = useRef<HTMLDivElement>(null);
  const details = useRef<HTMLElement>(null);
  const { rows, states, connections, tags } = useMemo(() => {
    const rows = peers.map((peer) => peerRow(peer));
    const states = new Map<string, number>();
    const connections = new Set<string>();
    const tags = new Set<string>();
    for (const row of rows) {
      states.set(row.state, (states.get(row.state) ?? 0) + 1);
      connections.add(row.connection);
      for (const tag of row.tags) tags.add(tag);
    }
    return { rows, states, connections, tags };
  }, [peers]);
  const matches = useMemo(() => {
    const terms = filters.query.trim().toLowerCase().split(/\s+/);
    return rows.filter(
      (row) =>
        (!filters.state || row.state === filters.state) &&
        (!filters.connection || row.connection === filters.connection) &&
        (!filters.tag || row.tags.includes(filters.tag)) &&
        terms.every((term) => row.search.includes(term))
    );
  }, [rows, filters]);
  const table = usePagination(matches);
  // A refresh may remove a feature or state. Keep the filter visible until cleared.
  const stale = [
    !states.has(filters.state) && filters.state,
    !connections.has(filters.connection) && filters.connection,
    !tags.has(filters.tag) && filters.tag,
  ].filter(Boolean);
  // A hidden peer must never remain actionable after filtering or changing pages.
  const active = table.pageItems.find(({ peer }) => peer.id === selected) ?? table.pageItems[0];
  const filtered = Object.values(filters).some(Boolean);
  function filter(next: Partial<typeof clear>) {
    if (list.current) list.current.scrollTop = 0;
    setFilters({ ...filters, ...next });
  }

  return (
    <section className="pp-peers" aria-label={`${provider} ${plural}`}>
      <div className="pp-peer-layout">
        <div className="pp-peer-directory">
          <div className="pp-peer-tools">
            <h2>{tail ? 'Devices' : 'Peers'}</h2>
            <span aria-live="polite">
              {matches.length} of {peers.length} shown
              {reported !== peers.length ? ` · ${reported} reported` : ''}
            </span>
            {filtered ? (
              <button type="button" onClick={() => filter(clear)}>
                Clear filters
              </button>
            ) : null}
          </div>
          {peers.length && !stale.length ? (
            <>
              <div className="pp-peer-tools pp-peer-states">
                {states.size <= 4 ? (
                  ['', ...states.keys()].map((state) => (
                    <button
                      type="button"
                      key={state}
                      aria-pressed={filters.state === state}
                      onClick={() => filter({ state })}
                    >
                      {state || 'All'} <strong>{states.get(state) ?? peers.length}</strong>
                    </button>
                  ))
                ) : (
                  <select
                    aria-label="Filter by state"
                    value={filters.state}
                    onChange={(event) => filter({ state: event.target.value })}
                  >
                    <option value="">All states</option>
                    {[...states].map(([state, count]) => (
                      <option key={state} value={state}>
                        {state} ({count})
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <input
                type="search"
                aria-label={tail ? 'Find a Tailscale device' : 'Find NetBird peers'}
                placeholder={
                  tail ? 'Name, DNS, IP, OS or route' : 'Name, IP, network or ICE candidate'
                }
                autoComplete="off"
                maxLength={256}
                value={filters.query}
                onChange={(event) => filter({ query: event.target.value })}
              />
              <div className="pp-peer-tools">
                <select
                  aria-label="Filter by connection"
                  value={filters.connection}
                  onChange={(event) => filter({ connection: event.target.value })}
                >
                  <option value="">All connections</option>
                  {[...connections].map((connection) => (
                    <option key={connection}>{connection}</option>
                  ))}
                </select>
                {tags.size > 0 ? (
                  <select
                    aria-label="Filter by peer feature"
                    value={filters.tag}
                    onChange={(event) => filter({ tag: event.target.value })}
                  >
                    <option value="">All features</option>
                    {[...tags].map((tag) => (
                      <option key={tag}>{tag}</option>
                    ))}
                  </select>
                ) : null}
              </div>
            </>
          ) : null}
          {active ? (
            <div className="pp-peer-list" ref={list} key={table.pageIndex}>
              {table.pageItems.map(({ peer, name, ips, state, connection, tags }, index) => (
                <button
                  type="button"
                  key={peer.id}
                  className="pp-peer-row"
                  aria-label={name}
                  aria-describedby={`${id}-${index}`}
                  aria-controls={id}
                  aria-pressed={active.peer === peer}
                  onClick={(event) => {
                    setSelected(peer.id);
                    const panel = details.current;
                    if (
                      panel &&
                      (event.detail === 0 || panel.offsetTop > (list.current?.offsetTop ?? 0))
                    ) {
                      panel.focus({ preventScroll: true });
                      panel.scrollIntoView?.({ block: 'start' });
                    }
                  }}
                >
                  <strong>{name}</strong>
                  <span id={`${id}-${index}`}>
                    <span data-present={state === (tail ? 'Online' : 'Connected')}>{state}</span>
                    <small>
                      {['os' in peer && (peer.os || 'Unknown OS'), ips[0] || 'No IP', ...tags]
                        .filter(Boolean)
                        .join(' · ')}
                    </small>
                    <small>{connection}</small>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p>
              {stale.length
                ? `No longer reported: ${stale.join(', ')}. Clear filters to see the latest snapshot.`
                : peers.length
                  ? 'No matching peers in this snapshot.'
                  : 'No peer details reported.'}
            </p>
          )}
          {table.pageCount > 1 ? (
            <div className="pp-peer-tools">
              <button type="button" disabled={!table.canPreviousPage} onClick={table.previousPage}>
                Previous {plural}
              </button>
              <span>
                Page {table.pageIndex + 1} of {table.pageCount}
              </span>
              <button type="button" disabled={!table.canNextPage} onClick={table.nextPage}>
                Next {plural}
              </button>
            </div>
          ) : null}
        </div>
        {active ? (
          <aside
            ref={details}
            id={id}
            tabIndex={-1}
            aria-label={tail ? `Device ${active.name}` : 'Selected NetBird peer'}
          >
            <button
              className="pp-peer-back"
              type="button"
              onClick={() =>
                list.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus()
              }
            >
              Back to peers
            </button>
            <div aria-live="polite">
              <h3>{active.name}</h3>
              <span>
                {active.state} · {active.connection}
                {'os' in active.peer ? ` · ${active.peer.os || 'Unknown OS'}` : ''}
              </span>
            </div>
            <PrivatePeerDraft
              key={`${active.peer.id}:${observedAt}:${active.ips.join(',')}`}
              provider={provider}
              observedAt={observedAt}
              ips={active.ips}
              serviceDNS={'routes' in active.peer ? active.peer.serviceDNS : undefined}
              busy={busy}
            />
            {children(active.peer)}
          </aside>
        ) : null}
      </div>
    </section>
  );
}
