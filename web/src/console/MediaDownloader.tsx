import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchJSON } from './api';
import { DirectoryPicker } from './DirectoryPicker';
import { safeDownloadMessage, safeSourceLabel } from './download-source';
import { PickForTransfer } from './FilesToSend';
import { OperationStatus } from './shell/OperationStatus';
import { PageHeader } from './shell/PageHeader';
import { useTransferProgress } from './use-transfer-progress';
import './media-downloader.css';

type Tool = {
  name: string;
  path: string;
  version: string;
  installBytes: number;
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
const active = (job: Job) =>
  ['queued', 'downloading', 'processing', 'cancelling'].includes(job.status);
function size(bytes: number) {
  return `${(bytes / 1048576).toFixed(1)} MiB`;
}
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
export default function MediaDownloader({ initialTool }: { initialTool?: MediaTool }) {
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
  const [busy, setBusy] = useState('');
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
  const appliedTool = useRef<MediaTool>(undefined);
  useEffect(() => {
    if (initialTool && appliedTool.current !== initialTool) {
      appliedTool.current = initialTool;
      setEngine(initialTool === 'gallery-dl' ? 'gallery-dl' : 'yt-dlp');
      setSetupName(initialTool);
      setupSection.current?.focus({ preventScroll: true });
      setupSection.current?.scrollIntoView?.({ block: 'start' });
      setFormat('video');
      setConfirmRemove('');
    }
  }, [initialTool]);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    const revision = ++snapshotRevision.current;
    try {
      const next = await fetchJSON<Snapshot>('api/media/snapshot', { signal });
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
  useTransferProgress(moving && !busy, refresh);
  useEffect(() => () => operation.current?.abort(), []);
  function clearInspection() {
    const pending = inspection.current;
    if (pending) {
      pending.abort();
      inspection.current = null;
      if (operation.current === pending) {
        operation.current = null;
        setBusy('');
      }
    }
    setPreview(null);
    setError('');
    setNotice('');
  }
  function choose(id: string) {
    clearInspection();
    setEngine(id);
    setSetupName(id);
    setConfirmRemove('');
    setFormat(id === 'native-go' ? 'auto' : 'video');
  }
  async function mutate(path: string, body: unknown, label: string) {
    const controller = new AbortController();
    operation.current = controller;
    setBusy(label);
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
        if (path === 'add') setNotice('Queued. Downloads continue while ProtoPeek is running.');
        if (path === 'remove') setNotice('Managed tool removed. Your downloaded media remains.');
      }
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(cause instanceof Error ? cause.message : 'Operation failed.');
    } finally {
      if (operation.current === controller) {
        operation.current = null;
        setBusy('');
      }
    }
  }
  const tool = snapshot?.tools.find((item) => item.name === engine);
  const setupTool = snapshot?.tools.find((item) => item.name === setupName);
  const ffmpeg = snapshot?.tools.find((item) => item.name === 'ffmpeg');
  return (
    <div className="pp-media-downloader">
      <PageHeader>
        <div>
          <h1>Media downloader</h1>
          <p>Save videos, albums and webpages to your device.</p>
        </div>
        <button
          type="button"
          aria-label="Refresh media queue"
          disabled={Boolean(busy)}
          onClick={() => void refresh()}
        >
          Refresh
        </button>
      </PageHeader>
      <div className="pp-media-types">
        {choices.map((choice) => (
          <button
            key={choice.id}
            type="button"
            aria-pressed={engine === choice.id}
            onClick={() => choose(choice.id)}
          >
            <strong>{choice.title}</strong>
            <span>{choice.description}</span>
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
      {notice && <p role="status">{safeDownloadMessage(notice)}</p>}
      <section
        ref={setupSection}
        tabIndex={-1}
        className="pp-media-setup"
        aria-label="Engine setup"
      >
        <div>
          <strong>
            {setupName === 'native-go' ? 'Built-in media engine' : setupName}{' '}
            {setupTool
              ? setupTool.invalid
                ? '· Needs attention'
                : setupTool.path
                  ? '· Available'
                  : '· Setup needed'
              : snapshot || snapshotError
                ? '· Not observed'
                : '· Checking…'}
          </strong>
          <p>
            {setupTool?.invalid
              ? 'Review unexpected or changed files in the managed tool directory.'
              : setupTool?.incomplete
                ? 'A previous setup stopped. Repair verifies the remaining files before reinstalling.'
                : (setupTool?.help ?? 'Refresh to check local capabilities.')}
          </p>
          {(setupName === 'deno' || setupName === 'ffmpeg') && (
            <p>
              This supports Video &amp; audio downloads; it is not a standalone download engine.
            </p>
          )}
        </div>
        {setupTool?.canInstall &&
          (!setupTool.path || (setupName === 'yt-dlp' && setupTool.installBytes > 0)) && (
            <button
              type="button"
              disabled={Boolean(busy)}
              onClick={() =>
                void mutate(
                  'install',
                  { engine: setupName },
                  `Installing ${setupName} · ${size(setupTool.installBytes)}`
                )
              }
            >
              {setupTool.incomplete
                ? 'Repair setup'
                : setupTool.path
                  ? 'Complete setup'
                  : `Install ${setupName}`}{' '}
              · {size(setupTool.installBytes)}
            </button>
          )}
        {setupTool?.canRemove && !confirmRemove && (
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => setConfirmRemove(setupName)}
          >
            Remove managed {setupName}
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
        {setupName === 'gallery-dl' &&
          setupTool &&
          !setupTool.invalid &&
          !setupTool.path &&
          !setupTool.canInstall && (
            <a
              href="https://github.com/mikf/gallery-dl#installation"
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
            Remove verified {confirmRemove} from ProtoPeek? Downloaded media and other tools remain.
            Stop active downloads that use it first.
          </p>
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => {
              const target = confirmRemove;
              setConfirmRemove('');
              void mutate('remove', { engine: target }, `Removing ${target}`);
            }}
          >
            Remove {confirmRemove}
          </button>
          <button type="button" disabled={Boolean(busy)} onClick={() => setConfirmRemove('')}>
            Cancel
          </button>
        </section>
      )}
      <OperationStatus busy={Boolean(busy)} label={busy} />
      {(busy.startsWith('Installing') || busy === 'Inspecting page') && (
        <button
          type="button"
          onClick={() => {
            operation.current?.abort();
            setBusy('');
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
          if (busy || !tool?.path || tool.invalid || snapshotError) return;
          void mutate('add', { url, engine, format, directory, start, end }, 'Adding to queue');
        }}
      >
        <label htmlFor="media-url">Link to save</label>
        <input
          id="media-url"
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
                : 'Webpage URL'
          }
        />
        {engine === 'native-go' && (
          <>
            <button
              type="button"
              disabled={Boolean(busy) || !url}
              onClick={async () => {
                const controller = new AbortController();
                operation.current = controller;
                inspection.current = controller;
                setBusy('Inspecting page');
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
                    setBusy('');
                  }
                }
              }}
            >
              Find media on this page
            </button>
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
                {preview.items.length === 0 && (
                  <p>
                    No direct media links found. Try a site engine for script-generated content.
                  </p>
                )}
              </details>
            )}
          </>
        )}
        <div className="pp-media-options">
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
            <>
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
            </>
          )}
        </div>
        {engine !== 'archivebox' && (
          <small>
            One item by default. For playlists or galleries, choose up to 100 items per job.
            Positions follow the source order.
          </small>
        )}
        <label htmlFor="media-directory">Destination folder</label>
        <div className="pp-media-destination">
          <input
            id="media-directory"
            required
            value={directory}
            onChange={(event) => setDirectory(event.target.value)}
          />
          <DirectoryPicker initialPath={directory} onChoose={setDirectory} />
        </div>
        {engine === 'yt-dlp' && ffmpeg && !ffmpeg.path && (
          <small>
            FFmpeg is missing: video is limited to formats that already contain audio. One-click
            setup includes FFmpeg where a managed build is available.
          </small>
        )}
        <div className="pp-media-submit">
          <small>
            Each job gets its own folder. Support and speed depend on the site; private and
            DRM-protected media may be unavailable.
          </small>
          <button
            type="submit"
            disabled={Boolean(busy || snapshotError || tool?.invalid) || !tool?.path}
          >
            Queue download
          </button>
        </div>
      </form>
      <section aria-label="Media queue" className="pp-media-queue">
        <div className="pp-media-queue-heading">
          <h2>
            Downloads <small>{snapshot?.jobs.length ?? 0}</small>
          </h2>
        </div>
        <p>
          Full source links stay in local queue history for retries. Displayed links omit
          credentials, queries and fragments. Removing history keeps your files.
        </p>
        {snapshot?.jobs.length === 0 && (
          <p>Paste a link above to start. Your saved files stay on this device.</p>
        )}
        {snapshot?.jobs.map((job) => {
          const engineAvailable = snapshot.tools.some(
            (item) => item.name === job.request.engine && item.path && !item.invalid
          );
          return (
            <article className="pp-media-job" key={job.id}>
              <div className="pp-media-job-heading">
                <strong>{job.request.engine}</strong>
                <span>{job.status}</span>
              </div>
              <p className="pp-media-url">{safeSourceLabel(job.request.url)}</p>
              {active(job) && (
                <progress
                  aria-label={`Download progress for ${safeSourceLabel(job.request.url)}`}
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
                {job.files > 0 ? ` · ${job.files} ${job.files === 1 ? 'file' : 'files'} saved` : ''}
              </small>
              {job.message && <p>{safeDownloadMessage(job.message)}</p>}
              {job.warning && <p>{safeDownloadMessage(job.warning)}</p>}
              <code>{job.directory}</code>
              <div className="pp-media-job-actions">
                {active(job) ? (
                  <button
                    type="button"
                    disabled={Boolean(busy)}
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
                  <p>Install {job.request.engine} before retrying this download.</p>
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
