import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchJSON } from './api';
import { BrowserCapture } from './BrowserCapture';
import { pendingChange, startChange, toolName } from './companion-change';
import { safeDownloadMessage, safeSourceLabel } from './download-source';
import { formatBytes } from './format-bytes';
import './media-downloader.css';

type Tool = {
  name: string;
  path: string;
  help: string;
  canInstall: boolean;
  canRemove?: boolean;
  incomplete?: boolean;
  invalid?: boolean;
  installBytes: number;
  helpers?: string[];
};
type Props = {
  engine: string;
  saveAs: string;
  inspect: string;
  setup?: string;
  selection?: string;
  revision: number;
  available: (engine: string) => void;
  choose: (mode: string) => void;
  picked?: string[];
  setPicked: (urls: string[]) => void;
  onStream: (url: string) => void;
  busy: boolean;
  refresh: (signal?: AbortSignal) => Promise<void>;
};

const instructions: Record<string, string> = {
  'yt-dlp': 'https://github.com/yt-dlp/yt-dlp#installation',
  'gallery-dl': 'https://github.com/mikf/gallery-dl#installation',
  archivebox: 'https://github.com/ArchiveBox/ArchiveBox#quickstart',
  deno: 'https://docs.deno.com/runtime/getting_started/installation/',
  ffmpeg: 'https://ffmpeg.org/download.html',
};

