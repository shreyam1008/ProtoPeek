import { ArrowDownToLine, RefreshCw, Search } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchJSON } from './api';
import { pendingChange, startChange, toolName } from './companion-change';
import { DirectoryPicker } from './DirectoryPicker';
import { safeDownloadMessage, safeSourceLabel } from './download-source';
import { PickForTransfer, formatBytes as size } from './FilesToSend';
import { OperationStatus } from './shell/OperationStatus';
import { useTransferProgress } from './use-transfer-progress';
import './media-downloader.css';

type Tool = {
  name: string;
  path: string;
  version: string;
  installBytes: number;
  helpers?: string[];
  canInstall: boolean;
  canRemove?: boolean;
  incomplete?: boolean;
  invalid?: boolean;
  help: string;
};
type Job = {
  id: string;
  request: { url: string; engine: string };
  status: string;
  message: string;
  warning?: string;
  directory: string;
  bytes: number;
  total: number;
  speed: number;
  eta: number;
  files: number;
};
type Snapshot = { tools: Tool[]; jobs: Job[]; directory: string };
const queuedNotice = 'Queued. Downloads continue while ProtoPeek is running.';
const active = (job: Job) =>
  ['queued', 'downloading', 'processing', 'cancelling'].includes(job.status);
const choices = [
  {
    id: 'native-go',
    title: 'Direct & page media',
    description: 'Built-in · files, page images and HTML snapshots',
  },
  {
    id: 'yt-dlp',
    title: 'Video & audio',
    description: 'yt-dlp · YouTube, playlists and social video',
  },
  {
    id: 'gallery-dl',
    title: 'Images & galleries',
    description: 'gallery-dl · albums, collections and image sites',
  },
  {
    id: 'archivebox',
    title: 'Webpage archive',
    description: 'HTML, screenshots and PDFs with ArchiveBox',
  },
];

