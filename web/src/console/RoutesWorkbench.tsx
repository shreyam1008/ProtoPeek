import { AlertTriangle, ArrowRight, Network, Route, Square } from 'lucide-react';
import { type FormEvent, useEffect, useEffectEvent, useRef, useState } from 'react';
import { EmptyState } from '@/console/shell/EmptyState';
import { OperationStatus } from '@/console/shell/OperationStatus';
import { PageHeader } from '@/console/shell/PageHeader';

import { classNames } from '@/shared/runtime';

import { lookupRoute, type RouteLookupResponse, type RouteResult } from './api';
import { handoffEvidence } from './app/handoff-display';
import { type ConsumedHandoffFor, consumePendingHandoff } from './app/handoff-store';
import { StatusFact } from './evidence/StatusFact';
import { NetworkPathDrafts } from './NetworkPathDrafts';
import { focusNetworkControl, useNetworkOperation } from './network-path-operation';
import { OperationHistoryControl } from './OperationHistoryControl';
import { protocolShellEvents } from './ProtocolShellContext';

export function RoutesWorkbench() {
  const [handoff, setHandoff] = useState<ConsumedHandoffFor<'next-hop-target-draft'> | null>(null);
  const [destination, setDestination] = useState('');
  const [family, setFamily] = useState<'auto' | 'ipv4' | 'ipv6'>('auto');
  const [response, setResponse] = useState<(RouteLookupResponse & { selected: number }) | null>(
    null
  );
  const [error, setError] = useState('');
  const { busy: loading, start, cancel } = useNetworkOperation('route');
  const destinationRef = useRef<HTMLInputElement | null>(null);

  function invalidateLookup() {
    cancel('stale');
    setError('');
    setResponse(null);
  }

  const applyPendingHandoff = useEffectEvent(() => {
    const pending = consumePendingHandoff('next-hop-target-draft');
    if (!pending) return;
    invalidateLookup();
    setFamily('auto');
    setDestination(pending.draft.target.target);
    setHandoff(pending);
  });

  useEffect(() => {
    applyPendingHandoff();
    window.addEventListener(protocolShellEvents.pendingHandoff, applyPendingHandoff);
    return () =>
      window.removeEventListener(protocolShellEvents.pendingHandoff, applyPendingHandoff);
  }, []);

  useEffect(() => {
    if (handoff || error) destinationRef.current?.focus();
  }, [handoff, error]);

  async function handleLookup(event: FormEvent) {
    event.preventDefault();
    if (loading) {
      cancel('cancelled');
      setError('Route lookup cancelled.');
      return;
    }
    const target = destination.trim();
    if (!target) return;
    const request = start(target);
    if (!request) return;
    setError('');
    setResponse(null);
    try {
      const next = await lookupRoute(target, family, request.signal);
      const count = next.results.length;
      const selected = next.results.filter((result) => result.status === 'ok').length;
      if (!request.finish(!selected ? 'failed' : selected === count ? 'success' : 'partial', count))
        return;
      if (count) setResponse({ ...next, selected });
      else setError('No route evidence returned. Check the destination and address family.');
    } catch (reason) {
      if (request.finish('failed'))
        setError((reason instanceof Error && reason.message.trim()) || 'Route lookup failed.');
    }
  }

  return (
    <div className="pp-evidence-workbench pp-routes-workbench">
      <PageHeader className="pp-evidence-hero">
        <div>
          <span className="pp-kicker">Read-only kernel evidence</span>
          <h1>Next-hop route</h1>
          <p>See the route selected by the ProtoPeek host for each destination IP.</p>
        </div>
        {!response && !loading && (
          <NetworkPathDrafts
            key={destination}
            from="route"
            target={destination}
            provenance={handoff?.provenance}
          />
        )}
        <span className="pp-local-indicator">
          <Route aria-hidden="true" /> No route probes
        </span>
      </PageHeader>
      <OperationHistoryControl operations={['route']} />

      <form className="pp-route-controls" onSubmit={handleLookup}>
        <label>
          <span>Destination</span>
          <input
            ref={destinationRef}
            className="pp-input"
            value={destination}
            maxLength={253}
            placeholder="api.example.test or 2001:db8::10"
            aria-label="Route destination"
            onChange={(event) => {
              invalidateLookup();
              setDestination(event.target.value);
              setHandoff(null);
            }}
          />
        </label>
        <label>
          <span>Resolution family</span>
          <select
            value={family}
            aria-label="Resolution family"
            onChange={(event) => {
              invalidateLookup();
              setFamily(event.target.value as typeof family);
            }}
          >
            <option value="auto">Auto</option>
            <option value="ipv4">IPv4</option>
            <option value="ipv6">IPv6</option>
          </select>
        </label>
        <button
          ref={loading ? focusNetworkControl : undefined}
          disabled={!destination.trim()}
          className={classNames('pp-button-primary', loading && 'pp-cancel-button')}
          type="submit"
        >
          {loading ? <Square aria-hidden="true" /> : <Network aria-hidden="true" />}
          {loading ? 'Cancel lookup' : 'Look up route'}
        </button>
      </form>

      {handoff && !loading && !response && !error ? (
        <aside className="pp-route-uncertainty" role="status">
          <Route aria-hidden="true" />
          <p>
            {handoffEvidence(handoff.provenance, handoff.storage === 'memory')}. This draft started
            no DNS resolution or route lookup.
          </p>
        </aside>
      ) : null}

      <aside className="pp-route-uncertainty">
        <AlertTriangle aria-hidden="true" />
        <p>
          Kernel lookup, not traceroute. A hostname may require DNS. VPNs, proxies and routing
          policies can change the actual path. A route does not confirm service reachability.
        </p>
      </aside>

      <OperationStatus busy={loading} label="Looking up the kernel route" />
      {error ? (
        <p className="pp-evidence-error" role="alert">
          {error}
        </p>
      ) : null}
      {!response && !loading && !error && !handoff && (
        <EmptyState title="Which interface would carry this connection?">
          Enter one hostname or IP to check the source address, interface and next hop.
        </EmptyState>
      )}
      {response ? (
        <section
          ref={focusNetworkControl}
          tabIndex={-1}
          className="pp-route-results"
          aria-labelledby="route-results-heading"
        >
          <header>
            <div>
              <span className="pp-kicker">{response.perspective}</span>
              <h2 id="route-results-heading">
                {destination.trim()} · Routes selected: {response.selected} of{' '}
                {response.results.length}
              </h2>
            </div>
            <time dateTime={response.observedAt}>
              {new Date(response.observedAt).toLocaleString()}
            </time>
          </header>
          <div>
            {response.results.map((result) => (
              <RouteEvidenceCard
                key={result.destination}
                result={result}
                observedAt={response.observedAt}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function RouteEvidenceCard({ result, observedAt }: { result: RouteResult; observedAt: string }) {
  const interfaceLabel =
    result.interfaceName ||
    (result.interfaceIndex ? `index ${result.interfaceIndex}` : 'Unknown interface');
  const hopLabel = result.local ? 'Local' : result.onLink ? 'On-link' : result.nextHop;
  return (
    <article className={classNames('pp-route-result', result.status !== 'ok' && 'is-error')}>
      <header>
        <div>
          <span className="pp-route-family">{result.family}</span>
          <strong>{result.destination}</strong>
          <span className={`pp-route-status is-${result.status}`}>{result.status}</span>
        </div>
        <NetworkPathDrafts from="route" target={result.destination} observedAt={observedAt} />
      </header>
      {result.status === 'ok' ? (
        <>
          <div className="pp-kernel-path">
            <span>
              <small>Source IP</small>
              <strong>{result.sourceIp || 'Not reported'}</strong>
            </span>
            <ArrowRight aria-hidden="true" />
            <span>
              <small>Interface</small>
              <strong>{interfaceLabel}</strong>
            </span>
            <ArrowRight aria-hidden="true" />
            <span>
              <small>Next hop</small>
              <strong>{hopLabel || 'Not reported'}</strong>
            </span>
          </div>
          <dl className="pp-route-facts">
            {result.interfaceIndex ? (
              <StatusFact label="Interface index" value={result.interfaceIndex} />
            ) : null}
            {result.prefix !== null ? (
              <StatusFact label="Prefix" value={`/${result.prefix}`} />
            ) : null}
            {result.routeMetric !== null ? (
              <StatusFact label="Route metric" value={result.routeMetric} />
            ) : null}
            {result.table !== null ? <StatusFact label="Route table" value={result.table} /> : null}
            <StatusFact label="Backend" value={result.backend} />
          </dl>
        </>
      ) : (
        <p className="pp-evidence-error">{result.error || 'Route evidence is unavailable.'}</p>
      )}
      {result.notes.length ? (
        <ul className="pp-route-notes">
          {result.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
