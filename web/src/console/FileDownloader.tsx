import {
  AlertTriangle,
  ArrowDownToLine,
  ChevronDown,
  Copy,
  Link2,
  LoaderCircle,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  type FormEvent,
  lazy,
  memo,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePagination } from '@/shared/use-pagination';

import { StatusFact } from './evidence/StatusFact';
import { formatBytes, PickForTransfer } from './FilesToSend';
import {
  addMedia,
  addTransferBatch,
  batchResultMessage,
  fetchTransferSnapshot,
  forgetPreservedPartial,
  mutateTransferJob,
  mutateTransferQueue,
  saveTransferHostConfig,
  startTransferEngine,
  stopTransferEngine,
  type TransferJob,
  type TransferSnapshot,
  transferHealthLabel,
} from './transfer-api';
import './downloader.css';
import { recordOperationReceipt } from './app/operation-receipts';
import { pendingChange } from './companion-change';
import { OpenFolder } from './DirectoryPicker';
import { publishDownloadMode } from './download-mode';
import {
  directKind,
  mediaEngine,
  safeDownloadMessage,
  safeSourceLabel,
  sharedLink,
  suggestedSave,
  validFileSource,
} from './download-source';
import type { FileOptions } from './downloader-advanced';
import { SaveFolder, timeLeft } from './FilesNavigation';
import { useTransferProgress } from './use-transfer-progress';

const MediaDownloader = lazy(() => import('./MediaDownloader'));
const DownloadOptions = lazy(() => import('./downloader-advanced'));
const filters = ['All', 'Active', 'Paused', 'Completed', 'Failed'] as const;
type QueueFilter = (typeof filters)[number];
type JobAction = Parameters<typeof mutateTransferJob>[0];
const maxBatchJobs = 32;

const defaults: FileOptions = { outputName: '', sha256: '', jobUserAgent: '', headers: [] };

function checksumError(job: TransferJob) {
  return job.verificationStatus === 'mismatch' || job.verificationStatus === 'failed';
}

function completed(job: TransferJob) {
  return (
    job.status === 'completed' && job.verificationStatus !== 'verifying' && !checksumError(job)
  );
}

function inProgress(job: TransferJob) {
  return (
    job.status === 'downloading' ||
    job.status === 'processing' ||
    job.status === 'cancelling' ||
    job.status === 'queued' ||
    job.verificationStatus === 'verifying'
  );
}

function toolMode(tool?: string) {
  return tool === 'native-go'
    ? 'media'
    : tool === 'gallery-dl'
      ? 'gallery'
      : tool === 'archivebox'
        ? 'archive'
        : tool
          ? 'video'
          : 'auto';
}

