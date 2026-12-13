import { useContext, useState, useSyncExternalStore } from 'react';
import {
  clearOperationReceipts,
  type OperationReceipt,
  type ReceiptOperation,
  readOperationReceipts,
  readRunningRequests,
  receiptHandoff,
  receiptOperations,
  receiptTargetLabel,
  recentSuccessfulTargets,
  subscribeOperationReceipts,
} from './app/operation-receipts';
import { ProtocolShellContext } from './ProtocolShellContext';
import './operation-history.css';

const outcomes = {
  success: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
  partial: 'Partial',
  stale: 'Superseded',
};
function resultLabel(receipt: OperationReceipt) {
  if (receipt.outcome === 'success' && ((receipt.httpStatus ?? 0) >= 400 || receipt.grpcCode))
    return 'Error response';
  return outcomes[receipt.outcome];
}
function metrics(receipt: OperationReceipt) {
  return [
    receipt.httpStatus !== undefined && `HTTP ${receipt.httpStatus}`,
    receipt.grpcCode !== undefined && `gRPC code ${receipt.grpcCode}`,
    receipt.count !== undefined && `${receipt.count} ${receipt.count === 1 ? 'record' : 'records'}`,
    receipt.durationMs !== undefined && `${Math.round(receipt.durationMs)} ms`,
  ]
    .filter(Boolean)
    .join(' · ');
}

export default function OperationHistory({
  operations,
  drawer,
}: {
  operations?: readonly ReceiptOperation[];
  drawer?: boolean;
}) {
  const receipts = useSyncExternalStore(
    subscribeOperationReceipts,
    readOperationReceipts,
    readOperationReceipts
  );
  const shell = useContext(ProtocolShellContext);
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [problems, setProblems] = useState(false);
  const running = useSyncExternalStore(subscribeOperationReceipts, readRunningRequests);
  const live = (Object.keys(running) as (keyof typeof running)[]).filter(
    (key) => running[key] && (!operations || operations.includes(key))
  );
  const scoped = operations
    ? receipts.filter((receipt) => operations.includes(receipt.operation))
    : receipts;
  const terms = search.trim().toLowerCase().split(/\s+/);
  const visible = scoped.filter((receipt) => {
    const result = resultLabel(receipt);
    if (problems && !['Failed', 'Partial', 'Error response'].includes(result)) return false;
    const text = [
      receiptOperations[receipt.operation],
      receiptTargetLabel(receipt),
      result,
      metrics(receipt),
    ]
      .join(' ')
      .toLowerCase();
    return terms.every((term) => text.includes(term));
  });
  const recent = recentSuccessfulTargets(visible);
  function reset() {
    setProblems(false);
    setSearch('');
    setNotice('');
  }
  return (
    <section className="pp-operation-history-view" aria-label="Session operation history">
      <header>
        {drawer ? (
          <strong>
            {visible.length} of {scoped.length} recorded
          </strong>
        ) : (
          <h2>Session activity</h2>
        )}
        <button
          type="button"
          disabled={!receipts.length}
          aria-label="Clear all session activity"
          onClick={() => {
            clearOperationReceipts();
            reset();
          }}
        >
          Clear all
        </button>
      </header>
      <p>
        Up to 40 operations in this tab. Reload to clear. Excludes request content, credentials,
        HTTP paths and parameters.
      </p>
      {live.length ? (
        <div className="pp-operation-live" role="status">
          Running ·{' '}
          {live
            .map(
              (key) => `${receiptOperations[key]}${running[key] > 1 ? ` × ${running[key]}` : ''}`
            )
            .join(', ')}
        </div>
      ) : null}
      {scoped.length ? (
        <div className="pp-operation-filter">
          <input
            type="search"
            placeholder="Tool, endpoint or status"
            aria-label="Filter session activity"
            maxLength={128}
            autoComplete="off"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <button type="button" aria-pressed={problems} onClick={() => setProblems(!problems)}>
            Errors &amp; partial
          </button>
        </div>
      ) : null}
      {recent.length && !live.length ? (
        <details className="pp-operation-resume">
          <summary>Resume an endpoint ({recent.length})</summary>
          <p>
            Opens an unsent manual draft. Earlier success does not establish current reachability.
          </p>
          {recent.map((receipt) => (
            <button
              type="button"
              key={receipt.id}
              onClick={() => {
                const handoff = receiptHandoff(receipt);
                if (!handoff || !shell) {
                  setNotice('Open this view inside the workbench to resume a draft.');
                  return;
                }
                const result = shell.openHandoff(handoff, { memoryOnly: true });
                if (!result.ok) setNotice(result.error);
              }}
            >
              {receiptTargetLabel(receipt)} · {receiptOperations[receipt.operation]}
            </button>
          ))}
        </details>
      ) : null}
      {notice ? <p role="status">{notice}</p> : null}
      {!scoped.length ? (
        <p>No explicit operations recorded in this view.</p>
      ) : !visible.length ? (
        <div role="status">
          No matching activity.{' '}
          <button type="button" onClick={reset}>
            Reset filters
          </button>
        </div>
      ) : (
        <ol>
          {visible.map((receipt) => (
            <li key={receipt.id} data-result={resultLabel(receipt)}>
              <strong>
                {receiptOperations[receipt.operation]} · {resultLabel(receipt)}
              </strong>
              <time dateTime={receipt.observedAt}>
                {new Date(receipt.observedAt).toLocaleString()}
              </time>
              {receipt.target ? <code>{receiptTargetLabel(receipt)}</code> : null}
              <span>{metrics(receipt)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
