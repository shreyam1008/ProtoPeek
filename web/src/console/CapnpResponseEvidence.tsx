import { useMemo, useRef, useState } from 'react';
import type { CapnpResult } from './capnp-api';
import { GraphButton } from './GraphButton';

export default function CapnpResponseEvidence({
  result,
  changed,
}: {
  result: CapnpResult;
  changed: boolean;
}) {
  const [copyState, setCopyState] = useState<'copied' | 'error' | null>(null);
  const generation = useRef(0);
  const response = useMemo(() => JSON.stringify(result.plan ?? result.result, null, 2), [result]);
  const lastStep = result.plan?.steps.at(-1);
  async function copy() {
    const current = ++generation.current;
    setCopyState(null);
    try {
      await navigator.clipboard.writeText(response);
      if (generation.current === current) setCopyState('copied');
    } catch {
      if (generation.current === current) setCopyState('error');
    }
  }
  function save() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' })
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = 'protopeek-capnp-response.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
  return (
    <>
      <header>
        <strong>{result.plan ? `Plan · ${result.plan.sentSteps} sent` : 'Response'}</strong>
        <div>
          <GraphButton name="Cap’n Proto response" source={response} />
          <button type="button" onClick={() => void copy()}>
            Copy
          </button>
          <button type="button" onClick={save}>
            Save JSON
          </button>
        </div>
      </header>
      <small>
        {result.address} → {result.remoteAddress} ·{' '}
        {result.tlsVersion || result.transport.toUpperCase()} · {result.durationMs} ms ·{' '}
        {new Date(result.observedAt).toLocaleTimeString()}
      </small>
      {changed && <p role="status">Editor changed. This response belongs to the previous call.</p>}
      {lastStep?.error && (
        <p className="pp-capnp-error" role="alert">
          Step {lastStep.step + 1} failed: {lastStep.error}
        </p>
      )}
      {copyState === 'copied' && <p role="status">Response copied.</p>}
      {copyState === 'error' && (
        <p role="alert" className="pp-capnp-error">
          Clipboard unavailable. Select the response text to copy it.
        </p>
      )}
      <textarea
        className="pp-capnp-response-json"
        aria-label="Cap’n Proto response JSON"
        readOnly
        value={response}
        spellCheck={false}
      />
    </>
  );
}