export function FileDownloader({
  initialTool,
  selection = initialTool,
}: {
  initialTool?: string;
  selection?: string;
} = {}) {
  const [snapshot, setSnapshot] = useState<TransferSnapshot | null>(null);
  const [selectedID, setSelectedID] = useState('');
  const [source, setSource] = useState('');
  const [options, setOptions] = useState(defaults);
  const [destinationDirectory, setDestinationDirectory] = useState<string>();
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [engineOpen, setEngineOpen] = useState(false);
  const [filter, setFilter] = useState<QueueFilter>('All');
  const [search, setSearch] = useState('');
  const [revealID, setRevealID] = useState('');
  const workspace = useRef<HTMLElement>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [readError, setReadError] = useState('');
  const [warning, setWarning] = useState('');
  const [queuedNotice, setQueuedNotice] = useState('');
  const [liveProgress, setLiveProgress] = useState(true);
  const [mode, setMode] = useState(() => toolMode(initialTool));
  const [setup, setSetup] = useState(initialTool);
  const [ready, setReady] = useState('');
  // An inspection owns its selection. Never apply the page's headers, checksum
  // or filename to an asset, even if only one result is selected.
  const [check, setCheck] = useState<string[]>();
  const { outputName, sha256, jobUserAgent, headers } = check ? defaults : options;
  const [revision, setRevision] = useState(0);
  const [samples, setSamples] = useState<number[]>([]);
  const peak = Math.max(1, ...samples);
  const mountedRef = useRef(true);
  const snapshotRevision = useRef(0);
  const last = useRef<TransferSnapshot | null>(null);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const revision = ++snapshotRevision.current;
    try {
      const next = await fetchTransferSnapshot(signal, last.current);
      if (!mountedRef.current || signal?.aborted || revision !== snapshotRevision.current) return;
      last.current = next;
      setSnapshot(next);
      setSamples((current) =>
        next.metrics.activeCount ? [...current.slice(-29), next.metrics.bytesPerSecond] : []
      );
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
    const term = search.trim().toLowerCase();
    const jobs = snapshot?.jobs ?? [];
    const All = term ? jobs.filter((j) => j.name.toLowerCase().includes(term)) : jobs;
    return {
      All,
      Active: All.filter(inProgress),
      Paused: All.filter((job) => job.status === 'paused'),
      Completed: All.filter(completed),
      Failed: All.filter((job) => job.status === 'failed' || checksumError(job)),
    };
  }, [snapshot?.jobs, search]);
  const active = search ? (snapshot?.jobs.filter(inProgress) ?? []) : queues.Active;
  const metrics = snapshot?.metrics;
  useTransferProgress(liveProgress && active.length > 0 && !busy, refresh, 1000);
  useEffect(() => {
    if (!queuedNotice) return;
    const timer = setTimeout(() => setQueuedNotice(''), 4000);
    return () => clearTimeout(timer);
  }, [queuedNotice]);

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
          const queue = workspace.current;
          if (!queue) return;
          const row = queue.querySelectorAll('article')[index % pageSize];
          // Dismiss the soft keyboard and allow the next tap to reopen setup.
          if (
            document.activeElement?.id === 'download-source' &&
            queue.parentElement &&
            queue.parentElement.clientWidth <= 800
          ) {
            row?.querySelector('button')?.focus({ preventScroll: true });
          }
          row?.scrollIntoView?.({ block: 'nearest' });
        });
    }
    setRevealID('');
  }, [revealID, filteredJobs, queueTable, warning, error]);

  const lines = useMemo(() => parseBatchSources(source), [source]);
  const batchSources = check ?? lines;
  const batchCount = batchSources.length;
  const link = lines.length === 1 ? lines[0] : '';
  const suggested = suggestedSave(link);
  const saveAs =
    check || lines.length > 1
      ? 'file'
      : mode === 'auto'
        ? suggested
        : mode === 'stream'
          ? 'video'
          : mode;
  const engine = mediaEngine(saveAs);
  const path = validFileSource(link) ? new URL(link).pathname : '';
  const page =
    suggested === 'file' &&
    (/\.(x?html?)$/i.test(path) || (path.endsWith('/') && !link.includes('?')));
  const discover =
    page && !check && mode === 'auto' && !outputName && !sha256 && !jobUserAgent && !headers.length;
  const directory = destinationDirectory?.trim() || snapshot?.config.downloadDirectory || '';
  const mediaBlocked = !!engine && (!directory || (engine !== 'native-go' && ready !== engine));
  const canSubmit =
    batchCount > 0 &&
    batchCount <= maxBatchJobs &&
    !(discover ? busy : engine ? busy || mediaBlocked : locked);
  const choose = useCallback((next: string, tool?: string) => {
    setMode(next);
    setCheck(undefined);
    setSetup(tool);
    setError('');
    setQueuedNotice('');
    setAdvancedOpen(false);
    setEngineOpen(false);
  }, []);
  function edit(value: string) {
    if (mode === 'stream') setMode('auto');
    setSource(value);
    setCheck(undefined);
    setError('');
    setQueuedNotice('');
  }
  useEffect(() => {
    if (initialTool && selection) choose(toolMode(initialTool), initialTool);
  }, [initialTool, selection, choose]);
  useEffect(() => {
    publishDownloadMode(engine ? 'media' : 'files');
    return () => publishDownloadMode('files');
  }, [engine]);
  function refreshAll() {
    void refresh();
    setRevision((n) => n + 1);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    if (discover) {
      setCheck([]);
      return;
    }
    if (batchCount === 1 && !validFileSource(batchSources[0])) {
      setError('Enter an HTTP(S) URL without a username or password.');
      return;
    }
    if (engine) {
      const fields = new FormData(event.currentTarget);
      await run('media', async () => {
        try {
          const { id } = await addMedia(link, engine, saveAs, directory, fields);
          setSource('');
          setExpanded(false);
          setOptions(defaults);
          choose('auto');
          setQueuedNotice('Queued 1 download.');
          recordOperationReceipt({ operation: 'download', outcome: 'success', count: 1 });
          return { id };
        } catch (cause) {
          recordOperationReceipt({ operation: 'download', outcome: 'failed' });
          throw cause;
        }
      });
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
    await run('add', async () => {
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
          setExpanded(false);
          setAdvancedOpen(false);
          setCheck(undefined);
          setMode(failedSources.length ? 'file' : 'auto');
          setOptions({ ...defaults, jobUserAgent });
        }
        const summary = batchResultMessage(result);
        if (!result.queuedCount) throw new Error(summary);
        return {
          id: result.results.find((item) => item.queued)?.id,
          persistenceWarning: [summary, result.persistenceWarning].filter(Boolean).join(' '),
        };
      } finally {
        recordOperationReceipt({
          operation: 'download',
          outcome: !receiptQueued ? 'failed' : receiptQueued === batchCount ? 'success' : 'partial',
          count: receiptQueued,
        });
      }
    });
  }

  const run = useCallback(
    async (
      action: string,
      change: () => Promise<{ id?: string; persistenceWarning?: string }> | Promise<void>
    ) => {
      if (busy || (locked && action !== 'media')) return;
      setBusy(action);
      setError('');
      setWarning('');
      setQueuedNotice('');
      try {
        const result = await change();
        await refresh();
        if (result?.id) {
          setSearch('');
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
    },
    [busy, locked, refresh]
  );

  const runJobAction = useCallback(
    (action: JobAction, job: TransferJob) => {
      void run(job.media ? 'media' : `${action}:${job.id}`, () =>
        mutateTransferJob(action, job.id, undefined, !!job.media)
      );
    },
    [run]
  );
  const reviewTool = useCallback(
    (tool: string) => {
      choose(toolMode(tool), tool);
      document.getElementById('download-source')?.focus();
    },
    [choose]
  );

  const config = snapshot?.config;
  const aria2Path = config?.aria2Path.trim();
  const engineLabel = readError
    ? 'Status unavailable'
    : native || config?.builtInOnly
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
  const hasJobs = !!snapshot?.jobs.length || !!search;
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
    <div className="pp-downloader pp-files-grid">
      <h1 className="pp-files-heading">Downloads</h1>
      <div className="pp-files-side">
        <form
          className="pp-download-composer"
          onSubmit={submit}
          data-quick={
            hasJobs &&
            !source &&
            !engine &&
            !advancedOpen &&
            !engineOpen &&
            mode === 'auto' &&
            !expanded
          }
        >
          <div className="pp-files-title">
            <h2>New download</h2>
            <button
              type="button"
              className="pp-engine-state"
              title="Direct file engine and live progress"
              aria-label={`Choose engine: ${engineLabel}`}
              aria-expanded={engineOpen}
              onClick={() => setEngineOpen(!engineOpen)}
            >
              <i className={health?.ready && !readError ? 'is-ready' : ''} />
              <span>{engine ? 'File engine' : engineLabel}</span>
              <ChevronDown size={14} />
            </button>
          </div>
          {engineOpen && snapshot && (
            <Suspense fallback={<span role="status">Loading options…</span>}>
              <DownloadOptions
                key={snapshot.configRevision}
                snapshot={snapshot}
                disabled={locked || !snapshot.configRevision || health?.status === 'locked'}
                unavailable={!!readError}
                live={liveProgress}
                setLive={setLiveProgress}
                queueControl={queueControl}
                save={(patch) =>
                  void run('config', async () => {
                    const saved = await saveTransferHostConfig(snapshot.configRevision, patch);
                    setQueuedNotice('Engine preference saved for the next start.');
                    return { persistenceWarning: saved.warning };
                  })
                }
              />
            </Suspense>
          )}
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
              placeholder="Paste a link"
              onFocus={() => setExpanded(true)}
              onKeyDown={(event) => {
                if (
                  event.key === 'Enter' &&
                  !event.nativeEvent.isComposing &&
                  (event.ctrlKey || event.metaKey || (batchCount === 1 && !event.shiftKey))
                ) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
              readOnly={busy === 'add' || busy === 'media'}
              value={source}
              onChange={(event) => edit(event.target.value)}
              onPaste={(event) => {
                if (
                  event.currentTarget.readOnly ||
                  (source &&
                    event.currentTarget.selectionEnd - event.currentTarget.selectionStart !==
                      source.length)
                )
                  return;
                const url = sharedLink(event.clipboardData);
                if (url) {
                  event.preventDefault();
                  edit(url);
                }
              }}
              onDrop={(event) => {
                const url = sharedLink(event.dataTransfer);
                if (!url || event.currentTarget.readOnly) return;
                event.preventDefault();
                edit(url);
                event.currentTarget.focus();
              }}
            />
            {source && (
              <button
                type="button"
                disabled={!!busy}
                aria-label="Clear links"
                onClick={() => {
                  edit('');
                  document.getElementById('download-source')?.focus();
                }}
              >
                <X size={15} />
              </button>
            )}
          </div>
          {batchCount > maxBatchJobs && (
            <span role="alert">Split this batch into groups of {maxBatchJobs} links or fewer.</span>
          )}
          <div className="pp-download-tools">
            <label htmlFor="download-mode">Save as</label>
            <select
              id="download-mode"
              aria-label="Save as"
              value={lines.length > 1 ? 'file' : mode === 'stream' ? 'video' : mode}
              disabled={lines.length > 1 || !!busy}
              onChange={(event) => choose(event.target.value)}
            >
              <option value="auto">
                {link
                  ? `Auto · ${{ file: page ? 'Webpage' : directKind(path), video: 'Video', audio: 'Audio', gallery: 'Gallery' }[suggested]}`
                  : 'Auto detect'}
              </option>
              <option value="file">{lines.length > 1 ? 'Direct files' : 'Original file'}</option>
              <optgroup label="Video & audio · yt-dlp">
                <option value="video">Best video</option>
                <option value="720">Video ≤ 720p</option>
                <option value="audio">Audio only</option>
              </optgroup>
              <optgroup label="Webpage · built in">
                <option value="media">Page media</option>
                <option value="images">Page images</option>
                <option value="video-links">Video links</option>
                <option value="audio-links">Audio links</option>
                <option value="file-links">File links</option>
                <option value="page">Original HTML</option>
              </optgroup>
              <optgroup label="More tools">
                <option value="gallery">Image gallery</option>
                <option value="archive">Page archive</option>
              </optgroup>
            </select>
            {link && !discover && (
              <button
                type="button"
                disabled={!!busy || !validFileSource(link)}
                title="Inspect the response and look for page media"
                aria-expanded={!!check}
                onClick={() => setCheck(check ? undefined : [])}
              >
                {check ? 'Close check' : 'Check link'}
              </button>
            )}
          </div>
          {(engine || check || pendingChange) && (
            <Suspense fallback={<span role="status">Checking tools…</span>}>
              <MediaDownloader
                engine={engine}
                saveAs={saveAs}
                inspect={check ? link : ''}
                picked={check}
                setPicked={setCheck}
                busy={!!busy}
                setup={setup}
                selection={selection}
                revision={revision}
                available={setReady}
                choose={choose}
                refresh={refresh}
                onStream={(url) => {
                  setSource(url);
                  setOptions(defaults);
                  choose('stream');
                }}
              />
            </Suspense>
          )}
          <SaveFolder
            value={destinationDirectory ?? config?.downloadDirectory ?? ''}
            fallback={config?.downloadDirectory ?? ''}
            onChange={setDestinationDirectory}
            onError={setError}
          />
          {advancedOpen && !engine && !check && (
            <Suspense fallback={<span role="status">Loading options…</span>}>
              <DownloadOptions
                options={options}
                set={setOptions}
                multiple={batchCount > 1}
                userAgent={config?.userAgent}
              />
            </Suspense>
          )}
          {(!check || batchCount > 0) && (
            <div className="pp-download-submit">
              {!engine && !check && (
                <button
                  type="button"
                  aria-expanded={advancedOpen}
                  title="Name, SHA-256, User-Agent and headers"
                  onClick={() => setAdvancedOpen(!advancedOpen)}
                >
                  <SlidersHorizontal size={15} /> Options{optionsActive ? ' •' : ''}
                </button>
              )}
              <button
                type="submit"
                className="pp-files-primary"
                aria-label={
                  check || discover
                    ? undefined
                    : batchCount > 1
                      ? `Queue ${batchCount} downloads`
                      : 'Start download'
                }
                title={
                  discover
                    ? 'Check link (Enter)'
                    : batchCount > 1
                      ? 'Queue downloads (Ctrl/⌘ + Enter)'
                      : 'Download (Enter) · New line (Shift + Enter)'
                }
                disabled={!canSubmit}
              >
                {busy === 'add' || busy === 'media' ? (
                  <LoaderCircle className="is-spinning" aria-hidden="true" />
                ) : discover ? (
                  <Search aria-hidden="true" />
                ) : (
                  <ArrowDownToLine aria-hidden="true" />
                )}
                {busy === 'add' || busy === 'media'
                  ? 'Queueing…'
                  : discover
                    ? 'Check link'
                    : check
                      ? `Download ${batchCount} selected`
                      : batchCount > 1
                        ? `Queue ${batchCount}`
                        : 'Download'}
              </button>
            </div>
          )}
          {queuedNotice && (
            <span className="pp-queued" role="status">
              {queuedNotice}
            </span>
          )}
        </form>
        {health &&
          !readError &&
          health.message !== 'Downloader is ready.' &&
          health.status !== 'stopped' && (
            <p className="pp-downloader-warning" role="status">
              {safeDownloadMessage(health.message)}
            </p>
          )}

        {snapshot?.preservedPartials.length ? (
          <Suspense>
            <DownloadOptions
              partials={snapshot.preservedPartials}
              disabled={locked}
              copy={copyText}
              forget={(path) =>
                void run('forget-preserved', async () => {
                  await forgetPreservedPartial(path);
                  setQueuedNotice('Record forgotten. The file remains on disk.');
                })
              }
            />
          </Suspense>
        ) : null}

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
      </div>
      <section className="pp-transfer-queue" aria-label="Transfers" ref={workspace}>
        <div className="pp-files-title">
          <h2>Queue</h2>
          {hasJobs && (
            <label className="pp-queue-search">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                placeholder="Find file"
                aria-label="Find a download"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  queueTable.setPageIndex(0);
                }}
              />
            </label>
          )}
          <button
            type="button"
            disabled={!!busy}
            onClick={refreshAll}
            title="Refresh Downloader state"
            aria-label="Refresh Downloader state"
          >
            <RefreshCw size={16} />
          </button>
        </div>
        {(hasJobs || filter !== 'All') && (
          <header>
            <div className="pp-transfer-queue-tools">
              {active.length > 0 && liveProgress && metrics && !readError && (
                <>
                  <strong className="pp-speed" title="Combined download speed · last 30 readings">
                    {samples.length > 1 && (
                      <svg viewBox="0 0 92 24" aria-hidden="true">
                        <polyline
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinejoin="round"
                          strokeLinecap="round"
                          points={samples
                            .map(
                              (v, i) =>
                                `${2 + (88 * i) / (samples.length - 1)},${22 - (20 * v) / peak}`
                            )
                            .join(' ')}
                        />
                      </svg>
                    )}
                    ↓ {formatRate(metrics.bytesPerSecond)}
                  </strong>
                  <span>
                    {active.length} active ·{' '}
                    {metrics.inFlightTotal
                      ? formatProgress(metrics.inFlightBytes, metrics.inFlightTotal)
                      : `${formatBytes(metrics.inFlightBytes)} received`}
                    {metrics.etaSeconds > 0 && ` · ${timeLeft(metrics.etaSeconds)} left`}
                  </span>
                </>
              )}
              {!liveProgress && <span>Live updates off</span>}
              {!health?.ready && queueControl}
              {(['pause-all', 'resume-all'] as const).map((action) => {
                const pause = action === 'pause-all';
                if (
                  !(pause
                    ? active.some((job) => !job.media && job.status !== 'completed')
                    : snapshot?.jobs.some((job) => job.status === 'paused'))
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
                    {active.some((job) => job.media) ? ' files' : ''}
                  </button>
                );
              })}
            </div>
            <nav className="pp-transfer-filters" aria-label="Filter transfers">
              {filters.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-label={`${value} ${queues[value].length}`}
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
          </header>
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
                    : search.trim()
                      ? 'No matching downloads'
                      : filter !== 'All'
                        ? `No ${filter.toLowerCase()} downloads`
                        : snapshot?.hasSavedQueue
                          ? 'Saved downloads'
                          : 'No downloads yet'}
              </strong>
              {!hasJobs &&
                filter === 'All' &&
                snapshot &&
                !readError &&
                health?.status !== 'unavailable' && (
                  <>
                    {!snapshot.hasSavedQueue && (
                      <p>Paste a link and press Enter. Use Check link to find files on a page.</p>
                    )}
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
              busy={job.media ? !!busy || !!readError : locked}
              native={native && !job.media}
              onError={setError}
              review={reviewTool}
              onSelect={setSelectedID}
              onAction={runJobAction}
            />
          ))}
        </section>
        {hasJobs && (
          <footer>
            <span role="status">
              {`${filteredJobs.length} ${filteredJobs.length === 1 ? 'result' : 'results'}`}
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
          </footer>
        )}
      </section>
    </div>
  );
}

type JobProps = {
  job: TransferJob;
  busy: boolean;
  native: boolean;
  onAction: (action: JobAction, job: TransferJob) => void;
  onError: (message: string) => void;
  review: (tool: string) => void;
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
        onClick={() => onAction(id, job)}
      >
        <Icon aria-hidden="true" />
        {!compact && label}
      </button>
    );
  }
  if (job.status === 'completed') {
    if (!compact) return action('forget', 'Remove history', X);
    return job.outputPath &&
      (!job.media || job.media.files > 0) &&
      (job.verificationStatus === 'verified' ||
        (!job.expectedSha256 && job.verificationStatus === 'not_requested')) ? (
      <PickForTransfer multiple={!!job.media} />
    ) : null;
  }
  if (job.status === 'unknown' || job.status === 'cancelling') return null;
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
        : job.media
          ? null
          : job.status === 'paused'
            ? action('resume', 'Resume', Play)
            : action('pause', 'Pause', Pause)}
      {failed
        ? !compact && action(job.media ? 'forget' : 'cancel', 'Remove job', X)
        : action('cancel', 'Cancel', X)}
    </>
  );
}

