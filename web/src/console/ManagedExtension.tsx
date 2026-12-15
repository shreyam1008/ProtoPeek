import { Link } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { formatBytes } from './format-bytes';
import { type Companion, states, useCompanions } from './use-companions';

type Manager = ReturnType<typeof useCompanions>;

export function included(tool: Companion) {
  return tool.id === 'aria2' && tool.status === 'available' && !tool.installBytes;
}

export function ManagedActions({
  tool,
  name,
  manager,
  compact = false,
}: {
  tool: Companion;
  name: string;
  manager: Manager;
  compact?: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const remove = useRef<HTMLButtonElement>(null);
  const approve = useRef<HTMLButtonElement>(null);
  const previous = useRef(false);
  const { id, status } = tool;
  const { busy, request } = manager;
  useEffect(() => {
    if (confirm) approve.current?.focus();
    else if (previous.current) remove.current?.focus();
    previous.current = confirm;
  }, [confirm]);
  if (confirm && tool.canRemove)
    return (
      <span className="pp-extension-actions">
        Remove {name}
        {id === 'aria2' ? ' cache' : ''}?
        <button
          type="button"
          ref={approve}
          disabled={!!busy}
          onClick={() => {
            setConfirm(false);
            void request(id, 'remove');
          }}
        >
          Confirm remove
        </button>
        <button type="button" onClick={() => setConfirm(false)}>
          Cancel
        </button>
      </span>
    );
  const verb =
    status === 'invalid' || status === 'incomplete'
      ? 'Repair'
      : included(tool)
        ? 'Prepare'
        : id === 'yt-dlp' && (status === 'installed' || status === 'external')
          ? 'Get helpers'
          : 'Get';
  return (
    <>
      {tool.canInstall && !(compact && included(tool)) && (
        <button
          type="button"
          className="pp-button-primary"
          disabled={!!busy}
          aria-label={`${verb} ${name}`}
          onClick={() => void request(id, 'install')}
        >
          {verb}
          {!compact && ` ${name}`}
        </button>
      )}
      {tool.canRemove && (
        <button
          type="button"
          disabled={!!busy}
          ref={remove}
          aria-label={`Remove ${name}${id === 'aria2' ? ' cache' : ''}`}
          onClick={() => setConfirm(true)}
        >
          Remove{id === 'aria2' ? ' cache' : !compact && ` ${name}`}
        </button>
      )}
    </>
  );
}

export function ManagementStatus({ manager }: { manager: Manager }) {
  const { busy, error, failed, stop, request } = manager;
  if (busy)
    return (
      <div className="pp-extension-actions" role="status">
        {busy.action
          ? `${busy.action === 'install' ? 'Installing' : 'Removing'} ${busy.id}…`
          : 'Checking local tools…'}
        <button type="button" onClick={stop}>
          {busy.action === 'install' ? 'Cancel download' : 'Stop waiting'}
        </button>
      </div>
    );
  if (!error) return null;
  return (
    <div className="pp-extension-actions" role="alert">
      {failed?.action ? `${failed.id}: ${error}` : error}
      {failed?.action === 'remove' && failed.id === 'aria2' && (
        <Link to="/settings" search={{ section: 'downloads' }}>
          Open Downloader settings
        </Link>
      )}
      {failed?.action === 'remove' && failed.id === 'cloudflared' && (
        <Link to="/extensions/publish">Open sharing sessions</Link>
      )}
      <button type="button" onClick={() => void request()}>
        Check companion status
      </button>
    </div>
  );
}

export function ManagedExtension({ id, name = id }: { id: string; name?: string }) {
  const manager = useCompanions(id);
  const tool = manager.tools[id];
  const [notice, setNotice] = useState('');
  function copiable(text: string, label: string) {
    return (
      <div className="pp-extension-actions">
        <code>{text}</code>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setNotice(`${label} copied.`);
            } catch {
              setNotice('Select and copy the text.');
            }
          }}
        >
          Copy {label.toLowerCase()}
        </button>
      </div>
    );
  }
  return (
    <section
      className="pp-panel pp-managed-extension"
      tabIndex={-1}
      aria-label="Optional managed companion"
    >
      <ManagementStatus manager={manager} />
      {tool && (
        <>
          <div className="pp-extension-actions" aria-live="polite">
            <strong>{included(tool) ? 'Included' : states[tool.status]}</strong>
            {tool.version}
            {tool.canInstall && tool.installBytes > 0 && (
              <a href={tool.sourceUrl} target="_blank" rel="noreferrer">
                Download {formatBytes(tool.installBytes)} · pinned release
              </a>
            )}
            <ManagedActions key={tool.status} tool={tool} name={name} manager={manager} />
            {!manager.busy && (
              <button type="button" onClick={() => void manager.request()}>
                Refresh status
              </button>
            )}
          </div>
          <p>
            {tool.message} {tool.canInstall && !tool.installBytes && 'No download is needed.'}
          </p>
          {id === 'aria2' && included(tool) && (
            <p>
              Included in ProtoPeek. No cache to remove yet. After first use, stop Downloads to
              remove the extracted copy.{' '}
              <Link to="/settings" search={{ section: 'downloads' }}>
                Use built-in HTTP only
              </Link>
            </p>
          )}
          {tool.path && (
            <>
              <p>Run in a terminal on this host. PATH stays unchanged.</p>
              {copiable(`pp extensions run ${id} --help`, 'Command')}
            </>
          )}
          <details>
            <summary>Manage in the terminal</summary>
            {copiable(`pp extensions status ${id}`, 'Status command')}
            {tool.canInstall && copiable(`pp extensions install ${id}`, 'Install command')}
            {tool.canRemove && copiable(`pp extensions remove ${id}`, 'Remove command')}
          </details>
          {tool.recoveryPath && <p>Expected path on the ProtoPeek host</p>}
          {(tool.path || tool.recoveryPath) &&
            copiable(tool.path || tool.recoveryPath || '', 'Path')}
          {notice && <p role="status">{notice}</p>}
        </>
      )}
    </section>
  );
}
