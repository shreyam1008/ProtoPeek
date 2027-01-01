import {
  Braces,
  CircleAlert,
  Clock3,
  Copy,
  Download,
  LoaderCircle,
  Play,
  Save,
  Search,
  Square,
  X,
} from 'lucide-react';
import {
  lazy,
  type ReactNode,
  Suspense,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { InvokeState } from '@/features/grpc/operations/useGrpcInvoke';
import type { BootstrapMethod, MetadataEntry, SchemaResponse } from '@/shared/types';
import {
  classNames,
  durationLabel,
  modifierKeyLabel,
  prettyJson,
  safeParseJson,
  sanitizeInvokeResponseForExport,
} from '@/shared/utils';
import { AccessibleTabs, TabPanel } from './AccessibleTabs';
import { GraphButton } from './GraphButton';
import { indentProtocolJSON } from './protocol-json';
import { shouldHandleWorkbenchShortcut } from './workbench-shortcut';
import './CallWorkspace.css';

const MetadataEditor = lazy(() => import('./CallWorkspaceMetadata'));
const LazyResponseEvidence = lazy(() =>
  import('./GrpcResponseEvidence').then((module) => ({ default: module.GrpcResponseEvidence }))
);

type ResponseTab = 'messages' | 'headers' | 'trailers' | 'status';

function ResponsePlaceholder({ children }: { children: ReactNode }) {
  return <div className="pp-response-placeholder">{children}</div>;
}

function downloadJSON(name: string, value: unknown) {
  const blob = new Blob([prettyJson(value)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  URL.revokeObjectURL(url);
}

function streamMode(method: BootstrapMethod) {
  if (method.clientStreaming && method.serverStreaming) return 'Bidirectional stream';
  if (method.clientStreaming) return 'Client stream';
  if (method.serverStreaming) return 'Server stream';
  return 'Unary';
}

function timingLabel(value: number | null | undefined) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? durationLabel(value)
    : '—';
}

export function CallWorkspace({
  method,
  schema,
  requestText,
  onRequestChange,
  metadata,
  onMetadataChange,
  onAddMetadata,
  onRemoveMetadata,
  timeoutSeconds,
  onTimeoutChange,
  onInvoke,
  onCancel,
  onSaveRequest,
  onResetRequest,
  invokeState,
}: {
  method: BootstrapMethod;
  schema: SchemaResponse;
  requestText: string;
  onRequestChange: (value: string) => void;
  metadata: MetadataEntry[];
  onMetadataChange: (index: number, value: MetadataEntry) => void;
  onAddMetadata: (entry?: MetadataEntry) => void;
  onRemoveMetadata: (index: number) => void;
  timeoutSeconds: number;
  onTimeoutChange: (value: number) => void;
  onInvoke: () => void;
  onCancel: () => void;
  onSaveRequest: () => void;
  onResetRequest: () => void;
  invokeState: InvokeState;
}) {
  const [requestTab, setRequestTab] = useState<'request' | 'metadata'>('request');
  const [responseTab, setResponseTab] = useState<ResponseTab>('messages');
  const [mobilePane, setMobilePane] = useState<'request' | 'response'>('request');
  const requestRootRef = useRef<HTMLDivElement | null>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const gutter = useRef<HTMLPreElement>(null);
  const [undo, setUndo] = useState<{ text: string; reset: boolean } | null>(null);
  const [formatError, setFormatError] = useState(false);
  const [responseQuery, setResponseQuery] = useState('');
  const filterInput = useRef<HTMLInputElement>(null);
  const [selectedResponse, setSelectedResponse] = useState(0);
  const response = invokeState.result;
  const wasLoading = useRef(invokeState.loading);
  const [callDraft, setCallDraft] = useState<{
    requestText: string;
    timeoutSeconds: number;
    metadata: MetadataEntry[];
  } | null>(null);
  // Observe a dispatch only while this editor is open. A restored result has no input snapshot.
  const rememberCallDraft = useEffectEvent(() => {
    setCallDraft({ requestText, timeoutSeconds, metadata });
  });
  const draftChanged =
    callDraft &&
    (callDraft.requestText !== requestText ||
      callDraft.timeoutSeconds !== timeoutSeconds ||
      callDraft.metadata.length !== metadata.length ||
      (callDraft.metadata !== metadata &&
        callDraft.metadata.some(
          (entry, i) => entry.name !== metadata[i].name || entry.value !== metadata[i].value
        )));
  const [copyState, setCopyState] = useState<'copied' | 'error' | ''>('');
  const copyGeneration = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: Changing displayed evidence invalidates pending clipboard results.
  useEffect(() => {
    setCopyState('');
    copyGeneration.current += 1;
    return () => {
      copyGeneration.current += 1;
    };
  }, [response, selectedResponse, responseQuery]);
  async function copyResponse(message?: unknown) {
    if (!response) return;
    const generation = ++copyGeneration.current;
    setCopyState('');
    try {
      await navigator.clipboard.writeText(
        prettyJson(message === undefined ? sanitizeInvokeResponseForExport(response) : message)
      );
      if (generation === copyGeneration.current) setCopyState('copied');
    } catch {
      if (generation === copyGeneration.current) setCopyState('error');
    }
  }
  const invalid = useMemo(() => Boolean(safeParseJson(requestText).error), [requestText]);
  const lineNumbers = useMemo(() => {
    // One text node rather than thousands of elements reconciled on each stream update.
    const count = requestText.split('\n', 10001).length;
    return count > 10000 ? '' : Array.from({ length: count }, (_, i) => i + 1).join('\n');
  }, [requestText]);
  const modifier = modifierKeyLabel();

  function replaceDraft(reset: boolean) {
    setFormatError(false);
    if (reset) {
      // A repeated reset has nothing new to undo. Keep the last edited draft.
      if (!undo?.reset) {
        setUndo({ text: requestText, reset });
        onResetRequest();
      }
    } else {
      const formatted = indentProtocolJSON(requestText, 1024 * 1024);
      if (!formatted) setFormatError(true);
      else if (requestText !== formatted) {
        setUndo({ text: requestText, reset });
        onRequestChange(formatted);
      }
    }
    editor.current?.focus();
  }

  const filteredResponses = useMemo(() => {
    const query = responseQuery.trim().toLowerCase();
    return (response?.responses ?? [])
      .map((item, index) => ({ item, index }))
      .filter(({ item }) => !query || prettyJson(item.message).toLowerCase().includes(query));
  }, [response, responseQuery]);

  useEffect(() => {
    if (!response) {
      setSelectedResponse(0);
      if (!invokeState.loading) setCallDraft(null);
    }
  }, [response, invokeState.loading]);

  useEffect(() => {
    function invokeFromKeyboard(event: KeyboardEvent) {
      if (!shouldHandleWorkbenchShortcut(event, requestRootRef.current)) return;
      event.preventDefault();
      if (invokeState.loading) onCancel();
      else onInvoke();
    }
    window.addEventListener('keydown', invokeFromKeyboard);
    return () => window.removeEventListener('keydown', invokeFromKeyboard);
  }, [invokeState.loading, onCancel, onInvoke]);

  const revealPane = useEffectEvent((pane: 'request' | 'response') => {
    const mobile = window.matchMedia?.('(max-width: 700px)').matches;
    if (pane === 'response' || (mobile && mobilePane !== pane)) {
      setMobilePane(pane);
      if (mobile) document.getElementById(`grpc-mobile-pane-tab-${pane}`)?.focus();
    }
  });
  useEffect(() => {
    if (invokeState.loading) {
      if (!wasLoading.current) rememberCallDraft();
      setUndo(null);
      revealPane('response');
    } else if (invokeState.validationError) revealPane('request');
    wasLoading.current = invokeState.loading;
  }, [invokeState.loading, invokeState.validationError]);

  const visibleSelectedIndex = filteredResponses.some(({ index }) => index === selectedResponse)
    ? selectedResponse
    : (filteredResponses[0]?.index ?? 0);
  const selected = filteredResponses.length
    ? (response?.responses[visibleSelectedIndex] ?? null)
    : null;
  const mode = streamMode(method);
  const responseStatus = invokeState.loading
    ? method.serverStreaming || method.clientStreaming
      ? 'STREAMING'
      : 'IN FLIGHT'
    : response?.localLimit
      ? 'LOCAL LIMIT'
      : response?.error
        ? response.error.name.replace(/([a-z])([A-Z])/g, '$1_$2').toUpperCase() || 'ERROR'
        : invokeState.cancelled
          ? 'CANCELLED'
          : invokeState.error
            ? 'ERROR'
            : response?.finalStatusObserved === false
              ? 'PARTIAL'
              : response
                ? 'OK'
                : 'READY';
  const responseTabs = (
    [
      ['messages', 'Messages', response?.responses.length ?? 0],
      ['headers', 'Headers', response?.headers.length ?? 0],
      ['trailers', 'Trailers', response?.trailers.length ?? 0],
      ['status', 'Status', null],
    ] as const
  ).map(([value, label, count]) => ({
    value,
    label: (
      <>
        {label} {count !== null ? <span className="pp-count">{count}</span> : null}
      </>
    ),
  }));

  function renderResponseTab(tab: ResponseTab) {
    if (invokeState.loading && !response) {
      return (
        <ResponsePlaceholder>
          <LoaderCircle className="pp-response-spinner" aria-hidden="true" />
          Waiting for {mode.toLowerCase()}… Use Cancel to stop the RPC.
          <span className="pp-call-leave-note">Leaving this tool cancels the call.</span>
        </ResponsePlaceholder>
      );
    }
    if (invokeState.cancelled && !response) {
      return (
        <ResponsePlaceholder>
          Call cancelled locally. Final server status was not observed.
        </ResponsePlaceholder>
      );
    }
    if (invokeState.error && !response) {
      return (
        <div className="pp-response-error" role="alert">
          <CircleAlert aria-hidden="true" />
          <div>
            <strong>Invocation failed</strong>
            <p>{invokeState.error}</p>
          </div>
        </div>
      );
    }
    if (!response) {
      return (
        <ResponsePlaceholder>Invoke this method to inspect gRPC evidence.</ResponsePlaceholder>
      );
    }
    return (
      <Suspense fallback={<ResponsePlaceholder>Loading response evidence…</ResponsePlaceholder>}>
        <LazyResponseEvidence
          tab={tab}
          response={response}
          latencyMs={invokeState.latencyMs}
          filtered={filteredResponses}
          selectedIndex={visibleSelectedIndex}
          selected={selected}
          onSelect={setSelectedResponse}
          onCopy={() => void copyResponse(selected?.message)}
        />
      </Suspense>
    );
  }

  return (
    <section className="pp-call-workspace" aria-label={`${method.name} call workspace`}>
      <AccessibleTabs
        id="grpc-mobile-pane"
        label="Call workspace pane"
        tabs={[
          { value: 'request' as const, label: 'Request' },
          {
            value: 'response' as const,
            label: (
              <>
                Response
                {response?.responses.length ? <span>{response.responses.length}</span> : null}
              </>
            ),
          },
        ]}
        value={mobilePane}
        onChange={setMobilePane}
        className="pp-mobile-workspace-tabs"
      />

      <div
        ref={requestRootRef}
        className={classNames(
          'pp-call-pane pp-request-pane',
          mobilePane !== 'request' && 'pp-mobile-pane-hidden'
        )}
        id="grpc-mobile-pane-panel-request"
        role="tabpanel"
        aria-labelledby="grpc-mobile-pane-tab-request"
      >
        <div className="pp-pane-titlebar">
          <div>
            <strong>{method.name}</strong>
            <span>{mode}</span>
          </div>
          <button type="button" onClick={onSaveRequest}>
            <Save aria-hidden="true" /> Save request
          </button>
        </div>
        <div className="pp-rpc-pane-content">
          <AccessibleTabs
            id="grpc-request"
            label="Request input"
            orientation="vertical"
            className="pp-workbench-side-tabs"
            tabs={[
              { value: 'request' as const, label: 'Request' },
              {
                value: 'metadata' as const,
                label: (
                  <>
                    Metadata{' '}
                    <span className="pp-count">{metadata.filter((item) => item.name).length}</span>
                  </>
                ),
              },
            ]}
            value={requestTab}
            onChange={setRequestTab}
          />

          <TabPanel
            id="grpc-request"
            tab="request"
            className="pp-editor-region"
            active={requestTab === 'request'}
          >
            <div className="pp-editor-toolbar">
              <span>
                <Braces aria-hidden="true" /> JSON
              </span>
              <div>
                <span className={invalid ? 'pp-json-invalid' : 'pp-json-valid'}>
                  {invalid ? 'Invalid JSON' : 'Valid JSON'}
                </span>
                <GraphButton name="gRPC request" source={requestText} />
                <button type="button" onClick={() => replaceDraft(false)} disabled={invalid}>
                  Format
                </button>
                <button type="button" onClick={() => replaceDraft(true)}>
                  Reset
                </button>
                {undo && undo.text !== requestText && (
                  <button
                    type="button"
                    onClick={() => {
                      onRequestChange(undo.text);
                      setUndo(null);
                      editor.current?.focus();
                    }}
                  >
                    Undo
                  </button>
                )}
              </div>
            </div>
            <div className="pp-json-editor">
              <pre ref={gutter} className="pp-line-numbers" aria-hidden="true">
                {lineNumbers}
              </pre>
              <textarea
                ref={editor}
                aria-label="Request JSON"
                aria-invalid={invalid}
                autoComplete="off"
                wrap="off"
                spellCheck={false}
                value={requestText}
                onScroll={(event) => {
                  if (gutter.current) gutter.current.scrollTop = event.currentTarget.scrollTop;
                }}
                onChange={(event) => {
                  setUndo(null);
                  setFormatError(false);
                  onRequestChange(event.target.value);
                }}
              />
            </div>
            {formatError && (
              <p role="alert" className="pp-error-text">
                Formatted JSON would exceed 1 MiB. Draft unchanged.
              </p>
            )}
            <div className="pp-schema-note">
              {schema.requestStream ? 'Send a JSON array' : schema.requestType}
            </div>
          </TabPanel>
          <TabPanel
            id="grpc-request"
            tab="metadata"
            className="pp-metadata-editor"
            active={requestTab === 'metadata'}
          >
            {requestTab === 'metadata' && (
              <Suspense fallback={<p>Loading metadata editor…</p>}>
                <MetadataEditor
                  metadata={metadata}
                  onMetadataChange={onMetadataChange}
                  onAddMetadata={onAddMetadata}
                  onRemoveMetadata={onRemoveMetadata}
                />
              </Suspense>
            )}
          </TabPanel>
        </div>
        {invokeState.validationError ? (
          <p className="pp-error-text" role="alert">
            {invokeState.validationError}
          </p>
        ) : null}
        <div className="pp-invoke-bar">
          <label>
            <span>Deadline</span>
            <span className="pp-deadline-input">
              <Clock3 aria-hidden="true" />
              <input
                aria-label="Deadline in seconds"
                title="Local default and maximum: 60 seconds."
                type="number"
                min={0}
                max={60}
                value={timeoutSeconds}
                onChange={(event) => onTimeoutChange(Number(event.target.value))}
              />
              <span>s</span>
            </span>
          </label>
          <button
            type="button"
            className={classNames('pp-invoke-button', invokeState.loading && 'pp-cancel-button')}
            disabled={!invokeState.loading && invalid}
            aria-keyshortcuts="Control+Enter Meta+Enter"
            onClick={invokeState.loading ? onCancel : onInvoke}
          >
            {invokeState.loading ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
            {invokeState.loading ? 'Cancel' : 'Invoke'}
            <kbd>{modifier}↵</kbd>
          </button>
        </div>
      </div>

      <div
        className={classNames(
          'pp-call-pane pp-response-pane',
          mobilePane !== 'response' && 'pp-mobile-pane-hidden'
        )}
        id="grpc-mobile-pane-panel-response"
        role="tabpanel"
        aria-labelledby="grpc-mobile-pane-tab-response"
      >
        <div className="pp-response-summary">
          <span
            className={classNames(
              'pp-status-mark',
              ((!invokeState.cancelled && invokeState.error) ||
                response?.error ||
                response?.localLimit) &&
                'pp-status-mark-error',
              (invokeState.loading || invokeState.cancelled) && 'pp-status-mark-running'
            )}
            role="status"
            aria-live="polite"
            aria-atomic="true"
            aria-label={`RPC status ${responseStatus}`}
          >
            {responseStatus}
          </span>
          <span title="ProtoPeek handler invoke duration; includes conversion and callbacks, but excludes the browser and HTTP relay">
            Handler {timingLabel(response?.timings?.totalMs)}
          </span>
          <span title="Browser request through the ProtoPeek console relay">
            Console {response ? timingLabel(invokeState.latencyMs) : '—'}
          </span>
          <span>
            {responseQuery.trim() && `${filteredResponses.length}/`}
            {response?.responses.length ?? 0} messages
          </span>
          {invokeState.loading ? (
            <button
              type="button"
              className="pp-response-cancel"
              onClick={onCancel}
              aria-label="Cancel RPC"
            >
              <Square aria-hidden="true" /> Cancel
            </button>
          ) : null}
          <label className="pp-response-filter">
            <Search aria-hidden="true" />
            <input
              ref={filterInput}
              value={responseQuery}
              maxLength={128}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => {
                setResponseQuery(event.target.value);
                setResponseTab('messages');
              }}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing || event.key !== 'Escape' || !responseQuery)
                  return;
                event.preventDefault();
                event.stopPropagation();
                setResponseQuery('');
              }}
              placeholder="Filter responses"
              aria-label="Filter responses"
            />
          </label>
          {responseQuery && (
            <button
              type="button"
              className="pp-response-action"
              aria-label="Clear response filter"
              onClick={() => {
                filterInput.current?.focus();
                setResponseQuery('');
              }}
            >
              <X aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="pp-response-action"
            aria-label="Copy response JSON"
            disabled={!response}
            onClick={() => void copyResponse()}
          >
            <Copy aria-hidden="true" />
          </button>
          <button
            type="button"
            className="pp-response-action"
            aria-label="Export response JSON"
            disabled={!response}
            onClick={() =>
              response &&
              downloadJSON(
                `${method.name}-response.json`,
                sanitizeInvokeResponseForExport(response)
              )
            }
          >
            <Download aria-hidden="true" />
          </button>
        </div>

        {draftChanged && (
          <p className="pp-call-leave-note">Editor changed. This RPC uses the earlier draft.</p>
        )}
        {copyState ? (
          <p className="pp-rpc-copy-notice" role={copyState === 'error' ? 'alert' : 'status'}>
            {copyState === 'error'
              ? 'Could not copy response. Check clipboard permission.'
              : 'Response JSON copied.'}
          </p>
        ) : null}
        {response && (invokeState.loading || invokeState.cancelled || invokeState.error) ? (
          <p className="pp-call-leave-note" role="status">
            {invokeState.loading
              ? 'Receiving response messages… Use Cancel to stop. Leaving this tool cancels the call.'
              : invokeState.cancelled
                ? 'Call cancelled locally. Retained messages remain available; final server status was not observed.'
                : invokeState.error}
          </p>
        ) : null}
        {response?.error &&
        response.finalStatusObserved !== false &&
        !response.localLimit &&
        responseTab !== 'status' ? (
          <div className="pp-rpc-server-error" role="alert">
            <span>{response.error.message || 'No status message.'}</span>
            <button
              type="button"
              onClick={() => {
                setResponseTab('status');
                document.getElementById('grpc-response-tab-status')?.focus();
              }}
            >
              View status ({response.error.code})
            </button>
          </div>
        ) : null}
        {response?.localLimit ? (
          <div className="pp-response-error" role="alert">
            <CircleAlert aria-hidden="true" />
            <div>
              <strong>Partial response evidence</strong>
              <p>{response.localLimit.message}</p>
            </div>
          </div>
        ) : null}

        <div className="pp-rpc-pane-content">
          <AccessibleTabs
            id="grpc-response"
            label="RPC response"
            orientation="vertical"
            tabs={responseTabs}
            value={responseTab}
            onChange={setResponseTab}
            className="pp-response-tabs pp-workbench-side-tabs"
          />

          {(['messages', 'headers', 'trailers', 'status'] as const).map((tab) => (
            <TabPanel
              key={tab}
              id="grpc-response"
              tab={tab}
              className="pp-response-content"
              active={responseTab === tab}
            >
              {responseTab === tab ? renderResponseTab(tab) : null}
            </TabPanel>
          ))}
        </div>
      </div>
    </section>
  );
}
