import { useId, useState } from 'react';
import { formatHostPort, normalizeHandoffTimestamp } from './app/handoff-store';
import type { HandoffDraft } from './app/handoff-types';
import { useProtocolShell } from './ProtocolShellContext';

export function PrivatePeerDraft({
  provider,
  observedAt,
  ips,
  busy,
}: {
  provider: 'Tailscale' | 'NetBird';
  observedAt: string;
  ips: string[];
  busy: boolean;
}) {
  const { openHandoff, openScan } = useProtocolShell();
  const [ip, setIP] = useState(ips[0]);
  const [port, setPort] = useState('80');
  const [tls, setTLS] = useState(false);
  const [error, setError] = useState('');
  const [copy, setCopy] = useState<{ ip: string; message: string }>();
  const portHelp = useId();
  if (!ip || !ips.includes(ip)) {
    return <p>No usable peer IP reported. Service and network drafts need an assigned IP.</p>;
  }
  const validPort = /^\d{1,5}$/.test(port) && Number(port) > 0 && Number(port) <= 65535;
  const address = validPort ? formatHostPort(ip, Number(port)) : '';
  const tail = provider === 'Tailscale';

  function open(draft: Exclude<HandoffDraft, { kind: 'publish-origin-draft' }>) {
    const time = normalizeHandoffTimestamp(observedAt);
    if (!time) {
      setError(`Observation time unavailable. Refresh ${provider} before opening a draft.`);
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
      <small>Open a draft without contacting this peer. Service access is unverified.</small>
      <div className="pp-peer-tools">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            open({ kind: 'next-hop-target-draft', target: { kind: 'next-hop-target', target: ip } })
          }
        >
          Next-hop draft
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            open({ kind: 'path-target-draft', target: { kind: 'next-hop-target', target: ip } })
          }
        >
          Path draft
        </button>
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
      {validPort ? (
        <code>{address}</code>
      ) : (
        <span id={portHelp} role="alert">
          Enter a port from 1 to 65535.
        </span>
      )}
      <div className="pp-peer-tools">
        <button
          type="button"
          disabled={busy || !address}
          onClick={() =>
            open({
              kind: 'http-url-draft',
              target: { kind: 'http-url', url: `${tls ? 'https' : 'http'}://${address}/` },
            })
          }
        >
          {tls ? 'HTTPS' : 'HTTP'} draft
        </button>
        <button
          type="button"
          disabled={busy || !address}
          onClick={() =>
            open({
              kind: 'grpc-target-draft',
              target: { kind: 'grpc-target', address, plaintext: !tls },
            })
          }
        >
          gRPC draft
        </button>
        <button
          type="button"
          disabled={busy || !address}
          onClick={() =>
            open({
              kind: 'diagnostic-target-draft',
              target: { kind: 'connection-target', address, tls },
            })
          }
        >
          Diagnostics draft
        </button>
        <button
          type="button"
          disabled={busy || !address}
          onClick={() => openScan({ initialTarget: address })}
        >
          Inspect peer service
        </button>
      </div>
      {error ? <span role="alert">{error}</span> : null}
    </div>
  );
}
