import { useId, useState } from 'react';
import { formatHostPort, normalizeHandoffTimestamp } from './app/handoff-store';
import type { HandoffDraft } from './app/handoff-types';
import { useProtocolShell } from './ProtocolShellContext';

export function PrivatePeerDraft({
  provider,
  observedAt,
  ips,
  serviceDNS,
  busy,
}: {
  provider: 'Tailscale' | 'NetBird';
  observedAt: string;
  ips: string[];
  serviceDNS?: string;
  busy: boolean;
}) {
  const { openHandoff, openScan } = useProtocolShell();
  const [ip, setIP] = useState(ips[0]);
  const [port, setPort] = useState('80');
  const [tls, setTLS] = useState(false);
  const [dns, setDNS] = useState('');
  const [error, setError] = useState('');
  const [copy, setCopy] = useState<{ ip: string; message: string }>();
  const portHelp = useId();
  if (!ip || !ips.includes(ip)) {
    return <p>No usable peer IP reported. Drafts need an assigned IP.</p>;
  }
  const validPort = /^\d{1,5}$/.test(port) && Number(port) > 0 && Number(port) <= 65535;
  const tail = provider === 'Tailscale';
  const useDNS = tail && !!dns && dns === serviceDNS;
  const address = validPort ? formatHostPort(useDNS ? dns : ip, Number(port)) : '';

  type PeerDraft = Exclude<HandoffDraft, { kind: 'publish-origin-draft' }>;
  function open(draft: PeerDraft) {
    const time = normalizeHandoffTimestamp(observedAt);
    if (!time) {
      setError(`Observation time unavailable. Refresh ${provider}.`);
      return;
    }
    const result = openHandoff(
      {
        provenance: {
          source: tail ? 'tailscale-status' : 'netbird-status',
          path: tail ? '/network/tailnet' : '/extensions/netbird',
          observedAt: time[0],
          quality: draft.target.kind === 'next-hop-target' ? 'observed' : 'manual',
        },
        draft,
      },
      { memoryOnly: true }
    );
    setError(result.ok ? '' : result.error);
  }

  function draftButton(label: string, draft: PeerDraft) {
    return (
      <button
        type="button"
        disabled={busy || (!address && draft.target.kind !== 'next-hop-target')}
        onClick={() => open(draft)}
      >
        {label} draft
      </button>
    );
  }

  async function copyIP() {
    try {
      await navigator.clipboard.writeText(ip);
      setCopy({ ip, message: 'IP copied.' });
    } catch {
      setCopy({ ip, message: `Copy unavailable. Select the address manually: ${ip}` });
    }
  }

  return (
    <div className="pp-peer-draft">
      <div className="pp-peer-tools">
        {ips.length > 1 ? (
          <select
            aria-label="Peer address"
            value={ip}
            onChange={(event) => setIP(event.target.value)}
          >
            {ips.map((value) => (
              <option key={value} value={value}>
                {value.includes(':') ? 'IPv6' : 'IPv4'} · {value}
              </option>
            ))}
          </select>
        ) : (
          <code>{ip}</code>
        )}
        <button type="button" onClick={copyIP}>
          Copy IP
        </button>
      </div>
      {copy?.ip === ip ? <span role="status">{copy.message}</span> : null}
      <small>Drafts don’t contact the peer. Service access is unverified.</small>
      <div className="pp-peer-tools">
        {draftButton('Next-hop', {
          kind: 'next-hop-target-draft',
          target: { kind: 'next-hop-target', target: ip },
        })}
        {draftButton('Path', {
          kind: 'path-target-draft',
          target: { kind: 'next-hop-target', target: ip },
        })}
      </div>
      <div className="pp-peer-tools">
        <label>
          Service port
          <input
            aria-label={tail ? 'Peer service port' : 'NetBird peer service port'}
            inputMode="numeric"
            maxLength={5}
            aria-invalid={!validPort}
            aria-describedby={validPort ? undefined : portHelp}
            value={port}
            onChange={(event) => setPort(event.target.value)}
          />
        </label>
        <label>
          Transport
          <select
            aria-label="Transport"
            value={tls ? 'tls' : 'plain'}
            onChange={(e) => setTLS(e.target.value === 'tls')}
          >
            <option value="plain">Plaintext</option>
            <option value="tls">TLS</option>
          </select>
        </label>
      </div>
      {tail && serviceDNS && (
        <label>
          <input
            type="checkbox"
            checked={useDNS}
            onChange={(e) => setDNS(e.target.checked ? serviceDNS : '')}
          />{' '}
          Use MagicDNS for service drafts · <code>{serviceDNS}</code>
          <small> DNS may resolve differently. Routes and inspection keep the IP.</small>
        </label>
      )}
      {validPort ? (
        <code>{address}</code>
      ) : (
        <span id={portHelp} role="alert">
          Enter a port from 1 to 65535.
        </span>
      )}
      <div className="pp-peer-tools">
        {draftButton(tls ? 'HTTPS' : 'HTTP', {
          kind: 'http-url-draft',
          target: { kind: 'http-url', url: `${tls ? 'https' : 'http'}://${address}/` },
        })}
        {draftButton('gRPC', {
          kind: 'grpc-target-draft',
          target: { kind: 'grpc-target', address, plaintext: !tls },
        })}
        {draftButton('Diagnostics', {
          kind: 'diagnostic-target-draft',
          target: { kind: 'connection-target', address, tls },
        })}
        <button
          type="button"
          disabled={busy || !address}
          onClick={() => openScan({ initialTarget: formatHostPort(ip, Number(port)) })}
        >
          Inspect peer service
        </button>
      </div>
      {error ? <span role="alert">{error}</span> : null}
    </div>
  );
}
