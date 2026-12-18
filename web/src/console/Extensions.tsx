import { Link, useSearch } from '@tanstack/react-router';
import {
  Box,
  Cloud,
  Download,
  Globe2,
  Images,
  Network,
  Pin,
  Play,
  RefreshCw,
  Search,
  Server,
  Terminal,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { BrowserCapture } from './BrowserCapture';
import { CommunityExtensionDetail } from './CommunityExtension';
import { communityExtension } from './community-catalog';
import { toolName } from './companion-change';
import {
  type ExtensionId,
  extensionCatalog,
  type SetupPlatform,
  type SingleExtensionSnapshot,
  setupPlatform,
} from './extension-catalog';
import { type LibraryEntry, library, managedIds, matchesTool } from './extension-library';
import {
  type ExtensionPreferences,
  readExtensionPreferences,
  saveExtensionPreferences,
} from './extension-preferences';
import { formatBytes } from './format-bytes';
import { included, ManagedActions, ManagementStatus } from './ManagedExtension';
import { PinExtension } from './PinExtension';
import { PageHeader } from './shell/PageHeader';
import { type Companion, states, useCompanions } from './use-companions';
import './extensions.css';

const ExtensionDetails = lazy(() => import('./ExtensionDetails'));
const groups = [...new Set(library.map((entry) => entry.group))];
const icons: Record<string, typeof Search> = {
  cloudflared: Cloud,
  'yt-dlp': Play,
  'gallery-dl': Images,
  'Connect & publish': Network,
  'Transfer files': Download,
  Media: Download,
  'Containers & clusters': Box,
  'AI & agents': Server,
  'Inspect traffic & services': Globe2,
};
const picks = ['yt-dlp', 'cloudflared', 'grpcurl', 'gallery-dl', 'aria2', 'jq'];
const filters = ['All', 'Installed', 'Pinned', 'Managed', 'Setup'] as const;

function statusLabel(entry: LibraryEntry, tool?: Companion, detected?: boolean) {
  if (tool && included(tool)) return 'Included';
  if (tool && tool.status !== 'available') return states[tool.status];
  if (entry.media) return 'Media';
  if (entry.managed) return entry.guide?.route ? 'Connector' : 'CLI';
  if (detected) return 'Detected';
  return entry.id === 'chatgpt' ? 'Web' : 'Setup guide';
}

export function Extensions() {
  const { extension } = useSearch({ from: '/extensions' });
  const [preferences, setPreferences] = useState(readExtensionPreferences);
  const [preferenceError, setPreferenceError] = useState('');
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [filter, setFilter] = useState<(typeof filters)[number]>('All');
  const [hostPlatform, setHostPlatform] = useState<SetupPlatform>();
  const [observations, setObservations] = useState<
    Partial<Record<ExtensionId, SingleExtensionSnapshot>>
  >({});
  const container = useRef<HTMLDivElement>(null);
  const lastRow = useRef<string>('');
  const manager = useCompanions(extension ? null : undefined);
  const { tools, busy } = manager;
  const operation = busy ?? manager.failed;
  useEffect(() => {
    if (extension) {
      lastRow.current = extension;
      return;
    }
    if (lastRow.current) {
      const row = document.getElementById(`extension-${lastRow.current}`);
      row?.querySelector('a')?.focus();
      row?.scrollIntoView?.({ block: 'center' });
      lastRow.current = '';
    }
  }, [extension]);

  function save(next: ExtensionPreferences) {
    setPreferences(next);
    setPreferenceError(
      saveExtensionPreferences(next)
        ? ''
        : 'Preferences could not be saved. Your choices still work for this visit.'
    );
  }
  const pinned = (id: string) => preferences.pinned.includes(id);
  function pin(id: string) {
    save({
      ...preferences,
      pinned: pinned(id)
        ? preferences.pinned.filter((item) => item !== id)
        : [...preferences.pinned, id],
    });
  }
  const selected = extensionCatalog.find((entry) => entry.id === extension);
  const selectedCommunity = extension ? communityExtension(extension) : undefined;
  const error = preferenceError && <p role="alert">{preferenceError}</p>;
  if (extension)
    return (
      <div className="pp-extensions" key={extension}>
        <Link to="/extensions" search={{}} preload={false}>
          ← Extension store
        </Link>
        {error}
        {selected ? (
          <Suspense fallback={<p role="status">Opening extension setup…</p>}>
            <ExtensionDetails
              entry={selected}
              pinned={pinned(extension)}
              onPin={() => pin(extension)}
              platform={preferences.platform ?? hostPlatform ?? manager.platform}
              onPlatform={(platform) => save({ ...preferences, platform })}
              previous={observations[selected.id]}
              onChecked={(snapshot) => {
                setObservations((current) => ({ ...current, [selected.id]: snapshot }));
                setHostPlatform(setupPlatform(snapshot.platform));
              }}
            />
          </Suspense>
        ) : selectedCommunity ? (
          <CommunityExtensionDetail
            entry={selectedCommunity}
            pinned={pinned(extension)}
            onPin={() => pin(extension)}
          />
        ) : (
          <section className="pp-panel">
            <h1>Extension not found.</h1>
            <p>Choose one of the supported tools in the store.</p>
          </section>
        )}
      </div>
    );
  const term = query.trim().toLowerCase();
  const tokens = term.split(/\s+/);
  const known = Object.values(tools);
  const complete = known.length === managedIds.length;
  const installed = known.filter((t) => t.canRemove).length;
  const capture =
    (!group || group === 'Media') &&
    (filter === 'All' || filter === 'Setup') &&
    tokens.every((token) =>
      'browser extension helper chrome edge capture media download images video tab devtools requests website desktop'.includes(
        token
      )
    );
  function rank(entry: LibraryEntry) {
    if (term && (entry.id === term || entry.name.toLowerCase() === term)) return -3;
    if (term && (entry.id.startsWith(term) || entry.name.toLowerCase().startsWith(term))) return -2;
    if (pinned(entry.id)) return -1;
    const pick = picks.indexOf(entry.id);
    return pick < 0 ? picks.length : pick;
  }
  const visible = library
    .filter(
      (entry) =>
        (!group || entry.group === group) &&
        (filter === 'All' ||
          (filter === 'Managed' && entry.managed) ||
          (filter === 'Installed' &&
            (tools[entry.id]?.canRemove ||
              (operation?.action === 'remove' && operation.id === entry.id))) ||
          (filter === 'Setup' && !entry.managed) ||
          (filter === 'Pinned' && pinned(entry.id))) &&
        matchesTool(entry, tokens)
    )
    .sort((a, b) => rank(a) - rank(b));
  function resetScroll() {
    if (container.current) container.current.scrollTop = 0;
  }
  function clear() {
    setQuery('');
    setGroup('');
    setFilter('All');
    resetScroll();
    container.current?.querySelector('input')?.focus();
  }
  return (
    <div className="pp-extensions pp-extension-library" ref={container}>
      <PageHeader>
        <div>
          <h1>Extension store</h1>
        </div>
        <details className="pp-extensions-base" aria-label="Included base tools">
          <summary>Built-in tools</summary>
          <div className="pp-extension-actions">
            <Link to="/protocols">Inspect an API</Link>
            <Link to="/network/local">See nearby devices</Link>
            <Link to="/network/packets" search={{ mode: 'file' }}>
              Read a packet file
            </Link>
            <Link to="/downloader">Downloads</Link>
            <Link to="/files/local">Local transfer</Link>
            <Link to="/agents">AI agent activity</Link>
          </div>
        </details>
      </PageHeader>
      <div className="pp-extension-controls">
        <div className="pp-extension-actions pp-ext-toolbar">
          <label className="pp-ext-search">
            <Search aria-hidden="true" />
            <input
              type="search"
              aria-label="Search extensions"
              value={query}
              maxLength={128}
              placeholder="Find a tool or task"
              onChange={(event) => {
                setQuery(event.target.value);
                resetScroll();
              }}
            />
          </label>
          <select
            aria-label="Category"
            value={group}
            onChange={(event) => {
              setGroup(event.target.value);
              resetScroll();
            }}
          >
            <option value="">All categories</option>
            {groups.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
          <button
            type="button"
            title="Refresh local status"
            aria-label="Refresh local status"
            disabled={!!busy}
            onClick={() => void manager.request()}
          >
            <RefreshCw aria-hidden="true" />
          </button>
        </div>
        <div className="pp-extension-actions pp-ext-filters">
          {filters.map((name) => {
            const count =
              name === 'Installed' && complete
                ? installed
                : name === 'Pinned'
                  ? preferences.pinned.length
                  : undefined;
            return (
              <button
                type="button"
                key={name}
                aria-label={count === undefined ? name : `${name} (${count})`}
                aria-pressed={filter === name}
                onClick={() => {
                  setFilter(name);
                  resetScroll();
                }}
              >
                {name === 'Pinned' && <Pin aria-hidden="true" />}
                {name}
                {count !== undefined && <span>({count})</span>}
              </button>
            );
          })}
          <span role="status">
            {capture && !visible.length
              ? 'Browser helper'
              : `${visible.length} ${visible.length === 1 ? 'tool' : 'tools'}`}
          </span>
          {(term || group) && visible.length > 0 && (
            <button type="button" onClick={clear}>
              Reset
            </button>
          )}
        </div>
        <ManagementStatus manager={manager} />
        {!operation && manager.notice && (
          <p className="pp-ext-notice" role="status">
            {manager.notice}
          </p>
        )}
        {error}
      </div>
      {capture && <BrowserCapture />}
      <section className="pp-extension-grid" aria-label="Extensions">
        {visible.map((entry) => {
          const { id, name, guide, media, managed } = entry;
          const tool = tools[id];
          const observed = guide && observations[guide.id]?.extensions[0];
          const Icon = icons[id] ?? (guide || media ? icons[entry.group] : Terminal);
          const present =
            tool && (tool.status === 'installed' || tool.status === 'external' || included(tool));
          return (
            <article
              key={id}
              className="pp-extension-card"
              data-category={entry.group}
              aria-labelledby={`extension-${id}`}
            >
              <header>
                <Icon aria-hidden="true" />
                <h2 id={`extension-${id}`}>
                  {media ? (
                    <Link to="/downloader" search={{ mediaTool: media.id }} preload={false}>
                      {name}
                    </Link>
                  ) : (
                    <Link to="/extensions" search={{ extension: id }} preload={false}>
                      {name}
                    </Link>
                  )}
                  <span className={present ? 'pp-ext-present' : undefined}>
                    {statusLabel(entry, tool, observed?.status === 'detected')}
                    {tool?.version && tool.status !== 'external' && ` · ${tool.version}`}
                  </span>
                </h2>
                <PinExtension name={name} pinned={pinned(id)} onPin={() => pin(id)} />
              </header>
              <div>
                <p>{entry.description}</p>
                {tool?.canInstall && tool.helpers?.length ? (
                  <p>Includes {tool.helpers.map(toolName).join(' and ')}.</p>
                ) : null}
                {tool && ['invalid', 'incomplete', 'unavailable'].includes(tool.status) && (
                  <details>
                    <summary>
                      {tool.status === 'unavailable' ? 'Requirements' : 'How to fix'}
                    </summary>
                    <p>
                      {tool.message}{' '}
                      {media && tool.status === 'unavailable' && `Packages: ${media.platforms}.`}
                    </p>
                  </details>
                )}
              </div>
              <div className="pp-extension-actions">
                <LaunchTool entry={entry} installed={tool?.status === 'installed'} />
                {busy?.id === id ? (
                  <span className="pp-ext-size">
                    {busy.action === 'remove' ? 'Removing…' : 'Installing…'}
                  </span>
                ) : tool ? (
                  <>
                    {tool.canInstall && tool.installBytes > 0 && (
                      <span className="pp-ext-size" title={`Pinned release ${tool.version}`}>
                        {formatBytes(tool.installBytes)}
                      </span>
                    )}
                    <ManagedActions
                      key={tool.status}
                      compact
                      tool={tool}
                      name={name}
                      manager={manager}
                    />
                  </>
                ) : (
                  managed &&
                  known.length > 0 &&
                  !operation && (
                    <button type="button" onClick={() => void manager.request()}>
                      Refresh status
                    </button>
                  )
                )}
              </div>
            </article>
          );
        })}
      </section>
      {!visible.length && !busy && !capture && (
        <div className="pp-panel">
          <h2>
            {filter === 'Installed' && !installed
              ? complete
                ? 'No installed tools to remove.'
                : 'Refresh to check installed tools.'
              : filter === 'Pinned' && !preferences.pinned.length
                ? 'Pin tools to keep them here.'
                : 'No matching extensions.'}
          </h2>
          <button type="button" onClick={clear}>
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}

function LaunchTool({ entry, installed }: { entry: LibraryEntry; installed: boolean }) {
  const { id, media, guide, managed, name } = entry;
  if (media)
    return (
      <Link
        to="/downloader"
        search={{ mediaTool: media.id }}
        preload={false}
        aria-label={`Open ${name} in Files`}
      >
        Open in Files
      </Link>
    );
  return (
    <>
      {guide?.route && (
        <Link
          to={guide.route}
          search={id === 'wireshark' ? { mode: 'live' } : {}}
          aria-label={guide.openLabel}
          preload={false}
        >
          Open
        </Link>
      )}
      {id === 'nmap' && (
        <Link to="/network/map" hash="import-nmap-xml" preload={false} aria-label="Open XML import">
          Import XML
        </Link>
      )}
      {id === 'wireshark' && (
        <Link
          to="/network/packets"
          search={{ mode: 'file' }}
          preload={false}
          aria-label="Open packet reader"
        >
          Read file
        </Link>
      )}
      {id === 'openssl' && (
        <Link to="/network/diagnostics" search={{ mode: 'tls' }} preload={false}>
          Check TLS
        </Link>
      )}
      {(id === 'codex' ||
        id === 'claude-code' ||
        id === 'gemini-cli' ||
        id === 'opencode' ||
        id === 'lm-studio') && (
        <Link to="/agents" search={{ client: id }} preload={false}>
          Configure
        </Link>
      )}
      <Link to="/extensions" search={{ extension: id }} preload={false}>
        {managed
          ? installed && !guide?.route
            ? 'Use in terminal'
            : 'Details'
          : id === 'chatgpt'
            ? 'Guide'
            : 'Set up'}
      </Link>
    </>
  );
}
