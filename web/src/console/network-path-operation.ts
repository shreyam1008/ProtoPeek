import { useEffect, useRef, useState } from 'react';
import { createReceiptRecorder, type ReceiptOutcome } from './app/operation-receipts';

export function focusNetworkControl(node: HTMLElement | null) {
  node?.focus();
}

// A cancelled request may never settle. Retire its receipt and release the form
// immediately; only the current request can publish evidence or an error.
export function useNetworkOperation(operation: 'diagnostics' | 'route' | 'path') {
  const [busy, setBusy] = useState(false);
  const active = useRef<((outcome: 'cancelled' | 'stale') => void) | null>(null);
  useEffect(() => () => active.current?.('cancelled'), []);

  function start(target?: string) {
    if (active.current) return;
    const controller = new AbortController();
    const record = createReceiptRecorder({
      operation,
      target: target ? { kind: 'next-hop-target', target } : undefined,
    });
    function finish(outcome: ReceiptOutcome, count?: number) {
      if (active.current !== stop) return false;
      active.current = null;
      setBusy(false);
      record(outcome, count);
      return true;
    }
    function stop(outcome: 'cancelled' | 'stale') {
      finish(outcome);
      controller.abort();
    }
    active.current = stop;
    setBusy(true);
    return { signal: controller.signal, finish };
  }
  return { busy, start, cancel: (outcome: 'cancelled' | 'stale') => active.current?.(outcome) };
}
