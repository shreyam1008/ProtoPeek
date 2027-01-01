import { Globe2, Monitor, RefreshCw, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type App,
  listApps,
  type Report,
  reviewFile,
  type Selection,
  type SiteReport,
  watchApp,
} from './desktop-api';
import { formatBytes } from './format-bytes';
import { GraphButton } from './GraphButton';
import { PageHeader } from './shell/PageHeader';
import './desktop.css';

function bytes(value?: string | number) {
  return value === undefined ? '—' : formatBytes(Number(value));
}

function save(name: string, value: unknown) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' })
  );
  link.download = `protopeek-${name}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

function useOperation() {
  const controller = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => () => controller.current?.abort(), []);
  function stop() {
    controller.current?.abort();
    setBusy(false);
    setError('');
  }
  async function run(task: (signal: AbortSignal) => Promise<void>) {
    stop();
    const active = new AbortController();
    controller.current = active;
    setBusy(true);
    try {
      await task(active.signal);
    } catch (err) {
      if (!active.signal.aborted)
        setError(err instanceof Error ? err.message : 'Could not read the observation.');
    } finally {
      if (!active.signal.aborted) setBusy(false);
    }
  }
  return { busy, error, stop, run };
}

function Filter({
  name,
  value,
  change,
}: {
  name: string;
  value: string;
  change: (text: string) => void;
}) {
  return (
    <label className="desktop-filter">
      <Search aria-hidden="true" size={15} />
      <input
        type="search"
        aria-label={name}
        placeholder={name}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}

function Stats({ items }: { items: [string, string | number][] }) {
  return (
    <dl className="desktop-stats">
      {items.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Connections({ report }: { report: Report }) {
  const [query, setQuery] = useState('');
  const [view, setView] = useState('all');
  const flows = report.flows;
  const active = flows.filter((f) => f.last === report.samples);
  const matched = flows.filter((f) => {
    if (view === 'current' && f.last !== report.samples) return false;
    if (view === 'past' && f.last === report.samples) return false;
    if (view === 'peers' && !f.peer) return false;
    if (view === 'bound' && f.peer) return false;
    return [f.owner.name, f.owner.pid, f.protocol, f.local, f.peer, f.role, f.state]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  });
  const counted = flows.filter((f) => f.up !== undefined && f.down !== undefined);
  const measured = counted.length > 0 || flows.some((f) => f.sent !== undefined);
  const showTotals = measured && report.samples > 1;
  function total(key: 'up' | 'down') {
    return counted.length ? bytes(counted.reduce((n, f) => n + Number(f[key]), 0)) : '—';
  }
  return (
    <>
      <Stats
        items={[
          ['Processes', report.processes],
          ['Sockets now', active.length],
          ...(showTotals
            ? ([
                ['Sent in watch', total('up')],
                ['Received in watch', total('down')],
              ] as [string, string][])
            : ([
                ['Peers now', active.filter((f) => f.peer).length],
                ['Sockets seen', flows.length],
              ] as [string, number][])),
        ]}
      />
      <div className="desktop-bar">
        <strong>Connections · {matched.length}</strong>
        <Filter name="Filter by peer, port or process" value={query} change={setQuery} />
        <select aria-label="Show sockets" value={view} onChange={(e) => setView(e.target.value)}>
          <option value="all">All observed</option>
          <option value="current">Latest sample</option>
          <option value="past">Earlier only</option>
          <option value="peers">With peer</option>
          <option value="bound">Listening or bound</option>
        </select>
        <GraphButton name="Socket report" source={() => JSON.stringify(report, null, 2)} />
        <button type="button" onClick={() => save('sockets', report)}>
          Save JSON
        </button>
      </div>
      <p>
        {showTotals
          ? `Rows show socket lifetime bytes. Watch totals use measured changes only. TCP sockets with two readings: ${counted.length}.`
          : measured
            ? 'Rows show socket lifetime bytes. Changes need at least two readings.'
            : report.platform === 'windows'
              ? 'Windows reports socket owners and endpoints. UDP shows local bindings only.'
              : 'Byte counters need a connected TCP socket and Linux kernel support.'}{' '}
        A dash means unavailable.
      </p>
      {(report.partial || report.truncated) && (
        <p className="desktop-note">
          {report.truncated
            ? 'A result limit was reached. Try a shorter watch or a single process.'
            : 'Partial observation: some process, socket or counter data was unavailable.'}
        </p>
      )}
      {matched.length === 0 ? (
        <p className="desktop-note">
          {flows.length
            ? 'No matching sockets. Change the filter.'
            : 'No TCP or UDP sockets observed yet. Use the app or include its child processes.'}
        </p>
      ) : (
        <div className="desktop-rows">
          <div className="desktop-grid desktop-heading">
            <span>Peer / local binding</span>
            <span>Owner</span>
            <span>State</span>
            <span>Sent</span>
            <span>Received</span>
          </div>
          {matched.map((f) => (
            <details key={f.id} className={f.last === report.samples ? '' : 'desktop-past'}>
              <summary className="desktop-grid">
                <span>
                  <b>{f.peer || f.local}</b>
                  <small>
                    {f.protocol.toUpperCase()} · {f.role}
                  </small>
                </span>
                <span>
                  {f.owner.name}
                  <small>
                    PID {f.owner.pid}
                    {f.shared ? ' · shared' : ''}
                  </small>
                </span>
                <span>
                  {f.state.replaceAll('_', ' ').toLowerCase()}
                  <small>{f.last === report.samples ? 'Latest' : 'Earlier only'}</small>
                </span>
                <span>
                  <i>Sent </i>
                  {bytes(f.sent)}
                </span>
                <span>
                  <i>Received </i>
                  {bytes(f.received)}
                </span>
              </summary>
              <div className="desktop-detail">
                <div>
                  Local <code>{f.local}</code> · Peer <code>{f.peer || 'Not reported'}</code>
                </div>
                <div>
                  PID {f.owner.pid} · Parent {f.owner.parent} · Start stamp {f.owner.instance} ·
                  Samples {f.first}–{f.last}
                </div>
                {(f.sent !== undefined || f.up !== undefined) && (
                  <div>
                    Socket bytes: {f.sent ?? '—'} sent / {f.received ?? '—'} received · Measured in
                    watch: {f.up ?? '—'} / {f.down ?? '—'}
                  </div>
                )}
                {f.shared && (
                  <p>
                    Multiple owners or indistinguishable bindings. The row cannot isolate one
                    process’s share.
                  </p>
                )}
                {f.role === 'listener match' && (
                  <p>
                    This local endpoint matches a listener. That suggests an accepted connection but
                    does not prove direction.
                  </p>
                )}
              </div>
            </details>
          ))}
        </div>
      )}
    </>
  );
}

function Apps() {
  const { busy, error, run, stop } = useOperation();
  const [apps, setApps] = useState<App[]>();
  const [limited, setLimited] = useState(false);
  const [query, setQuery] = useState('');
  const [children, setChildren] = useState(true);
  const [seconds, setSeconds] = useState(30);
  const [selected, setSelected] = useState<Selection>();
  const [report, setReport] = useState<Report>();
  const [limit, setLimit] = useState(40);
  const counts = useMemo(() => {
    const out = new Map<number, number>();
    for (const app of apps ?? []) out.set(app.parent, (out.get(app.parent) ?? 0) + 1);
    return out;
  }, [apps]);
  const results = useMemo(() => {
    const search = query.trim().toLowerCase();
    return apps
      ?.filter((a) => `${a.name} ${a.pid}`.toLowerCase().includes(search))
      .sort(
        (a, b) =>
          Number(String(b.pid) === search) - Number(String(a.pid) === search) ||
          (counts.get(b.pid) ?? 0) - (counts.get(a.pid) ?? 0)
      );
  }, [apps, query, counts]);
  function refresh() {
    run(async (signal) => {
      const list = await listApps(signal);
      if (signal.aborted) return;
      setApps(list.apps ?? []);
      setLimited(list.truncated);
      setLimit(40);
    });
  }
  function watch(app: App) {
    const selection = { app, children, seconds };
    setSelected(selection);
    setReport(undefined);
    run((signal) => watchApp(selection, signal, setReport));
  }
  function reset(clear = false) {
    stop();
    setSelected(undefined);
    setReport(undefined);
    if (clear) {
      setApps(undefined);
      setQuery('');
      setLimited(false);
    }
  }
  return (
    <>
      <section className="desktop-source">
        {!apps ? (
          <div className="desktop-intro">
            <Monitor aria-hidden="true" />
            <div>
              <h2>Which app is talking to the network?</h2>
              <p>
                Choose a running app to watch its connections, including helpers. Works with your
                processes on Linux and Windows.
              </p>
              <button type="button" className="desktop-primary" disabled={busy} onClick={refresh}>
                {busy ? 'Reading processes…' : 'Show apps'}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="desktop-bar">
              {selected ? (
                <>
                  <div className="desktop-title">
                    <h2>{selected.app.name}</h2>
                    <p>
                      PID {selected.app.pid} ·{' '}
                      {busy ? 'Observing…' : report ? 'Stopped' : 'No sample'}{' '}
                      {report &&
                        `· ${report.samples} ${report.samples === 1 ? 'sample' : 'samples'} · ${new Date(report.observedAt).toLocaleTimeString()}`}
                    </p>
                  </div>
                  <button type="button" onClick={() => reset()}>
                    Change app
                  </button>
                  <button
                    type="button"
                    className="desktop-primary"
                    onClick={() => (busy ? stop() : watch(selected.app))}
                  >
                    {busy ? 'Stop' : seconds ? 'Start new watch' : 'Take snapshot'}
                  </button>
                </>
              ) : (
                <>
                  <Filter
                    name="Find an app or PID"
                    value={query}
                    change={(v) => {
                      setQuery(v);
                      setLimit(40);
                    }}
                  />
                  <button type="button" onClick={refresh} disabled={busy}>
                    <RefreshCw size={14} aria-hidden="true" /> Refresh
                  </button>
                </>
              )}
              <button type="button" onClick={() => reset(true)}>
                Clear
              </button>
            </div>
            <details
              className="desktop-options"
              key={selected ? 'selected' : 'picker'}
              open={!selected}
            >
              <summary>
                {selected
                  ? `${children ? 'Process tree' : 'Single process'} · ${seconds ? `${seconds} seconds` : 'One snapshot'}`
                  : 'Watch options'}
              </summary>
              <div className="desktop-bar">
                <label>
                  <input
                    type="checkbox"
                    checked={children}
                    disabled={busy}
                    onChange={(e) => setChildren(e.target.checked)}
                  />{' '}
                  Include child processes
                </label>
                <select
                  disabled={busy}
                  aria-label="Watch duration"
                  value={seconds}
                  onChange={(e) => setSeconds(Number(e.target.value))}
                >
                  <option value={0}>One snapshot</option>
                  {[10, 30, 60, 120].map((s) => (
                    <option key={s} value={s}>
                      Watch {s} seconds
                    </option>
                  ))}
                </select>
              </div>
            </details>
            {!selected && results && (
              <>
                <p>
                  {results.length} {results.length === 1 ? 'match' : 'matches'} · Select an app to{' '}
                  {seconds ? 'start watching' : 'take a snapshot'}. Processes with children appear
                  first.{limited ? ' List limited to available process records.' : ''}
                </p>
                <div className="desktop-list">
                  {results.slice(0, limit).map((a) => (
                    <button type="button" disabled={busy} key={a.pid} onClick={() => watch(a)}>
                      <b>{a.name}</b>
                      <span>PID {a.pid}</span>
                      <small>
                        Parent {a.parent}
                        {counts.has(a.pid) &&
                          ` · ${counts.get(a.pid)} ${counts.get(a.pid) === 1 ? 'child' : 'children'}`}
                      </small>
                    </button>
                  ))}
                </div>
                {results.length > limit && (
                  <button type="button" onClick={() => setLimit(limit + 40)}>
                    Show more apps
                  </button>
                )}
                {!results.length && (
                  <p>No matches. Check the process name or refresh after opening the app.</p>
                )}
              </>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
      {report && <Connections report={report} />}
      <aside className="desktop-foot">
        <p>
          Samples about once a second can miss short connections. A browser process can serve many
          tabs. Use Website to see individual requests.
        </p>
        <code>
          pp inspect{' '}
          {selected
            ? `--pid ${selected.app.pid} --instance ${selected.app.instance}${selected.children ? ' --children' : ''}${selected.seconds ? ` --seconds ${selected.seconds}` : ''}`
            : '--apps'}
        </code>
      </aside>
    </>
  );
}

function Requests({ report }: { report: SiteReport }) {
  const [query, setQuery] = useState('');
  const [origin, setOrigin] = useState('');
  const [sort, setSort] = useState('');
  const [limit, setLimit] = useState(60);
  const entries = report.entries
    .map((entry, index) => ({ ...entry, index }))
    .filter(
      (e) =>
        (!origin || e.origin === origin) &&
        `${e.origin} ${e.method} ${e.status}`.toLowerCase().includes(query.trim().toLowerCase())
    );
  if (sort === 'slow') entries.sort((a, b) => (b.ms ?? -1) - (a.ms ?? -1));
  if (sort === 'large') entries.sort((a, b) => (b.received ?? -1) - (a.received ?? -1));
  function total(key: 'sent' | 'received') {
    const known = entries.filter((e) => e[key] !== undefined);
    return known.length ? bytes(known.reduce((n, e) => n + Number(e[key]), 0)) : '—';
  }
  return (
    <>
      <Stats
        items={[
          ['Requests', entries.length],
          ['HTTP 4xx / 5xx', entries.filter((e) => e.status >= 400).length],
          ['Known out', total('sent')],
          ['Known in', total('received')],
        ]}
      />
      <div className="desktop-bar">
        <Filter name="Origin, method or status" value={query} change={setQuery} />
        <select
          aria-label="Filter by origin"
          value={origin}
          onChange={(e) => setOrigin(e.target.value)}
        >
          <option value="">All origins ({report.origins.length})</option>
          {report.origins.map((o) => (
            <option value={o.origin} key={o.origin}>
              {o.origin} · {o.count}
            </option>
          ))}
        </select>
        <select value={sort} aria-label="Request order" onChange={(e) => setSort(e.target.value)}>
          <option value="">Capture order</option>
          <option value="slow">Slowest first</option>
          <option value="large">Largest response</option>
        </select>
      </div>
      <p>
        Known body sizes only, excluding headers. A dash means unavailable.{' '}
        {report.skipped ? `Unsupported entries skipped: ${report.skipped}.` : ''}
      </p>
      <div className="desktop-rows">
        <div className="desktop-grid desktop-heading">
          <span>Destination</span>
          <span>Status</span>
          <span>Duration</span>
          <span>Out</span>
          <span>In</span>
        </div>
        {entries.slice(0, limit).map((e) => (
          <div key={e.index} className="desktop-grid">
            <span>
              <b>{e.origin}</b>
              <small>
                #{e.index + 1} · {e.method}
              </small>
            </span>
            <span className={e.status >= 400 ? 'desktop-error' : ''}>
              <i>Status </i>
              {e.status || '—'}
            </span>
            <span>{e.ms === undefined ? '—' : `${e.ms.toFixed(1)} ms`}</span>
            <span>
              <i>Out </i>
              {bytes(e.sent)}
            </span>
            <span>
              <i>In </i>
              {bytes(e.received)}
            </span>
          </div>
        ))}
      </div>
      {!entries.length && <p>No matches. Change the origin or search.</p>}
      {entries.length > limit && (
        <button type="button" onClick={() => setLimit(limit + 60)}>
          Show more requests
        </button>
      )}
    </>
  );
}

function Website() {
  const { busy, error, run, stop } = useOperation();
  const [report, setReport] = useState<SiteReport>();
  const file = useRef<HTMLInputElement>(null);
  return (
    <>
      <section className="desktop-source">
        <input
          ref={file}
          type="file"
          hidden
          accept=".har,.json"
          aria-label="Request file"
          onChange={(e) => {
            const selected = e.target.files?.[0];
            e.target.value = '';
            if (!selected) return;
            setReport(undefined);
            run(async (signal) => {
              const result = await reviewFile(selected, signal);
              if (!signal.aborted) setReport(result);
            });
          }}
        />
        {!report && (
          <div className="desktop-intro">
            <Globe2 aria-hidden="true" />
            <div>
              <h2>What did this tab request?</h2>
              <p>
                Open DevTools → Network on the website, reload and export a HAR. Or use the
                ProtoPeek panel for live requests.
              </p>
              <p>
                Only origins, methods, status, timing and body sizes go to the local workbench.
                Paths, queries, headers and content stay out of the report.
              </p>
            </div>
          </div>
        )}
        <div className="desktop-bar">
          {report && <h2>Website requests</h2>}
          <button
            type="button"
            className="desktop-primary"
            disabled={busy}
            onClick={() => file.current?.click()}
          >
            {busy ? 'Reading…' : report ? 'Open another file' : 'Open HAR or JSON'}
          </button>
          {report && (
            <>
              <GraphButton
                name="Browser requests"
                source={() =>
                  JSON.stringify({ entries: report.entries, skipped: report.skipped }, null, 2)
                }
              />
              <button
                type="button"
                onClick={() =>
                  save('requests', { entries: report.entries, skipped: report.skipped })
                }
              >
                Save JSON
              </button>
            </>
          )}
          {(busy || error || report) && (
            <button
              type="button"
              onClick={() => {
                stop();
                setReport(undefined);
              }}
            >
              Clear
            </button>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
      </section>
      {report && <Requests report={report} />}
      <aside className="desktop-foot">
        <h2>Record live in Chrome or Edge</h2>
        <p>
          <a href="api/media/browser.zip" download>
            Get browser helper · ZIP
          </a>{' '}
          → Unzip → Extensions → Developer mode → Load unpacked. Choose the folder.
        </p>
        <p>
          In the tab’s DevTools, open ProtoPeek → Start recording. Reload, reproduce the action,
          then Stop → Save JSON. Open that file here.
        </p>
        <code>pp inspect --har capture.har</code>
      </aside>
    </>
  );
}

export function Desktop() {
  const [site, setSite] = useState(false);
  return (
    <div className="desktop-workspace">
      <PageHeader>
        <h1>Inspect for Desktop</h1>
      </PageHeader>
      <div className="desktop-body">
        <div className="desktop-bar">
          <div className="desktop-modes">
            <button type="button" aria-pressed={!site} onClick={() => setSite(false)}>
              <Monitor size={16} aria-hidden="true" /> Desktop app
            </button>
            <button type="button" aria-pressed={site} onClick={() => setSite(true)}>
              <Globe2 size={16} aria-hidden="true" /> Website
            </button>
          </div>
          <p>Switching views clears results.</p>
        </div>
        {site ? <Website /> : <Apps />}
      </div>
    </div>
  );
}
