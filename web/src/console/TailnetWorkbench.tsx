import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { EmptyState } from '@/console/shell/EmptyState';
import { PageHeader } from '@/console/shell/PageHeader';
import { fetchJSON } from './api';
import { DirectoryPicker } from './DirectoryPicker';
import { PrivatePeerExplorer } from './PrivatePeerExplorer';
import { ProtocolInfo } from './ProtocolInfo';
import { isPeerIP, tailPresence } from './private-peer';
import { type TailAction, type TailSnapshot, tailActions } from './tailnet-api';
import './tailnet.css';

const TailnetOperationReview = lazy(() =>
  import('./TailnetOperationReview').then((module) => ({ default: module.TailnetOperationReview }))
);
const sections = ['Devices', 'Accounts', 'Exit nodes', 'Diagnostics', 'Taildrop'] as const;
const HeadscaleAccount = lazy(() =>
  import('./HeadscaleAccount').then((module) => ({ default: module.HeadscaleAccount }))
);
type Section = (typeof sections)[number];
function readView(): Section {
  try {
    const encoded = localStorage.getItem('protopeek.tailnet.view.v1') || '{}';
    const value = encoded.length <= 2048 ? JSON.parse(encoded) : {};
    return sections.includes(value.section) ? value.section : 'Devices';
  } catch {
    return 'Devices';
  }
}
type Draft = { action: TailAction; target: string; label: string; path: string };

