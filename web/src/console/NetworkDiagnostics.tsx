import { Link, useSearch } from '@tanstack/react-router';
import { Fragment, type ReactNode, useContext, useEffect, useState } from 'react';
import { fetchJSON } from './api';
import { handoffEvidence } from './app/handoff-display';
import { consumePendingHandoff } from './app/handoff-store';
import { GraphButton } from './GraphButton';
import { NetworkPathDrafts } from './NetworkPathDrafts';
import {
  type DiagnosticCertificate,
  type DiagnosticCheck,
  type DiagnosticMode,
  type DiagnosticResult,
  type DiagnosticTargetScheme,
  diagnosticHandoff,
  diagnosticModes,
  diagnosticTargetScheme,
} from './network-diagnostics';
import { focusNetworkControl, useNetworkOperation } from './network-path-operation';
import { ProtocolShellContext } from './ProtocolShellContext';
import { OperationStatus } from './shell/OperationStatus';
import { PageHeader } from './shell/PageHeader';
import { useNarrowViewport } from './use-narrow-viewport';
import './network-diagnostics.css';

export function NetworkDiagnostics() {
  const shell = useContext(ProtocolShellContext);
  const incoming = useSearch({ from: '/network/diagnostics' });
  const [mode, setMode] = useState<DiagnosticMode>(incoming.mode ?? 'diagnose');
  const [target, setTarget] = useState(incoming.target ?? '');
  const [timeoutMs, setTimeoutMs] = useState(1500);
  const [recordType, setRecordType] = useState('A');
  const [resolver, setResolver] = useState('');
  const [serverName, setServerName] = useState('');
  const [alpn, setALPN] = useState('h2,http/1.1');
  const [caPem, setCAPEM] = useState('');
  const [testTls, setTestTls] = useState(true);
  const [samples, setSamples] = useState(5);
  const [intervalMs, setIntervalMs] = useState(250);
  const [payload, setPayload] = useState('');
  const [encoding, setEncoding] = useState('text');
  const [proxy, setProxy] = useState('');
  const [proxyUsername, setProxyUsername] = useState('');
  const [proxyPassword, setProxyPassword] = useState('');
  const [result, setResult] = useState<DiagnosticResult | null>(null);
  const [targetEdited, setTargetEdited] = useState(false);
  const [resultTLSRequested, setResultTLSRequested] = useState(false);
  const [resultScheme, setResultScheme] = useState<DiagnosticTargetScheme>(null);
  const { busy, start, cancel } = useNetworkOperation('diagnostics');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const pending = consumePendingHandoff('diagnostic-target-draft');
    if (!pending || incoming.mode || incoming.target) return;
    setTarget(pending.draft.target.address);
    setTestTls(pending.draft.target.tls);
    setNotice(
      `${handoffEvidence(pending.provenance, pending.storage === 'memory')}. Check the address and TLS setting before running.`
    );
  }, [incoming.mode, incoming.target]);
  const dns = mode === 'dns' || mode === 'dns-compare';
  const targetScheme = diagnosticTargetScheme(target);
  const effectiveTestTLS = targetScheme ? targetScheme === 'https' : testTls;
  const tls = mode === 'tls' || mode === 'http3' || (mode === 'diagnose' && effectiveTestTLS);
  const exchange = mode === 'tcp-exchange' || mode === 'udp-exchange';
  const proxyMode = mode === 'http-proxy' || mode === 'socks5-proxy';
  const description = diagnosticModes.find(([id]) => id === mode)?.[2];
  async function run() {
    if (!target.trim()) return;
    const request = start();
    if (!request) return;
    setError('');
    setNotice('');
    setResult(null);
    try {
      const data = await fetchJSON<DiagnosticResult>('api/network/diagnostics', {
        method: 'POST',
        signal: request.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          target: target.trim(),
          timeoutMs,
          recordType: dns ? recordType : '',
          resolver: dns ? resolver.trim() : '',
          serverName: tls ? serverName.trim() : '',
          alpn: tls
            ? alpn
                .split(',')
                .map((value) => value.trim())
                .filter(Boolean)
            : [],
          caPem: tls ? caPem : '',
          testTls: effectiveTestTLS,
          samples,
          intervalMs,
          payload: exchange ? payload : '',
          encoding,
          proxy: proxyMode ? proxy.trim() : '',
          proxyUsername: proxyMode ? proxyUsername : '',
          proxyPassword: proxyMode ? proxyPassword : '',
        }),
      });
      const accepted = request.finish(
        !data.complete || data.outcome === 'partial'
          ? 'partial'
          : ['success', 'received'].includes(data.outcome)
            ? 'success'
            : 'failed'
      );
      if (accepted) {
        setTargetEdited(false);
        setResultTLSRequested(tls);
        setResultScheme(targetScheme);
        setResult(data);
      }
    } catch (cause) {
      if (request.finish('failed'))
        setError(
          (cause instanceof Error && cause.message.trim()) || 'The diagnostic could not complete.'
        );
    }
  }
  function prepareRequest(protocol: 'http' | 'grpc') {
    if (!result || !shell) return;
    try {
      const prepared = shell.openHandoff(
        diagnosticHandoff(result, protocol, resultTLSRequested, resultScheme)
      );
      if (!prepared.ok)
        setNotice(`${prepared.error} Choose Run diagnostic to refresh the evidence.`);
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : 'Run the diagnostic again.');
    }
  }
  function reportJSON() {
    if (!result) return '';
    // The API result excludes credentials, CA input and sent payload. Replies are
    // deliberately excluded too: a service can echo a private payload.
    const safe = {
      ...result,
      exchange: result.exchange
        ? { ...result.exchange, replyHex: undefined, replyText: undefined }
        : undefined,
    };
    return JSON.stringify(safe, null, 2);
  }
  function exportResult() {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([reportJSON()], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'protopeek-diagnostic.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="pp-diagnostics">
      <PageHeader>
        <h1>Diagnostics</h1>
        {!busy && (!result?.addresses.length || targetEdited) && mode !== 'subnet' && (
          <NetworkPathDrafts key={target} from="diagnostics" target={target} />
        )}
      </PageHeader>
      {notice && !result && <small role="status">{notice}</small>}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run();
        }}
      >
        <fieldset disabled={busy}>
          <div className="pp-diag-target">
            <label>
              Diagnostic
              <select
                value={mode}
                onChange={(event) => {
                  setMode(event.target.value as DiagnosticMode);
                  setResult(null);
                  setError('');
                  setNotice('');
                }}
              >
                {diagnosticModes.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {mode === 'subnet'
                ? 'CIDR prefix'
                : dns
                  ? recordType === 'PTR'
                    ? 'IP address'
                    : 'DNS name'
                  : 'Target'}
              <input
                required
                ref={
                  !busy && !result && (incoming.target || notice || error)
                    ? focusNetworkControl
                    : undefined
                }
                value={target}
                onChange={(event) => {
                  setTarget(event.target.value);
                  if (result) setTargetEdited(true);
                  setNotice('');
                  setError('');
                }}
                maxLength={1024}
                placeholder={
                  mode === 'subnet'
                    ? '192.168.1.0/24'
                    : dns
                      ? 'example.com'
                      : exchange
                        ? 'localhost:8080'
                        : 'localhost:8080 or https://example.com'
                }
                spellCheck={false}
              />
            </label>
            <button className="pp-diag-run" type="submit" disabled={!target.trim()}>
              {mode === 'subnet' ? 'Calculate' : 'Run diagnostic'}
            </button>
          </div>
          <p className="pp-diag-description">
            {description} {mode === 'diagnose' && 'A host without a port or scheme uses port 443.'}
          </p>
          <div className="pp-diag-options">
            {mode !== 'subnet' && (
              <label>
                Probe timeout
                <select
                  value={timeoutMs}
                  onChange={(event) => setTimeoutMs(Number(event.target.value))}
                >
                  <option value={500}>500 ms</option>
                  <option value={1500}>1.5 seconds</option>
                  <option value={3000}>3 seconds</option>
                </select>
              </label>
            )}
            {mode === 'diagnose' && (
              <div>
                <label className="pp-diag-checkbox">
                  <input
                    type="checkbox"
                    checked={effectiveTestTLS}
                    disabled={targetScheme !== null}
                    aria-describedby={targetScheme ? 'diagnostics-tls-scheme' : undefined}
                    onChange={(event) => setTestTls(event.target.checked)}
                  />
                  Verify TLS after connecting
                </label>
                {targetScheme && (
                  <small id="diagnostics-tls-scheme">
                    Set by {targetScheme}://. Enter a host and port to choose TLS here.
                  </small>
                )}
              </div>
            )}
            {dns && (
              <>
                <label>
                  Record
                  <select
                    value={recordType}
                    onChange={(event) => setRecordType(event.target.value)}
                  >
                    {['A', 'AAAA', 'CNAME', 'MX', 'TXT', 'NS', 'SOA', 'SRV', 'PTR'].map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
                <label>
                  DNS server {mode === 'dns' ? '(optional)' : ''}
                  <input
                    required={mode === 'dns-compare'}
                    value={resolver}
                    onChange={(event) => setResolver(event.target.value)}
                    placeholder="IP or IP:port"
                  />
                </label>
              </>
            )}
            {mode === 'availability' && (
              <>
                <label>
                  Samples
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={samples}
                    onChange={(event) => setSamples(Number(event.target.value))}
                  />
                </label>
                <label>
                  Interval (ms)
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    step={50}
                    value={intervalMs}
                    onChange={(event) => setIntervalMs(Number(event.target.value))}
                  />
                </label>
              </>
            )}
            {exchange && (
              <label>
                Payload encoding
                <select value={encoding} onChange={(event) => setEncoding(event.target.value)}>
                  <option value="text">UTF-8 text</option>
                  <option value="hex">Hex bytes</option>
                </select>
              </label>
            )}
          </div>
          {tls && (
            <details className="pp-diag-advanced">
              <summary>TLS identity and trust</summary>
              <div className="pp-diag-options">
                <label>
                  Server name (optional)
                  <input
                    value={serverName}
                    maxLength={253}
                    onChange={(event) => setServerName(event.target.value)}
                    placeholder="Defaults to target host"
                  />
                </label>
                {mode !== 'http3' && (
                  <label>
                    ALPN protocols
                    <input
                      value={alpn}
                      onChange={(event) => setALPN(event.target.value)}
                      placeholder="h2,http/1.1"
                    />
                  </label>
                )}
              </div>
              <label>
                Private CA certificate (optional)
                <textarea
                  value={caPem}
                  onChange={(event) => setCAPEM(event.target.value)}
                  maxLength={65536}
                  placeholder="PEM certificate"
                  rows={4}
                />
              </label>
              <small>
                Added to system trust for this run only. Kept in memory; never installed or saved.
              </small>
            </details>
          )}
          {exchange && (
            <label>
              Payload (optional, up to 4 KiB)
              <textarea
                value={payload}
                onChange={(event) => setPayload(event.target.value)}
                maxLength={12288}
                rows={4}
                spellCheck={false}
              />
              <small>
                {mode === 'udp-exchange'
                  ? 'An empty payload listens without sending a datagram.'
                  : 'An empty payload connects and listens.'}{' '}
                Reply limit: 64 KiB. Total operation limit: 15 seconds.
              </small>
            </label>
          )}
          {exchange && <GraphButton name="Diagnostic payload" source={payload} optional />}
          {proxyMode && (
            <>
              <div className="pp-diag-options">
                <label>
                  Proxy address
                  <input
                    required
                    value={proxy}
                    onChange={(event) => setProxy(event.target.value)}
                    placeholder={mode === 'http-proxy' ? '127.0.0.1:8080' : '127.0.0.1:1080'}
                  />
                </label>
                <label>
                  Username (optional)
                  <input
                    value={proxyUsername}
                    maxLength={255}
                    autoComplete="off"
                    onChange={(event) => setProxyUsername(event.target.value)}
                  />
                </label>
                <label>
                  Password
                  <input
                    type="password"
                    value={proxyPassword}
                    maxLength={255}
                    autoComplete="off"
                    onChange={(event) => setProxyPassword(event.target.value)}
                  />
                </label>
              </div>
              <p className="pp-diag-caution">
                Proxy authentication uses the proxy's plaintext connection. Use trusted networks.
                Credentials stay in memory; the destination is resolved locally and pinned.
              </p>
            </>
          )}
        </fieldset>
        {busy && (
          <button
            type="button"
            ref={focusNetworkControl}
            onClick={() => {
              cancel('cancelled');
              setNotice('Cancelled. No completed result was received.');
            }}
          >
            Cancel diagnostic
          </button>
        )}
      </form>
      <OperationStatus busy={busy} label="Running bounded diagnostic" />
      {error && (
        <p className="pp-diag-error" role="alert">
          {error}
        </p>
      )}
      {result ? (
        <section
          ref={focusNetworkControl}
          tabIndex={-1}
          className="pp-diag-results"
          aria-label="Diagnostic result"
        >
          <div className="pp-diag-result-heading">
            <div>
              <strong>{result.outcome}</strong>
              <h2>{result.target}</h2>
            </div>
            <GraphButton name="Diagnostic report" source={reportJSON} />
            <button type="button" onClick={exportResult}>
              Export evidence
            </button>
          </div>
          <p>{result.summary}</p>
          <small>
            {new Date(result.observedAt).toLocaleString()} · {result.durationMs.toFixed(1)} ms ·{' '}
            {result.complete && result.outcome !== 'partial'
              ? 'Operation complete'
              : 'Partial evidence'}
          </small>
          {result.warnings.map((warning) => (
            <p className="pp-diag-caution" key={warning}>
              {warning}
            </p>
          ))}
          {result.addresses.length > 0 && (
            <>
              <h3>Pinned addresses</h3>
              {result.addresses.length > 1 && (
                <small>Resolution alone does not mean every address was contacted.</small>
              )}
              {result.addresses.map((address) => (
                <div key={address} className="pp-diag-addresses">
                  <code>{address}</code>
                  <NetworkPathDrafts
                    from="diagnostics"
                    target={address}
                    observedAt={result.observedAt}
                  />
                </div>
              ))}
            </>
          )}
          {result.checks.length > 0 && <CheckTable checks={result.checks} />}
          {result.comparison && <h3>Resolver comparison: {result.comparison}</h3>}
          {result.dns.map((observation) => (
            <section key={observation.resolver}>
              <h3>
                {observation.resolver} · {observation.outcome}
              </h3>
              <p>
                {observation.transport} · {observation.durationMs.toFixed(1)} ms
                {observation.responseCode
                  ? ` · ${observation.responseCode}${observation.authoritative ? ' · authoritative' : ''}`
                  : ' · TTL and response code unavailable'}
              </p>
              {observation.detail && <p>{observation.detail}</p>}
              {observation.limited && (
                <p className="pp-diag-caution">Limited response. Comparison may be incomplete.</p>
              )}
              {observation.records.length ? (
                <EvidenceTable
                  label={`${observation.resolver} DNS records`}
                  rows={observation.records}
                  fields={(record) => ({
                    Name: record.name,
                    Type: record.type,
                    Value: record.value,
                    'TTL (s)': record.ttlSeconds ?? 'Unavailable',
                  })}
                />
              ) : (
                <p>No records returned for this question.</p>
              )}
            </section>
          ))}
          {result.tls && (
            <section>
              <h3>TLS · {result.tls.verified ? 'Verified' : 'Not verified'}</h3>
              <p>
                {result.tls.version} · {result.tls.cipher} · ALPN:{' '}
                {result.tls.alpn || 'None negotiated'}
              </p>
              <p>
                Identity: {result.tls.serverName} · Trust: {result.tls.verifier}
              </p>
              {result.tls.verifyError && <p className="pp-diag-error">{result.tls.verifyError}</p>}
              {result.tls.limited && (
                <p className="pp-diag-caution">
                  Certificate display is limited to 8 certificates per chain, 32 names and addresses
                  per certificate, and bounded text fields. Verification used the complete received
                  chain.
                </p>
              )}
              <CertificateList
                title="Received certificates"
                certificates={result.tls.receivedChain}
              />
              <CertificateList title="Verified chain" certificates={result.tls.verifiedChain} />
            </section>
          )}
          {result.statistics && (
            <section>
              <h3>Connection samples</h3>
              <Facts
                values={{
                  'Connected / completed / requested': `${result.statistics.connected} / ${result.statistics.completed} / ${result.statistics.requested}`,
                  'Refused / timeout': `${result.statistics.refused} / ${result.statistics.timeouts}`,
                  'Successful min / median / p95': [
                    result.statistics.minMs,
                    result.statistics.medianMs,
                    result.statistics.p95Ms,
                  ]
                    .map((value) =>
                      value === undefined ? 'Unavailable' : `${value.toFixed(1)} ms`
                    )
                    .join(' / '),
                }}
              />
              {result.samples.length > 0 && <CheckTable checks={result.samples} />}
            </section>
          )}
          {result.exchange && (
            <section>
              <h3>
                {result.exchange.protocol.toUpperCase()} reply · {result.exchange.outcome}
              </h3>
              <p>
                {result.exchange.sentBytes} bytes sent · {result.exchange.receivedBytes} bytes
                received{result.exchange.limited ? ' · reply truncated' : ''}
              </p>
              {result.exchange.detail && <p>{result.exchange.detail}</p>}
              <details open>
                <summary>Text (invalid UTF-8 replaced)</summary>
                {!result.exchange.limited && (
                  <GraphButton name="Reply text" source={result.exchange.replyText} optional />
                )}
                <pre>{result.exchange.replyText || 'No reply bytes'}</pre>
              </details>
              <details>
                <summary>Hexadecimal bytes</summary>
                <pre>{result.exchange.replyHex || 'No reply bytes'}</pre>
              </details>
              <small>
                Raw replies stay on this screen and are excluded from exported evidence.
              </small>
            </section>
          )}
          {result.proxy && (
            <section>
              <h3>
                {result.proxy.protocol} · {result.proxy.outcome}
              </h3>
              <p>
                {result.proxy.address} → {result.proxy.destination}
              </p>
              {result.proxy.status > 0 && <p>Protocol status: {result.proxy.status}</p>}
              <p>{result.proxy.resolution}</p>
              <p>{result.proxy.detail}</p>
            </section>
          )}
          {result.http2 && (
            <section>
              <h3>{result.http2.protocol}</h3>
              <p>
                Matching PING acknowledgement: {result.http2.pingAck ? 'Received' : 'Not observed'}
              </p>
              <ul>
                {evidenceRows(result.http2.settings, (setting) => setting).map(
                  ({ key, value: setting }) => (
                    <li key={key}>
                      <code>{setting}</code>
                    </li>
                  )
                )}
              </ul>
              <p>{result.http2.detail}</p>
            </section>
          )}
          {result.http3 && (
            <section>
              <h3>HTTP/3 over QUIC</h3>
              <Facts
                values={{
                  'Remote / socket bind': `${result.http3.address} / ${result.http3.local || 'Unavailable'}`,
                  'QUIC / TLS / ALPN': `${result.http3.quicVersion || 'Not negotiated'} / ${result.http3.tlsVersion || 'Not negotiated'} / ${result.http3.alpn || 'None'}`,
                  Handshake: `${result.http3.handshakeMs.toFixed(1)} ms`,
                  'HTTP status': result.http3.status || 'No response',
                }}
              />
              <p>{result.http3.detail}</p>
              <small>
                The socket bind can be unspecified; it does not identify the route's source address.
              </small>
            </section>
          )}
          {result.subnet && (
            <section>
              <h3>{result.subnet.family} range</h3>
              <Facts
                values={{
                  Network: result.subnet.network,
                  'Address range': `${result.subnet.first} – ${result.subnet.last}`,
                  'Total addresses': result.subnet.totalAddresses,
                  'Usable host count': result.subnet.usableHosts,
                  'Usable range': `${result.subnet.firstUsable} – ${result.subnet.lastUsable}`,
                }}
              />
              <p>{result.subnet.detail}</p>
              {result.subnet.discoveryEligible && (
                <Link to="/network/local" search={{ draftSubnet: result.subnet.prefix }}>
                  Prepare a nearby-device scan
                </Link>
              )}
            </section>
          )}
          {result.addresses.length > 0 && (
            <nav aria-label="Next steps">
              <Link to="/network/ports" search={{ host: result.addresses[0] }}>
                Inspect ports
              </Link>
              {shell && !['dns', 'dns-compare', 'udp-exchange'].includes(result.mode) && (
                <>
                  <button type="button" onClick={() => prepareRequest('http')}>
                    Prepare HTTP request
                  </button>
                  <button type="button" onClick={() => prepareRequest('grpc')}>
                    Prepare gRPC target
                  </button>
                  <small>
                    Review the protocol and transport for {result.target}. Nothing is sent.
                  </small>
                  {notice && <p role="alert">{notice}</p>}
                </>
              )}
            </nav>
          )}
        </section>
      ) : (
        !busy &&
        !error &&
        !notice && (
          <section className="pp-diag-empty">
            <h2>{target.trim() ? 'Draft ready for review' : 'Start with one destination'}</h2>
            <p>
              {mode === 'subnet'
                ? 'Subnet planning makes no network requests.'
                : 'Only Run diagnostic starts a check from the ProtoPeek host. Network operations stop after 15 seconds.'}
            </p>
            <p>Results stay here until you run again, change modes or leave this screen.</p>
          </section>
        )
      )}
    </div>
  );
}

