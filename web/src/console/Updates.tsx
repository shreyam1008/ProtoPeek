import { CheckCircle2, Download, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { csrfToken, fetchJSON } from './api';
import { formatBytes } from './format-bytes';
import { ProtoPeekMark } from './ProtoPeekMark';
import { PageHeader } from './shell/PageHeader';
import './updates.css';

export type UpdateState = {
  installation: {
    version: string;
    revision: string;
    channel: string;
    os: string;
    arch: string;
    executable: string;
    manager: string;
    canUpdate: boolean;
    reason: string;
    commands: string[];
    notes?: string;
  };
  plan: {
    id: string;
    channel: string;
    version: string;
    revision: string;
    url: string;
    available: boolean;
    checkedAt: string;
    archive: string;
    size: number;
    notes?: string;
  } | null;
  phase: string;
  downloaded?: number;
  error: string;
  restartRequired: boolean;
  notice: string;
};

const phases: Record<string, string> = {
  checking: 'Checking GitHub releases…',
  preparing: 'Preparing the update…',
  downloading: 'Downloading…',
  verifying: 'Verifying both commands…',
  installing: 'Installing…',
};

function request(path: string, signal: AbortSignal, body?: unknown) {
  const init: RequestInit = { signal, cache: 'no-store' };
  if (body === undefined) {
    init.headers = { 'x-protopeek-csrf-token': csrfToken() };
  } else {
    init.method = 'POST';
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  return fetchJSON<UpdateState>(`api/update/${path}`, init);
}

type Action = 'check' | 'update' | 'apply';
async function perform(
  action: Action,
  channel: string,
  id: string | undefined,
  signal: AbortSignal
) {
  if (action !== 'apply') {
    const checked = await request('check', signal, { channel });
    if (
      action === 'check' ||
      !checked.plan?.available ||
      !checked.installation.canUpdate ||
      checked.restartRequired
    )
      return checked;
    // The shortcut only follows the installed channel. Changing channels
    // requires the named version button on an explicitly checked preview.
    if (
      checked.phase !== 'checked' ||
      checked.plan.channel !== channel ||
      checked.installation.channel !== channel ||
      !checked.plan.id
    ) {
      throw new Error('Release channel changed. Check for updates again.');
    }
    id = checked.plan.id;
  }
  signal.throwIfAborted();
  return request('apply', signal, { id, confirm: true });
}

// Keep one user-initiated operation alive across route changes. Only a visible
// Updates view samples progress, and a completed operation retains no listener.
type Task = {
  action: Action;
  channel: string;
  initial: UpdateState;
  abort: AbortController;
  result: Promise<UpdateState>;
};
let pending: Task | undefined;

function useUpdate() {
  const [task, setTask] = useState<Task | 'read' | null>(pending ?? 'read');
  const [state, setState] = useState(pending?.initial);
  const [error, setError] = useState('');
  const [channel, setChannel] = useState(pending?.channel ?? '');
  const operation = task === 'read' ? null : task;
  const active = !!operation || !!phases[state?.phase ?? ''];

  useEffect(() => {
    if (!task) return;
    const reader = new AbortController();
    const { signal } = reader;
    const result = task === 'read' ? request('state', signal) : task.result;
    void result
      .then(
        (value) => {
          if (signal.aborted) return;
          setState(value);
          setChannel(
            (current) =>
              current ||
              (value.restartRequired && value.plan?.channel) ||
              value.installation.channel
          );
          setError(value.phase === 'failed' ? value.error : '');
        },
        async (cause) => {
          if (signal.aborted) return;
          setError(
            task !== 'read' && task.abort.signal.aborted
              ? task.action === 'check'
                ? 'Update check cancelled.'
                : 'Cancellation requested.'
              : cause instanceof Error
                ? cause.message
                : 'Could not read the update status.'
          );
          if (task === 'read') return;
          try {
            const value = await request('state', signal);
            if (!signal.aborted) {
              setState(value);
              setChannel((current) => current || value.installation.channel);
            }
          } catch {
            if (!signal.aborted) setState(undefined);
          }
        }
      )
      .finally(() => {
        if (!signal.aborted) setTask(null);
      });
    return () => reader.abort();
  }, [task]);

  useEffect(() => {
    if (!active) return;
    const reader = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    async function sample() {
      try {
        const value = await request('state', reader.signal);
        if (reader.signal.aborted) return;
        failures = 0;
        if (!operation || phases[value.phase]) {
          setState(value);
          setChannel((current) => current || value.plan?.channel || value.installation.channel);
        }
        if (!operation && !phases[value.phase]) {
          setError(value.phase === 'failed' ? value.error : '');
          return;
        }
      } catch {
        if (reader.signal.aborted) return;
        if (++failures === 3) {
          if (!operation) {
            setState(undefined);
            setError('Lost contact with ProtoPeek. Recheck the installation.');
          }
          return;
        }
      }
      timer = setTimeout(sample, 750);
    }
    timer = setTimeout(sample, 450);
    return () => {
      reader.abort();
      clearTimeout(timer);
    };
  }, [active, operation]);

  function run(action: Action) {
    if (pending || active || !state || state.restartRequired) return;
    const abort = new AbortController();
    const result = perform(action, channel, state.plan?.id, abort.signal);
    const initial = { ...state, phase: action === 'apply' ? 'preparing' : 'checking' };
    pending = { action, channel, initial, abort, result };
    const clear = () => {
      if (pending?.abort === abort) pending = undefined;
    };
    void result.then(clear, clear);
    setTask(pending);
    setError('');
    setState(initial);
  }
  return {
    state,
    active,
    task: operation,
    error,
    channel,
    setChannel,
    run,
    retry: () => {
      setError('');
      setTask('read');
    },
  };
}

function Command({ text }: { text: string }) {
  const [label, setLabel] = useState('Copy');
  return (
    <div className="updates-command">
      <code>{text}</code>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setLabel('Copied');
          } catch {
            setLabel('Select and copy');
          }
        }}
      >
        {label}
      </button>
    </div>
  );
}