export function TailnetWorkbench() {
  const [snapshot, setSnapshot] = useState<TailSnapshot | null>(null);
  const [section, setSection] = useState(readView);
  const [storageWarning, setStorageWarning] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [output, setOutput] = useState<{
    action: TailAction;
    text: string;
    observedAt: string;
    peer: string;
  } | null>(null);
  const [filePath, setFilePath] = useState('');
  const [recipientId, setRecipientId] = useState('');
  const [previousProfile, setPreviousProfile] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    try {
      localStorage.setItem('protopeek.tailnet.view.v1', JSON.stringify({ section }));
      setStorageWarning('');
    } catch {
      setStorageWarning('Tailscale view preferences could not be saved in this browser.');
    }
  }, [section]);
  const peers = snapshot?.peers ?? [];
  const recipients =
    section === 'Taildrop'
      ? peers.filter((peer) => peer.taildropAvailable && isPeerIP(peer.ips[0]))
      : [];
  const recipient = recipients.find((peer) => peer.id === recipientId);
  const profile = snapshot?.profiles.find((item) => item.selected);

  function changePath(path: string) {
    if (busy) return;
    setFilePath(path);
    setDraft(null);
  }

  async function inspect() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy('Inspecting Tailscale…');
    setDraft(null);
    setOutput(null);
    setError('');
    setMessage('');
    try {
      const next = await fetchJSON<TailSnapshot>('api/tailnet/inspect', {
        method: 'POST',
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setSnapshot(next);
      setRecipientId('');
      setMessage(next.available ? 'Local client snapshot refreshed.' : 'Tailscale unavailable.');
    } catch (cause) {
      if (!controller.signal.aborted) {
        setSnapshot(null);
        setError(cause instanceof Error ? cause.message : 'Cannot inspect Tailscale.');
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy('');
      }
    }
  }
  function prepare(action: TailAction, target = '', label = '', path = '') {
    if (busy) return;
    if (action === 'ping' || action === 'netcheck') {
      setDraft(null);
      void execute({ action, target, label, path });
      return;
    }
    setDraft({ action, target, label, path });
    setOutput(null);
    setError('');
  }
  function cancel() {
    request.current?.abort();
    request.current = null;
    setBusy('');
    if (draft) {
      setSnapshot(null);
      setDraft(null);
    }
    setMessage(
      draft
        ? 'Operation cancelled. A daemon change or file transfer may already have occurred; refresh to check.'
        : 'Stopped waiting for Tailscale evidence.'
    );
  }
  async function execute(operation: Draft) {
    if (!snapshot || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setOutput(null);
    setBusy(tailActions[operation.action].label);
    setError('');
    setMessage('');
    try {
      const { performTailnetAction } = await import('./tailnet-action');
      if (controller.signal.aborted) return;
      const result = await performTailnetAction(
        {
          action: operation.action,
          target: operation.target,
          path: operation.path,
          revision: snapshot.revision,
          consent: true,
        },
        controller.signal
      );
      if (controller.signal.aborted) return;
      setOutput({
        action: operation.action,
        text: result.output,
        observedAt: result.observedAt,
        peer: operation.action === 'ping' ? operation.label : '',
      });
      setDraft(null);
      setSnapshot(result.snapshot ?? null);
      setRecipientId('');
      if (operation.action === 'login-server' && result.previousProfileId)
        setPreviousProfile(result.previousProfileId);
      setMessage(
        result.outcome && result.outcome !== 'completed'
          ? 'Operation did not complete. Review the observed state before retrying.'
          : result.snapshot
            ? 'CLI completed. Current daemon state was observed again.'
            : 'Operation completed. Refresh to observe the current client state.'
      );
    } catch (cause) {
      if (!controller.signal.aborted) {
        setDraft(null);
        setSnapshot(null);
        setError(cause instanceof Error ? cause.message : 'Tailscale operation failed.');
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy('');
      }
    }
  }
  return (
    <section className="pp-tailnet" aria-label="Tailscale workbench">
      <PageHeader>
        <h1>Tailscale</h1>
        <ProtocolInfo protocol="tailscale" />
        <button type="button" disabled={!!busy} onClick={() => void inspect()}>
          {snapshot ? 'Refresh Tailscale' : 'Inspect Tailscale'}
        </button>
        {busy ? (
          <button type="button" onClick={cancel}>
            Cancel operation
          </button>
        ) : null}
      </PageHeader>
      <p role="status">
        {busy || message || 'Read the installed client when needed. No background refresh.'}
      </p>
      {error ? <p role="alert">{error}</p> : null}
      {storageWarning ? <p role="status">{storageWarning}</p> : null}
      {[...new Set(snapshot?.warnings ?? [])].map((warning) => (
        <p role="status" key={warning}>
          {warning}
        </p>
      ))}
      {output ? (
        <section aria-label="Tailscale command result">
          <h2>
            {tailActions[output.action].label} · result{output.peer && ` · ${output.peer}`}
          </h2>
          {output.observedAt ? (
            <small>Observed {new Date(output.observedAt).toLocaleString()}</small>
          ) : null}
          <pre>{output.text}</pre>
        </section>
      ) : null}
      {!snapshot ? (
        <EmptyState title="Find a device on your tailnet">
          Coming from TailScout? Inspect Tailscale for peers, routes and Taildrop. For Headscale,
          choose Accounts after inspection. <a href="#/extensions/netbird">Using NetBird?</a>
        </EmptyState>
      ) : !snapshot.available ? (
        <p>
          <a href="https://tailscale.com/download" target="_blank" rel="noreferrer">
            Install Tailscale
          </a>
          , then inspect again.
        </p>
      ) : (
        <>
          <div className="pp-peer-summary">
            <div>
              <small>Client</small>
              <strong>{snapshot.state || 'Unknown'}</strong>
              <span>{snapshot.version || 'Version not reported'}</span>
            </div>
            <div>
              <small>Tailnet</small>
              <strong>{snapshot.tailnet || 'Not reported'}</strong>
              <span>{profile?.nickname || profile?.account || 'Account not reported'}</span>
            </div>
            <div>
              <small>This device</small>
              <strong>{snapshot.self?.name || 'Not reported'}</strong>
              <code>{snapshot.self?.ips.join(', ') || 'No address reported'}</code>
            </div>
            <div>
              <small>Observed</small>
              <time dateTime={snapshot.observedAt}>
                {new Date(snapshot.observedAt).toLocaleString()}
              </time>
              <span>Exit node: {peers.find((item) => item.exitNode)?.name || 'None reported'}</span>
            </div>
          </div>
          <div className="pp-tailnet-body">
            <nav aria-label="Tailscale sections">
              {sections.map((name) => (
                <button
                  type="button"
                  key={name}
                  aria-pressed={section === name}
                  onClick={() => {
                    setSection(name);
                    if (!busy) {
                      setDraft(null);
                      setRecipientId('');
                    }
                  }}
                >
                  {name}
                </button>
              ))}
            </nav>
            <div className="pp-tailnet-content">
              {section === 'Devices' ? (
                <PrivatePeerExplorer
                  provider="Tailscale"
                  peers={peers}
                  observedAt={snapshot.observedAt}
                  busy={!!busy}
                >
                  {(peer) => (
                    <>
                      <div className="pp-peer-tools">
                        <button
                          type="button"
                          disabled={!!busy || !isPeerIP(peer.ips[0])}
                          aria-describedby="tailnet-peer-check"
                          onClick={() => prepare('ping', peer.id, `${peer.name} · ${peer.ips[0]}`)}
                        >
                          Check peer connection
                        </button>
                        {peer.taildropAvailable && isPeerIP(peer.ips[0]) ? (
                          <button
                            type="button"
                            disabled={!!busy}
                            onClick={() => {
                              setRecipientId(peer.id);
                              setFilePath('');
                              setSection('Taildrop');
                            }}
                          >
                            Choose file for Taildrop
                          </button>
                        ) : null}
                        {peer.exitNodeOption &&
                        !peer.exitNode &&
                        peer.online &&
                        isPeerIP(peer.ips[0]) ? (
                          <button
                            type="button"
                            disabled={!!busy}
                            onClick={() => {
                              setSection('Exit nodes');
                              prepare('exit-node', peer.id, `${peer.name} · ${peer.ips[0]}`);
                            }}
                          >
                            Review exit node
                          </button>
                        ) : null}
                      </div>
                      <small id="tailnet-peer-check">
                        {tailActions.ping.detail}
                        {isPeerIP(peer.ips[0]) && ` Client target: ${peer.ips[0]}.`}
                      </small>
                      <dl>
                        <dt>DNS name</dt>
                        <dd>{peer.dnsName || 'Not reported'}</dd>
                        <dt>Connection endpoint</dt>
                        <dd>{peer.endpoint || 'No active endpoint reported'}</dd>
                        <dt>Assigned DERP region</dt>
                        <dd>
                          {peer.relay || 'Unknown'} · assignment alone does not prove relay use
                        </dd>
                        <dt>Allowed routes beyond own IPs</dt>
                        <dd>{peer.routes.join(', ') || 'None reported'}</dd>
                        <dt>Taildrop</dt>
                        <dd>
                          {peer.taildropAvailable
                            ? 'Available'
                            : peer.fileSharingReason || 'Not reported as available'}
                        </dd>
                        <dt>Received / sent</dt>
                        <dd>
                          {peer.rxBytes} / {peer.txBytes} bytes · client counters
                        </dd>
                        <dt>Last seen</dt>
                        <dd>{peer.lastSeen || 'Unknown'}</dd>
                        <dt>Last handshake</dt>
                        <dd>{peer.lastHandshake || 'Unknown'}</dd>
                        {peer.lastProtocol && (
                          <>
                            <dt>Last protocol</dt>
                            <dd>{peer.lastProtocol} · most recent connection, even when idle</dd>
                          </>
                        )}
                        <dt>Key expiry</dt>
                        <dd>{peer.keyExpiry || 'Not reported'}</dd>
                      </dl>
                      <a href="#/files/local">Send files with ProtoPeek local transfer</a>
                    </>
                  )}
                </PrivatePeerExplorer>
              ) : null}
              {section === 'Accounts' ? (
                <>
                  <h2>Accounts on this computer</h2>
                  <div className="pp-tailnet-toolbar">
                    <button
                      type="button"
                      disabled={!!busy || snapshot.state === 'Running'}
                      onClick={() => prepare('connect')}
                    >
                      Connect
                    </button>
                    <button
                      type="button"
                      disabled={!!busy || snapshot.state !== 'Running'}
                      onClick={() => prepare('disconnect')}
                    >
                      Disconnect
                    </button>
                    <button type="button" disabled={!!busy} onClick={() => prepare('logout')}>
                      Log out
                    </button>
                  </div>
                  {snapshot.profiles.map((profile) => (
                    <article key={profile.id}>
                      <strong>{profile.nickname || profile.tailnet || profile.account}</strong>
                      <p>
                        {profile.account} · {profile.tailnet}
                      </p>
                      <button
                        type="button"
                        disabled={!!busy || profile.selected || !profile.id}
                        onClick={() =>
                          prepare('switch', profile.id, profile.nickname || profile.account)
                        }
                      >
                        {profile.selected ? 'Current account' : 'Switch to this account'}
                      </button>
                    </article>
                  ))}
                  {!snapshot.profiles.length ? (
                    <p>No saved accounts reported. Sign in using the installed Tailscale app.</p>
                  ) : null}
                  {previousProfile &&
                  snapshot.profiles.some(
                    (profile) => profile.id === previousProfile && !profile.selected
                  ) ? (
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => prepare('switch', previousProfile, 'Previous saved account')}
                    >
                      Review switch back to previous account
                    </button>
                  ) : null}
                  <Suspense fallback={null}>
                    <HeadscaleAccount
                      busy={!!busy}
                      accountsObserved={
                        snapshot.accountsObserved === true &&
                        (!snapshot.profiles.length || !!profile)
                      }
                      onEdit={() => {
                        if (draft?.action === 'login-server') setDraft(null);
                      }}
                      onPrepare={(url) => prepare('login-server', url, url)}
                    />
                  </Suspense>
                  <p>
                    Sign-in and OS permissions remain with Tailscale. ProtoPeek never asks for your
                    password.
                  </p>
                </>
              ) : null}
              {section === 'Exit nodes' ? (
                <>
                  <h2>Internet routing</h2>
                  <p>
                    Current exit node:{' '}
                    {peers.find((item) => item.exitNode)?.name || 'None reported'}
                  </p>
                  {!peers.some((item) => item.exitNodeOption) ? (
                    <p>No peers currently advertise exit-node availability to this client.</p>
                  ) : null}
                  <div className="pp-tailnet-toolbar">
                    <button
                      type="button"
                      disabled={!!busy || !peers.some((item) => item.exitNode)}
                      onClick={() => prepare('clear-exit')}
                    >
                      Stop using exit node
                    </button>
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => prepare('advertise-exit')}
                    >
                      Offer this device
                    </button>
                    <button
                      type="button"
                      disabled={!!busy}
                      onClick={() => prepare('stop-advertising-exit')}
                    >
                      Stop offering this device
                    </button>
                  </div>
                  {peers
                    .filter((item) => item.exitNodeOption)
                    .map((item) => (
                      <article key={item.id}>
                        <strong>{item.name}</strong>
                        <p>
                          {item.ips.filter(isPeerIP).join(', ') || 'No address reported'} ·{' '}
                          {tailPresence(item)}
                        </p>
                        <button
                          type="button"
                          disabled={
                            !!busy || item.exitNode || !item.online || !isPeerIP(item.ips[0])
                          }
                          onClick={() =>
                            prepare('exit-node', item.id, `${item.name} · ${item.ips[0]}`)
                          }
                        >
                          {item.exitNode ? 'Current exit node' : 'Use this exit node'}
                        </button>
                      </article>
                    ))}
                </>
              ) : null}
              {section === 'Diagnostics' ? (
                <>
                  <h2>Connection diagnostics</h2>
                  <p id="tailnet-network-check">{tailActions.netcheck.detail}</p>
                  <button
                    type="button"
                    disabled={!!busy}
                    aria-describedby="tailnet-network-check"
                    onClick={() => prepare('netcheck')}
                  >
                    Run network diagnostics
                  </button>
                  <details>
                    <summary>Installed client</summary>
                    <p>{snapshot.version}</p>
                    <code>{snapshot.path}</code>
                    <p>MagicDNS suffix: {snapshot.magicDNS || 'Not reported'}</p>
                  </details>
                </>
              ) : null}
              {section === 'Taildrop' ? (
                <>
                  <h2>Taildrop files</h2>
                  <label>
                    Absolute local file or destination directory
                    <input
                      aria-label="Taildrop local path"
                      value={filePath}
                      maxLength={4096}
                      disabled={!!busy}
                      onChange={(event) => changePath(event.target.value)}
                    />
                  </label>
                  <DirectoryPicker initialPath={filePath} onChoose={changePath} />
                  <button
                    type="button"
                    disabled={!!busy || !filePath}
                    onClick={() => prepare('receive-files', '', filePath, filePath)}
                  >
                    Receive pending files here
                  </button>
                  <h3>Available recipients</h3>
                  {recipients.length ? (
                    <div className="pp-tailnet-toolbar">
                      <select
                        aria-label="Taildrop recipient"
                        value={recipient?.id ?? ''}
                        disabled={!!busy}
                        onChange={(event) => {
                          setRecipientId(event.target.value);
                          setDraft(null);
                        }}
                      >
                        <option value="">Choose a recipient</option>
                        {recipients.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.name} · {item.ips[0]}
                          </option>
                        ))}
                      </select>
                      {recipient ? (
                        <button
                          type="button"
                          disabled={!!busy || !filePath}
                          onClick={() =>
                            prepare(
                              'send-file',
                              recipient.id,
                              `${recipient.name} · ${recipient.ips[0]}`,
                              filePath
                            )
                          }
                        >
                          Send file to {recipient.name}
                        </button>
                      ) : null}
                    </div>
                  ) : (
                    <p>The client reports no available Taildrop recipients with a usable IP.</p>
                  )}
                  <p>
                    A file transfer has a five-minute limit. A timed-out transfer may have sent
                    bytes; inspect the destination before retrying.
                  </p>
                </>
              ) : null}
            </div>
          </div>
          {draft ? (
            <Suspense fallback={<p role="status">Loading operation review…</p>}>
              <TailnetOperationReview
                draft={draft}
                busy={!!busy}
                onRun={() => void execute(draft)}
                onDismiss={() => setDraft(null)}
              />
            </Suspense>
          ) : null}
        </>
      )}
    </section>
  );
}
