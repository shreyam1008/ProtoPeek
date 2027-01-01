import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { EmptyState } from '@/console/shell/EmptyState';
import { PageHeader } from '@/console/shell/PageHeader';
import { modifierKeyLabel } from '@/shared/runtime';
import { consumePendingHandoff } from './app/handoff-store';
import { beginProtocolRequest, type ReceiptOutcome } from './app/operation-receipts';
import type { MessageDraft, TimelineEvent } from './EventStreamTimeline';
import type { EventProtocol } from './event-stream-api';
import { GraphButton } from './GraphButton';
import { ProtocolInfo } from './ProtocolInfo';
import { shouldHandleWorkbenchShortcut } from './workbench-shortcut';
import './event-stream.css';

const EventStreamTimeline = lazy(() => import('./EventStreamTimeline'));
const timelineLimit = 200;

export function EventStreamWorkbench() {
  const [protocol, setProtocol] = useState<EventProtocol>('websocket');
  const [url, setURL] = useState('ws://localhost:8080/');
  const [headers, setHeaders] = useState('');
  const [subprotocols, setSubprotocols] = useState('');
  const [duration, setDuration] = useState('60');
  const [status, setStatus] = useState('Disconnected');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sessionId, setSessionId] = useState('');
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [observed, setObserved] = useState({ protocol, url, first: 0 });
  const [message, setMessage] = useState('');
  const [encoding, setEncoding] = useState<'text' | 'base64'>('text');
  const [previous, setPrevious] = useState<MessageDraft | null>(null);
  const [sendError, setSendError] = useState<{ text: string; invalid: boolean } | null>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const [sending, setSending] = useState(false);
  const connection = useRef<AbortController | null>(null);
  const sendController = useRef<AbortController | null>(null);
  const sequence = useRef(0);
  const started = useRef(0);
  const pendingEvents = useRef<TimelineEvent[]>([]);
  const frame = useRef<number | null>(null);
  useEffect(() => {
    const pending = consumePendingHandoff('stream-url-draft');
    if (!pending) return;
    const next = pending.draft.target.url;
    setProtocol(next.startsWith('ws') ? 'websocket' : 'sse');
    setURL(next);
  }, []);
  useEffect(() => {
    if (sendError) composer.current?.form?.scrollIntoView?.({ block: 'nearest' });
  }, [sendError]);

  useEffect(
    () => () => {
      connection.current?.abort();
      connection.current = null;
      sendController.current?.abort();
      sendController.current = null;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      frame.current = null;
      pendingEvents.current = [];
    },
    []
  );

  function append(event: Omit<TimelineEvent, 'key'>) {
    const batch = pendingEvents.current;
    if (batch.length === timelineLimit) batch.shift();
    batch.push({ ...event, key: ++sequence.current });
    if (frame.current === null) frame.current = requestAnimationFrame(flushTimeline);
  }

  function flushTimeline() {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    const batch = pendingEvents.current;
    pendingEvents.current = [];
    if (batch.length) setEvents((current) => [...current, ...batch].slice(-timelineLimit));
  }

  function clearTimeline() {
    pendingEvents.current = [];
    flushTimeline();
    setEvents([]);
  }

  async function connect() {
    if (connection.current) return;
    const controller = new AbortController();
    connection.current = controller;
    setError('');
    setSendError(null);
    setBusy(true);
    let finishRequest: ReturnType<typeof beginProtocolRequest> | undefined;
    let outcome: ReceiptOutcome = 'failed';
    let count = 0;
    let ended = false;
    try {
      const api = await import('./event-stream-api');
      if (controller.signal.aborted) return;
      const request = api.prepareStreamRequest(protocol, url, duration, headers, subprotocols);
      clearTimeline();
      setObserved({ protocol, url, first: sequence.current + 1 });
      setStatus('Connecting…');
      started.current = performance.now();
      finishRequest = beginProtocolRequest(protocol);
      await api.connectEventStream(request, controller.signal, ({ sessionId, ...event }) => {
        if (controller.signal.aborted || ended) return;
        append({ ...event, elapsedMs: Math.round(performance.now() - started.current) });
        if (event.kind === 'open') {
          outcome = 'partial';
          setSessionId(sessionId ?? '');
          setStatus('Connected');
        } else if (event.kind === 'message') {
          count++;
          outcome = 'partial';
        } else {
          ended = true;
          outcome = api.streamEndOutcome(protocol, event, count);
          sendController.current?.abort();
          setSessionId('');
          setStatus(
            `${event.detail || 'Connection closed'}${event.status ? ` · ${event.status}` : ''}`
          );
        }
      });
      if (!controller.signal.aborted && !ended) setStatus('Stream ended without a close event');
    } catch (cause) {
      if (!controller.signal.aborted) {
        outcome = count ? 'partial' : 'failed';
        setError(cause instanceof Error ? cause.message : 'Connection failed.');
        setStatus(
          !finishRequest ? 'Not connected' : count ? 'Stream interrupted' : 'Connection failed'
        );
      }
    } finally {
      finishRequest?.({ outcome: controller.signal.aborted ? 'cancelled' : outcome, count });
      if (connection.current === controller) {
        flushTimeline();
        connection.current = null;
        sendController.current?.abort();
        sendController.current = null;
        setBusy(false);
        setSending(false);
        setSessionId('');
      }
    }
  }

  function disconnect() {
    connection.current?.abort();
    sendController.current?.abort();
    setStatus('Disconnected by you');
  }

  async function send() {
    if (
      !sessionId ||
      !connection.current ||
      connection.current.signal.aborted ||
      sendController.current
    )
      return;
    setSendError(null);
    const controller = new AbortController();
    sendController.current = controller;
    setSending(true);
    let validating = false;
    try {
      const api = await import('./event-stream-api');
      if (controller.signal.aborted) return;
      validating = true;
      const bytes = api.messageBytes(message, encoding);
      if (bytes > 65536)
        throw new Error(`Message is ${bytes.toLocaleString()} bytes. Reduce it to 64 KiB.`);
      validating = false;
      await api.sendStreamMessage(sessionId, message, encoding, controller.signal);
      if (!controller.signal.aborted)
        append({
          kind: 'sent',
          data: message,
          encoding,
          elapsedMs: Math.round(performance.now() - started.current),
        });
    } catch (cause) {
      if (!controller.signal.aborted)
        setSendError({
          text: cause instanceof Error ? cause.message : 'Message failed.',
          invalid: validating,
        });
    } finally {
      if (sendController.current === controller) {
        sendController.current = null;
        setSending(false);
      }
    }
  }

  function loadMessage(draft: MessageDraft, restore = false) {
    if (restore) setPrevious(null);
    else if (message !== draft.message || encoding !== draft.encoding)
      setPrevious({ message, encoding });
    setMessage(draft.message);
    setEncoding(draft.encoding);
    setSendError(null);
    composer.current?.focus();
  }

  return (
    <section className="pp-events" aria-label="Event stream workbench">
      <PageHeader>
        <h1>Event streams</h1>
        <ProtocolInfo protocol={protocol} />
      </PageHeader>
      <form
        className="pp-events-connect"
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || (!event.ctrlKey && !event.metaKey)) return;
          const run = shouldHandleWorkbenchShortcut(event.nativeEvent, event.currentTarget);
          event.preventDefault();
          if (!busy && run) void connect();
        }}
        onSubmit={(event) => {
          event.preventDefault();
          void connect();
        }}
      >
        <label>
          Protocol
          <select
            value={protocol}
            disabled={busy}
            onChange={(event) => {
              const next = event.target.value as EventProtocol;
              setProtocol(next);
              setURL((current) =>
                next === 'sse'
                  ? current.replace(/^ws(s?):/, 'http$1:')
                  : current.replace(/^http(s?):/, 'ws$1:')
              );
            }}
          >
            <option value="websocket">WebSocket</option>
            <option value="sse">Server-sent events</option>
          </select>
        </label>
        <label className="pp-events-url">
          Endpoint URL
          <input
            type="url"
            required
            autoComplete="off"
            maxLength={8192}
            value={url}
            disabled={busy}
            onChange={(event) => {
              const address = event.target.value;
              setURL(address);
              if (/^\s*wss?:\/\//i.test(address)) setProtocol('websocket');
              else if (/^\s*https?:\/\//i.test(address)) setProtocol('sse');
            }}
            spellCheck={false}
          />
        </label>
        <label>
          Duration (seconds)
          <input
            type="number"
            min="0.1"
            max="120"
            step="0.1"
            value={duration}
            disabled={busy}
            onChange={(event) => setDuration(event.target.value)}
          />
        </label>
        {busy ? (
          <button
            key="disconnect"
            type="button"
            onClick={(event) => {
              event.preventDefault();
              disconnect();
            }}
          >
            Disconnect
          </button>
        ) : (
          <button
            key="connect"
            type="submit"
            aria-label="Connect"
            aria-keyshortcuts="Control+Enter Meta+Enter"
          >
            Connect <kbd>{modifierKeyLabel()}↵</kbd>
          </button>
        )}
      </form>
      <details className="pp-events-options">
        <summary>Connection options</summary>
        <label>
          Headers
          <textarea
            value={headers}
            autoComplete="off"
            disabled={busy}
            onChange={(event) => setHeaders(event.target.value)}
            maxLength={270000}
            placeholder="Authorization: Bearer …"
            rows={3}
            spellCheck={false}
          />
        </label>
        {protocol === 'websocket' && (
          <label>
            Subprotocols
            <input
              value={subprotocols}
              disabled={busy}
              onChange={(event) => setSubprotocols(event.target.value)}
              maxLength={1032}
              placeholder="graphql-transport-ws, another-protocol"
            />
          </label>
        )}
        <small>
          Headers and messages stay in memory. TLS certificates are verified. Redirects are not
          followed.
        </small>
      </details>
      <div className="pp-events-status">
        <span role="status">{status}</span>
        <span>
          Latest {events.length} events · keeps {timelineLimit}
        </span>
        <button type="button" disabled={!events.length} onClick={clearTimeline}>
          Clear events
        </button>
      </div>
      {error && (
        <p role="alert" className="pp-events-error">
          {error}
        </p>
      )}
      {events.length ? (
        <Suspense fallback={<p>Loading events…</p>}>
          <EventStreamTimeline
            key={observed.first}
            events={events}
            protocol={observed.protocol}
            endpointChanged={observed.url !== url || observed.protocol !== protocol}
            onLoad={
              observed.protocol === 'websocket' && protocol === 'websocket'
                ? loadMessage
                : undefined
            }
          />
        </Suspense>
      ) : (
        <section className="pp-events-results" aria-label="Stream events">
          <EmptyState title={busy ? 'Waiting for stream events' : 'Follow a live stream'}>
            {busy
              ? 'New events will appear here.'
              : 'Connect to receive events. Nothing is sent until you connect.'}
          </EmptyState>
        </section>
      )}
      {protocol === 'websocket' && (
        <form
          className="pp-events-send"
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || (!event.ctrlKey && !event.metaKey)) return;
            const run = shouldHandleWorkbenchShortcut(event.nativeEvent, composer.current);
            event.preventDefault();
            if (run) void send();
          }}
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          {sendError && (
            <p id="ws-send-error" role="alert" className="pp-events-error">
              {sendError.text}
            </p>
          )}
          <label>
            Message
            <textarea
              ref={composer}
              aria-invalid={sendError?.invalid}
              aria-describedby={sendError ? 'ws-send-error' : undefined}
              value={message}
              maxLength={90000}
              autoComplete="off"
              onChange={(event) => {
                setMessage(event.target.value);
                setSendError(null);
              }}
              rows={3}
              spellCheck={false}
              placeholder="Type a text message or JSON"
            />
          </label>
          <label>
            Message format
            <select
              value={encoding}
              onChange={(event) => {
                setEncoding(event.target.value as 'text' | 'base64');
                setSendError(null);
              }}
            >
              <option value="text">Text / JSON</option>
              <option value="base64">Binary (base64)</option>
            </select>
          </label>
          {encoding === 'text' && (
            <GraphButton name="WebSocket message" source={message} optional />
          )}
          <button
            type="submit"
            disabled={!sessionId || sending}
            aria-label={sending ? 'Sending…' : 'Send message'}
            aria-keyshortcuts="Control+Enter Meta+Enter"
          >
            {sending ? 'Sending…' : 'Send message'} <kbd>{modifierKeyLabel()}↵</kbd>
          </button>
          {previous && (
            <button type="button" onClick={() => loadMessage(previous, true)}>
              Restore message
            </button>
          )}
        </form>
      )}
      <small className="pp-events-limits">
        Sessions stop at the chosen duration, 500 received events, or 2 MiB. Each message can be up
        to 64 KiB. Leaving this workbench disconnects. SSE does not reconnect automatically.
      </small>
    </section>
  );
}
