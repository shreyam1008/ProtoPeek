import { Link, useSearch } from '@tanstack/react-router';
import {
  Box,
  Download,
  Globe2,
  Network,
  Pin,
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
import { states, useCompanions } from './use-companions';
import './extensions.css';

const ExtensionDetails = lazy(() => import('./ExtensionDetails'));
const groups = [...new Set(library.map((entry) => entry.group))];
const icons: Record<string, typeof Search> = {
  'Connect & publish': Network,
  'Transfer files': Download,
  Media: Download,
  'Containers & clusters': Box,
  'AI & agents': Server,
  'Inspect traffic & services': Globe2,
};

export function Extensions() {
  const { extension } = useSearch({ from: '/extensions' });
  const [preferences, setPreferences] = useState(readExtensionPreferences);
  const [preferenceError, setPreferenceError] = useState('');
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [filter, setFilter] = useState('All');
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
          ← Extension library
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
            <p>Choose one of the supported tools in the library.</p>
          </section>
        )}
      </div>
    );
  const tokens = query.trim().toLowerCase().split(/\s+/);
  const known = Object.values(tools);
  const complete = known.length === managedIds.length;
  const installed = known.filter((t) => t.canRemove).length;
  const capture =
    (!group || group === 'Media') &&
    (filter === 'All' || filter === 'Setup') &&
    tokens.every((token) =>
      'browser extension helper chrome edge capture media download images video tab'.includes(token)
    );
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
    .sort((a, b) => Number(pinned(b.id)) - Number(pinned(a.id)));
  function resetScroll() {
    if (container.current) container.current.scrollTop = 0;
  }
  return (
    <div className="pp-extensions pp-extension-library" ref={container}>
      <PageHeader>
        <div>
          <h1>Extension library</h1>
          <p>Get verified tools on demand.</p>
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
        <div className="pp-extension-actions">
          <label className="pp-ext-search">
            <Search aria-hidden="true" />
            <input
              type="search"
              aria-label="Search extensions"
              value={query}
              maxLength={128}
              placeholder="Search by tool or task"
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
          {['All', 'Managed', 'Installed', 'Setup', 'Pinned'].map((name) => (
            <button
              type="button"
              key={name}
              aria-pressed={filter === name}
              onClick={() => {
                setFilter(name);
                resetScroll();
              }}
            >
              {name === 'Pinned' && <Pin aria-hidden="true" />}
              {name}
              {name === 'Installed' && complete
                ? ` (${installed})`
                : name === 'Pinned'
                  ? ` (${preferences.pinned.length})`
                  : ''}
            </button>
          ))}
          <span role="status">
            {capture && !visible.length
              ? 'Browser helper'
              : `${visible.length} of ${library.length} tools`}
          </span>
        </div>
        {(!operation?.action || !visible.some(({ id }) => id === operation.id)) && (
          <ManagementStatus manager={manager} />
        )}
        {error}
      </div>
      {capture && <BrowserCapture />}
      <section className="pp-extension-grid" aria-label="Extension library">
        {visible.map((entry) => {
          const { id, name, guide, media, managed } = entry;
          const tool = tools[id];
          const observed = guide && observations[guide.id]?.extensions[0];
          const Icon = guide || media ? icons[entry.group] : Terminal;
          const present =
            tool && (tool.status === 'installed' || tool.status === 'external' || included(tool));
          return (
            <article key={id} className="pp-extension-card" aria-labelledby={`extension-${id}`}>
              <Icon aria-hidden="true" />
              <div>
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
                    {tool
                      ? included(tool)
                        ? 'Included'
                        : tool.status === 'available'
                          ? media
                            ? 'Media'
                            : guide?.route
                              ? 'Connector'
                              : 'CLI'
                          : states[tool.status]
                      : managed
                        ? 'Managed'
                        : id === 'chatgpt'
                          ? 'Web'
                          : observed?.status === 'detected'
                            ? 'Detected'
                            : 'System setup'}
                  </span>
                </h2>
                <p>{entry.description}</p>
                {tool?.canInstall && tool.helpers?.length ? (
                  <p>Includes {tool.helpers.map(toolName).join(' and ')}.</p>
                ) : null}
                {tool && ['invalid', 'incomplete', 'unavailable'].includes(tool.status) && (
                  <p>
                    {tool.message}{' '}
                    {media && tool.status === 'unavailable' && `Packages: ${media.platforms}.`}
                  </p>
                )}
                {!busy && manager.failed?.id === id && <ManagementStatus manager={manager} />}
              </div>
              <div className="pp-extension-actions">
                <LaunchTool entry={entry} installed={tool?.status === 'installed'} />
                {busy?.id === id ? (
                  <ManagementStatus manager={manager} />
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
              <PinExtension name={name} pinned={pinned(id)} onPin={() => pin(id)} />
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
              : 'No matching extensions.'}
          </h2>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setGroup('');
              setFilter('All');
              container.current?.querySelector('input')?.focus();
            }}
          >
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
