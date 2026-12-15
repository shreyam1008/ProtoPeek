import { Link } from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowDownToLine,
  ChevronDown,
  Copy,
  Link2,
  LoaderCircle,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePagination } from '@/shared/use-pagination';

import { StatusFact } from './evidence/StatusFact';
import { formatBytes, PickForTransfer } from './FilesToSend';
import {
  addTransferBatch,
  fetchTransferSnapshot,
  forgetPreservedPartial,
  mutateTransferJob,
  mutateTransferQueue,
  saveTransferHostConfig,
  startTransferEngine,
  stopTransferEngine,
  type TransferBatchFailureCode,
  type TransferBatchResult,
  type TransferJob,
  type TransferJobStatus,
  type TransferRequestHeader,
  type TransferSnapshot,
  transferHealthLabel,
} from './transfer-api';
import './downloader.css';
import { recordOperationReceipt } from './app/operation-receipts';
import { DirectoryPicker } from './DirectoryPicker';
import { safeDownloadMessage, safeSourceLabel, validFileSource } from './download-source';
import { useTransferProgress } from './use-transfer-progress';

const filters = ['All', 'Active', 'Paused', 'Completed', 'Failed'] as const;
type QueueFilter = (typeof filters)[number];
type JobAction = Parameters<typeof mutateTransferJob>[0];
const maxBatchJobs = 32;

type HeaderDraft = TransferRequestHeader & { id: number };

let nextHeaderID = 1;

function checksumError(job: TransferJob) {
  return job.verificationStatus === 'mismatch' || job.verificationStatus === 'failed';
}

