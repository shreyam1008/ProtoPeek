import { CircleAlert, Copy, LoaderCircle } from 'lucide-react';
import { memo, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';

import type { HTTPResponse, HTTPTimings, MetadataEntry } from '@/shared/types';
import { classNames, durationLabel } from '@/shared/utils';

import { AccessibleTabs, TabPanel } from './AccessibleTabs';
import { GraphButton } from './GraphButton';
import { indentProtocolJSON } from './protocol-json';
import './http-surface.css';
import './http-request-evidence.css';

type HTTPResponseTab = 'body' | 'headers' | 'timing' | 'redirects' | 'status';

const responseTabs: Array<{ value: HTTPResponseTab; label: string }> = [
  { value: 'body', label: 'Body' },
  { value: 'headers', label: 'Headers' },
  { value: 'timing', label: 'Timing' },
  { value: 'redirects', label: 'Redirects' },
  { value: 'status', label: 'Status' },
];

export const HTTPResponsePanel = memo(function HTTPResponsePanel({
  response,
  loading,
  error,
  cancelled = false,
  sentRequest = null,
  draftChanged = false,
  recovery,
}: {
  response: HTTPResponse | null;
  loading: boolean;
  error: string | null;
  cancelled?: boolean;
  sentRequest?: { method: string; url: string } | null;
  draftChanged?: boolean;
  recovery?: ReactNode;
}) {
  const [tab, setTab] = useState<HTTPResponseTab>('body');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');
  const copyGenerationRef = useRef(0);
  const [pretty, setPretty] = useState(true);
  const prettyBody = useMemo(() => {
    if (
      response?.bodyEncoding !== 'text' ||
      response.truncated ||
      response.body.length > 1024 * 1024
    )
      return null;
    try {
      return indentProtocolJSON(response.body, 4 * 1024 * 1024);
    } catch {
      return null;
    }
  }, [response]);

  useEffect(() => {
    copyGenerationRef.current++;
    if (response) setCopyState('idle');
    return () => {
      copyGenerationRef.current++;
    };
  }, [response]);
  useEffect(() => {
    if (!response && !loading && !sentRequest && !error) setTab('body');
  }, [response, loading, sentRequest, error]);

  async function copyResponseBody() {
    const copyGeneration = copyGenerationRef.current + 1;
    copyGenerationRef.current = copyGeneration;
    if (!response || !navigator.clipboard?.writeText) {
      if (copyGenerationRef.current === copyGeneration) setCopyState('error');
      return;
    }
    try {
      await navigator.clipboard.writeText(response.body);
      if (copyGenerationRef.current === copyGeneration) setCopyState('copied');
    } catch {
      if (copyGenerationRef.current === copyGeneration) setCopyState('error');
    }
  }

  function renderResponseTab(value: HTTPResponseTab) {
    if (!response)
      return (
        <HTTPResponseState
          loading={loading}
          error={error}
          cancelled={cancelled}
          localIssue={Boolean(recovery && !sentRequest)}
          recovery={recovery}
        />
      );
    switch (value) {
      case 'body':
        return (
          <>
            <div className="pp-http-evidence-toolbar">
              <span>
                {response.bodyEncoding} · {response.bytes.toLocaleString()} bytes
                {response.truncated ? ' · truncated' : ''}
              </span>
              {prettyBody !== null ? (
                <button
                  type="button"
                  aria-pressed={pretty}
                  onClick={() => setPretty((current) => !current)}
                >
                  {pretty ? 'Pretty JSON' : 'Raw JSON'}
                </button>
              ) : null}
              {response.bodyEncoding === 'text' && !response.truncated && (
                <GraphButton name="HTTP response" source={response.body} optional />
              )}
              <button
                type="button"
                aria-label="Copy response body"
                onClick={() => void copyResponseBody()}
              >
                <Copy aria-hidden="true" /> {copyState === 'copied' ? 'Copied' : 'Copy'}
              </button>
              {copyState === 'error' ? (
                <span role="alert">Could not copy response body. Check clipboard permission.</span>
              ) : copyState === 'copied' ? (
                <span role="status">Response body copied.</span>
              ) : null}
            </div>
            {response.body ? (
              <HTTPBodyText text={pretty && prettyBody !== null ? prettyBody : response.body} />
            ) : (
              <pre>(empty body)</pre>
            )}
          </>
        );
      case 'headers':
        return <HeaderTable headers={response.headers} />;
      case 'timing':
        return <TimingEvidence timings={response.timings} />;
      case 'redirects':
        return response.redirects.length ? (
          <ol className="pp-http-redirect-list">
            {response.redirects.map((redirect, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: redirect hops are immutable evidence in wire order
              <li key={`${redirect.url}-${index}`}>
                <span>{index + 1}</span>
                <div>
                  <strong>{redirect.status}</strong>
                  <code className="pp-http-redirect-url">{redirect.url}</code>
                  <small>Location: {redirect.location || '(missing)'}</small>
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <div className="pp-response-placeholder">No redirects were encountered.</div>
        );
      case 'status':
        return (
          <div className="pp-http-status-grid">
            <EvidenceRow label="Status" value={response.status} />
            <EvidenceRow label="Protocol" value={response.proto} />
            <EvidenceRow label="Remote IP" value={response.remoteIp || 'Unavailable'} />
            <EvidenceRow
              label="Body"
              value={`${response.bytes.toLocaleString()} bytes${response.truncated ? ' (truncated)' : ''}`}
            />
            <EvidenceRow
              label="TLS"
              value={
                response.tls ? `${response.tls.version} · ${response.tls.cipherSuite}` : 'None'
              }
            />
            {response.tls ? (
              <>
                <EvidenceRow label="Server name" value={response.tls.serverName || 'Unavailable'} />
                <EvidenceRow
                  label="Certificate"
                  value={response.tls.peerSubject || 'Unavailable'}
                />
                <EvidenceRow
                  label="Certificate expiry"
                  value={response.tls.peerExpiresAt || 'Unavailable'}
                />
                <EvidenceRow
                  label="Verification"
                  value={response.tls.verified ? 'Verified' : 'Not verified'}
                />
              </>
            ) : null}
          </div>
        );
    }
  }

  return (
    <section className="pp-http-response" aria-label="HTTP response evidence">
      <div className="pp-http-evidence-heading">
        <div className="pp-http-response-summary">
          <span
            className={classNames(
              'pp-status-mark',
              (error || (response && response.statusCode >= 400)) && 'pp-status-mark-error',
              cancelled && 'pp-status-mark-cancelled',
              loading && 'pp-status-mark-running'
            )}
          >
            {loading
              ? 'IN FLIGHT'
              : error
                ? 'ERROR'
                : cancelled
                  ? 'CANCELLED'
                  : response
                    ? response.statusCode
                    : 'READY'}
          </span>
          <strong>{response?.status ?? 'No response yet'}</strong>
          <span>{response?.proto ?? '—'}</span>
          <span className="pp-response-time">
            {response ? durationLabel(response.timings.totalMs) : '—'}
          </span>
        </div>
        {sentRequest ? (
          <section className="pp-http-request-evidence" aria-label="Sent HTTP request">
            <span>
              {loading ? 'Sending' : 'Requested'} <strong>{sentRequest.method}</strong>
            </span>
            <code title={sentRequest.url}>{sentRequest.url}</code>
            {draftChanged ? (
              <p role="status">Editor changed. This evidence belongs to the request shown above.</p>
            ) : null}
          </section>
        ) : null}
      </div>
      <AccessibleTabs
        id="http-response"
        label="HTTP response evidence"
        orientation="vertical"
        tabs={responseTabs}
        value={tab}
        onChange={setTab}
        className="pp-response-tabs pp-workbench-side-tabs"
      />
      <section
        className="pp-http-response-content"
        aria-label="HTTP response content"
        // biome-ignore lint/a11y/noNoninteractiveTabindex: This bounded response region needs keyboard scrolling (WCAG 2.1.1).
        tabIndex={0}
      >
        {responseTabs.map(({ value }) => (
          <TabPanel
            key={value}
            id="http-response"
            tab={value}
            className={value === 'body' ? 'pp-http-body-panel' : undefined}
            active={tab === value}
          >
            {tab === value ? renderResponseTab(value) : null}
          </TabPanel>
        ))}
      </section>
    </section>
  );
});

function HTTPResponseState({
  loading,
  error,
  cancelled,
  localIssue,
  recovery,
}: {
  loading: boolean;
  error: string | null;
  cancelled: boolean;
  localIssue: boolean;
  recovery?: ReactNode;
}) {
  if (loading) {
    return (
      <div className="pp-response-placeholder">
        <LoaderCircle className="pp-response-spinner" aria-hidden="true" />
        Waiting for HTTP evidence. Use Cancel to stop the request.
      </div>
    );
  }
  if (cancelled) {
    return (
      <div className="pp-response-placeholder" role="status">
        HTTP request cancelled. Edit the request or send it again.
      </div>
    );
  }
  if (error) {
    return (
      <div className="pp-response-error" role="alert">
        <CircleAlert aria-hidden="true" />
        <div>
          <strong>{localIssue ? 'Request not sent' : 'Request failed'}</strong>
          <p>{error}</p>
          {recovery}
        </div>
      </div>
    );
  }
  return (
    <div className="pp-response-placeholder">
      Send a request to inspect status, headers, redirects, transport, and timing.
    </div>
  );
}

// Keep one highlight in the DOM, even for a repeated character in a large payload.
const HTTPBodyText = memo(function HTTPBodyText({ text }: { text: string }) {
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const highlight = useRef<HTMLElement>(null);
  const matches = useMemo(() => {
    const positions: number[] = [];
    if (query) {
      const literal = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      for (const match of text.matchAll(literal)) {
        positions.push(match.index);
        if (positions.length > 1000) break;
      }
    }
    return positions;
  }, [text, query]);
  const total = Math.min(1000, matches.length);
  const current = index < total ? index : 0;
  const start = matches[current];
  function move(step: number) {
    if (total) setIndex((current + step + total) % total);
  }
  useEffect(() => {
    if (start !== undefined) highlight.current?.scrollIntoView?.({ block: 'nearest' });
  }, [start]);
  return (
    <>
      <div className="pp-http-find">
        <input
          type="search"
          autoComplete="off"
          aria-label="Find in response body"
          placeholder="Find in body"
          spellCheck={false}
          value={query}
          maxLength={128}
          onChange={(event) => {
            setQuery(event.target.value);
            setIndex(0);
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey)
              return;
            if (event.key === 'Enter') {
              event.preventDefault();
              move(event.shiftKey ? -1 : 1);
            } else if (event.key === 'Escape' && query) {
              event.preventDefault();
              event.stopPropagation();
              setQuery('');
              setIndex(0);
            }
          }}
        />
        {query && (
          <>
            <span role="status">
              {total ? `${current + 1}/${total}${matches.length > total ? '+' : ''}` : 'No matches'}
            </span>
            <button
              type="button"
              aria-label="Previous match"
              disabled={total < 2}
              onClick={() => move(-1)}
            >
              ↑
            </button>
            <button
              type="button"
              aria-label="Next match"
              disabled={total < 2}
              onClick={() => move(1)}
            >
              ↓
            </button>
          </>
        )}
      </div>
      <pre>
        {start === undefined ? (
          text
        ) : (
          <>
            {text.slice(0, start)}
            <mark ref={highlight}>{text.slice(start, start + query.length)}</mark>
            {text.slice(start + query.length)}
          </>
        )}
      </pre>
    </>
  );
});

function HeaderTable({ headers }: { headers: MetadataEntry[] }) {
  const [query, setQuery] = useState('');
  if (!headers.length) return <div className="pp-response-placeholder">No response headers.</div>;
  const search = query.trim().toLowerCase();
  const visible = search
    ? headers.filter(
        ({ name, value }) =>
          name.toLowerCase().includes(search) || value.toLowerCase().includes(search)
      )
    : headers;
  return (
    <>
      <div className="pp-http-find">
        <input
          type="search"
          autoComplete="off"
          aria-label="Filter response headers"
          placeholder="Filter headers"
          value={query}
          maxLength={128}
          onChange={(event) => setQuery(event.target.value)}
        />
        <span>
          {visible.length}/{headers.length}
        </span>
      </div>
      {!visible.length ? <p className="pp-filter-empty">No matching headers.</p> : null}
      <dl className="pp-http-header-table">
        {visible.map((header, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: repeated response headers are immutable evidence in wire order
          <div key={`${header.name}-${index}`}>
            <dt>{header.name}</dt>
            <dd>{header.value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function TimingEvidence({ timings }: { timings: HTTPTimings }) {
  const rows: Array<[string, number]> = [
    ['DNS', timings.dnsMs],
    ['Connect', timings.connectMs],
    ['TLS', timings.tlsMs],
    ['TTFB', timings.ttfbMs],
    ['Total', timings.totalMs],
  ];
  const total = Math.max(timings.totalMs, 0.01);
  return (
    <div className="pp-http-timings">
      <p>Connection phases are captured by Go&apos;s HTTP trace for this request.</p>
      {rows.map(([label, value]) => (
        <div key={label} className="pp-http-timing-row">
          <span>{label}</span>
          <i
            style={{
              width: `${Math.min(100, Math.max(value > 0 ? 2 : 0, (value / total) * 100))}%`,
            }}
          />
          <code className="pp-http-timing-value">{durationLabel(value)}</code>
        </div>
      ))}
    </div>
  );
}

function EvidenceRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
