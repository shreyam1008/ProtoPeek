import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchJSON } from './api';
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
  onLinks: (urls: string[]) => void;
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
  onLinks,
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
        updated ?? (await fetchJSON<{ tools: Tool[] }>('api/media/snapshot', { signal }));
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
      {inspect && <Inspection key={inspect} url={inspect} choose={choose} onLinks={onLinks} />}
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
                <button type="button" disabled={!!change} onClick={() => modify('install')}>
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
              {tool?.canRemove &&
                (confirm === name ? (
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
                ))}
              {tool?.invalid ? (
                <span>Review changed files in the managed tool directory.</span>
              ) : (
                tool &&
                !tool.path && (
                  <>
                    <span>{tool.help}</span>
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
              {name !== engine && (
                <span>This helps yt-dlp. It is not a standalone download engine.</span>
              )}
              {engine === 'yt-dlp' &&
                saveAs !== 'audio' &&
                tools?.some((t) => t.name === 'ffmpeg' && !t.path) && (
                  <span>Without FFmpeg, only videos with built-in audio are available.</span>
                )}
            </>
          ) : (
            <span>
              {saveAs === 'page'
                ? 'Original HTML · linked assets stay external'
                : 'Built-in · direct links only, in page order'}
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
  items: { url: string; kind: string }[];
  isPage: boolean;
  truncated: boolean;
};

function Inspection({ url, choose, onLinks }: { url: string } & Pick<Props, 'choose' | 'onLinks'>) {
  const [result, setResult] = useState<Preview>();
  const [error, setError] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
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
  if (error) return <span role="alert">{safeDownloadMessage(error)}</span>;
  if (!result) return <span role="status">Checking link…</span>;
  const { items, isPage } = result;
  return (
    <div className="pp-link-check">
      <div className="pp-media-setup">
        <strong>
          {isPage
            ? `Webpage · ${items.length} media links${result.truncated ? ' (first 100)' : ''}`
            : `Direct ${items[0]?.kind || 'file'}`}
        </strong>
        <span>{safeDownloadMessage(result.title)}</span>
        {isPage ? (
          <button type="button" onClick={() => choose('page')}>
            Save HTML
          </button>
        ) : (
          <button type="button" onClick={() => choose('file')}>
            Use original file
          </button>
        )}
        {isPage &&
          (items.length ? (
            <button type="button" disabled={!picked.length} onClick={() => onLinks(picked)}>
              Use {picked.length} selected
            </button>
          ) : (
            <span>No direct media found. Try a video or gallery tool.</span>
          ))}
      </div>
      {isPage && items.length > 0 && (
        <>
          <small>
            Choose up to 32 links for direct download. File options reset when you use them.
          </small>
          <ol>
            {items.map((item) => (
              <li key={item.url}>
                <label>
                  <input
                    type="checkbox"
                    checked={picked.includes(item.url)}
                    disabled={picked.length >= 32 && !picked.includes(item.url)}
                    onChange={(event) =>
                      setPicked(
                        event.target.checked
                          ? [...picked, item.url]
                          : picked.filter((url) => url !== item.url)
                      )
                    }
                  />
                  {item.kind} · {safeSourceLabel(item.url)}
                </label>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