export function FileDownloader() {
  const [snapshot, setSnapshot] = useState<TransferSnapshot | null>(null);
  const [selectedID, setSelectedID] = useState('');
  const [source, setSource] = useState('');
  const [outputName, setOutputName] = useState('');
  const [sha256, setSha256] = useState('');
  const [destinationDirectory, setDestinationDirectory] = useState<string>();
  const [jobUserAgent, setJobUserAgent] = useState('');
  const [headers, setHeaders] = useState<HeaderDraft[]>([]);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [engineOpen, setEngineOpen] = useState(false);
  const [filter, setFilter] = useState<QueueFilter>('All');
  const [revealID, setRevealID] = useState('');
  const workspace = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [readError, setReadError] = useState('');
  const [warning, setWarning] = useState('');
  const [queuedNotice, setQueuedNotice] = useState('');
  const [preservedCopyStatus, setPreservedCopyStatus] = useState('');
  const [forgetPreservedPath, setForgetPreservedPath] = useState('');
  const [liveProgress, setLiveProgress] = useState(true);
  const mountedRef = useRef(true);
  const snapshotRevision = useRef(0);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const revision = ++snapshotRevision.current;
    try {
      const next = await fetchTransferSnapshot(signal);
      if (!mountedRef.current || signal?.aborted || revision !== snapshotRevision.current) return;
      setSnapshot(next);
      setReadError('');
      setSelectedID((current) => (next.jobs.some((job) => job.id === current) ? current : ''));
    } catch (cause) {
      if (!mountedRef.current || signal?.aborted || revision !== snapshotRevision.current) return;
      setReadError(
        cause instanceof Error ? cause.message : 'Downloader state could not be loaded.'
      );
    } finally {
      if (mountedRef.current && !signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    setLoading(true);
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => {
      mountedRef.current = false;
      controller.abort();
    };
  }, [refresh]);

  const health = snapshot?.health;
  const locked = Boolean(
    busy ||
      readError ||
      loading ||
      !health ||
      ['starting', 'stopping', 'unavailable'].includes(health.status)
  );
  const native = health?.engine === 'native';
  const queues = useMemo(() => {
    const All = snapshot?.jobs ?? [];
    return {
      All,
      Active: All.filter(
        (job) =>
          job.status === 'downloading' ||
          job.status === 'queued' ||
          job.verificationStatus === 'verifying'
      ),
      Paused: All.filter((job) => job.status === 'paused'),
      Completed: All.filter(
        (job) =>
          job.status === 'completed' &&
          job.verificationStatus !== 'verifying' &&
          !checksumError(job)
      ),
      Failed: All.filter((job) => job.status === 'failed' || checksumError(job)),
    };
  }, [snapshot?.jobs]);
  useTransferProgress(
    liveProgress && !!health?.ready && queues.Active.length > 0 && !locked,
    refresh
  );

  useEffect(() => {
    if (advancedOpen) void import('./downloader-advanced.css');
  }, [advancedOpen]);

  const filteredJobs = queues[filter];
  const pageSize = 50;
  const queueTable = usePagination(filteredJobs, { pageSize, resetOnChange: false });
  useEffect(() => {
    if (!revealID) return;
    const index = filteredJobs.findIndex((job) => job.id === revealID);
    if (index >= 0) {
      queueTable.setPageIndex(Math.floor(index / pageSize));
      if (!warning && !error)
        requestAnimationFrame(() => {
          workspace.current
            ?.querySelectorAll('article')
            [index % pageSize]?.scrollIntoView?.({ block: 'nearest' });
        });
    }
    setRevealID('');
  }, [revealID, filteredJobs, queueTable, warning, error]);

  const batchSources = useMemo(() => parseBatchSources(source), [source]);
  const batchCount = batchSources.length;

  function addHeader() {
    setHeaders((current) =>
      current.length >= 16 ? current : [...current, { id: nextHeaderID++, name: '', value: '' }]
    );
  }

  function updateHeader(id: number, field: 'name' | 'value', value: string) {
    setHeaders((current) =>
      current.map((header) => (header.id === id ? { ...header, [field]: value } : header))
    );
  }

  function removeHeader(id: number) {
    setHeaders((current) => current.filter((header) => header.id !== id));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (batchCount === 0 || batchCount > maxBatchJobs || locked) return;
    if (batchCount === 1 && !validFileSource(batchSources[0])) {
      setError('Enter an HTTP(S) URL without a username or password.');
      return;
    }
    if (batchCount === 1 && sha256 && !/^[\da-f]{64}$/i.test(sha256)) {
      setError('Expected SHA-256 must be 64 hexadecimal characters. Check Options.');
      return;
    }
    if (headers.some((header) => !header.name.trim() || !header.value.trim())) {
      setError('Complete or remove every request header row before queueing.');
      return;
    }
    setBusy('add');
    setError('');
    setWarning('');
    setQueuedNotice('');
    let receiptQueued: number | undefined;
    try {
      if (!snapshot?.health.ready) await startTransferEngine();
      const singleJob = batchCount === 1;
      const result = await addTransferBatch(
        batchSources.map((jobSource) => ({
          source: jobSource,
          outputName: singleJob ? outputName.trim() : undefined,
          sha256: singleJob ? sha256.trim() : undefined,
          destinationDirectory: destinationDirectory?.trim() ?? '',
          userAgent: jobUserAgent.trim(),
          headers: headers.map(({ name, value }) => ({ name: name.trim(), value })),
        }))
      );
      receiptQueued = result.queuedCount;
      if (result.queuedCount > 0) {
        setQueuedNotice(
          `Queued ${result.queuedCount} ${result.queuedCount === 1 ? 'download' : 'downloads'}.`
        );
        const failedSources = result.results
          .filter((item) => !item.queued)
          .map((item) => batchSources[item.index])
          .filter((item): item is string => Boolean(item));
        setSource(failedSources.join('\n'));
        setOutputName('');
        setSha256('');
        setHeaders([]);
      }
      await refresh();
      const firstQueued = result.results.find((item) => item.queued)?.id;
      if (firstQueued) {
        setFilter('All');
        setRevealID(firstQueued);
      }
      const summary = batchResultMessage(result);
      if (result.queuedCount === 0) {
        setError(summary);
      } else {
        setWarning([summary, result.persistenceWarning].filter(Boolean).join(' '));
      }
    } catch (cause) {
      await refresh();
      setError(cause instanceof Error ? cause.message : 'The download could not be started.');
    } finally {
      recordOperationReceipt({
        operation: 'download',
        outcome:
          receiptQueued === undefined || receiptQueued === 0
            ? 'failed'
            : receiptQueued === batchCount
              ? 'success'
              : 'partial',
        count: receiptQueued,
      });
      setBusy('');
    }
  }

  async function run(
    action: string,
    change: () => Promise<{ id?: string; persistenceWarning?: string }> | Promise<void>
  ) {
    if (locked) return;
    setBusy(action);
    setError('');
    setWarning('');
    setQueuedNotice('');
    try {
      const result = await change();
      await refresh();
      if (result?.id) {
        setFilter('All');
        setRevealID(result.id);
      }
      setWarning(result?.persistenceWarning ?? '');
    } catch (cause) {
      // Queue mutations can succeed before an engine/session persistence error
      // is reported. Refresh before surfacing the error so the visible state
      // never tells the user the old queue state is authoritative.
      await refresh();
      setError(cause instanceof Error ? cause.message : 'Could not update the downloader.');
    } finally {
      setBusy('');
    }
  }

  function runJobAction(action: JobAction, id: string) {
    void run(`${action}:${id}`, () => mutateTransferJob(action, id));
  }

  const config = snapshot?.config;
  const aria2Path = config?.aria2Path.trim();
  const engineLabel = readError
    ? 'Status unavailable'
    : native
      ? 'Built-in HTTP'
      : health?.engine === 'aria2'
        ? `aria2 ${health.engineVersion}`
        : health?.status === 'stopped'
          ? aria2Path
            ? 'aria2 configured'
            : snapshot?.aria2Included
              ? 'aria2 included'
              : 'Automatic'
          : transferHealthLabel(loading ? 'loading' : (health?.status ?? 'unavailable'));
  const optionsActive =
    (batchCount <= 1 && (outputName || sha256)) || jobUserAgent || headers.length;
  const hasJobs = !!queues.All.length;
  const queueControl = snapshot && (health?.ready || snapshot.hasSavedQueue !== false) && (
    <button
      type="button"
      disabled={locked}
      onClick={() =>
        health?.ready
          ? void run('stop', stopTransferEngine)
          : void run('restore', startTransferEngine)
      }
    >
      {busy === 'restore'
        ? 'Restoring…'
        : busy === 'stop'
          ? 'Stopping…'
          : health?.ready
            ? 'Save queue and stop'
            : 'Restore saved queue'}
    </button>
  );
  return (
    <div className="pp-downloader">
      <h1 className="pp-files-heading">Downloader</h1>
      {health &&
        !readError &&
        health.message !== 'Downloader is ready.' &&
        health.status !== 'stopped' && (
          <p className="pp-downloader-warning" role="status">
            {safeDownloadMessage(health.message)}
          </p>
        )}

      {snapshot?.preservedPartials.length ? (
        <details className="pp-panel pp-preserved-partials">
          <summary>Preserved partial files ({snapshot.preservedPartials.length})</summary>
          <p>
            Retry kept these files in your download folders. ProtoPeek does not delete them. Check
            hidden files or reconnect missing drives, then refresh. Limit: 64 files.
          </p>
          <ul>
            {snapshot.preservedPartials.map((partial, index) => (
              <li key={partial.path}>
                <code>{partial.path}</code> · {formatBytes(partial.sizeBytes)}
                <button
                  type="button"
                  aria-label={`Copy preserved file ${index + 1} path`}
                  onClick={() =>
                    void copyText(partial.path).then((copied) =>
                      setPreservedCopyStatus(
                        copied ? 'Path copied.' : 'Clipboard unavailable; select the path.'
                      )
                    )
                  }
                >
                  Copy path
                </button>
                {forgetPreservedPath === partial.path ? (
                  <fieldset>
                    <legend>Forget this record?</legend>
                    <p>The file stays on disk and may still occupy storage.</p>
                    <button
                      type="button"
                      disabled={locked}
                      onClick={() =>
                        void run('forget-preserved', async () => {
                          await forgetPreservedPartial(partial.path);
                          setForgetPreservedPath('');
                          setQueuedNotice('Record forgotten. The file remains on disk.');
                        })
                      }
                    >
                      Forget record only
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() => setForgetPreservedPath('')}
                    >
                      Cancel
                    </button>
                  </fieldset>
                ) : (
                  <button
                    type="button"
                    disabled={Boolean(busy)}
                    aria-label={`Forget preserved file ${index + 1} record`}
                    onClick={() => setForgetPreservedPath(partial.path)}
                  >
                    Forget record
                  </button>
                )}
              </li>
            ))}
          </ul>
          {preservedCopyStatus ? <small role="status">{preservedCopyStatus}</small> : null}
        </details>
      ) : null}

      <form className="pp-download-composer" onSubmit={submit}>
        <div className="pp-download-link">
          <Link2 size={17} aria-hidden="true" />
          <textarea
            id="download-source"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            maxLength={maxBatchJobs * (8 * 1024 + 1)}
            rows={Math.min(5, source.split('\n').length)}
            aria-label="HTTP(S) URLs · one download per line"
            placeholder="Paste a download link"
            onKeyDown={(event) => {
              if (
                event.key === 'Enter' &&
                (event.ctrlKey || event.metaKey) &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            readOnly={busy === 'add'}
            value={source}
            onChange={(event) => {
              setSource(event.target.value);
              setQueuedNotice('');
            }}
          />
        </div>
        <button
          type="submit"
          aria-label={
            busy === 'add'
              ? 'Queueing…'
              : batchCount > 1
                ? `Queue ${batchCount} downloads`
                : 'Start download'
          }
          title="Start download (Ctrl/⌘ + Enter)"
          disabled={batchCount === 0 || batchCount > maxBatchJobs || locked}
        >
          {busy === 'add' ? (
            <LoaderCircle className="is-spinning" aria-hidden="true" />
          ) : (
            <ArrowDownToLine aria-hidden="true" />
          )}
          {busy === 'add' ? 'Queueing…' : batchCount > 1 ? `Queue ${batchCount}` : 'Download'}
        </button>
        {batchCount > maxBatchJobs && (
          <span role="alert">Split this batch into groups of {maxBatchJobs} links or fewer.</span>
        )}
        <div className="pp-download-tools">
          <div className="pp-files-folder">
            <label htmlFor="download-destination">Save to</label>
            <input
              id="download-destination"
              aria-label="Destination folder"
              title={destinationDirectory || config?.downloadDirectory}
              autoComplete="off"
              spellCheck={false}
              maxLength={4 * 1024}
              placeholder={config?.downloadDirectory || 'Absolute folder path'}
              value={destinationDirectory ?? config?.downloadDirectory ?? ''}
              onChange={(event) => setDestinationDirectory(event.target.value)}
            />
            <DirectoryPicker
              compact
              initialPath={destinationDirectory || config?.downloadDirectory || ''}
              onChoose={setDestinationDirectory}
            />
          </div>
          <button
            type="button"
            aria-expanded={advancedOpen}
            title="Name, SHA-256, User-Agent and headers"
            onClick={() => setAdvancedOpen(!advancedOpen)}
          >
            <SlidersHorizontal size={15} /> Options{optionsActive ? ' •' : ''}
          </button>
          <button
            type="button"
            className="pp-engine-state"
            title="Choose engine"
            aria-label={`Choose engine: ${engineLabel}`}
            aria-expanded={engineOpen}
            onClick={() => setEngineOpen(!engineOpen)}
          >
            <i className={health?.ready && !readError ? 'is-ready' : ''} />
            <span>{engineLabel}</span>
            <ChevronDown size={14} />
          </button>
          <button
            type="button"
            disabled={!!busy}
            onClick={() => void refresh()}
            title="Refresh Downloader state"
            aria-label="Refresh Downloader state"
          >
            <RefreshCw size={15} />
          </button>
        </div>
        {engineOpen && (
          <section className="pp-engine-options" aria-label="Download engine">
            <div>
              <strong>
                {transferHealthLabel(
                  loading
                    ? 'loading'
                    : readError
                      ? 'unavailable'
                      : (health?.status ?? 'unavailable')
                )}
              </strong>
              {snapshot && !readError && health?.status !== 'unavailable' && (
                <span>
                  {native
                    ? 'Built-in engine · one connection per transfer'
                    : health?.engine === 'aria2'
                      ? `aria2 ${health.engineVersion} · up to ${config?.maxConnectionsPerHost} connections per host`
                      : health?.ready
                        ? 'Engine not reported'
                        : aria2Path
                          ? `aria2 configured · ${aria2Path}`
                          : 'Automatic · New queues use aria2 when available, otherwise built-in HTTP(S).'}
                </span>
              )}
              {health?.ready && queueControl}
            </div>
            {snapshot && !health?.ready && (
              <EngineChoice
                key={snapshot.configRevision}
                path={aria2Path ?? ''}
                disabled={locked || !snapshot.configRevision || health?.status === 'locked'}
                save={(aria2Path) =>
                  void run('config', async () => {
                    const saved = await saveTransferHostConfig(snapshot.configRevision, {
                      aria2Path,
                    });
                    setQueuedNotice('Engine preference saved for the next start.');
                    return { persistenceWarning: saved.warning };
                  })
                }
              />
            )}
            {health?.ready && (
              <p>{health.binaryPath && `${health.binaryPath} · `}Stop before changing engines.</p>
            )}
            <div>
              <label>
                <input
                  type="checkbox"
                  checked={liveProgress}
                  onChange={(event) => setLiveProgress(event.target.checked)}
                />{' '}
                Live progress
              </label>
              <Link to="/settings" search={{ section: 'downloads' }}>
                Download settings
              </Link>
              <Link to="/extensions" search={{ extension: 'aria2' }} target="_blank" rel="noopener">
                Manage aria2 ↗
              </Link>
            </div>
          </section>
        )}
        {advancedOpen ? (
          <div className="pp-download-options pp-download-advanced-grid">
            {batchCount > 1 && (
              <p className="pp-advanced-note" role="status">
                File name and checksum are for single links only.
              </p>
            )}
            <div>
              <label htmlFor="download-output-name">Output file name</label>
              <input
                id="download-output-name"
                type="text"
                autoComplete="off"
                spellCheck={false}
                maxLength={255}
                disabled={batchCount > 1}
                placeholder="artifact.tar.gz"
                value={outputName}
                onChange={(event) => setOutputName(event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="download-sha256">Expected SHA-256</label>
              <input
                id="download-sha256"
                type="text"
                autoComplete="off"
                spellCheck={false}
                maxLength={64}
                pattern="[0-9a-fA-F]{64}"
                disabled={batchCount > 1}
                placeholder="64 hexadecimal characters"
                value={sha256}
                onChange={(event) => setSha256(event.target.value)}
              />
            </div>
            <div>
              <label htmlFor="download-user-agent">User-Agent override</label>
              <input
                id="download-user-agent"
                type="text"
                autoComplete="off"
                spellCheck={false}
                maxLength={256}
                placeholder={snapshot?.config.userAgent || 'ProtoPeek'}
                value={jobUserAgent}
                onChange={(event) => setJobUserAgent(event.target.value)}
              />
            </div>

            <section className="pp-advanced-headers">
              <div className="pp-advanced-heading">
                <div>
                  <strong>Request headers</strong>
                  <small>Values are masked, then kept privately on this device for retries.</small>
                </div>
                <button
                  type="button"
                  className="pp-header-add"
                  disabled={headers.length >= 16}
                  onClick={addHeader}
                >
                  <Plus aria-hidden="true" /> Add header
                </button>
              </div>
              {headers.length > 0 && (
                <div className="pp-header-list">
                  {headers.map((header, index) => (
                    <div className="pp-header-row" key={header.id}>
                      <label htmlFor={`download-header-name-${header.id}`}>
                        Header {index + 1} name
                      </label>
                      <input
                        id={`download-header-name-${header.id}`}
                        type="text"
                        autoComplete="off"
                        spellCheck={false}
                        maxLength={128}
                        placeholder="Authorization"
                        value={header.name}
                        onChange={(event) => updateHeader(header.id, 'name', event.target.value)}
                      />
                      <label htmlFor={`download-header-value-${header.id}`}>
                        Header {index + 1} value
                      </label>
                      <input
                        id={`download-header-value-${header.id}`}
                        type="password"
                        autoComplete="new-password"
                        spellCheck={false}
                        maxLength={4 * 1024}
                        placeholder="Masked value"
                        value={header.value}
                        onChange={(event) => updateHeader(header.id, 'value', event.target.value)}
                      />
                      <button
                        type="button"
                        className="pp-header-remove"
                        onClick={() => removeHeader(header.id)}
                        aria-label={`Remove header ${index + 1}`}
                      >
                        <Trash2 aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : null}
        {!hasJobs && queuedNotice && <span role="status">{queuedNotice}</span>}
      </form>

      {readError && (
        <div className="pp-downloader-error" role="alert">
          <span>
            {safeDownloadMessage(readError)} {snapshot && 'Showing the last known queue.'}
          </span>
          <button type="button" onClick={() => void refresh()}>
            Retry connection
          </button>
        </div>
      )}
      {error ? (
        <div className="pp-downloader-error" role="alert">
          <AlertTriangle aria-hidden="true" />
          <span>{safeDownloadMessage(error)}</span>
          <button type="button" onClick={() => setError('')} aria-label="Dismiss error">
            <X aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {snapshot?.persistenceWarning ? (
        <div className="pp-downloader-warning" role="status">
          <AlertTriangle aria-hidden="true" />
          <span>{safeDownloadMessage(snapshot.persistenceWarning)}</span>
        </div>
      ) : null}

      {warning ? (
        <div className="pp-downloader-warning" role="status">
          <AlertTriangle aria-hidden="true" />
          <span>{safeDownloadMessage(warning)}</span>
          <button type="button" onClick={() => setWarning('')} aria-label="Dismiss warning">
            <X aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <div className="pp-downloader-workspace" ref={workspace}>
        <section className="pp-transfer-queue" aria-label="Transfers">
          {(hasJobs || filter !== 'All') && (
            <header>
              <nav className="pp-transfer-filters" aria-label="Filter transfers">
                {filters.map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={filter === value}
                    onClick={() => {
                      setFilter(value);
                      setSelectedID('');
                      queueTable.setPageIndex(0);
                    }}
                  >
                    {value} <span>{queues[value].length}</span>
                  </button>
                ))}
              </nav>
              <div className="pp-transfer-queue-tools">
                {!liveProgress && <span>Live updates off</span>}
                {!health?.ready && queueControl}
                {(['pause-all', 'resume-all'] as const).map((action) => {
                  const pause = action === 'pause-all';
                  if (
                    !(pause
                      ? queues.Active.some((job) => job.status !== 'completed')
                      : queues.Paused.length)
                  )
                    return null;
                  const Icon = busy === action ? LoaderCircle : pause ? Pause : Play;
                  return (
                    <button
                      key={action}
                      type="button"
                      disabled={locked || !health?.ready}
                      onClick={() => void run(action, () => mutateTransferQueue(action))}
                    >
                      <Icon aria-hidden="true" />
                      {pause ? 'Pause all' : 'Resume all'}
                    </button>
                  );
                })}
              </div>
            </header>
          )}
          {!!filteredJobs.length && (
            <div className="pp-transfer-columns" aria-hidden="true">
              <span>File</span>
              <span>Status</span>
              <span>Progress</span>
              <span>Size</span>
              <span>Speed</span>
              <span>ETA</span>
            </div>
          )}
          <section
            className="pp-transfer-list"
            aria-label="Transfer queue results"
            // biome-ignore lint/a11y/noNoninteractiveTabindex: This bounded result region needs keyboard scrolling even when empty (WCAG 2.1.1).
            tabIndex={0}
          >
            {!filteredJobs.length && (
              <div className="pp-transfer-notice" role="status">
                <ArrowDownToLine aria-hidden="true" />
                <strong>
                  {loading
                    ? 'Reading the local queue…'
                    : readError || health?.status === 'unavailable'
                      ? 'Queue unavailable'
                      : filter !== 'All'
                        ? `No ${filter.toLowerCase()} downloads`
                        : snapshot?.hasSavedQueue
                          ? 'Saved downloads'
                          : 'No downloads yet'}
                </strong>
                {filter === 'All' && snapshot && !readError && health?.status !== 'unavailable' && (
                  <>
                    {!snapshot.hasSavedQueue && <p>Paste up to 32 links, one per line.</p>}
                    {!health?.ready && queueControl}
                  </>
                )}
              </div>
            )}
            {queueTable.pageItems.map((job) => (
              <TransferRow
                key={job.id}
                job={job}
                selected={job.id === selectedID}
                busy={locked}
                native={native}
                onSelect={() => setSelectedID(job.id === selectedID ? '' : job.id)}
                onAction={runJobAction}
              />
            ))}
          </section>
          {hasJobs && (
            <footer>
              <span role="status">
                {queuedNotice ||
                  `${filteredJobs.length} ${filteredJobs.length === 1 ? 'result' : 'results'}`}
              </span>
              {queueTable.pageCount > 1 && (
                <nav aria-label="Transfer pages">
                  <button
                    type="button"
                    disabled={!queueTable.canPreviousPage}
                    onClick={() => queueTable.previousPage()}
                  >
                    Previous
                  </button>
                  <span>
                    Page {queueTable.pageIndex + 1} of {queueTable.pageCount}
                  </span>
                  <button
                    type="button"
                    disabled={!queueTable.canNextPage}
                    onClick={() => queueTable.nextPage()}
                  >
                    Next
                  </button>
                </nav>
              )}
              {health?.ready && snapshot && (
                <span>
                  Active {snapshot.metrics.activeCount}/{snapshot.config.maxActiveJobs} · ↓{' '}
                  {formatRate(snapshot.metrics.bytesPerSecond)}
                </span>
              )}
            </footer>
          )}
        </section>
      </div>
    </div>
  );
}

function EngineChoice({
  path,
  disabled,
  save,
}: {
  path: string;
  disabled: boolean;
  save: (path: string) => void;
}) {
  const [draft, setDraft] = useState(path);
  return (
    <div>
      <label htmlFor="aria2-executable">Custom aria2c</label>
      <input
        id="aria2-executable"
        disabled={disabled}
        value={draft}
        placeholder="aria2c or full executable path"
        maxLength={4096}
        spellCheck={false}
        autoComplete="off"
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          if (!event.nativeEvent.isComposing && draft.trim() && draft.trim() !== path)
            save(draft.trim());
        }}
      />
      <button
        type="button"
        disabled={disabled || !draft.trim() || draft.trim() === path}
        onClick={() => save(draft.trim())}
      >
        Require aria2
      </button>
      <button type="button" disabled={disabled || !path} onClick={() => save('')}>
        Use automatic
      </button>
    </div>
  );
}

type JobProps = {
  job: TransferJob;
  busy: boolean;
  native: boolean;
  onAction: (action: JobAction, id: string) => void;
};

function JobActions({ job, busy, native, onAction, compact }: JobProps & { compact?: boolean }) {
  function action(id: JobAction, label: string, Icon: typeof Pause, title?: string) {
    return (
      <button
        type="button"
        className={id === 'cancel' ? 'is-danger' : undefined}
        disabled={busy || (id === 'retry' && !job.retryAvailable)}
        title={title ?? label}
        aria-label={compact ? `${label} ${job.name}` : undefined}
        onClick={() => onAction(id, job.id)}
      >
        <Icon aria-hidden="true" />
        {!compact && label}
      </button>
    );
  }
  if (job.status === 'completed') {
    if (!compact) return action('forget', 'Remove history', X);
    return job.outputPath &&
      (job.verificationStatus === 'verified' ||
        (!job.expectedSha256 && job.verificationStatus === 'not_requested')) ? (
      <PickForTransfer />
    ) : null;
  }
  if (job.status === 'unknown') return null;
  const failed = job.status === 'failed' || job.status === 'cancelled';
  return (
    <>
      {failed
        ? action(
            'retry',
            'Retry',
            RotateCcw,
            !job.retryAvailable
              ? safeDownloadMessage(job.retryUnavailableReason)
              : native
                ? 'Resumes when safe; otherwise preserves the partial and starts over.'
                : undefined
          )
        : job.status === 'paused'
          ? action('resume', 'Resume', Play)
          : action('pause', 'Pause', Pause)}
      {failed ? !compact && action('cancel', 'Remove job', X) : action('cancel', 'Cancel', X)}
    </>
  );
}

function TransferRow({
  selected,
  onSelect,
  ...props
}: JobProps & { selected: boolean; onSelect: () => void }) {
  const { job } = props;
  return (
    <article className={selected ? 'is-selected' : ''} aria-current={selected || undefined}>
      <button
        type="button"
        className="pp-transfer-select"
        aria-expanded={selected}
        onClick={onSelect}
      >
        <span className="pp-transfer-name">
          <ChevronDown size={14} aria-hidden="true" />
          <strong title={job.name}>{job.name}</strong>
          {job.verificationStatus === 'verified' && (
            <ShieldCheck aria-label="Checksum verified" size={15} />
          )}
        </span>
        <JobState job={job} />
        <span className="pp-transfer-progress">
          <i
            className="pp-progress-track"
            style={{ '--pp-progress': `${job.progressPercent}%` } as React.CSSProperties}
          />
          <small>{transferProgressLabel(job)}</small>
        </span>
        <span>
          {job.totalBytes ? formatBytes(job.totalBytes) : formatBytes(job.completedBytes)}
        </span>
        <span>{job.bytesPerSecond ? formatRate(job.bytesPerSecond) : '—'}</span>
        <span>{formatETA(job.etaSeconds, job.status)}</span>
      </button>
      <div className="pp-transfer-row-actions">
        <JobActions {...props} compact />
      </div>
      {selected && <TransferInspector {...props} />}
    </article>
  );
}

function TransferInspector(props: JobProps) {
  const { job, native } = props;
  const [copyStatus, setCopyStatus] = useState('');
  const failed = job.status === 'failed' || job.status === 'cancelled';
  const completed = job.status === 'completed';
  const actions = (
    <section className="pp-inspector-actions">
      <div className="pp-inspector-action-row">
        <JobActions {...props} />
      </div>
      {completed && <small>Removes this record. Your downloaded file stays on disk.</small>}
      {failed && !job.retryAvailable && (
        <small role="status">
          {safeDownloadMessage(job.retryUnavailableReason) ||
            'Queue a new job and re-enter any required headers.'}
        </small>
      )}
      {failed && job.retryAvailable && native && (
        <small>
          Retry resumes when safe; otherwise it preserves the partial in the download folder and
          starts over.
        </small>
      )}
    </section>
  );
  return (
    <aside className="pp-transfer-inspector" aria-label={job.name}>
      <header>
        <strong>{job.name}</strong>
        <small>{safeSourceLabel(job.source)}</small>
      </header>

      {(job.errorMessage || checksumError(job)) && (
        <section className="pp-inspector-failure" role="status">
          <AlertTriangle aria-hidden="true" />
          <div>
            <strong>
              {job.errorMessage ? 'Transfer failed' : 'Check integrity'}
              {job.errorCode && ` · ${safeDownloadMessage(job.errorCode)}`}
            </strong>
            <p>{safeDownloadMessage(job.errorMessage || integrityLabel(job))}</p>
          </div>
        </section>
      )}
      {failed && actions}

      {job.historical ? (
        <section>
          <strong>Saved completion</strong>
          <p>
            Recorded{' '}
            {job.completedAt && Number.isFinite(Date.parse(job.completedAt))
              ? new Date(job.completedAt).toLocaleString()
              : 'previously'}
            . The file has not been rechecked.
          </p>
        </section>
      ) : null}

      <section>
        <dl>
          <StatusFact
            label="File path"
            value={job.outputPath || 'Assigned when the engine accepts the transfer.'}
          />
        </dl>
        {job.outputPath ? (
          <button
            type="button"
            className="pp-inspector-copy"
            onClick={() => {
              void copyText(job.outputPath).then((copied) =>
                setCopyStatus(
                  copied ? 'Path copied.' : 'Clipboard unavailable; select the path above.'
                )
              );
            }}
          >
            <Copy aria-hidden="true" /> Copy path
          </button>
        ) : null}
        {copyStatus ? <small role="status">{copyStatus}</small> : null}
      </section>

      <section>
        <dl>
          <StatusFact label="SHA-256" value={safeDownloadMessage(integrityLabel(job))} />
          {job.expectedSha256 && <StatusFact label="Expected" value={job.expectedSha256} />}
          {job.actualSha256 && <StatusFact label="Computed" value={job.actualSha256} />}
        </dl>
      </section>
      {!completed && <JobProgress job={job} />}
      {completed && actions}
    </aside>
  );
}

function JobProgress({ job }: { job: TransferJob }) {
  return (
    <section className="pp-inspector-progress">
      <dl>
        <StatusFact label="Downloaded" value={formatProgress(job.completedBytes, job.totalBytes)} />
        <StatusFact label="Speed" value={formatRate(job.bytesPerSecond)} />
        <StatusFact label="ETA" value={formatETA(job.etaSeconds, job.status)} />
        <StatusFact label="Connections" value={job.connections} />
      </dl>
    </section>
  );
}

function JobState({ job }: { job: TransferJob }) {
  const status =
    job.verificationStatus === 'verifying'
      ? 'verifying'
      : checksumError(job)
        ? 'checksum error'
        : job.status;
  return (
    <span className={`pp-job-state is-${status === 'checksum error' ? 'failed' : status}`}>
      <i className="pp-state-dot" aria-hidden="true" /> {status}
    </span>
  );
}

export function parseBatchSources(value: string) {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function transferProgressLabel(job: TransferJob) {
  if (job.status === 'completed') return '100%';
  if (job.totalBytes <= 0) return 'Size unknown';
  return `${Math.round(job.progressPercent)}%`;
}

export function batchResultMessage(result: TransferBatchResult) {
  if (result.failedCount === 0) return '';
  const counts = new Map<TransferBatchFailureCode | '', number>();
  for (const item of result.results) {
    if (item.queued) continue;
    counts.set(item.failureCode, (counts.get(item.failureCode) ?? 0) + 1);
  }
  const reasons = Array.from(counts.entries())
    .map(([code, count]) => `${batchFailureLabel(code)} (${count})`)
    .join(', ');
  if (result.queuedCount === 0) {
    return `No downloads were queued. ${reasons || 'The local engine rejected the batch.'}`;
  }
  return `Queued ${result.queuedCount} of ${result.requestedCount} independent downloads. ${result.failedCount} not queued: ${reasons || 'engine rejected'}.`;
}

function batchFailureLabel(code: TransferBatchFailureCode | '') {
  if (code === 'invalid_request') return 'invalid job options';
  if (code === 'managed_header')
    return 'remove Range, If-Range and Accept-Encoding headers for the built-in engine';
  if (code === 'engine_stopped') return 'engine stopped';
  if (code === 'queue_full') return 'queue capacity reached';
  if (code === 'insufficient_disk') return 'free-space reserve reached';
  if (code === 'cancelled') return 'request cancelled';
  return 'The downloader rejected the job';
}

export { safeSourceLabel };

function formatProgress(completed: number, total: number) {
  if (!total) return `${formatBytes(completed)} / unknown`;
  return `${formatBytes(completed)} / ${formatBytes(total)}`;
}

function formatRate(value: number) {
  return value ? `${formatBytes(value)}/s` : '0 B/s';
}

function formatETA(seconds: number, status: TransferJobStatus) {
  if (!seconds || status === 'completed') return '—';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  return hours ? `${hours}h ${minutes}m` : minutes ? `${minutes}m ${rest}s` : `${rest}s`;
}

function integrityLabel(job: TransferJob) {
  if (job.verificationStatus === 'verified') {
    return job.verificationMessage || 'Checksum verified.';
  }
  if (job.verificationStatus === 'verifying') return 'Verifying the downloaded bytes.';
  if (job.verificationStatus === 'failed') return 'Checksum verification failed.';
  if (job.verificationStatus === 'mismatch') return 'Mismatch — do not trust this artifact.';
  if (job.verificationStatus === 'pending') return 'Verification pending.';
  if (job.verificationStatus === 'unavailable') return 'Verification unavailable.';
  return 'Not requested for this transfer.';
}

async function copyText(value: string) {
  if (!navigator.clipboard) return false;
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

export default FileDownloader;
