import {
  type KeyboardEvent,
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { EmptyState } from '@/console/shell/EmptyState';
import { PageHeader } from '@/console/shell/PageHeader';
import { modifierKeyLabel } from '@/shared/runtime';
import { AccessibleTabs } from './AccessibleTabs';
import { consumePendingHandoff } from './app/handoff-store';
import { beginProtocolRequest, type ReceiptOutcome } from './app/operation-receipts';
import type { CapnpPlanRow } from './CapnpAdvancedPanel';
import {
  type CapnpResult,
  type CapnpSchema,
  type CapnpSource,
  callCapnp,
  capnpCapabilities,
  loadCapnpSchema,
  readCapnpFiles,
} from './capnp-api';
import type { CapnpBindings, CapnpPlanStep } from './capnp-plan-api';
import { GraphButton } from './GraphButton';
import { ProtocolInfo } from './ProtocolInfo';
import { indentProtocolJSON } from './protocol-json';
import { shouldHandleWorkbenchShortcut } from './workbench-shortcut';
import './capnp.css';

type SchemaInput = { schemaBase64?: string; files?: CapnpSource[]; root?: string };
type WorkspacePane = { pane: 'request' | 'response'; focus?: boolean };
type MethodDraft = { params: string; bindings: CapnpBindings; rows: CapnpPlanRow[] };
type CallEvidence = MethodDraft & { result: CapnpResult; executionIdentity: string };
const methodKey = (method: { interfaceId: string; ordinal: number }) =>
  `${method.interfaceId}/${method.ordinal}`;

const AdvancedPanel = lazy(() =>
  import('./CapnpAdvancedPanel').then((module) => ({ default: module.CapnpAdvancedPanel }))
);
const ResponseEvidence = lazy(() => import('./CapnpResponseEvidence'));

export function CapnpWorkbench() {
  const [schema, setSchema] = useState<CapnpSchema | null>(null);
  const [input, setInput] = useState<SchemaInput | null>(null);
  const [selection, setSelection] = useState('');
  const [mobileView, setMobileView] = useState<WorkspacePane>({ pane: 'request' });
  const mobilePane = mobileView.pane;
  const [filter, setFilter] = useState('');
  const [address, setAddress] = useState('localhost:7000');
  const [transport, setTransport] = useState('tcp');
  const [timeout, setTimeoutValue] = useState('10');
  const [serverName, setServerName] = useState('');
  const [rootCaPem, setRootCaPem] = useState('');
  const [params, setParams] = useState('{}');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [bindings, setBindings] = useState<CapnpBindings>({});
  const [rows, setRows] = useState<CapnpPlanRow[]>([]);
  const drafts = useRef(new Map<string, MethodDraft>());
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [evidence, setEvidence] = useState<CallEvidence | null>(null);
  const result = evidence?.result;
  const [compiler, setCompiler] = useState<{ available: boolean; reason: string } | null>(null);
  const [sourceOpen, setSourceOpen] = useState(true);
  const [pastedSource, setPastedSource] = useState('');
  const active = useRef<AbortController | null>(null);
  const workspace = useRef<HTMLElement | null>(null);
  const requestInput = useRef<HTMLTextAreaElement | null>(null);
  const focusedView = useRef<WorkspacePane | null>(null);
  useLayoutEffect(() => {
    if (!mobileView.focus || focusedView.current === mobileView) return;
    if (mobileView.pane === 'request' && busy) return;
    focusedView.current = mobileView;
    if (mobileView.pane === 'request') {
      requestInput.current?.focus();
    } else {
      const tab = workspace.current?.querySelector<HTMLButtonElement>(
        '#capnp-mobile-pane-tab-response[aria-selected="true"]'
      );
      tab?.focus();
      tab?.scrollIntoView?.({ block: 'start' });
    }
  }, [busy, mobileView]);
  useEffect(() => {
    const pending = consumePendingHandoff('capnp-target-draft');
    if (pending) {
      setAddress(pending.draft.target.address);
      setTransport(pending.draft.target.tls ? 'tls' : 'tcp');
    }
    const controller = new AbortController();
    void capnpCapabilities(controller.signal)
      .then(setCompiler)
      .catch(() => {
        if (!controller.signal.aborted)
          setCompiler({
            available: false,
            reason:
              'Could not check the source compiler. You can still try loading a compiled .bin schema.',
          });
      });
    return () => {
      controller.abort();
      active.current?.abort();
      active.current = null;
    };
  }, []);
  const method = schema?.methods.find((item) => methodKey(item) === selection);
  const methods = useMemo(
    () =>
      schema?.methods.filter((item) =>
        `${item.interfaceName} ${item.name}`.toLowerCase().includes(filter.toLowerCase())
      ) ?? [],
    [schema, filter]
  );
  const bytes = useMemo(() => new TextEncoder().encode(params).length, [params]);
  const executionIdentity = useMemo(
    () => JSON.stringify([address, transport, timeout, serverName, rootCaPem]),
    [address, transport, timeout, serverName, rootCaPem]
  );

  function selectMethod(key: string) {
    if (key === selection || busy) return;
    const stored = drafts.current.get(key);
    drafts.current.delete(key);
    if (params !== '{}' || Object.keys(bindings).length || rows.length) {
      drafts.current.set(selection, { params, bindings, rows });
      const oldest = drafts.current.keys().next().value;
      if (drafts.current.size > 8 && oldest) drafts.current.delete(oldest);
    }
    setSelection(key);
    setParams(stored?.params ?? '{}');
    setBindings(stored?.bindings ?? {});
    setRows(stored?.rows ?? []);
    setAdvancedOpen(false);
    setEvidence(null);
    setError('');
    setMessage(stored ? 'Method draft restored from memory. Review before calling.' : '');
    setMobileView({ pane: 'request' });
  }

  function cancel() {
    active.current?.abort();
    active.current = null;
    setBusy('');
    setMessage(
      busy === 'Calling' || busy === 'Running plan'
        ? 'Cancelled. A request already delivered to the peer may have taken effect.'
        : 'Cancelled. No call was made.'
    );
  }
  async function chooseFiles(files: File[]) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setBusy('Reading files');
    setError('');
    setMessage('');
    try {
      const next = await readCapnpFiles(files);
      if (active.current !== controller) return;
      setInput(next);
      setSchema(null);
      setEvidence(null);
      drafts.current.clear();
      setRows([]);
      setParams('{}');
      setBindings({});
      setAdvancedOpen(false);
      setSelection('');
      setMobileView({ pane: 'request' });
    } catch (cause) {
      if (active.current === controller)
        setError(cause instanceof Error ? cause.message : 'Unable to read schema files.');
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy('');
      }
    }
  }
  async function load(next: SchemaInput | null = input) {
    if (!next || busy) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy('Loading schema');
    setError('');
    setMessage('');
    try {
      const loaded = await loadCapnpSchema(next, controller.signal);
      if (active.current !== controller) return;
      setSchema(loaded);
      drafts.current.clear();
      setEvidence(null);
      setSelection(loaded.methods[0] ? methodKey(loaded.methods[0]) : '');
      setFilter('');
      setMobileView({ pane: 'request' });
      setParams('{}');
      setBindings({});
      setRows([]);
      setAdvancedOpen(false);
      setSourceOpen(false);
      setMessage(
        loaded.methods.length
          ? `${loaded.methods.length} methods loaded. No connection has been made.`
          : 'Schema loaded, but it contains no RPC interfaces.'
      );
    } catch (cause) {
      if (active.current === controller)
        setError(cause instanceof Error ? cause.message : 'Schema loading failed.');
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy('');
      }
    }
  }
  async function send(steps?: CapnpPlanStep[]) {
    if (!schema || !method || busy || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(steps ? 'Running plan' : 'Calling');
    setError('');
    setMessage('');
    let finishRequest: ReturnType<typeof beginProtocolRequest> | undefined;
    let outcome: ReceiptOutcome = 'failed';
    let count = 0;
    try {
      const seconds = Number(timeout);
      if (!address.trim()) throw new Error('Enter an endpoint as host:port.');
      if (!Number.isFinite(seconds) || seconds < 0.1 || seconds > 30)
        throw new Error('Timeout must be 0.1–30 seconds.');
      const target = {
        schemaBase64: schema.schemaBase64,
        address: address.trim(),
        transport,
        serverName: transport === 'tls' ? serverName.trim() : '',
        rootCaPem: transport === 'tls' ? rootCaPem : '',
        timeoutMs: Math.round(seconds * 1000),
      };
      const plan = await import('./capnp-plan-api');
      if (active.current !== controller) return;
      const call = {
        interfaceId: method.interfaceId,
        ordinal: method.ordinal,
        params,
        ...bindings,
        methodTypes: method.implicitParameters?.length
          ? Array.from(
              { length: method.implicitParameters.length },
              (_, index) => bindings.methodTypes?.[index] ?? ''
            )
          : bindings.methodTypes,
      };
      if (steps) plan.encodeCapnpPlan({ ...target, steps });
      else plan.validateCapnpCall(call);
      setEvidence(null);
      setMobileView({ pane: 'response', focus: window.matchMedia?.('(max-width: 760px)').matches });
      finishRequest = beginProtocolRequest('capnp');
      const value = steps
        ? await plan.callCapnpPlan({ ...target, steps }, controller.signal)
        : await callCapnp(
            {
              ...target,
              ...call,
            },
            controller.signal
          );
      if (active.current === controller) {
        count = value.plan ? value.plan.steps.filter((step) => !step.error).length : 1;
        outcome = value.plan && !value.plan.completed ? (count ? 'partial' : 'failed') : 'success';
        setEvidence({ result: value, executionIdentity, params, bindings, rows });
        setMessage(
          value.plan
            ? value.plan.completed
              ? 'Call plan completed.'
              : 'Call plan stopped. Earlier sent calls may have taken effect.'
            : 'Call completed.'
        );
      }
    } catch (cause) {
      if (active.current === controller) {
        setError(cause instanceof Error ? cause.message : 'Call failed.');
        if (!finishRequest && !steps) {
          setMobileView({ pane: 'request', focus: true });
          if (method.implicitParameters?.length || method.typeParameters?.length)
            setAdvancedOpen(true);
        }
      }
    } finally {
      finishRequest?.({ outcome: controller.signal.aborted ? 'cancelled' : outcome, count });
      if (active.current === controller) {
        active.current = null;
        setBusy('');
      }
    }
  }
  function callShortcut(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== 'Enter' || (!event.ctrlKey && !event.metaKey)) return;
    const run = shouldHandleWorkbenchShortcut(event.nativeEvent, event.currentTarget);
    event.preventDefault();
    if (run) void send();
  }

  function format() {
    try {
      const text = indentProtocolJSON(params, 65536);
      if (!text || new TextEncoder().encode(text).length > 65536) {
        setError('Formatted JSON would exceed 64 KiB. The draft is unchanged.');
      } else {
        setParams(text);
        setError('');
      }
    } catch {
      setError('Request JSON is invalid.');
    }
    requestInput.current?.focus();
  }

  const changed =
    evidence &&
    (evidence.executionIdentity !== executionIdentity ||
      evidence.params !== params ||
      evidence.bindings !== bindings ||
      (result?.plan && evidence.rows !== rows));
  return (
    <div className="pp-capnp">
      <PageHeader className="pp-capnp-heading">
        <h1>Cap’n Proto</h1>
        <ProtocolInfo protocol="capnp" />
      </PageHeader>
      <aside className="pp-capnp-sidebar" aria-label="Cap’n Proto schema and methods">
        <details
          open={sourceOpen}
          onToggle={(event) => {
            if (event.target === event.currentTarget) setSourceOpen(event.currentTarget.open);
          }}
        >
          <summary>Schema {schema ? `· ${schema.nodeCount} nodes` : '· not loaded'}</summary>
          <label>
            Schema files
            <input
              aria-label="Cap’n Proto schema files"
              type="file"
              accept=".capnp,.bin"
              multiple
              disabled={Boolean(busy)}
              onChange={(event) => void chooseFiles(Array.from(event.target.files ?? []))}
            />
          </label>
          {input?.files ? (
            <label>
              Root file
              <select
                value={input.root}
                disabled={Boolean(busy)}
                onChange={(event) => setInput({ ...input, root: event.target.value })}
              >
                {input.files.map((file) => (
                  <option key={file.path} value={file.path}>
                    {file.path}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <button type="button" disabled={!input || Boolean(busy)} onClick={() => void load()}>
            Load selected schema
          </button>
          <details>
            <summary>Paste a source schema</summary>
            <label>
              Schema source
              <textarea
                aria-label="Cap’n Proto schema source"
                value={pastedSource}
                maxLength={512 * 1024}
                spellCheck={false}
                rows={8}
                onChange={(event) => setPastedSource(event.target.value)}
              />
            </label>
            <button
              type="button"
              disabled={!pastedSource.trim() || Boolean(busy)}
              onClick={() =>
                void load({
                  root: 'workbench.capnp',
                  files: [{ path: 'workbench.capnp', source: pastedSource }],
                })
              }
            >
              Compile pasted schema
            </button>
          </details>
          <small>
            {compiler?.available
              ? 'Source compiler available. RPC runtime is built in.'
              : compiler?.reason || 'Checking local compiler availability…'}
          </small>
          <details>
            <summary>Compiled schema help</summary>
            <p>
              For schemas with imports, compile them locally or upload the required source files
              together.
            </p>
            <code>capnp compile -o- service.capnp &gt; service.bin</code>
            <p>On Windows, use Command Prompt or PowerShell 7.4+ for binary redirection.</p>
            <p>
              Load the .bin file without installing a compiler on this computer. Schemas and request
              bodies stay in this session.
            </p>
            <a href="https://capnproto.org/install.html" target="_blank" rel="noreferrer">
              Official compiler setup
            </a>
          </details>
        </details>
        {schema ? (
          <>
            <label className="pp-capnp-method-search">
              Find a method
              <input
                type="search"
                value={filter}
                maxLength={128}
                onChange={(event) => setFilter(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key !== 'Enter' ||
                    event.nativeEvent.isComposing ||
                    event.repeat ||
                    event.ctrlKey ||
                    event.metaKey ||
                    event.altKey ||
                    event.shiftKey ||
                    busy ||
                    methods.length !== 1
                  )
                    return;
                  event.preventDefault();
                  selectMethod(methodKey(methods[0]));
                  setMobileView({ pane: 'request', focus: true });
                }}
              />
            </label>
            <label className="pp-capnp-mobile-method">
              Method
              <select
                aria-label="Cap’n Proto method"
                value={selection}
                disabled={Boolean(busy)}
                onChange={(event) => selectMethod(event.target.value)}
              >
                {schema.methods.map((item) => (
                  <option key={methodKey(item)} value={methodKey(item)}>
                    {item.interfaceName.split(':').pop()} · {item.name}
                  </option>
                ))}
              </select>
            </label>
            <nav aria-label="Cap’n Proto methods">
              {methods.map((item) => (
                <button
                  type="button"
                  key={methodKey(item)}
                  aria-label={`${item.interfaceName} ${item.name}`}
                  aria-current={selection === methodKey(item) ? 'true' : undefined}
                  disabled={Boolean(busy)}
                  onClick={() => selectMethod(methodKey(item))}
                >
                  <small title={item.interfaceName}>{item.interfaceName.split(':').pop()}</small>
                  <strong>{item.name}</strong>
                </button>
              ))}
            </nav>
            {!methods.length ? <p>No matching methods.</p> : null}
          </>
        ) : null}
      </aside>
      <section ref={workspace} className="pp-capnp-main" aria-label="Cap’n Proto call workspace">
        <form
          className="pp-capnp-connect"
          onKeyDown={callShortcut}
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <label className="pp-capnp-target">
            Endpoint
            <input
              aria-label="Cap’n Proto endpoint"
              value={address}
              maxLength={320}
              autoComplete="off"
              spellCheck={false}
              disabled={Boolean(busy)}
              onChange={(event) => setAddress(event.target.value)}
            />
          </label>
          <label>
            Transport
            <select
              value={transport}
              disabled={Boolean(busy)}
              onChange={(event) => setTransport(event.target.value)}
            >
              <option value="tcp">TCP · plaintext</option>
              <option value="tls">TLS · verified</option>
            </select>
          </label>
          <label>
            Timeout (s)
            <input
              aria-label="Cap’n Proto timeout"
              type="number"
              min="0.1"
              max="30"
              step="0.1"
              value={timeout}
              disabled={Boolean(busy)}
              onChange={(event) => setTimeoutValue(event.target.value)}
            />
          </label>
          {busy ? (
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                cancel();
              }}
            >
              Cancel {busy.toLowerCase()}
            </button>
          ) : (
            <button
              type="submit"
              disabled={!method}
              aria-label="Call method"
              aria-keyshortcuts="Control+Enter Meta+Enter"
            >
              Call method <kbd>{modifierKeyLabel()}↵</kbd>
            </button>
          )}
        </form>
        {schema && method ? (
          <details
            className="pp-capnp-tls"
            open={advancedOpen}
            onToggle={(event) => {
              if (event.target === event.currentTarget) setAdvancedOpen(event.currentTarget.open);
            }}
          >
            <summary>
              {method.typeParameters?.length || method.implicitParameters?.length
                ? 'Generic type bindings & capability plan'
                : 'Capability call plan & type bindings'}
            </summary>
            {advancedOpen ? (
              <Suspense fallback={<p>Loading advanced calls…</p>}>
                <AdvancedPanel
                  key={selection}
                  schema={schema}
                  method={method}
                  params={params}
                  bindings={bindings}
                  onBindingsChange={setBindings}
                  rows={rows}
                  onRowsChange={setRows}
                  onRun={(steps) => void send(steps)}
                  busy={Boolean(busy)}
                  executionIdentity={executionIdentity}
                  targetLabel={`${address.trim()} · ${transport === 'tls' ? 'verified TLS' : 'plaintext TCP'} · ${timeout}s total timeout`}
                />
              </Suspense>
            ) : null}
          </details>
        ) : null}
        {transport === 'tls' ? (
          <details className="pp-capnp-tls">
            <summary>TLS identity & custom CA</summary>
            <label>
              Server name override
              <input
                value={serverName}
                disabled={Boolean(busy)}
                maxLength={253}
                onChange={(event) => setServerName(event.target.value)}
              />
            </label>
            <label>
              Additional CA certificates (PEM)
              <textarea
                value={rootCaPem}
                disabled={Boolean(busy)}
                maxLength={32768}
                rows={4}
                spellCheck={false}
                onChange={(event) => setRootCaPem(event.target.value)}
              />
            </label>
            <small>Certificate and hostname verification stay enabled.</small>
          </details>
        ) : null}
        {error ? (
          <p role="alert" className="pp-capnp-error">
            {error}
          </p>
        ) : null}
        {busy || message ? (
          <p role="status" className="pp-capnp-status">
            {busy ? `${busy}…` : message}
          </p>
        ) : null}
        {method ? (
          <AccessibleTabs
            id="capnp-mobile-pane"
            label="Cap’n Proto workspace pane"
            tabs={[
              { value: 'request' as const, label: 'Request' },
              { value: 'response' as const, label: 'Response' },
            ]}
            value={mobilePane}
            onChange={(pane) => setMobileView({ pane })}
            className="pp-capnp-pane-tabs"
          />
        ) : null}
        {method ? (
          <div className="pp-capnp-editors">
            <section
              aria-label="Cap’n Proto request"
              role="tabpanel"
              aria-labelledby="capnp-mobile-pane-tab-request"
              id="capnp-mobile-pane-panel-request"
              className={mobilePane !== 'request' ? 'pp-capnp-pane-hidden' : undefined}
            >
              <header>
                <strong>{method.name}</strong>
                <small>
                  {method.interfaceId} / {method.ordinal}
                </small>
              </header>
              <details open={method.fields.length > 0}>
                <summary>Parameter fields · {method.fields.length}</summary>
                <p>
                  Omit fields to use schema defaults. Int64/UInt64 responses use exact strings; Data
                  uses base64. One field per union.
                </p>
                <dl>
                  {method.fields.map((field) => (
                    <div key={field.name}>
                      <dt>
                        {field.name}
                        {field.union ? ' (union)' : ''}
                      </dt>
                      <dd>{field.type}</dd>
                    </div>
                  ))}
                </dl>
              </details>
              <header>
                <label htmlFor="capnp-request">Request JSON</label>
                <small>{bytes.toLocaleString()} / 65,536 bytes</small>
                <GraphButton name="Cap’n Proto request" source={params} />
                <button type="button" onClick={format} disabled={Boolean(busy)}>
                  Format JSON
                </button>
              </header>
              <div className="pp-capnp-json">
                <textarea
                  id="capnp-request"
                  autoComplete="off"
                  onKeyDown={callShortcut}
                  ref={requestInput}
                  aria-label="Cap’n Proto request JSON"
                  value={params}
                  onChange={(event) => {
                    setParams(event.target.value);
                    setError('');
                  }}
                  maxLength={65536}
                  spellCheck={false}
                  disabled={Boolean(busy)}
                />
              </div>
            </section>
            <section
              aria-label="Cap’n Proto response"
              role="tabpanel"
              aria-labelledby="capnp-mobile-pane-tab-response"
              id="capnp-mobile-pane-panel-response"
              className={mobilePane !== 'response' ? 'pp-capnp-pane-hidden' : undefined}
            >
              {result ? (
                <Suspense fallback={<p>Loading response…</p>}>
                  <ResponseEvidence
                    key={result.observedAt}
                    result={result}
                    changed={Boolean(changed)}
                  />
                </Suspense>
              ) : (
                <>
                  <header>
                    <strong>Response</strong>
                    {busy === 'Calling' || busy === 'Running plan' ? (
                      <button type="button" className="pp-capnp-response-cancel" onClick={cancel}>
                        Cancel active call
                      </button>
                    ) : null}
                  </header>
                  <p className="pp-capnp-empty">
                    {busy === 'Calling' || busy === 'Running plan'
                      ? 'Waiting for the peer…'
                      : error
                        ? 'No response available. Review the request before retrying.'
                        : 'Call the selected method to inspect its response.'}
                  </p>
                </>
              )}
            </section>
          </div>
        ) : (
          <EmptyState title="Load your service schema">
            Choose .capnp source files or a compiled schema, select a method, then call your local
            or remote endpoint. This client calls the connection’s bootstrap capability.
          </EmptyState>
        )}
      </section>
    </div>
  );
}