// Unchanged history keeps its object identity across live observations.
const TransferRow = memo(function TransferRow({
  selected,
  onSelect,
  ...props
}: JobProps & { selected: boolean; onSelect: (id: string) => void }) {
  const { job } = props;
  const moving = job.status === 'downloading';
  const done = completed(job);
  const kind = job.name.match(/\.([a-z0-9]{1,4})$/i)?.[1] ?? job.media?.format;
  return (
    <article className={selected ? 'is-selected' : ''} aria-current={selected || undefined}>
      <button
        type="button"
        className="pp-transfer-select"
        aria-expanded={selected}
        onClick={() => onSelect(selected ? '' : job.id)}
      >
        <span className="pp-file-kind" aria-hidden="true">
          {kind && kind.length <= 5 ? kind : <ArrowDownToLine />}
        </span>
        <span className="pp-transfer-info">
          <span className="pp-transfer-name">
            <strong title={job.name}>{job.name}</strong>
            {job.verificationStatus === 'verified' && (
              <ShieldCheck aria-label="Checksum verified" size={15} />
            )}
            <ChevronDown size={14} aria-hidden="true" />
          </span>
          {!done && (
            <span className="pp-transfer-progress">
              <progress
                aria-label={`Download progress for ${job.name}`}
                max={100}
                value={
                  job.status === 'completed'
                    ? 100
                    : job.totalBytes && job.status !== 'processing'
                      ? job.progressPercent
                      : undefined
                }
              />
              <b>{transferProgressLabel(job)}</b>
            </span>
          )}
          <span className="pp-transfer-stats">
            <JobState job={job} />
            <span>
              {!done && (job.completedBytes || moving)
                ? formatProgress(job.completedBytes, job.totalBytes)
                : job.media?.files && (job.media.files > 1 || !job.completedBytes)
                  ? `${job.media.files} saved`
                  : formatBytes(job.totalBytes || job.completedBytes)}
            </span>
            {moving && (
              <>
                <b className="pp-rate">{formatRate(job.bytesPerSecond)}</b>
                {job.etaSeconds > 0 && (
                  <span>
                    ETA <b>{timeLeft(job.etaSeconds)}</b>
                  </span>
                )}
              </>
            )}
            {done && job.completedAt && (
              <time dateTime={job.completedAt}>{new Date(job.completedAt).toLocaleString()}</time>
            )}
          </span>
        </span>
      </button>
      <div className="pp-transfer-row-actions">
        {job.status === 'completed' && job.directory && (
          <OpenFolder path={job.directory} name={job.name} onError={props.onError} />
        )}
        <JobActions {...props} compact />
      </div>
      {selected && <TransferInspector {...props} />}
    </article>
  );
});

