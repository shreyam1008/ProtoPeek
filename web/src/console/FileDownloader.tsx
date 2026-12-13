import { Link } from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowDownToLine,
  Copy,
  LoaderCircle,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageHeader } from '@/console/shell/PageHeader';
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

export function FileDownloader() {
  const [snapshot, setSnapshot] = useState<TransferSnapshot | null>(null);
  const [selectedID, setSelectedID] = useState('');
  const [source, setSource] = useState('');
  const [outputName, setOutputName] = useState('');
  const [sha256, setSha256] = useState('');
  const [destinationDirectory, setDestinationDirectory] = useState('');
  const [jobUserAgent, setJobUserAgent] = useState('');
  const [headers, setHeaders] = useState<HeaderDraft[]>([]);
  const [advancedOpen, setAdvancedOpen] = useState(false);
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
      setSelectedID((current) => {
        if (current && next.jobs.some((job) => job.id === current)) return current;
        return next.jobs[0]?.id ?? '';
      });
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
      Completed: All.filter((job) => job.status === 'completed'),
      Failed: All.filter((job) => job.status === 'failed'),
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
  const selected =
    queueTable.pageItems.find((job) => job.id === selectedID) ?? queueTable.pageItems[0];
  useEffect(() => {
    if (!revealID) return;
    const index = filteredJobs.findIndex((job) => job.id === revealID);
    if (index >= 0) {
      queueTable.setPageIndex(Math.floor(index / pageSize));
      setSelectedID(revealID);
      if (!warning && !error)
        requestAnimationFrame(() =>
          workspace.current?.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'nearest' })
        );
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
      setError(
        'Expected SHA-256 must be 64 hexadecimal characters. Check Advanced per-job options.'
      );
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
          destinationDirectory: destinationDirectory.trim(),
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
  return (
    <div className="pp-downloader">
      <PageHeader className="pp-downloader-heading">
        <div>
          <h1>Downloader</h1>
          {snapshot && health?.status !== 'unavailable' && !readError && (
            <p>
              {native
                ? 'Built-in engine · one connection per transfer'
                : health?.engine === 'aria2'
                  ? `aria2 ${health.engineVersion}${config?.maxConnectionsPerHost ? ` · up to ${config.maxConnectionsPerHost} connections per host` : ''}`
                  : health?.ready
                    ? 'Engine not reported'
                    : aria2Path
                      ? `aria2 configured · ${aria2Path}`
                      : 'Automatic · New queues use aria2 when available, otherwise built-in HTTP(S).'}
            </p>
          )}
        </div>
        <div className="pp-engine-state">
          <span role="status" className={health?.ready && !readError ? 'is-ready' : ''}>
            <i className="pp-engine-dot" aria-hidden="true" />
            {readError
              ? 'Status unavailable'
              : transferHealthLabel(loading ? 'loading' : (health?.status ?? 'unavailable'))}
          </span>
          <button
            type="button"
            disabled={!!busy}
            onClick={() => void refresh()}
            aria-label="Refresh Downloader state"
          >
            <RefreshCw aria-hidden="true" />
          </button>
        </div>
      </PageHeader>

      <div className="pp-download-observation">
        {snapshot && (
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
        )}
        <Link to="/extensions" search={{ extension: 'aria2' }} target="_blank" rel="noopener">
          Set up aria2 ↗
        </Link>
        <Link to="/settings" search={{ section: 'downloads' }}>
          Download settings
        </Link>
        {snapshot && (
          <details className="pp-engine-options">
            <summary>Choose engine</summary>
            <p>
              Automatic keeps saved queues with their engine. Finish or remove unfinished built-in
              jobs before switching to aria2.
            </p>
            {health?.ready ? (
              <p>Save the queue and stop before changing engines. {health.binaryPath}</p>
            ) : (
              <EngineChoice
                key={snapshot.configRevision}
                path={aria2Path ?? ''}
                disabled={locked || !snapshot.configRevision || health?.status === 'locked'}
                save={(aria2Path) =>
                  void run('config', async () => {
                    const saved = await saveTransferHostConfig(snapshot.configRevision, {
                      aria2Path,
                    });
                    setQueuedNotice(
                      'Engine preference saved. Start a download or restore the queue to apply it.'
                    );
                    return { persistenceWarning: saved.warning };
                  })
                }
              />
            )}
          </details>
        )}
      </div>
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
            Retry kept these files in your download folders. They may be hidden by your operating
            system. Reconnect the original volume if a file is unavailable. Remove only files you no
            longer need, then refresh; ProtoPeek does not delete them. Up to 64 files can be
            preserved this way.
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
        <label htmlFor="download-source">HTTP(S) URLs · one download per line</label>
        <textarea
          id="download-source"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          maxLength={maxBatchJobs * (8 * 1024 + 1)}
          rows={2}
          aria-describedby="download-batch-hint"
          placeholder="https://example.com/file.zip"
          readOnly={busy === 'add'}
          value={source}
          onChange={(event) => {
            setSource(event.target.value);
            setQueuedNotice('');
          }}
        />
        <button type="submit" disabled={batchCount === 0 || batchCount > maxBatchJobs || locked}>
          {busy === 'add' ? (
            <LoaderCircle className="is-spinning" aria-hidden="true" />
          ) : (
            <ArrowDownToLine aria-hidden="true" />
          )}
          {busy === 'add'
            ? 'Queueing…'
            : batchCount > 1
              ? `Queue ${batchCount} downloads`
              : 'Start download'}
        </button>
        <span id="download-batch-hint" className="pp-batch-hint">
          <strong>{batchCount}</strong>/{maxBatchJobs} jobs ·{' '}
          {batchCount > maxBatchJobs
            ? 'Split this batch to continue.'
            : 'Downloads continue while ProtoPeek runs.'}
        </span>
        <label htmlFor="download-destination">Destination folder</label>
        <input
          id="download-destination"
          autoComplete="off"
          spellCheck={false}
          maxLength={4 * 1024}
          placeholder={config?.downloadDirectory || 'Absolute folder path'}
          value={destinationDirectory}
          onChange={(event) => setDestinationDirectory(event.target.value)}
        />
        <DirectoryPicker
          initialPath={destinationDirectory || config?.downloadDirectory || ''}
          onChoose={setDestinationDirectory}
        />
        <details
          className="pp-download-options"
          onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}
        >
          <summary>
            Advanced per-job options <span>· Name, SHA-256 &amp; headers</span>
          </summary>
          {advancedOpen ? (
            <div className="pp-download-advanced-grid">
              <section>
                <div className="pp-advanced-heading">
                  <div>
                    <strong>File integrity</strong>
                    <small>Available for a single URL.</small>
                  </div>
                  <ShieldCheck aria-hidden="true" />
                </div>
                {batchCount > 1 ? (
                  <p className="pp-advanced-note" role="status">
                    File name and checksum are disabled for batches because every line is an
                    independent artifact.
                  </p>
                ) : null}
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
              </section>

              <section>
                <div className="pp-advanced-heading">
                  <div>
                    <strong>Job routing</strong>
                    <small>Applied independently to every line in this batch.</small>
                  </div>
                </div>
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
              </section>

              <section className="pp-advanced-headers">
                <div className="pp-advanced-heading">
                  <div>
                    <strong>Request headers</strong>
                    <small>
                      Values are masked and cleared from this form after queueing. Exact retry and
                      resume state stays only in private local transfer storage and is never
                      returned by queue or API results.
                    </small>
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
                {headers.length === 0 ? (
                  <p className="pp-advanced-note">
                    No per-job headers. ProtoPeek will not invent any.
                  </p>
                ) : (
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
        </details>
        {queuedNotice ? <span role="status">{queuedNotice}</span> : null}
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
        <section className="pp-transfer-queue" aria-labelledby="transfer-queue-title">
          <header>
            <div>
              <h2 id="transfer-queue-title">Transfers</h2>
            </div>
            <div className="pp-transfer-queue-tools">
              <label>
                <input
                  type="checkbox"
                  checked={liveProgress}
                  onChange={(event) => setLiveProgress(event.target.checked)}
                />{' '}
                Live progress
              </label>
              {(['pause-all', 'resume-all'] as const).map((action) => {
                const pause = action === 'pause-all';
                const Icon = busy === action ? LoaderCircle : pause ? Pause : Play;
                return (
                  <button
                    key={action}
                    type="button"
                    disabled={
                      locked ||
                      !health?.ready ||
                      !(pause
                        ? queues.Active.some((job) => job.status !== 'completed')
                        : queues.Paused.length)
                    }
                    onClick={() => void run(action, () => mutateTransferQueue(action))}
                  >
                    <Icon aria-hidden="true" />
                    {pause ? 'Pause all' : 'Resume all'}
                  </button>
                );
              })}
            </div>
          </header>
          <nav className="pp-transfer-filters" aria-label="Filter transfers">
            {filters.map((value) => (
              <button
                key={value}
                type="button"
                className={filter === value ? 'is-active' : ''}
                aria-pressed={filter === value}
                onClick={() => {
                  setFilter(value);
                  queueTable.setPageIndex(0);
                }}
              >
                {value} <span>{queues[value].length}</span>
              </button>
            ))}
          </nav>
          <div className="pp-transfer-columns" aria-hidden="true">
            <span>File</span>
            <span>Status</span>
            <span>Progress</span>
            <span>Size</span>
            <span>ETA</span>
          </div>
          <section
            className="pp-transfer-list"
            aria-label="Transfer queue results"
            // biome-ignore lint/a11y/noNoninteractiveTabindex: This bounded result region needs keyboard scrolling even when empty (WCAG 2.1.1).
            tabIndex={0}
          >
            {!filteredJobs.length && (
              <div className="pp-transfer-notice" role="status">
                <strong>
                  {loading
                    ? 'Reading the local queue…'
                    : readError || health?.status === 'unavailable'
                      ? 'Queue unavailable'
                      : filter !== 'All'
                        ? `No ${filter.toLowerCase()} downloads`
                        : health?.status === 'stopped'
                          ? 'Downloader starts only when requested'
                          : 'No transfers to show'}
                </strong>
                {filter === 'All' && !locked && (
                  <p>Paste a file URL above{!health?.ready && ' or restore saved work'}.</p>
                )}
              </div>
            )}
            {queueTable.pageItems.map((job) => (
              <TransferRow
                key={job.id}
                job={job}
                selected={job.id === selected?.id}
                busy={locked}
                native={native}
                onSelect={() => {
                  setSelectedID(job.id);
                  if (window.matchMedia?.('(max-width: 970px)').matches)
                    requestAnimationFrame(() =>
                      workspace.current?.querySelector('aside')?.scrollIntoView?.()
                    );
                }}
                onAction={runJobAction}
              />
            ))}
          </section>
          <footer>
            <span>{filteredJobs.length} results</span>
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
        </section>

        {selected && (
          <TransferInspector
            key={selected.id}
            job={selected}
            busy={locked}
            native={native}
            onAction={runJobAction}
          />
        )}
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
  const [draft, setDraft] = useState(path || 'aria2c');
  return (
    <div>
      <label htmlFor="aria2-executable">aria2c on PATH or full executable path</label>
      <input
        id="aria2-executable"
        disabled={disabled}
        value={draft}
        maxLength={4096}
        spellCheck={false}
        autoComplete="off"
        onChange={(event) => setDraft(event.target.value)}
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
  if (job.status === 'completed') return compact ? null : action('forget', 'Remove history', X);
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
        aria-pressed={selected}
        onClick={onSelect}
      >
        <span className="pp-transfer-name">
          <strong>{job.name}</strong>
          <small>{safeSourceLabel(job.source)}</small>
        </span>
        <JobState job={job} />
        <span className="pp-transfer-progress">
          <i
            className="pp-progress-track"
            style={{ '--pp-progress': `${job.progressPercent}%` } as React.CSSProperties}
          />
          <small>{transferProgressLabel(job)}</small>
        </span>
        <span>{formatProgress(job.completedBytes, job.totalBytes)}</span>
        <span>{formatETA(job.etaSeconds, job.status)}</span>
      </button>
      <div className="pp-transfer-row-actions">
        <JobActions {...props} compact />
      </div>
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
    <aside className="pp-transfer-inspector" aria-labelledby="transfer-detail-title">
      <header>
        <div className="pp-inspector-heading-copy">
          <span className="pp-kicker">Selected transfer</span>
          <h2 id="transfer-detail-title">{job.name}</h2>
          <small>{safeSourceLabel(job.source)}</small>
        </div>
        <JobState job={job} />
      </header>

      {(job.errorMessage ||
        job.verificationStatus === 'mismatch' ||
        job.verificationStatus === 'failed') && (
        <section className="pp-inspector-failure" role="status">
          <AlertTriangle aria-hidden="true" />
          <div>
            <strong>
              {safeDownloadMessage(job.errorCode) ||
                (job.errorMessage ? 'Transfer failed' : 'Check integrity')}
            </strong>
            <p>{safeDownloadMessage(job.errorMessage || integrityLabel(job))}</p>
          </div>
        </section>
      )}
      {!completed && job.status !== 'unknown' && actions}
      {!completed && <JobProgress job={job} />}

      {job.historical ? (
        <section className="pp-inspector-section">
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

      <section className="pp-inspector-section">
        <span className="pp-kicker">Destination</span>
        <dl>
          <StatusFact
            label="File path"
            value={job.outputPath || 'Assigned when the engine accepts the transfer.'}
          />
          <StatusFact
            label="Total size"
            value={job.totalBytes ? formatBytes(job.totalBytes) : 'Unknown'}
          />
        </dl>
        {job.outputPath ? (
          <div className="pp-inspector-action-row">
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
            {completed &&
              (job.verificationStatus === 'verified' ||
                (!job.expectedSha256 && job.verificationStatus === 'not_requested')) && (
                <PickForTransfer />
              )}
          </div>
        ) : null}
        {copyStatus ? (
          <small className="pp-copy-status" role="status">
            {copyStatus}
          </small>
        ) : null}
      </section>

      <section className="pp-inspector-section">
        <span className="pp-kicker">Integrity</span>
        <dl>
          <StatusFact label="SHA-256" value={safeDownloadMessage(integrityLabel(job))} />
          {job.expectedSha256 && <StatusFact label="Expected" value={job.expectedSha256} />}
          {job.actualSha256 && <StatusFact label="Computed" value={job.actualSha256} />}
        </dl>
      </section>
      {completed && <JobProgress job={job} />}
      {completed && actions}
    </aside>
  );
}

function JobProgress({ job }: { job: TransferJob }) {
  return (
    <section className="pp-inspector-progress">
      <div>
        <span className="pp-kicker">Progress</span>
        <strong>{transferProgressLabel(job)}</strong>
      </div>
      <i
        className="pp-progress-track"
        style={{ '--pp-progress': `${job.progressPercent}%` } as React.CSSProperties}
      />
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
  const status = job.verificationStatus === 'verifying' ? 'verifying' : job.status;
  return (
    <span className={`pp-job-state is-${status}`}>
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
  if (status === 'completed') return 'Done';
  if (!seconds) return '—';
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
