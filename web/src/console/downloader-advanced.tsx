import { Link } from '@tanstack/react-router';
import { Plus, Trash2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { formatBytes } from './format-bytes';
import {
  type TransferHostConfigPatch,
  type TransferRequestHeader,
  type TransferSnapshot,
  transferHealthLabel,
} from './transfer-api';
import './downloader-advanced.css';

export type FileOptions = {
  outputName: string;
  sha256: string;
  jobUserAgent: string;
  headers: (TransferRequestHeader & { id: number })[];
};
type Options = {
  options: FileOptions;
  set: (options: FileOptions) => void;
  multiple: boolean;
  userAgent?: string;
};
type Engine = {
  snapshot: TransferSnapshot;
  disabled: boolean;
  unavailable: boolean;
  live: boolean;
  setLive: (live: boolean) => void;
  queueControl: ReactNode;
  save: (patch: TransferHostConfigPatch) => void;
};
type Preserved = {
  partials: TransferSnapshot['preservedPartials'];
  disabled: boolean;
  copy: (path: string) => Promise<boolean>;
  forget: (path: string) => void;
};

let nextHeaderID = 1;

export default function DownloadOptions(props: Options | Engine | Preserved) {
  if ('snapshot' in props) return <EngineChoice {...props} />;
  if ('partials' in props) return <PreservedFiles {...props} />;
  const { options, set, multiple, userAgent } = props;
  const { headers } = options;
  function change(next: FileOptions['headers']) {
    set({ ...options, headers: next });
  }
  return (
    <div className="pp-download-options pp-download-advanced-grid">
      {multiple && (
        <p className="pp-advanced-note" role="status">
          File name and checksum are for single links only.
        </p>
      )}
      {(
        [
          ['outputName', 'Output file name', 255, 'artifact.tar.gz'],
          ['sha256', 'Expected SHA-256', 64, '64 hexadecimal characters'],
          ['jobUserAgent', 'User-Agent override', 256, userAgent || 'ProtoPeek'],
        ] as const
      ).map(([key, label, max, placeholder]) => (
        <label key={key}>
          {label}
          <input
            autoComplete="off"
            spellCheck={false}
            maxLength={max}
            disabled={multiple && key !== 'jobUserAgent'}
            placeholder={placeholder}
            value={options[key]}
            onChange={(event) => set({ ...options, [key]: event.target.value })}
          />
        </label>
      ))}
      <section className="pp-advanced-headers">
        <div className="pp-advanced-heading">
          <div>
            <strong>Request headers</strong>
            <small>Values are masked, then kept privately on this device for retries.</small>
          </div>
          <button
            type="button"
            className="pp-header-add"
            disabled={headers.length >= 16}
            onClick={() => change([...headers, { id: nextHeaderID++, name: '', value: '' }])}
          >
            <Plus aria-hidden="true" />
            Add header
          </button>
        </div>
        <div className="pp-header-list">
          {headers.map((header, index) => (
            <div className="pp-header-row" key={header.id}>
              {(['name', 'value'] as const).map((key) => (
                <label key={key}>
                  Header {index + 1} {key}
                  <input
                    type={key === 'value' ? 'password' : 'text'}
                    autoComplete={key === 'value' ? 'new-password' : 'off'}
                    spellCheck={false}
                    maxLength={key === 'value' ? 4096 : 128}
                    placeholder={key === 'value' ? 'Masked value' : 'Authorization'}
                    value={header[key]}
                    onChange={(event) =>
                      change(
                        headers.map((h) => (h === header ? { ...h, [key]: event.target.value } : h))
                      )
                    }
                  />
                </label>
              ))}
              <button
                type="button"
                className="pp-header-remove"
                onClick={() => change(headers.filter((h) => h !== header))}
                aria-label={`Remove header ${index + 1}`}
              >
                <Trash2 aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function EngineChoice({
  snapshot,
  disabled,
  unavailable,
  live,
  setLive,
  queueControl,
  save,
}: Engine) {
  const { health, config } = snapshot;
  const { builtInOnly, aria2Path: path } = config;
  const [draft, setDraft] = useState(path);
  const canRequire = !disabled && !!draft.trim() && (builtInOnly || draft.trim() !== path);
  const requireAria = (aria2Path: string) =>
    save({ aria2Path, builtInOnly: builtInOnly ? false : undefined });
  return (
    <section className="pp-engine-options" aria-label="Download engine">
      <div>
        <strong>{transferHealthLabel(unavailable ? 'unavailable' : health.status)}</strong>
        {!unavailable && health.status !== 'unavailable' && (
          <span>
            {health.engine === 'native'
              ? 'Built-in engine · one connection per transfer'
              : health.engine === 'aria2'
                ? `aria2 ${health.engineVersion} · up to ${config.maxConnectionsPerHost} connections per host`
                : health.ready
                  ? 'Engine not reported'
                  : builtInOnly
                    ? 'Built-in HTTP only · aria2 is off.'
                    : path
                      ? `aria2 configured · ${path}`
                      : 'Automatic · New queues use aria2 when available, otherwise built-in HTTP(S).'}
          </span>
        )}
        {health.ready && queueControl}
      </div>
      {health.ready ? (
        <p>{health.binaryPath && `${health.binaryPath} · `}Stop before changing engines.</p>
      ) : (
        <div>
          <label htmlFor="aria2-executable">Custom aria2c</label>
          <input
            id="aria2-executable"
            disabled={disabled}
            value={draft}
            placeholder="aria2c or full executable path"
            maxLength={4096}
            spellCheck={false}
            autoComplete="off"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              if (!event.nativeEvent.isComposing && canRequire) requireAria(draft.trim());
            }}
          />
          <button type="button" disabled={!canRequire} onClick={() => requireAria(draft.trim())}>
            Require aria2
          </button>
          <button
            type="button"
            disabled={disabled || (!builtInOnly && !path)}
            onClick={() => requireAria('')}
          >
            Use automatic
          </button>
          <button
            type="button"
            disabled={disabled || builtInOnly}
            onClick={() => save({ builtInOnly: true })}
          >
            Use built-in HTTP only
          </button>
        </div>
      )}
      <div>
        <label>
          <input
            type="checkbox"
            checked={live}
            onChange={(event) => setLive(event.target.checked)}
          />{' '}
          Live progress
        </label>
        <Link to="/settings" search={{ section: 'downloads' }}>
          Download settings
        </Link>
        <Link to="/extensions" search={{ extension: 'aria2' }} target="_blank" rel="noopener">
          Manage aria2 ↗
        </Link>
      </div>
    </section>
  );
}

function PreservedFiles({ partials, copy, disabled, forget }: Preserved) {
  const [confirm, setConfirm] = useState('');
  const [notice, setNotice] = useState('');
  return (
    <details className="pp-panel pp-preserved-partials">
      <summary>Preserved partial files ({partials.length})</summary>
      <p>
        Retry kept these files in your download folders. ProtoPeek does not delete them. Check
        hidden files or reconnect missing drives, then refresh. Limit: 64 files.
      </p>
      <ul>
        {partials.map(({ path, sizeBytes }, index) => (
          <li key={path}>
            <code>{path}</code> · {formatBytes(sizeBytes)}
            <button
              type="button"
              aria-label={`Copy preserved file ${index + 1} path`}
              onClick={async () =>
                setNotice(
                  (await copy(path)) ? 'Path copied.' : 'Clipboard unavailable; select the path.'
                )
              }
            >
              Copy path
            </button>
            {confirm === path ? (
              <fieldset>
                <legend>Forget this record?</legend>
                <p>The file stays on disk and may still occupy storage.</p>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    forget(path);
                    setConfirm('');
                  }}
                >
                  Forget record only
                </button>
                <button type="button" onClick={() => setConfirm('')}>
                  Cancel
                </button>
              </fieldset>
            ) : (
              <button
                type="button"
                disabled={disabled}
                aria-label={`Forget preserved file ${index + 1} record`}
                onClick={() => setConfirm(path)}
              >
                Forget record
              </button>
            )}
          </li>
        ))}
      </ul>
      {notice && <small role="status">{notice}</small>}
    </details>
  );
}