function TransferInspector(props: JobProps) {
  const { job, native } = props;
  const [copyStatus, setCopyStatus] = useState('');
  const failed = job.status === 'failed' || job.status === 'cancelled';
  const completed = job.status === 'completed';
  const path = job.media ? job.directory : job.outputPath;
  return (
    <aside className="pp-transfer-inspector" aria-label={job.name}>
      {(job.errorMessage || checksumError(job)) && (
        <section className="pp-inspector-failure" role="status">
          <AlertTriangle aria-hidden="true" />
          <div>
            <strong>
              {job.status === 'cancelled'
                ? 'Cancelled'
                : job.errorMessage
                  ? 'Transfer failed'
                  : 'Check integrity'}
              {job.errorCode && ` · ${safeDownloadMessage(job.errorCode)}`}
            </strong>
            <p>{safeDownloadMessage(job.errorMessage || integrityLabel(job))}</p>
          </div>
        </section>
      )}
      <dl>
        {job.source && <StatusFact label="Source" value={safeSourceLabel(job.source)} />}
        {path && <StatusFact label={job.media ? 'Folder' : 'File path'} value={path} />}
        {job.media ? (
          <StatusFact
            label="Saved"
            value={`${job.media.files} · ${formatBytes(job.completedBytes)} · ${job.media.engine}`}
          />
        ) : (
          !completed && <StatusFact label="Connections" value={job.connections} />
        )}
      </dl>
      {job.media?.notice && <small>{safeDownloadMessage(job.media.notice)}</small>}
      {!job.media && job.verificationStatus !== 'not_requested' && (
        <dl>
          <StatusFact label="SHA-256" value={safeDownloadMessage(integrityLabel(job))} />
          {job.expectedSha256 && <StatusFact label="Expected" value={job.expectedSha256} />}
          {job.actualSha256 && <StatusFact label="Computed" value={job.actualSha256} />}
        </dl>
      )}
      {job.historical && (
        <small>
          <strong>Saved completion</strong> · The file has not been rechecked.
        </small>
      )}
      <div className="pp-inspector-action-row">
        {path && (
          <button
            type="button"
            onClick={() => {
              void copyText(path).then((copied) =>
                setCopyStatus(
                  copied ? 'Path copied.' : 'Clipboard unavailable; select the path above.'
                )
              );
            }}
          >
            <Copy aria-hidden="true" /> Copy path
          </button>
        )}
        {(failed || completed) && <JobActions {...props} />}
        {failed && job.media && !job.retryAvailable && (
          <button type="button" onClick={() => props.review(job.media?.engine || '')}>
            Review {job.media.engine} setup
          </button>
        )}
        {completed && <small>Your downloaded file stays on disk.</small>}
        {copyStatus && <small role="status">{copyStatus}</small>}
      </div>
      {failed && !job.retryAvailable && (
        <small role="status">
          {safeDownloadMessage(job.retryUnavailableReason) ||
            'Queue a new job and re-enter any required headers.'}
        </small>
      )}
      {failed && job.retryAvailable && native && (
        <small>Retry resumes when safe or keeps the partial and restarts.</small>
      )}
    </aside>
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
  if (job.status === 'processing') return 'Processing…';
  if (job.totalBytes <= 0) return 'Size unknown';
  return `${Math.min(99, Math.round(job.progressPercent))}%`;
}

export { batchResultMessage, safeSourceLabel };

function formatProgress(completed: number, total: number) {
  return `${formatBytes(completed)} / ${total ? formatBytes(total) : 'unknown'}`;
}

function formatRate(value: number) {
  return `${formatBytes(value)}/s`;
}

const integrityLabels: Record<TransferJob['verificationStatus'], string> = {
  verified: 'Checksum verified.',
  verifying: 'Verifying…',
  failed: 'Checksum verification failed.',
  mismatch: 'Mismatch — do not trust this file.',
  pending: 'Verification pending.',
  unavailable: 'Verification unavailable.',
  not_requested: 'Not requested.',
};

function integrityLabel(job: TransferJob) {
  return job.verificationStatus === 'verified' && job.verificationMessage
    ? job.verificationMessage
    : integrityLabels[job.verificationStatus];
}

async function copyText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    return false;
  }
}

export default FileDownloader;