type MediaTool = 'yt-dlp' | 'gallery-dl' | 'deno' | 'ffmpeg';
export default function MediaDownloader({
  initialTool,
  selection = initialTool,
}: {
  initialTool?: MediaTool;
  selection?: string;
}) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [engine, setEngine] = useState(
    initialTool === 'gallery-dl' ? 'gallery-dl' : initialTool ? 'yt-dlp' : 'native-go'
  );
  const [setupName, setSetupName] = useState<string>(initialTool ?? 'native-go');
  const [url, setURL] = useState('');
  const [format, setFormat] = useState('auto');
  const [directory, setDirectory] = useState('');
  const [start, setStart] = useState(1);
  const [end, setEnd] = useState(1);
  const [task, setTask] = useState('');
  const [change, setChange] = useState(() => pendingChange);
  const setupTask = change
    ? `${change.action === 'install' ? 'Installing' : 'Removing'} ${toolName(change.id)}`
    : '';
  const busy = task || (change?.media ? setupTask : '');
  const [error, setError] = useState('');
  const [snapshotError, setSnapshotError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmRemove, setConfirmRemove] = useState('');
  const [preview, setPreview] = useState<{
    title: string;
    items: { url: string; kind: string }[];
    truncated: boolean;
  } | null>(null);
  const operation = useRef<AbortController | null>(null);
  const inspection = useRef<AbortController | null>(null);
  const snapshotRevision = useRef(0);
  const setupSection = useRef<HTMLElement>(null);
  const range = useRef<HTMLDetailsElement>(null);
  const appliedTool = useRef<string>(undefined);
  const selectTool = useCallback((name: string) => {
    setSetupName(name);
    setConfirmRemove('');
  }, []);
  useEffect(() => {
    if (initialTool && appliedTool.current !== selection) {
      appliedTool.current = selection;
      inspection.current?.abort();
      setPreview(null);
      setEngine(initialTool === 'gallery-dl' ? 'gallery-dl' : 'yt-dlp');
      selectTool(initialTool);
      setupSection.current?.focus({ preventScroll: true });
      setupSection.current?.scrollIntoView?.({ block: 'start' });
      setFormat('video');
    }
  }, [initialTool, selection, selectTool]);
  const refresh = useCallback(async (signal?: AbortSignal, updated?: Snapshot) => {
    const revision = ++snapshotRevision.current;
    try {
      const next = updated ?? (await fetchJSON<Snapshot>('api/media/snapshot', { signal }));
      if (!signal?.aborted && revision === snapshotRevision.current) {
        setSnapshot(next);
        setSnapshotError('');
        setDirectory((current) => current || next.directory);
      }
    } catch (cause) {
      if (!signal?.aborted && revision === snapshotRevision.current) {
        setSnapshotError(cause instanceof Error ? cause.message : 'Cannot load the queue.');
      }
    }
  }, []);
  const moving = snapshot?.jobs.some(active) ?? false;
  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);
  useTransferProgress(moving && !task, refresh);
  useEffect(() => () => operation.current?.abort(), []);
  useEffect(() => {
    if (!change) return;
    const controller = new AbortController();
    const finish = async (response?: unknown) => {
      if (controller.signal.aborted) return;
      const cancelled = change.abort.signal.aborted;
      if (cancelled) setNotice('Download cancelled. Check installed tools for completed helpers.');
      else if (response instanceof Error) setError(`${toolName(change.id)}: ${response.message}`);
      else if (change.media && change.action === 'remove')
        setNotice('Managed tool removed. Your downloaded media remains.');
      if (change.media) {
        const next = response as Snapshot;
        await refresh(
          controller.signal,
          !cancelled && Array.isArray(next?.jobs) && Array.isArray(next.tools) ? next : undefined
        );
      }
      if (!controller.signal.aborted) setChange(undefined);
    };
    void change.result.then(finish, finish);
    return () => controller.abort();
  }, [change, refresh]);
  function changeTool(action: 'install' | 'remove') {
    setError('');
    setNotice('');
    setConfirmRemove('');
    setChange(startChange(setupName, action, 'files'));
  }
  function clearInspection() {
    const pending = inspection.current;
    if (pending) {
      pending.abort();
      inspection.current = null;
      if (operation.current === pending) {
        operation.current = null;
        setTask('');
      }
    }
    setPreview(null);
    setError('');
    setNotice('');
  }
  function choose(id: string) {
    clearInspection();
    setEngine(id);
    selectTool(id);
    setFormat(id === 'native-go' ? 'auto' : 'video');
  }
  async function mutate(path: string, body: unknown, label: string) {
    const controller = new AbortController();
    operation.current = controller;
    setTask(label);
    setError('');
    setNotice('');
    try {
      await fetchJSON(`api/media/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        await refresh(controller.signal);
        if (path === 'add') {
          setPreview(null);
          if (range.current) range.current.open = false;
          setNotice(queuedNotice);
        }
      }
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'Operation failed.');
    } finally {
      if (operation.current === controller) {
        operation.current = null;
        setTask('');
      }
    }
  }
  const tool = snapshot?.tools.find((item) => item.name === engine);
  const setupTool = snapshot?.tools.find((item) => item.name === setupName);
  const ffmpeg = snapshot?.tools.find((item) => item.name === 'ffmpeg');
  return (
    <div className="pp-media-downloader">
      <h1 className="pp-files-heading">Media downloader</h1>
      <div className="pp-media-types">
        {choices.map((choice) => (
          <button
            key={choice.id}
            type="button"
            title={choice.description}
            aria-pressed={engine === choice.id}
            onClick={() => choose(choice.id)}
          >
            {choice.title}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="pp-media-error">
          {safeDownloadMessage(error)}
        </p>
      )}
      {snapshotError && (
        <p role="alert" className="pp-media-error">
          {safeDownloadMessage(snapshotError)}
        </p>
      )}
      {notice && notice !== queuedNotice && <p role="status">{notice}</p>}
      <section
        ref={setupSection}
        tabIndex={-1}
        className="pp-media-setup"
        aria-label="Engine setup"
      >
        <div>
          <strong>
            {engine === 'yt-dlp' ? (
              <select
                aria-label="Video tool"
                value={setupName}
                onChange={(event) => selectTool(event.target.value)}
              >
                {['yt-dlp', 'deno', 'ffmpeg'].map((id) => (
                  <option key={id} value={id}>
                    {toolName(id)}
                  </option>
                ))}
              </select>
            ) : setupName === 'native-go' ? (
              'Built-in media engine'
            ) : (
              setupName
            )}{' '}
            {setupTool
              ? setupTool.invalid
                ? '· Needs attention'
                : setupTool.path
                  ? setupTool.canRemove
                    ? '· Installed'
                    : setupName === 'native-go'
                      ? '· Available'
                      : '· On PATH'
                  : '· Setup needed'
              : snapshot || snapshotError
                ? '· Not observed'
                : '· Checking…'}
          </strong>
          {(!setupTool?.path || setupTool.invalid || setupTool.incomplete) && (
            <p>
              {setupTool?.invalid
                ? 'Review unexpected or changed files in the managed tool directory.'
                : setupTool?.incomplete
                  ? 'A previous setup stopped. Repair verifies the remaining files before reinstalling.'
                  : (setupTool?.help ?? 'Refresh to check local capabilities.')}
            </p>
          )}
          {setupTool?.canInstall && setupTool.helpers?.length ? (
            <p>Includes {setupTool.helpers.map(toolName).join(' and ')}.</p>
          ) : null}
          {(setupName === 'deno' || setupName === 'ffmpeg') && (
            <p>
              This helps yt-dlp download video and audio. It is not a standalone download engine.
            </p>
          )}
        </div>
        {engine === 'yt-dlp' && setupName !== engine && tool && !tool.path && (
          <button type="button" onClick={() => selectTool(engine)}>
            Set up yt-dlp
          </button>
        )}
        {setupTool?.canInstall &&
          (!setupTool.path || (setupName === 'yt-dlp' && setupTool.installBytes > 0)) && (
            <button
              type="button"
              disabled={!!(change || task)}
              onClick={() => changeTool('install')}
            >
              {setupTool.incomplete
                ? 'Repair setup'
                : setupTool.path
                  ? 'Get helpers'
                  : `Get ${toolName(setupName)}`}{' '}
              · {size(setupTool.installBytes)}
            </button>
          )}
        {setupTool?.canRemove && !confirmRemove && (
          <button
            type="button"
            disabled={!!(change || task)}
            onClick={() => setConfirmRemove(setupName)}
          >
            Remove {toolName(setupName)}
          </button>
        )}
        {setupName === 'archivebox' && setupTool && !setupTool.path && (
          <a
            href="https://github.com/ArchiveBox/ArchiveBox#quickstart"
            target="_blank"
            rel="noreferrer"
          >
            ArchiveBox setup
          </a>
        )}
        {(setupName === 'gallery-dl' || setupName === 'yt-dlp') &&
          setupTool &&
          !setupTool.invalid &&
          !setupTool.path &&
          !setupTool.canInstall && (
            <a
              href={
                setupName === 'yt-dlp'
                  ? 'https://github.com/yt-dlp/yt-dlp#installation'
                  : 'https://github.com/mikf/gallery-dl#installation'
              }
              target="_blank"
              rel="noreferrer"
            >
              Installation instructions
            </a>
          )}
        {(setupName === 'deno' || setupName === 'ffmpeg') &&
          setupTool &&
          !setupTool.path &&
          !setupTool.invalid &&
          !setupTool.canInstall && (
            <a
              href={
                setupName === 'deno'
                  ? 'https://docs.deno.com/runtime/getting_started/installation/'
                  : 'https://ffmpeg.org/download.html'
              }
              target="_blank"
              rel="noreferrer"
            >
              Install separately and add to PATH
            </a>
          )}
      </section>
      {confirmRemove && (
        <section className="pp-media-setup" aria-label="Confirm media tool removal">
          <p>
            Remove verified {toolName(confirmRemove)} from ProtoPeek? Downloaded media and other
            tools remain. Stop active downloads that use it first.
          </p>
          <button type="button" disabled={Boolean(busy)} onClick={() => changeTool('remove')}>
            Confirm remove
          </button>
          <button type="button" disabled={Boolean(busy)} onClick={() => setConfirmRemove('')}>
            Cancel
          </button>
        </section>
      )}
      <OperationStatus busy={!!(task || change)} label={task || setupTask} />
      {change?.action === 'install' && (
        <button type="button" onClick={() => change.abort.abort()}>
          Cancel download
        </button>
      )}
      {busy === 'Inspecting page' && (
        <button
          type="button"
          onClick={() => {
            operation.current?.abort();
            setTask('');
            setNotice('Operation cancelled.');
          }}
        >
          Cancel operation
        </button>
      )}
      <form
        className="pp-media-composer"
        onSubmit={(event) => {
          event.preventDefault();
          if (!url.trim() || busy || !tool?.path || tool.invalid || snapshotError) return;
          void mutate('add', { url, engine, format, directory, start, end }, 'Adding to queue');
        }}
      >
        <div className="pp-media-source">
          <input
            id="media-url"
            aria-label="Link to save"
            type="url"
            autoComplete="off"
            spellCheck={false}
            required
            value={url}
            maxLength={8192}
            onChange={(event) => {
              clearInspection();
              setURL(event.target.value);
            }}
            placeholder={
              engine === 'yt-dlp'
                ? 'YouTube video, playlist or another media URL'
                : engine === 'gallery-dl'
                  ? 'Image, album or gallery URL'
                  : 'Paste a link'
            }
          />
          <button
            type="submit"
            aria-label="Queue download"
            disabled={!url.trim() || Boolean(busy || snapshotError || tool?.invalid) || !tool?.path}
          >
            <ArrowDownToLine size={16} /> Download
          </button>
        </div>
        <div className="pp-files-folder">
          <label htmlFor="media-directory">Save to</label>
          <input
            id="media-directory"
            aria-label="Destination folder"
            title={directory}
            required
            value={directory}
            onChange={(event) => setDirectory(event.target.value)}
          />
          <DirectoryPicker compact initialPath={directory} onChoose={setDirectory} />
        </div>
        <div className="pp-media-options">
          {engine === 'native-go' && (
            <button
              type="button"
              aria-label="Find media on this page"
              disabled={Boolean(busy) || !url}
              onClick={async () => {
                const controller = new AbortController();
                operation.current = controller;
                inspection.current = controller;
                setTask('Inspecting page');
                setError('');
                setPreview(null);
                try {
                  const result = await fetchJSON<{
                    title: string;
                    items: { url: string; kind: string }[];
                    truncated: boolean;
                  }>('api/media/inspect', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ url }),
                    signal: controller.signal,
                  });
                  if (!controller.signal.aborted) setPreview(result);
                } catch (cause) {
                  if (!controller.signal.aborted) setError(String(cause));
                } finally {
                  if (inspection.current === controller) inspection.current = null;
                  if (operation.current === controller) {
                    operation.current = null;
                    setTask('');
                  }
                }
              }}
            >
              <Search size={15} /> Find media
            </button>
          )}
          {engine === 'native-go' && (
            <label>
              Save as
              <select value={format} onChange={(event) => setFormat(event.target.value)}>
                <option value="auto">All detected media</option>
                <option value="images">Page images</option>
                <option value="video">Video links</option>
                <option value="audio">Audio links</option>
                <option value="page">Original HTML · linked assets stay external</option>
              </select>
            </label>
          )}
          {engine === 'yt-dlp' && (
            <label>
              Save as
              <select value={format} onChange={(event) => setFormat(event.target.value)}>
                <option value="video">Best available video</option>
                <option value="720">Video up to 720p</option>
                <option value="audio">Audio · original format</option>
              </select>
            </label>
          )}
          {engine !== 'archivebox' && (
            <details className="pp-media-range" ref={range}>
              <summary>{start === end ? `Item ${start}` : `Items ${start}–${end}`}</summary>
              <div>
                <label>
                  First item
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    required
                    value={start}
                    onChange={(event) => setStart(Number(event.target.value))}
                  />
                </label>
                <label>
                  Last item
                  <input
                    type="number"
                    min={start}
                    max={Math.min(start + 99, 10000)}
                    required
                    value={end}
                    onChange={(event) => setEnd(Number(event.target.value))}
                  />
                </label>
              </div>
              <small>Up to 100 items per job, in source order.</small>
            </details>
          )}
        </div>
        {preview && (
          <details open>
            <summary>
              {safeDownloadMessage(preview.title)} · {preview.items.length} media links
              {preview.truncated ? ' (first 100)' : ''}
            </summary>
            <ol>
              {preview.items.map((item) => (
                <li key={item.url}>
                  <small>
                    {item.kind} · {safeSourceLabel(item.url)}
                  </small>
                </li>
              ))}
            </ol>
            {preview.items.length === 0 && <p>No direct links found. Try another engine.</p>}
          </details>
        )}
        {engine === 'yt-dlp' && ffmpeg && !ffmpeg.path && (
          <small>
            FFmpeg is missing: video is limited to formats that already contain audio. One-click
            setup includes FFmpeg where a managed build is available.
          </small>
        )}
      </form>
      <section aria-label="Media queue" className="pp-media-queue">
        <div className="pp-media-queue-heading">
          <h2>
            Downloads <small>{snapshot?.jobs.length ?? 0}</small>
          </h2>
          <button
            type="button"
            aria-label="Refresh media queue"
            title="Refresh media queue"
            disabled={Boolean(busy)}
            onClick={() => void refresh()}
          >
            <RefreshCw size={15} />
          </button>
        </div>
        {notice === queuedNotice && (moving || !snapshot?.jobs.length) ? (
          <small role="status">{queuedNotice}</small>
        ) : snapshot?.jobs.length === 0 ? (
          <p>No media downloads yet.</p>
        ) : null}
        {snapshot?.jobs.map((job) => {
          const engineAvailable = snapshot.tools.some(
            (item) => item.name === job.request.engine && item.path && !item.invalid
          );
          const source = safeSourceLabel(job.request.url);
          return (
            <article className="pp-media-job" key={job.id}>
              <div className="pp-media-job-heading">
                <strong title={source}>{source}</strong>
                <span>{job.status}</span>
              </div>
              {active(job) && (
                <progress
                  aria-label={`Download progress for ${source}`}
                  max={job.total > 0 && job.status === 'downloading' ? job.total : undefined}
                  value={
                    job.total > 0 && job.status === 'downloading'
                      ? Math.min(job.bytes, job.total)
                      : undefined
                  }
                />
              )}
              <small>
                {job.status === 'processing'
                  ? 'Processing media…'
                  : job.total > 0
                    ? `${size(job.bytes)} / ${size(job.total)}${job.speed > 0 ? ` · ${size(job.speed)}/s` : ''}${job.eta > 0 ? ` · ${Math.ceil(job.eta)}s remaining` : ''}`
                    : active(job)
                      ? 'Extracting or transferring; total size is not available yet.'
                      : ''}
                {job.files > 0 &&
                  `${job.total || active(job) ? ' · ' : ''}${job.files} ${job.files === 1 ? 'file' : 'files'} saved`}
              </small>
              {job.message && job.status !== 'completed' && (
                <p>{safeDownloadMessage(job.message)}</p>
              )}
              {job.warning && <p>{safeDownloadMessage(job.warning)}</p>}
              <details>
                <summary>Details</summary>
                <p>
                  {job.request.engine} · {source}
                </p>
                <code>{job.directory}</code>
              </details>
              <div className="pp-media-job-actions">
                {active(job) ? (
                  <button
                    type="button"
                    disabled={!!task}
                    onClick={() =>
                      void mutate('action', { id: job.id, action: 'cancel' }, 'Cancelling download')
                    }
                  >
                    Cancel
                  </button>
                ) : (
                  <>
                    {job.status === 'completed' && job.files > 0 && <PickForTransfer multiple />}
                    {job.status !== 'completed' && (
                      <button
                        type="button"
                        disabled={Boolean(busy || snapshotError) || !engineAvailable}
                        onClick={() =>
                          void mutate(
                            'action',
                            { id: job.id, action: 'retry' },
                            'Retrying download'
                          )
                        }
                      >
                        Retry
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() =>
                        void mutate('action', { id: job.id, action: 'forget' }, 'Removing history')
                      }
                    >
                      Remove from history
                    </button>
                  </>
                )}
              </div>
              {!active(job) && job.status !== 'completed' && !engineAvailable && (
                <>
                  <p>Set up {job.request.engine} before retrying this download.</p>
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => {
                      choose(job.request.engine);
                      setupSection.current?.focus();
                    }}
                  >
                    Review {job.request.engine} setup
                  </button>
                </>
              )}
            </article>
          );
        })}
      </section>
      <details>
        <summary>Local engines & supported formats</summary>
        <p>
          Each job gets a folder. Full links stay in local history for retries. Removing history
          keeps the files.
        </p>
        {snapshot?.tools.map((item) => (
          <p key={item.name}>
            <strong>{item.name}</strong> · {item.path || 'Not installed'}
            {item.version ? ` · managed release ${item.version}` : ''}
            <br />
            {item.help}
          </p>
        ))}
        <p>
          Optional engines are downloaded separately and checked against pinned SHA-256 hashes. No
          cloud relay is required.
        </p>
      </details>
    </div>
  );
}