// Loaded only for an inspection, a media save intent or a pending installation.
// The queue and the URL always belong to Files, even during a tool change.
export default function MediaDownloader({
  engine,
  saveAs,
  inspect,
  setup,
  selection,
  revision,
  available,
  choose,
  picked,
  setPicked,
  onStream,
  busy,
  refresh,
}: Props) {
  const [tools, setTools] = useState<Tool[]>();
  const [change, setChange] = useState(() => pendingChange);
  const [name, setName] = useState(setup || engine);
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [readError, setReadError] = useState('');
  const [notice, setNotice] = useState('');
  const section = useRef<HTMLElement>(null);
  const generation = useRef(0);
  const external = !!engine && engine !== 'native-go';
  const selected = tools?.find((t) => t.name === engine);
  const tool = tools?.find((t) => t.name === name);
  const ready =
    !!selected?.path &&
    !selected.invalid &&
    !readError &&
    !(change?.id === engine && change.action === 'remove');
  useEffect(() => {
    available(ready ? engine : '');
    return () => available('');
  }, [ready, engine, available]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: Repeating a palette command must refocus the same helper.
  useEffect(() => {
    setConfirm('');
    setName(setup || engine);
    if (setup) {
      section.current?.focus({ preventScroll: true });
      section.current?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [engine, setup, selection]);
  const observe = useCallback(async (signal: AbortSignal, updated?: { tools: Tool[] }) => {
    const id = ++generation.current;
    try {
      const snapshot =
        updated ??
        (await fetchJSON<{ tools: Tool[] }>('api/media/snapshot?view=tools', { signal }));
      if (signal.aborted || generation.current !== id) return;
      setTools(snapshot.tools);
      setReadError('');
    } catch (cause) {
      if (!signal.aborted && generation.current === id) setReadError(String(cause));
    }
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: A manual refresh also rechecks tools installed outside ProtoPeek.
  useEffect(() => {
    if (!external) return;
    const controller = new AbortController();
    void observe(controller.signal);
    return () => controller.abort();
  }, [external, observe, revision]);
  useEffect(() => {
    if (!change) return;
    const controller = new AbortController();
    const finish = async (response?: unknown) => {
      const { signal } = controller;
      if (signal.aborted) return;
      const cancelled = change.abort.signal.aborted;
      if (cancelled) setNotice('Download cancelled. Check installed tools for completed helpers.');
      else if (response instanceof Error) setError(`${toolName(change.id)}: ${response.message}`);
      else if (change.action === 'remove')
        setNotice('Managed tool removed. Downloaded files remain.');
      if (change.media) {
        const result = response as { tools: Tool[]; jobs: unknown[] };
        await observe(
          signal,
          !cancelled && Array.isArray(result?.jobs) && Array.isArray(result.tools)
            ? result
            : undefined
        );
        if (!signal.aborted) await refresh(signal);
      }
      if (!signal.aborted) setChange(undefined);
    };
    void change.result.then(finish, finish);
    return () => controller.abort();
  }, [change, observe, refresh]);
  function select(id: string) {
    setName(id);
    setConfirm('');
  }
  function modify(action: 'install' | 'remove') {
    setError('');
    setNotice('');
    setConfirm('');
    setChange(startChange(name, action, 'files'));
  }
  return (
    <>
      {inspect && (
        <Inspection
          key={inspect}
          url={inspect}
          choose={choose}
          picked={picked ?? []}
          setPicked={setPicked}
          onStream={onStream}
          busy={busy}
        />
      )}
      {engine && (
        <section ref={section} tabIndex={-1} className="pp-media-setup" aria-label="Engine setup">
          {saveAs !== 'archive' && saveAs !== 'page' && <ItemRange key={saveAs} />}
          {external ? (
            <>
              <strong>
                {engine === 'yt-dlp' ? (
                  <select
                    aria-label="Video tool"
                    value={name}
                    onChange={(event) => select(event.target.value)}
                  >
                    {['yt-dlp', 'deno', 'ffmpeg'].map((id) => (
                      <option key={id} value={id}>
                        {toolName(id)}
                      </option>
                    ))}
                  </select>
                ) : (
                  engine
                )}
                {' · '}
                {readError
                  ? 'Unavailable'
                  : tool?.invalid
                    ? 'Needs attention'
                    : tool?.path
                      ? tool.canRemove
                        ? 'Installed'
                        : 'On PATH'
                      : tools
                        ? 'Setup needed'
                        : 'Checking…'}
              </strong>
              {tool?.canInstall && (!tool.path || (name === 'yt-dlp' && tool.installBytes > 0)) && (
                <button
                  type="button"
                  className="pp-get"
                  disabled={!!change}
                  onClick={() => modify('install')}
                >
                  {tool.incomplete
                    ? 'Repair setup'
                    : tool.path
                      ? 'Get helpers'
                      : `Get ${toolName(name)}`}{' '}
                  · {formatBytes(tool.installBytes)}
                </button>
              )}
              {name !== engine && !selected?.path && (
                <button type="button" onClick={() => select(engine)}>
                  Set up {engine}
                </button>
              )}
              {tool?.canRemove && (
                <details key={name} open={!!setup}>
                  <summary>Manage</summary>
                  {confirm === name ? (
                    <>
                      <span>
                        Remove verified {toolName(name)}? Downloaded media and other tools remain.
                      </span>
                      <button type="button" disabled={!!change} onClick={() => modify('remove')}>
                        Confirm remove
                      </button>
                      <button type="button" onClick={() => setConfirm('')}>
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button type="button" disabled={!!change} onClick={() => setConfirm(name)}>
                      Remove {toolName(name)}
                    </button>
                  )}
                </details>
              )}
              {tool?.invalid ? (
                <span>Review changed files in the managed tool directory.</span>
              ) : (
                tool &&
                !tool.path && (
                  <>
                    {(!tool.canInstall || name !== engine) && <span>{tool.help}</span>}
                    {!tool.canInstall && (
                      <a target="_blank" rel="noreferrer" href={instructions[name]}>
                        Installation instructions
                      </a>
                    )}
                  </>
                )
              )}
              {tool?.helpers?.length ? (
                <span>Includes {tool.helpers.map(toolName).join(' and ')}.</span>
              ) : null}
              {name !== engine && <span>Helper for yt-dlp.</span>}
              {engine === 'yt-dlp' &&
                saveAs !== 'audio' &&
                selected?.path &&
                tools?.some((t) => t.name === 'ffmpeg' && !t.path) && (
                  <span>Combined streams only without FFmpeg.</span>
                )}
            </>
          ) : (
            <span>
              {saveAs === 'page' ? 'HTML only · no linked assets' : 'Page order · built in'}
            </span>
          )}
        </section>
      )}
      {change && (
        <div role="status">
          {change.action === 'install' ? 'Installing' : 'Removing'} {toolName(change.id)}…{' '}
          {change.action === 'install' && (
            <button type="button" onClick={() => change.abort.abort()}>
              Cancel download
            </button>
          )}
        </div>
      )}
      {notice && <span role="status">{notice}</span>}
      {(readError || error) && <span role="alert">{safeDownloadMessage(readError || error)}</span>}
    </>
  );
}

function ItemRange() {
  const [first, setFirst] = useState(1);
  const [last, setLast] = useState(1);
  return (
    <details className="pp-media-range">
      <summary>{first === last ? `Item ${first}` : `Items ${first}–${last}`}</summary>
      <div>
        <label>
          First item{' '}
          <input
            type="number"
            name="start"
            min={1}
            max={10000}
            required
            value={first || ''}
            onChange={(e) => {
              const n = Number(e.target.value);
              setFirst(n);
              if (n > last) setLast(n);
            }}
          />
        </label>
        <label>
          Last item{' '}
          <input
            type="number"
            name="end"
            min={first}
            max={Math.min(first + 99, 10000)}
            required
            value={last || ''}
            onChange={(e) => setLast(Number(e.target.value))}
          />
        </label>
        Up to 100 items
      </div>
    </details>
  );
}

type Preview = {
  title: string;
  items: { url: string; kind: string; variant?: string }[];
  isPage: boolean;
  truncated: boolean;
};

function Inspection({
  url,
  choose,
  picked,
  setPicked,
  onStream,
  busy,
}: { url: string; picked: string[] } & Pick<Props, 'choose' | 'setPicked' | 'onStream' | 'busy'>) {
  const [result, setResult] = useState<Preview>();
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    // Strict Mode may discard a mount before it commits the actual request.
    queueMicrotask(() => {
      if (!signal.aborted)
        void fetchJSON<Preview>('api/media/inspect', {
          method: 'POST',
          signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url }),
        }).then(
          (data) => {
            if (!signal.aborted) setResult(data);
          },
          (cause) => {
            if (!signal.aborted) setError(String(cause));
          }
        );
    });
    return () => controller.abort();
  }, [url]);
  if (error)
    return (
      <span className="pp-link-check" role="alert">
        {safeDownloadMessage(error)}
      </span>
    );
  if (!result)
    return (
      <span className="pp-link-check" role="status">
        Checking link…
      </span>
    );
  const { items, isPage } = result;
  if (!isPage) {
    const stream = items[0]?.kind === 'stream';
    return (
      <div className="pp-media-setup">
        <strong>Direct {items[0]?.kind || 'file'}</strong>
        <button type="button" disabled={busy} onClick={() => choose(stream ? 'stream' : 'file')}>
          {stream ? 'Use video' : 'Use original file'}
        </button>
      </div>
    );
  }
  const kinds = [...new Set(items.map((item) => item.kind))];
  const visible = filter ? items.filter((item) => item.kind === filter) : items;
  const direct = visible.filter((item) => item.kind !== 'stream').map((item) => item.url);
  const remaining = direct.filter((link) => !picked.includes(link)).slice(0, 32 - picked.length);
  return (
    <div className="pp-link-check">
      <div>
        <strong>{safeDownloadMessage(result.title) || 'Webpage'}</strong>
        <button type="button" disabled={busy} onClick={() => choose('page')}>
          Use HTML
        </button>
      </div>
      {items.length ? (
        <>
          <div>
            <select
              aria-label="Filter links"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">
                All · {items.length}
                {result.truncated ? '+' : ''}
              </option>
              {kinds.map((kind) => (
                <option key={kind} value={kind}>
                  {kind} · {items.filter((i) => i.kind === kind).length}
                </option>
              ))}
            </select>
            {remaining.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setPicked([...picked, ...remaining])}
              >
                Select {remaining.length}
              </button>
            )}
            {picked.length > 0 && (
              <button type="button" disabled={busy} onClick={() => setPicked([])}>
                Clear
              </button>
            )}
          </div>
          <ol>
            {visible.map(({ url, kind, variant }) => {
              const address = safeSourceLabel(url);
              const name = address.split('/').pop() || kind;
              const checked = picked.includes(url);
              const label = (
                <span title={address}>
                  <bdi>{name}</bdi>
                  <small>
                    {kind} {variant} · {address.split('/')[2]}
                  </small>
                </span>
              );
              return (
                <li key={url}>
                  {kind === 'stream' ? (
                    <button type="button" disabled={busy} onClick={() => onStream(url)}>
                      {label} Use video
                    </button>
                  ) : (
                    <label>
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={busy || (picked.length >= 32 && !checked)}
                        onChange={() =>
                          setPicked(
                            checked ? picked.filter((link) => link !== url) : [...picked, url]
                          )
                        }
                      />
                      {label}
                    </label>
                  )}
                </li>
              );
            })}
          </ol>
          {picked.length === 32 && <small role="status">32 selected · batch full</small>}
        </>
      ) : (
        <span role="status">No direct links found.</span>
      )}
      <details open={!items.length}>
        <summary>Missing media?</summary>
        <div>
          <button type="button" disabled={busy} onClick={() => choose('video')}>
            Try video
          </button>
          <button type="button" disabled={busy} onClick={() => choose('gallery')}>
            Try gallery
          </button>
        </div>
        <BrowserCapture />
      </details>
    </div>
  );
}
