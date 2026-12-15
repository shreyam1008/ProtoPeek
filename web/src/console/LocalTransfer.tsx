import { Link } from '@tanstack/react-router';
import {
  ArrowDownToLine,
  Check,
  Copy,
  FolderOpen,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchJSON } from './api';
import { DirectoryPicker } from './DirectoryPicker';
import { safeDownloadMessage } from './download-source';
import { FilesNavigation } from './FilesNavigation';
import { formatBytes as bytes, FilePicker, SelectedFiles, useFilesToSend } from './FilesToSend';
import { useTransferProgress } from './use-transfer-progress';
import './local-transfer.css';

type Peer = { id: string; name: string; address: string };
type Job = {
  id: string;
  name: string;
  peer: string;
  direction: string;
  size: number;
  bytes: number;
  state: string;
  error?: string;
  path?: string;
  sha256?: string;
  started: string;
};
type Snapshot = {
  running: boolean;
  name: string;
  fingerprint: string;
  directory: string;
  addresses: string[];
  warning: string;
  peers: Peer[];
  jobs: Job[];
};
const active = new Set(['waiting', 'pending', 'sending', 'receiving']);
function deviceAlias() {
  const [animal, number] = crypto.getRandomValues(new Uint16Array(2));
  const names = ['Finch', 'Otter', 'Panda', 'Robin', 'Fox', 'Lynx', 'Falcon', 'Raven'];
  return `${names[animal % names.length]} ${100 + (number % 900)}`;
}
const command = (action: string, body: object = {}, signal?: AbortSignal) =>
  fetchJSON<Snapshot>(`api/local-share/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

export function LocalTransfer() {
  return (
    <div className="pp-files-local">
      <FilesNavigation />
      <Sharing />
    </div>
  );
}

function Sharing() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [readError, setReadError] = useState('');
  const [name, setName] = useState(deviceAlias);
  const [directory, setDirectory] = useState('');
  const [invitation, setInvitation] = useState('');
  const [selected, setSelected] = useState('');
  const [files, setFiles] = useFilesToSend();
  const [busy, setBusy] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const sendController = useRef<AbortController | null>(null);
  const operation = useRef<AbortController | null>(null);
  const manual = useRef<HTMLDetailsElement>(null);
  const mounted = useRef(true);
  const snapshotRevision = useRef(0);
  const peer = snapshot?.peers.find((p) => p.id === selected);
  const history = snapshot?.jobs.filter((job) => job.state !== 'pending') ?? [];
  const selection = (
    <section className="pp-share-selection" aria-label="Send files">
      <h2>
        <Send size={17} /> Send
      </h2>
      <FilePicker
        local
        count={files.length}
        disabled={sending}
        onPick={(next) => {
          setNotice('');
          setFiles((current) => [...current, ...next]);
        }}
      />
      <SelectedFiles files={files} disabled={sending} onChange={setFiles} />
    </section>
  );
  useEffect(() => {
    if (!snapshot?.running) {
      setSelected('');
      setInvitation('');
    } else if (selected && !peer && !sending) {
      setSelected('');
      setError('Recipient no longer listed. Find nearby or reconnect before sending.');
    }
  }, [snapshot?.running, selected, peer, sending]);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    const revision = ++snapshotRevision.current;
    try {
      const next = await command('snapshot', {}, signal);
      if (!signal?.aborted && mounted.current && revision === snapshotRevision.current) {
        setSnapshot(next);
        if (next.name) setName(next.name);
        if (next.directory) setDirectory(next.directory);
        setReadError('');
      }
    } catch (cause) {
      if (!signal?.aborted && mounted.current && revision === snapshotRevision.current)
        setReadError(cause instanceof Error ? cause.message : 'Could not read transfers.');
    } finally {
      if (!signal?.aborted && mounted.current && revision === snapshotRevision.current)
        setLoading(false);
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => {
      mounted.current = false;
      controller.abort();
      sendController.current?.abort();
      operation.current?.abort();
    };
  }, [refresh]);
  const pollDelay = sending || snapshot?.jobs.some((job) => active.has(job.state)) ? 1000 : 4000;
  useTransferProgress(!!snapshot?.running && !busy, refresh, pollDelay);
  async function run(action: string, body: object = {}) {
    if (operation.current) return false;
    const controller = new AbortController();
    operation.current = controller;
    ++snapshotRevision.current;
    setBusy(action);
    setError('');
    setNotice('');
    try {
      const next = await command(action, body, controller.signal);
      if (!controller.signal.aborted && mounted.current) {
        ++snapshotRevision.current;
        setSnapshot(next);
        setReadError('');
      }
      return !controller.signal.aborted;
    } catch (cause) {
      if (!controller.signal.aborted && mounted.current)
        setError(cause instanceof Error ? cause.message : 'Operation failed.');
      return false;
    } finally {
      if (operation.current === controller) operation.current = null;
      if (mounted.current) setBusy('');
    }
  }
  function selectPeer(id: string) {
    setSelected(id);
    setInvitation('');
    setError('');
    if (manual.current) manual.current.open = false;
  }
  async function connect() {
    const [address, fingerprint, extra] = invitation.trim().split('#');
    if (!address || !/^[\da-f]{64}$/i.test(fingerprint) || extra !== undefined) {
      setError('Paste the receiver’s connection text: IP:port#fingerprint');
      return;
    }
    if (await run('connect', { address, fingerprint })) {
      selectPeer(fingerprint.toLowerCase());
    }
  }
  async function copy(text: string) {
    setError('');
    setNotice('');
    try {
      await navigator.clipboard.writeText(text);
      setNotice('Connection copied. Share it with the sender.');
    } catch {
      setError('Clipboard unavailable. Select and copy the connection text below.');
    }
  }
  async function send() {
    if (sendController.current || !peer || !files.length || readError || busy) return;
    const controller = new AbortController();
    sendController.current = controller;
    setSending(true);
    setError('');
    setNotice('');
    try {
      for (const { file, id } of files) {
        controller.signal.throwIfAborted();
        const query = new URLSearchParams({ peer: peer.id, name: file.name });
        const result = await fetchJSON<{ sent: boolean }>(`api/local-share/send?${query}`, {
          method: 'POST',
          body: file,
          signal: controller.signal,
        });
        if (result.sent !== true) throw new Error('Delivery unconfirmed. Check with the receiver.');
        if (mounted.current) setFiles((remaining) => remaining.filter((item) => item.id !== id));
      }
      if (mounted.current) {
        setNotice('Files received and checksums matched.');
      }
    } catch (cause) {
      if (mounted.current)
        setError(
          controller.signal.aborted
            ? 'Sending cancelled. Completed files remain on the receiver.'
            : cause instanceof Error
              ? cause.message
              : 'Send failed.'
        );
    } finally {
      if (mounted.current) {
        setSending(false);
        void refresh();
      }
      sendController.current = null;
    }
  }
  return (
    <section className="pp-local-transfer" aria-label="Local transfer workbench">
      <h1 className="pp-files-heading">Local transfer</h1>
      {(error || readError) && (
        <p role="alert" className="pp-share-error">
          {safeDownloadMessage(error || readError)}
          {readError && snapshot && (
            <button type="button" onClick={() => void refresh()}>
              Refresh status
            </button>
          )}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {snapshot?.jobs
        .filter((job) => job.state === 'pending')
        .map((job) => (
          <section
            className="pp-share-incoming"
            aria-label="Incoming file"
            aria-live="polite"
            key={job.id}
          >
            <ArrowDownToLine size={22} />
            <div>
              <strong>
                {job.peer} wants to send {job.name}
              </strong>
              <p>
                {bytes(job.size)} · Save into {snapshot.directory} · Offers expire after 2 minutes
              </p>
            </div>
            <button
              type="button"
              className="pp-share-primary"
              disabled={!!busy || !!readError}
              onClick={() => void run('decide', { id: job.id, accept: true })}
            >
              Accept file
            </button>
            <button
              type="button"
              disabled={!!busy || !!readError}
              onClick={() => void run('decide', { id: job.id, accept: false })}
            >
              Decline
            </button>
          </section>
        ))}
      {!snapshot && loading ? (
        <p role="status">Loading local transfer…</p>
      ) : !snapshot ? (
        <section className="pp-share-setup">
          <h2>Unavailable</h2>
          <p>Check that the safe local ProtoPeek launcher is running, then retry.</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void refresh();
            }}
          >
            Retry connection
          </button>
        </section>
      ) : !snapshot.running ? (
        <div className="pp-share-columns">
          {selection}
          <section className="pp-share-setup">
            <div className="pp-share-section-title">
              <h2>
                <Radio size={18} /> This device
              </h2>
              <span className="pp-share-status">{readError ? 'Status unknown' : 'Offline'}</span>
            </div>
            <p>Enable on both devices to find each other over LAN or VPN.</p>
            <label>
              Device name
              <input
                value={name}
                autoComplete="off"
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label htmlFor="share-directory">Receive folder</label>
            <div className="pp-files-folder">
              <input
                id="share-directory"
                value={directory}
                autoComplete="off"
                spellCheck={false}
                placeholder="Choose a folder"
                onChange={(e) => setDirectory(e.target.value)}
              />
              <DirectoryPicker compact initialPath={directory} onChoose={setDirectory} />
            </div>
            <button
              className="pp-share-primary"
              type="button"
              disabled={!!busy || !name.trim() || !directory.trim() || !!readError}
              onClick={() => void run('start', { name: name.trim(), directory })}
            >
              {busy === 'start' ? 'Enabling…' : 'Enable local transfer'}
            </button>
            <small>Visible for one hour. You approve each incoming file.</small>
          </section>
        </div>
      ) : (
        <>
          <section className="pp-share-identity">
            <Radio size={22} aria-hidden="true" />
            <div>
              <strong>
                Receive on {snapshot.name}{' '}
                <span className="pp-share-status">
                  {readError ? 'Status unknown' : snapshot.warning ? 'Sharing on' : 'Discoverable'}
                </span>
              </strong>
              <span title={snapshot.directory}>
                <FolderOpen size={14} /> <span>{snapshot.directory}</span>
              </span>
            </div>
            <button
              type="button"
              disabled={!!busy}
              onClick={() => {
                sendController.current?.abort();
                void run('stop');
              }}
            >
              Stop sharing
            </button>
            <details open={!!snapshot.warning}>
              <summary>Connection details</summary>
              <p>Receive folder: {snapshot.directory}</p>
              <p>
                {snapshot.addresses.length
                  ? 'Share a connection with the sender for manual pairing.'
                  : 'No local address found. Check your LAN or VPN.'}
              </p>
              {snapshot.addresses.map((address) => (
                <div className="pp-share-connection" key={address}>
                  <code>
                    {address}#{snapshot.fingerprint}
                  </code>
                  <button
                    type="button"
                    aria-label={`Copy connection for ${address}`}
                    onClick={() => void copy(`${address}#${snapshot.fingerprint}`)}
                  >
                    <Copy size={15} />
                    Copy
                  </button>
                </div>
              ))}
              <p>
                Session fingerprint: <code>{snapshot.fingerprint}</code>
              </p>
            </details>
          </section>
          {snapshot.warning && <p role="status">{snapshot.warning}</p>}
          <div className="pp-share-columns">
            {selection}
            <section>
              <div className="pp-share-section-title">
                <h2>
                  <Search size={17} /> Nearby devices
                </h2>
                <button type="button" disabled={!!busy} onClick={() => void run('discover')}>
                  <RefreshCw size={14} />
                  {busy === 'discover' ? 'Looking…' : 'Find nearby'}
                </button>
              </div>
              <div className="pp-share-peers">
                {snapshot.peers.map((p) => (
                  <button
                    type="button"
                    key={p.id}
                    aria-pressed={p.id === selected}
                    aria-label={`${p.name} ${p.address}`}
                    onClick={() => selectPeer(p.id)}
                    disabled={sending || !!busy}
                  >
                    <span className="pp-peer-avatar" aria-hidden="true">
                      {p.id === selected ? (
                        <Check size={22} />
                      ) : (
                        p.name.trim().slice(0, 1).toUpperCase() || <Radio size={22} />
                      )}
                    </span>
                    <span>
                      <strong>{p.name}</strong>
                      <small>{p.address}</small>
                    </span>
                  </button>
                ))}
              </div>
              {!snapshot.peers.length && (
                <div className="pp-share-empty">
                  <Radio size={24} /> No devices found yet. Enable sharing on the other device.
                </div>
              )}
              <details ref={manual} className="pp-share-manual" open={!!snapshot.warning}>
                <summary>Connect manually</summary>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void connect();
                  }}
                >
                  <label>
                    Receiver connection
                    <input
                      value={invitation}
                      disabled={!!busy || sending}
                      autoComplete="off"
                      onChange={(e) => {
                        setSelected('');
                        setInvitation(e.target.value);
                      }}
                      placeholder="IP:port#fingerprint"
                      spellCheck={false}
                    />
                  </label>
                  <button type="submit" disabled={!!busy || sending || !invitation.trim()}>
                    {busy === 'connect' ? 'Connecting…' : 'Connect device'}
                  </button>
                  <p>
                    <Link to="/network/tailnet">Open Tailscale devices</Link>
                  </p>
                </form>
              </details>
              {peer && (
                <div className="pp-share-target">
                  <strong>
                    To {peer.name} · {peer.address}
                  </strong>
                  <details>
                    <summary>Compare fingerprint · {peer.id.slice(0, 8)}…</summary>
                    <small>Match this with the receiver’s Connection details.</small>
                    <code>{peer.id}</code>
                  </details>
                </div>
              )}
              <button
                className="pp-share-primary"
                type="button"
                disabled={!peer || !files.length || sending || !!busy || !!readError}
                onClick={() => void send()}
              >
                <Send size={16} />
                {sending
                  ? 'Sending · keep this view open'
                  : `Send${files.length ? ` ${files.length} file${files.length === 1 ? '' : 's'}` : ' files'}`}
              </button>
              {sending && (
                <button type="button" onClick={() => sendController.current?.abort()}>
                  Cancel sending
                </button>
              )}
            </section>
          </div>
        </>
      )}
      {history.length > 0 && (
        <section className="pp-share-history">
          <h2>
            Transfers <span>{history.length}</span>
          </h2>
          {history.map((job) => {
            const incoming = job.direction === 'receive';
            const rate = job.bytes / Math.max(1, (Date.now() - Date.parse(job.started)) / 1000);
            return (
              <article key={job.id}>
                <div className="pp-share-job-title">
                  <strong>{job.name}</strong>
                  <span>
                    {job.state === 'waiting'
                      ? incoming
                        ? 'Waiting for upload'
                        : 'Waiting for approval'
                      : job.state}
                  </span>
                </div>
                <small>
                  {incoming ? 'From' : 'To'} {job.peer} · {bytes(job.size)}
                </small>
                {active.has(job.state) ? (
                  <>
                    <progress
                      aria-label={`${job.name} progress`}
                      value={job.bytes}
                      max={Math.max(1, job.size)}
                    />
                    <div className="pp-share-actions">
                      <small>
                        {job.state === 'waiting'
                          ? 'Allow up to 2 minutes'
                          : `${bytes(job.bytes)} / ${bytes(job.size)} · ${bytes(rate)}/s average`}
                      </small>
                      <button
                        type="button"
                        aria-label={`Cancel ${job.name}`}
                        onClick={() => void run('cancel', { id: job.id })}
                      >
                        <X size={14} />
                        Cancel
                      </button>
                    </div>
                  </>
                ) : null}
                {job.error && <p className="pp-share-error">{safeDownloadMessage(job.error)}</p>}
                {job.path && (
                  <p>
                    Saved: <code>{job.path}</code>
                  </p>
                )}
                {job.sha256 && (
                  <details>
                    <summary>
                      <ShieldCheck size={14} /> SHA-256{' '}
                      {job.direction === 'send' ? 'matched receiver' : 'of received file'}
                    </summary>
                    <code>{job.sha256}</code>
                  </details>
                )}
              </article>
            );
          })}
        </section>
      )}
      {snapshot?.running && (
        <footer>
          <ShieldCheck size={15} /> Direct, encrypted · Leaving cancels sends. Stop sharing to end
          reception.
        </footer>
      )}
    </section>
  );
}
