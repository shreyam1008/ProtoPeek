import { useEffect, useRef, useState } from 'react';
import { EmptyState } from '@/console/shell/EmptyState';
import { PageHeader } from '@/console/shell/PageHeader';
import { fetchJSON } from './api';
import type { NetBirdSnapshot } from './netbird-api';
import { PrivatePeerExplorer } from './PrivatePeerExplorer';
import './netbird.css';

export function NetBirdWorkbench() {
  const [snapshot, setSnapshot] = useState<NetBirdSnapshot | null>(null);
  const [busy, setBusy] = useState<'inspect' | 'action' | ''>('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [action, setAction] = useState<'connect' | 'disconnect' | ''>('');
  const controller = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (action) heading.current?.focus();
  }, [action]);
  async function run(operation: 'inspect' | 'action') {
    if (controller.current || (operation === 'action' && (!snapshot || !action))) return;
    const request = new AbortController();
    controller.current = request;
    setBusy(operation);
    if (operation === 'inspect') setAction('');
    setError('');
    setMessage('');
    try {
      const result = await fetchJSON<
        NetBirdSnapshot | { outcome: string; message: string; snapshot: NetBirdSnapshot | null }
      >(`api/netbird/${operation}`, {
        method: 'POST',
        signal: request.signal,
        ...(operation === 'action'
          ? {
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action, revision: snapshot?.revision, consent: true }),
            }
          : {}),
      });
      if (request.signal.aborted || controller.current !== request) return;
      const next = 'outcome' in result ? result.snapshot : result;
      setSnapshot(next);
      setAction('');
      setMessage(
        'outcome' in result
          ? result.message
          : next?.available
            ? 'NetBird inspection complete. No background refresh.'
            : 'NetBird client unavailable. No background refresh.'
      );
    } catch (cause) {
      if (!request.signal.aborted) {
        setError(cause instanceof Error ? cause.message : 'NetBird operation failed.');
        setSnapshot(null);
        setAction('');
      }
    } finally {
      if (controller.current === request) {
        controller.current = null;
        setBusy('');
      }
    }
  }
  function cancel() {
    controller.current?.abort();
    controller.current = null;
    if (busy === 'action') {
      setSnapshot(null);
      setAction('');
    }
    setBusy('');
    setMessage(
      busy === 'inspect'
        ? 'Inspection cancelled locally. No daemon action was requested.'
        : 'Cancelled locally. An accepted daemon action may already have applied; inspect again before another operation.'
    );
  }
  return (
    <section className="pp-netbird" aria-label="NetBird workbench">
      <PageHeader>
        <h1>NetBird</h1>
        <button type="button" disabled={!!busy} onClick={() => void run('inspect')}>
          {snapshot ? 'Refresh NetBird' : 'Inspect NetBird'}
        </button>
        {busy ? (
          <button type="button" onClick={cancel}>
            Cancel operation
          </button>
        ) : null}
      </PageHeader>
      <p role="status">
        {busy
          ? busy === 'inspect'
            ? 'Inspecting NetBird…'
            : 'Running reviewed NetBird operation…'
          : message || 'Read the installed client when needed. No background refresh.'}
      </p>
      {error ? <p role="alert">{error}</p> : null}
      {!snapshot ? (
        <EmptyState title="Find a peer on NetBird">
          Inspect the local daemon for Management, Signal, relay, ICE and DNS state. Select a peer
          to prepare a service or network draft. Sign in with the installed NetBird client.{' '}
          <a href="#/network/tailnet">Using Tailscale or Headscale?</a>
        </EmptyState>
      ) : !snapshot.available ? (
        <p>
          NetBird is unavailable.{' '}
          <a href="https://docs.netbird.io/get-started/install" target="_blank" rel="noreferrer">
            Install the official NetBird client
          </a>
          , then inspect again.
        </p>
      ) : (
        <>
          <div className="pp-peer-summary">
            <div>
              <small>Daemon</small>
              <strong>{snapshot.state || 'Unknown'}</strong>
              <span>{snapshot.daemonVersion || 'Version not reported'}</span>
            </div>
            <div>
              <small>Profile</small>
              <strong>{snapshot.profile || 'Not reported'}</strong>
              <span>CLI {snapshot.cliVersion || 'version not reported'}</span>
            </div>
            <div>
              <small>This device</small>
              <strong>{snapshot.fqdn || 'Not reported'}</strong>
              <code>{snapshot.ips.join(', ') || 'No assigned address reported'}</code>
            </div>
            <div>
              <small>Observed</small>
              <time dateTime={snapshot.observedAt}>
                {new Date(snapshot.observedAt).toLocaleString()}
              </time>
              <span>{snapshot.peerTotal} peers reported</span>
            </div>
          </div>
          {snapshot.warnings.map((warning) => (
            <p role="status" key={warning}>
              {warning}
            </p>
          ))}
          <div className="pp-netbird-endpoints">
            {(['management', 'signal'] as const).map((kind) => (
              <article key={kind}>
                <h2>{kind === 'management' ? 'Management' : 'Signal'}</h2>
                <p>
                  {typeof snapshot[kind].connected !== 'boolean'
                    ? 'Not reported'
                    : snapshot[kind].connected
                      ? 'Connected'
                      : 'Disconnected'}
                  {snapshot[kind].hasError ? ' · provider reported an error' : ''}
                </p>
                <code>{snapshot[kind].url || 'Endpoint not reported'}</code>
              </article>
            ))}
          </div>
          <div className="pp-netbird-actions">
            <button
              type="button"
              disabled={!!busy || !snapshot.connectAllowed}
              onClick={() => setAction('connect')}
            >
              Review reconnect
            </button>
            <button
              type="button"
              disabled={!!busy || !snapshot.disconnectAllowed}
              onClick={() => setAction('disconnect')}
            >
              Review disconnect
            </button>
          </div>
          {snapshot.controlReason ? <p>{snapshot.controlReason}</p> : null}
          {snapshot.environment.length ? (
            <p>
              Excluded environment variable names: {snapshot.environment.join(', ')}. Their values
              are never returned.
            </p>
          ) : null}
          {action ? (
            <section className="pp-netbird-review" aria-label="Review NetBird operation">
              <h2 ref={heading} tabIndex={-1}>
                {action === 'connect' ? 'Reconnect saved profile' : 'Disconnect NetBird'}
              </h2>
              <p>
                {action === 'connect'
                  ? 'Reconnect the observed saved profile with the installed daemon. Sign-in, browser flows and settings changes are not offered.'
                  : 'Disconnect this computer from Management and its peers. Active private-network connections will be interrupted.'}{' '}
                A fresh revision is checked before execution.
              </p>
              <button type="button" disabled={!!busy} onClick={() => void run('action')}>
                {action === 'connect' ? 'Reconnect saved profile' : 'Disconnect this device'}
              </button>
              <button type="button" disabled={!!busy} onClick={() => setAction('')}>
                Dismiss operation
              </button>
            </section>
          ) : null}
          <PrivatePeerExplorer
            provider="NetBird"
            peers={snapshot.peers}
            reported={snapshot.peerTotal}
            observedAt={snapshot.observedAt}
            busy={!!busy}
          >
            {(peer) => (
              <dl>
                <dt>ICE candidates (local / remote)</dt>
                <dd>
                  {peer.ice.local || 'Unknown'} / {peer.ice.remote || 'Unknown'}
                </dd>
                <dt>ICE endpoints (local / remote)</dt>
                <dd>
                  {peer.endpoints.local || 'Unknown'} / {peer.endpoints.remote || 'Unknown'}
                </dd>
                <dt>Relay</dt>
                <dd>{peer.relay || 'Not reported'}</dd>
                <dt>Latency</dt>
                <dd>
                  {typeof peer.latencyMs !== 'number'
                    ? 'Not reported'
                    : `${peer.latencyMs.toFixed(2)} ms · native client observation`}
                </dd>
                <dt>Received / sent</dt>
                <dd>
                  {peer.received || 'Not reported'} / {peer.sent || 'Not reported'} bytes
                </dd>
                <dt>Networks</dt>
                <dd>{peer.networks.join(', ') || 'None reported'}</dd>
              </dl>
            )}
          </PrivatePeerExplorer>
          <div className="pp-netbird-endpoints">
            <section>
              <h2>Relays</h2>
              {snapshot.relays.length ? (
                snapshot.relays.map((relay, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: immutable provider observations have positional identity and no child state
                  <p key={`${relay.uri}-${index}`}>
                    {relay.uri || 'URI not reported'} ·{' '}
                    {typeof relay.available !== 'boolean'
                      ? 'Not reported'
                      : relay.available
                        ? 'Available'
                        : 'Unavailable'}{' '}
                    · {relay.transport || 'Transport not reported'}
                    {relay.hasError ? ' · provider reported an error' : ''}
                  </p>
                ))
              ) : (
                <p>No relay observations reported.</p>
              )}
            </section>
            <section>
              <h2>DNS groups</h2>
              {snapshot.dns.length ? (
                snapshot.dns.map((group, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: immutable provider observations have positional identity and no child state
                  <p key={`${group.servers.join(',')}-${index}`}>
                    {group.servers.join(', ') || 'No servers reported'} ·{' '}
                    {group.domains.join(', ') || 'No domains reported'} ·{' '}
                    {typeof group.enabled !== 'boolean'
                      ? 'Not reported'
                      : group.enabled
                        ? 'Enabled'
                        : 'Disabled'}
                    {group.hasError ? ' · provider reported an error' : ''}
                  </p>
                ))
              ) : (
                <p>No DNS groups reported.</p>
              )}
            </section>
          </div>
        </>
      )}
    </section>
  );
}