function Notes({ notes }: { notes: string }) {
  const items = [...new Set(notes.split(/\n+/).filter(Boolean))];
  const list = (lines: string[]) =>
    lines.map((line) => <p key={line}>{line.replace(/^- /, '')}</p>);
  return (
    <div className="updates-notes">
      {list(items.slice(0, 3))}
      {items.length > 3 && (
        <details>
          <summary>Show all changes</summary>
          {list(items.slice(3))}
        </details>
      )}
    </div>
  );
}

export function Updates() {
  const { state, active, task, error, channel, setChannel, run, retry } = useUpdate();
  const installed = state?.installation;
  const plan = state?.plan?.channel === channel ? state.plan : null;
  const switching = installed?.channel !== channel;
  const canInstall = installed?.canUpdate && (plan?.available || (!switching && !plan));
  const command = `pp update${switching ? ` --channel ${channel}` : ''}`;
  const changes = plan?.notes || installed?.notes;
  return (
    <div className="updates-workspace">
      <PageHeader>
        <h1>Updates</h1>
      </PageHeader>
      <div className="updates-content">
        {error && (
          <div className="updates-error" role="alert">
            {error}
            {!state && (
              <button type="button" onClick={retry}>
                Retry
              </button>
            )}
          </div>
        )}
        {!state && !error && <p role="status">Reading the local installation…</p>}
        {state && installed && (
          <>
            <section className="updates-card" aria-label="Installed version">
              <div className="updates-title">
                <ProtoPeekMark />
                <div>
                  <h2>ProtoPeek {installed.version}</h2>
                  <p>
                    {installed.channel}
                    {installed.channel !== 'stable' &&
                      installed.revision &&
                      ` ${installed.revision.slice(0, 12)}`}
                    {' · '}
                    {installed.os} / {installed.arch} · {installed.manager}
                  </p>
                </div>
              </div>
              {state.restartRequired ? (
                <div className="updates-done" role="status">
                  <h3>
                    <CheckCircle2 size={18} /> Update installed · restart required
                  </h3>
                  <p>
                    Finish active work, then quit ProtoPeek and launch it again
                    {state.phase === 'installed' && plan ? ` to use ${plan.version}` : ''}. If you
                    started it in a terminal, press Ctrl+C there and rerun your launch command.{' '}
                    Reloading this browser tab alone won’t restart the server.
                  </p>
                  {state.notice && <p>{state.notice}</p>}
                </div>
              ) : (
                <>
                  {!installed.canUpdate && (
                    <div>
                      <p>{installed.reason}</p>
                      {installed.commands.map((text) => (
                        <Command key={text} text={text} />
                      ))}
                    </div>
                  )}
                  <label className="updates-channel">
                    Release channel
                    <select
                      value={channel}
                      disabled={active}
                      onChange={(e) => setChannel(e.target.value)}
                    >
                      <option value="stable">Stable</option>
                      <option value="nightly">Nightly preview</option>
                      <option value="edge">Edge (legacy preview)</option>
                    </select>
                  </label>
                  {channel !== 'stable' && (
                    <p>
                      {channel === 'nightly'
                        ? 'Nightly is a manually refreshed preview. It may be less stable.'
                        : 'Edge is a legacy prerelease. Nightly is the current preview.'}
                    </p>
                  )}
                  {switching && (
                    <p>
                      Switching channels may change available features. Check the release first.
                    </p>
                  )}
                  {active ? (
                    <div role="status" className="updates-progress">
                      <div className="updates-actions">
                        <strong>
                          {state.phase === 'downloading' && plan
                            ? `Downloading ${plan.version}…`
                            : (phases[state.phase] ?? 'Checking…')}
                        </strong>
                        {task && state.phase !== 'installing' && (
                          <button type="button" onClick={() => task.abort.abort()}>
                            Cancel
                          </button>
                        )}
                      </div>
                      {state.phase === 'downloading' && state.plan && (
                        <>
                          <progress
                            aria-label="Update download"
                            value={state.downloaded ?? 0}
                            max={state.plan.size}
                          />
                          {formatBytes(state.downloaded ?? 0)} of {formatBytes(state.plan.size)}
                        </>
                      )}
                    </div>
                  ) : (
                    <>
                      {plan && (
                        <div role="status">
                          <h3>
                            {plan.available
                              ? `Update available: ${plan.version}`
                              : 'You’re up to date'}
                          </h3>
                          <p>
                            {plan.revision && `${plan.revision.slice(0, 12)} · `}
                            {formatBytes(plan.size)} · Checked{' '}
                            {new Date(plan.checkedAt).toLocaleString()}
                          </p>
                        </div>
                      )}
                      <div className="updates-actions">
                        {canInstall && (
                          <button
                            type="button"
                            className="updates-primary"
                            onClick={() => run(plan ? 'apply' : 'update')}
                          >
                            <Download size={16} />{' '}
                            {plan ? `Install ProtoPeek ${plan.version}` : 'Update now'}
                          </button>
                        )}
                        <button type="button" onClick={() => run('check')}>
                          <RefreshCw size={15} /> Check for updates
                        </button>
                      </div>
                      <p>
                        {canInstall
                          ? 'Updates protopeek and pp after SHA-256 verification. Restart when ready.'
                          : 'Checking contacts GitHub without installing.'}
                      </p>
                    </>
                  )}
                </>
              )}
            </section>
            <section className="updates-card" aria-label="Changelog">
              <div className="updates-actions">
                <h2>
                  What’s new{changes ? ` in ${plan?.notes ? plan.version : installed.version}` : ''}
                </h2>
                <a
                  href={
                    plan?.url ?? 'https://github.com/shreyam1008/ProtoPeek/blob/master/CHANGELOG.md'
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  {plan ? 'Release notes ↗' : 'Full changelog ↗'}
                </a>
              </div>
              {changes ? (
                <Notes key={changes} notes={changes} />
              ) : (
                <p>Check for updates to read the latest release notes here.</p>
              )}
            </section>
            <details className="updates-card">
              <summary>Installation &amp; CLI</summary>
              <p>
                <code>{installed.executable}</code>
              </p>
              {installed.canUpdate && !state.restartRequired && (
                <Command text={command} key={command} />
              )}
              <Command text={`${command} --changelog`} key={`${command}-notes`} />
              <p>
                Use <code>pp update --current</code> offline, or <code>--check</code> to check only.
              </p>
            </details>
          </>
        )}
      </div>
    </div>
  );
}
