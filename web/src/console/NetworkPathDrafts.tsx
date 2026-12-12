import { useContext, useState } from 'react';
import { normalizeHandoffTimestamp } from './app/handoff-store';
import type { HandoffProvenance } from './app/handoff-types';
import { normalizePathDestination } from './network-path-draft';
import { ProtocolShellContext } from './ProtocolShellContext';
import './network-path-drafts.css';

export function NetworkPathDrafts({
  from,
  target,
  observedAt,
  provenance,
}: {
  from: 'diagnostics' | 'path' | 'route';
  target: string;
  observedAt?: string;
  provenance?: HandoffProvenance;
}) {
  const shell = useContext(ProtocolShellContext);
  const [error, setError] = useState('');
  const observed = observedAt !== undefined;
  if (!shell) return null;

  function prepare(kind: 'path-target-draft' | 'next-hop-target-draft') {
    if (!shell) return;
    try {
      // Only an explicit authority can lose a port. Never split a bare IPv6 address.
      const host = observed
        ? target
        : normalizePathDestination(target.trim().replace(/^(\[[^\]]+\]|[^:/]+):\d+$/, '$1'));
      const timestamp = observed
        ? normalizeHandoffTimestamp(observedAt)?.[0]
        : new Date().toISOString();
      if (!timestamp) throw new Error('Missing observation time. Refresh this evidence.');
      const result = shell.openHandoff(
        {
          provenance: provenance ?? {
            source: `network-${from}`,
            path: `/network/${from}`,
            quality: observed ? 'observed' : 'manual',
            observedAt: timestamp,
          },
          draft: { kind, target: { kind: 'next-hop-target', target: host } },
        },
        { memoryOnly: true }
      );
      setError(result.ok ? '' : result.error);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not prepare this destination.');
    }
  }

  return (
    <div className="pp-network-drafts">
      {from !== 'route' && (
        <button
          type="button"
          className="pp-button-secondary"
          disabled={!target.trim()}
          aria-label={observed ? `Prepare next hop for ${target}` : undefined}
          onClick={() => prepare('next-hop-target-draft')}
        >
          Prepare next hop
        </button>
      )}
      {from !== 'path' && (
        <button
          type="button"
          className="pp-button-secondary"
          disabled={!target.trim()}
          aria-label={observed ? `Prepare path for ${target}` : undefined}
          onClick={() => prepare('path-target-draft')}
        >
          Prepare path
        </button>
      )}
      {error && <span role="alert">{error}</span>}
    </div>
  );
}