function Facts({ values }: { values: Record<string, ReactNode> }) {
  return (
    <dl className="pp-diag-facts">
      {Object.entries(values).map(([label, value]) => (
        <Fragment key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

function CheckTable({ checks }: { checks: DiagnosticCheck[] }) {
  return (
    <EvidenceTable
      label="Connection evidence"
      rows={checks}
      fields={(check) => ({
        Stage: check.stage,
        Outcome: check.outcome,
        Time: `${check.durationMs.toFixed(1)} ms`,
        'Remote address': (
          <>
            {check.address || '—'}
            {check.local && <small>From {check.local}</small>}
          </>
        ),
        Evidence: check.detail || '—',
      })}
    />
  );
}

function EvidenceTable<T>({
  label,
  rows,
  fields,
}: {
  label: string;
  rows: T[];
  fields: (value: T) => Record<string, ReactNode>;
}) {
  const narrow = useNarrowViewport();
  if (!rows.length) return null;
  const records = evidenceRows(rows, (row) => JSON.stringify(row));
  if (narrow) {
    return (
      <section className="pp-diag-table" aria-label={label}>
        {records.map(({ key, value }) => (
          <Facts key={key} values={fields(value)} />
        ))}
      </section>
    );
  }
  const columns = Object.keys(fields(rows[0]));
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: Keyboard users must be able to scroll this bounded horizontal table (WCAG 2.1.1).
    <section className="pp-diag-table" tabIndex={0} aria-label={label}>
      <table>
        <thead>
          <tr>
            {columns.map((column) => (
              <th scope="col" key={column}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {records.map(({ key, value }) => {
            const cells = fields(value);
            return (
              <tr key={key}>
                {columns.map((column) => (
                  <td key={column}>{cells[column]}</td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
function CertificateList({
  title,
  certificates,
}: {
  title: string;
  certificates: DiagnosticCertificate[];
}) {
  return (
    <details>
      <summary>
        {title} ({certificates.length})
      </summary>
      {certificates.length === 0 && <p>No certificate chain available.</p>}
      {evidenceRows(certificates, (certificate) => certificate.sha256).map(
        ({ key, value: certificate }) => (
          <Facts
            key={key}
            values={{
              Subject: certificate.subject,
              Issuer: certificate.issuer,
              Names:
                [...(certificate.dnsNames ?? []), ...certificate.ipAddresses].join(', ') || 'None',
              Validity: `${certificate.notBefore} – ${certificate.notAfter}`,
              'SHA-256': <code>{certificate.sha256}</code>,
              Serial: certificate.serial,
            }}
          />
        )
      )}
    </details>
  );
}

// Identical observations still represent separate samples or chain positions.
function evidenceRows<T>(rows: T[], identity: (row: T) => string) {
  const occurrences = new Map<string, number>();
  return rows.map((value) => {
    const id = identity(value);
    const count = (occurrences.get(id) ?? 0) + 1;
    occurrences.set(id, count);
    return { key: `${id}-${count}`, value };
  });
}
