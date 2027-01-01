import { useDeferredValue, useMemo, useRef, useState } from 'react';
import type { EventProtocol, StreamEvent } from './event-stream-api';
import { GraphButton } from './GraphButton';
import { navigateEvidenceRows } from './protocol-list-keys';

export type TimelineEvent = Omit<StreamEvent, 'kind' | 'sessionId'> & {
  kind: StreamEvent['kind'] | 'sent';
  key: number;
};
export type MessageDraft = { message: string; encoding: 'text' | 'base64' };

function preview(event: TimelineEvent) {
  return event.data ?? event.detail ?? (event.status ? `Status ${event.status}` : '');
}

function EventDetail({
  event,
  onClose,
  onLoad,
}: {
  event: TimelineEvent;
  onClose: () => void;
  onLoad?: (draft: MessageDraft) => void;
}) {
  const [notice, setNotice] = useState('');
  const copyId = useRef(0);
  const payload = event.kind === 'message' || event.kind === 'sent';
  async function copy(text: string, label: string) {
    const id = ++copyId.current;
    setNotice('');
    try {
      await navigator.clipboard.writeText(text);
      if (copyId.current === id) setNotice(`${label} copied.`);
    } catch {
      if (copyId.current === id) setNotice('Clipboard unavailable. Select the text to copy it.');
    }
  }
  return (
    <aside aria-label="Selected event">
      <header>
        <strong>
          Event {event.key} · {event.encoding || event.kind}
        </strong>
        <button type="button" onClick={onClose}>
          Close detail
        </button>
      </header>
      {event.event && <p>Event type: {event.event}</p>}
      {event.id && <p>Last event ID: {event.id}</p>}
      {event.subprotocol && <p>Subprotocol: {event.subprotocol}</p>}
      {event.status !== undefined && <p>Status: {event.status}</p>}
      {payload && (
        <div className="pp-events-actions">
          {event.encoding !== 'base64' && (
            <GraphButton name={`Event ${event.key}`} source={event.data} optional />
          )}
          <button type="button" onClick={() => void copy(event.data ?? '', 'Data')}>
            Copy data
          </button>
          {event.id && (
            <button type="button" onClick={() => void copy(event.id ?? '', 'Event ID')}>
              Copy event ID
            </button>
          )}
          {onLoad && (
            <button
              type="button"
              onClick={() =>
                onLoad({ message: event.data ?? '', encoding: event.encoding ?? 'text' })
              }
            >
              Load into message
            </button>
          )}
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
      <pre>{payload ? event.data || '(empty message)' : event.detail || event.kind}</pre>
    </aside>
  );
}

export default function EventStreamTimeline({
  events,
  protocol,
  endpointChanged,
  onLoad,
}: {
  events: TimelineEvent[];
  protocol: EventProtocol;
  endpointChanged: boolean;
  onLoad?: (draft: MessageDraft) => void;
}) {
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<TimelineEvent | null>(null);
  const query = useDeferredValue(filter.trim().toLowerCase());
  const visible = useMemo(
    () =>
      query
        ? events.filter((event) =>
            [event.kind, event.id, event.event, event.subprotocol, preview(event)].some((field) =>
              field?.toLowerCase().includes(query)
            )
          )
        : events,
    [events, query]
  );
  const current = selected && visible.includes(selected) ? selected : null;
  const search = useRef<HTMLInputElement>(null);
  const selectedRow = useRef<HTMLButtonElement>(null);
  function close() {
    (selectedRow.current ?? search.current)?.focus();
    setSelected(null);
  }
  return (
    <section
      aria-label="Event inspection"
      className="pp-events-results"
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'ArrowDown' && event.target === search.current && visible.length) {
          event.preventDefault();
          event.currentTarget
            .querySelector<HTMLButtonElement>('button[data-evidence-row][tabindex="0"]')
            ?.focus();
          return;
        }
        if (event.key !== 'Escape') return;
        if (event.target === search.current && filter) setFilter('');
        else if (selected) close();
        else return;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <section className="pp-events-timeline" aria-label="Stream events">
        <div className="pp-events-actions">
          <input
            ref={search}
            type="search"
            aria-label="Filter events"
            placeholder="Filter data, event or ID"
            autoComplete="off"
            maxLength={128}
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
          <small>
            {protocol === 'websocket' ? 'WebSocket' : 'SSE'} · {visible.length}/{events.length}
          </small>
          {endpointChanged && <strong>Events from previous endpoint</strong>}
          {selected && !current && (
            <small>
              {events.includes(selected)
                ? 'Selection outside filter'
                : 'Selected event rolled off timeline'}
            </small>
          )}
          {filter && (
            <button
              type="button"
              onClick={() => {
                setFilter('');
                search.current?.focus();
              }}
            >
              Clear filter
            </button>
          )}
        </div>
        {!visible.length ? (
          <p>No retained events match.</p>
        ) : (
          <table onKeyDown={navigateEvidenceRows}>
            <thead>
              <tr>
                <th title="Browser observation time since Connect">Observed</th>
                <th>Direction / event</th>
                <th>Data</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((event) => (
                <tr key={event.key} aria-selected={event === selected}>
                  <td>{(event.elapsedMs / 1000).toFixed(3)}s</td>
                  <td>
                    {event.kind === 'message'
                      ? `↓ ${event.event || 'received'}`
                      : event.kind === 'sent'
                        ? '↑ sent'
                        : event.kind}
                  </td>
                  <td>
                    <button
                      type="button"
                      data-evidence-row
                      ref={event === current ? selectedRow : undefined}
                      tabIndex={event === (current ?? visible[0]) ? 0 : -1}
                      onClick={() => setSelected(event)}
                      aria-label={`Inspect event ${event.key}`}
                      aria-pressed={event === current}
                      aria-description={`${event.kind} · ${preview(event).slice(0, 180)}`}
                    >
                      {preview(event).slice(0, 180) || '(empty message)'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {selected && (
        <EventDetail key={selected.key} event={selected} onClose={close} onLoad={onLoad} />
      )}
    </section>
  );
}
