import { Link } from '@tanstack/react-router';
import {
  ArrowRight,
  Download,
  Globe2,
  Monitor,
  Network,
  Puzzle,
  Radar,
  Send,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { PageHeader } from '@/console/shell/PageHeader';
import { compactDate } from '@/shared/runtime';
import { prepareDiscoveryTarget } from './discovery-target';
import { fetchLaunchTarget } from './launch-target';
import { useProtocolShell } from './ProtocolShellContext';
import { prepareServiceEntry, type ServiceWorkbench } from './service-entry';
import './dashboard.css';

const quickStarts = [
  ['/protocols/http', 'HTTP request', 'REST, cURL & OpenAPI', Globe2],
  ['/protocols/grpc', 'gRPC call', 'Reflection & schemas', Server],
  ['/downloader', 'Download a file', 'Built-in or aria2', Download],
  ['/files/local', 'Send or receive', 'Peer to peer · LAN or VPN', Send],
  ['/network/tailnet', 'Tailscale', 'Peers & Headscale', Network],
  ['/extensions/netbird', 'NetBird', 'Private connections', Radar],
] as const;
const moreTools = [
  ['/protocols/events', 'WebSocket & SSE', Globe2],
  ['/protocols/capnp', 'Cap’n Proto', Server],
  ['/security', 'Check a website', ShieldCheck],
  ['/network/diagnostics', 'DNS, TLS & connectivity', Network],
  ['/network/local', 'Nearby devices', Radar],
  ['/this-pc', 'Check this device', Monitor],
  ['/extensions', 'Add optional tools', Puzzle],
  ['/agents', 'Connect an AI agent', Server],
] as const;

export function Dashboard() {
  const {
    discoveries,
    openScan,
    claimInitialScan,
    openGRPCDiscovery,
    openHTTPDiscovery,
    openHandoff,
  } = useProtocolShell();
  const [scanTarget, setScanTarget] = useState('');
  const [workbench, setWorkbench] = useState<ServiceWorkbench>('http');
  const [targetError, setTargetError] = useState('');
  const [handoffError, setHandoffError] = useState<{ message: string; target: string } | null>(
    null
  );
  const targetRef = useRef<HTMLInputElement | null>(null);
  const openInitialScan = useEffectEvent((target: string) => {
    if (claimInitialScan && !claimInitialScan(target)) return;
    openScan({ initialTarget: target, autoStart: true });
  });
  useEffect(() => {
    const controller = new AbortController();
    void fetchLaunchTarget(controller.signal)
      .then((target) => {
        if (!controller.signal.aborted && target) openInitialScan(target);
      })
      .catch(() => {
        // Starting a tool remains available when build metadata cannot be loaded.
      });
    return () => controller.abort();
  }, []);

  function findService() {
    const prepared = prepareDiscoveryTarget(scanTarget);
    if (!prepared.ok) {
      setTargetError(prepared.error);
      targetRef.current?.focus();
      return;
    }
    setTargetError('');
    if (prepared.target) openScan({ initialTarget: prepared.target, autoStart: true });
    else openScan();
  }
  function openService() {
    const prepared = prepareServiceEntry(scanTarget, workbench);
    const result = prepared.ok ? openHandoff(prepared.handoff, { memoryOnly: true }) : prepared;
    if (!result.ok) {
      setTargetError(result.error);
      targetRef.current?.focus();
    } else setTargetError('');
  }
  function openRecent(discovery: (typeof discoveries)[number], kind: 'grpc' | 'http') {
    setHandoffError(null);
    const result = kind === 'grpc' ? openGRPCDiscovery(discovery) : openHTTPDiscovery(discovery);
    if (result && !result.ok) setHandoffError({ message: result.error, target: discovery.address });
  }
  return (
    <div className="pp-home">
      <PageHeader>
        <div>
          <h1>What do you need to check?</h1>
          <p>Open a draft or choose a tool below.</p>
        </div>
      </PageHeader>
      <div className="pp-home-content">
        <section className="pp-home-start" aria-labelledby="home-target-title">
          <h2 id="home-target-title" className="sr-only">
            Open a service
          </h2>
          <form
            aria-label="Open a service"
            onSubmit={(event) => {
              event.preventDefault();
              openService();
            }}
          >
            <label className="pp-home-workbench">
              <span>Workbench</span>
              <select
                value={workbench}
                onChange={(event) => {
                  setWorkbench(event.target.value as ServiceWorkbench);
                  setTargetError('');
                }}
              >
                <option value="http">HTTP request</option>
                <option value="grpc-tls">gRPC · TLS</option>
                <option value="grpc-plaintext">gRPC · plaintext</option>
                <option value="route">Next hop</option>
                <option value="path">Network path</option>
              </select>
            </label>
            <label className="pp-home-target">
              <span>Service address</span>
              <input
                ref={targetRef}
                value={scanTarget}
                onChange={(event) => {
                  setScanTarget(event.target.value);
                  setTargetError('');
                }}
                placeholder={
                  workbench === 'http'
                    ? 'https://api.example.com'
                    : workbench.startsWith('grpc')
                      ? 'localhost:50051'
                      : 'Hostname or IP address'
                }
                autoComplete="off"
                spellCheck={false}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && event.nativeEvent.isComposing)
                    event.preventDefault();
                }}
                aria-describedby={
                  targetError ? 'home-target-help home-target-error' : 'home-target-help'
                }
                aria-invalid={Boolean(targetError)}
              />
            </label>
            <button type="submit">
              Open{' '}
              {workbench === 'http'
                ? 'HTTP'
                : workbench === 'route'
                  ? 'next hop'
                  : workbench === 'path'
                    ? 'path'
                    : 'gRPC'}
            </button>
          </form>
          {targetError ? (
            <p id="home-target-error" className="pp-home-error" role="alert">
              {targetError}
            </p>
          ) : null}
          <div className="pp-home-hint">
            <span id="home-target-help">Unsent draft.</span>
            <button
              type="button"
              className="pp-home-discover"
              aria-describedby="home-scan-help"
              onClick={findService}
            >
              Find a service instead
            </button>
            <span id="home-scan-help">Discovery probes TCP, HTTP and gRPC reflection.</span>
          </div>
        </section>
        <div className="pp-home-columns">
          <section className="pp-home-quick" aria-labelledby="home-quick-title">
            <header>
              <h2 id="home-quick-title">Quick starts</h2>
              <Link to="/protocols">All inspection tools</Link>
            </header>
            <div className="pp-home-quick-grid">
              {quickStarts.map(([route, label, detail, Icon]) => (
                <Link key={route} to={route} preload={false} className="pp-home-quick-link">
                  <Icon aria-hidden="true" />
                  <span>
                    <strong>{label}</strong>
                    <small>{detail}</small>
                  </span>
                </Link>
              ))}
            </div>
          </section>
          <section className="pp-home-recent" aria-labelledby="recent-title">
            <header>
              <h2 id="recent-title">Recent services</h2>
              <span>This browser</span>
            </header>
            {handoffError ? (
              <p className="pp-home-error" role="alert">
                {handoffError.message}{' '}
                <button
                  type="button"
                  onClick={() => openScan({ initialTarget: handoffError.target, autoStart: false })}
                >
                  Scan again
                </button>
              </p>
            ) : null}
            {discoveries.length ? (
              <div className="pp-home-recent-list">
                {discoveries.map((discovery) => (
                  <article key={`${discovery.address}-${discovery.discoveredAt}`}>
                    <div>
                      <strong title={discovery.address}>{discovery.address}</strong>
                      <small>{compactDate(discovery.discoveredAt)}</small>
                    </div>
                    <div className="pp-home-recent-actions">
                      {discovery.grpc ? (
                        <button
                          type="button"
                          aria-label={`Open ${discovery.address} in gRPC`}
                          onClick={() => openRecent(discovery, 'grpc')}
                        >
                          gRPC <ArrowRight aria-hidden="true" />
                        </button>
                      ) : null}
                      {discovery.http ? (
                        <button
                          type="button"
                          aria-label={`Open ${discovery.address} in HTTP`}
                          onClick={() => openRecent(discovery, 'http')}
                        >
                          HTTP <ArrowRight aria-hidden="true" />
                        </button>
                      ) : null}
                      {!discovery.grpc && !discovery.http ? <span>Open TCP</span> : null}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="pp-home-empty">
                <p>Services you discover appear here.</p>
                <button type="button" onClick={() => targetRef.current?.focus()}>
                  Check an address <ArrowRight aria-hidden="true" />
                </button>
                <Link to="/network/path">
                  Trace a network path <ArrowRight aria-hidden="true" />
                </Link>
              </div>
            )}
          </section>
        </div>
        <section className="pp-home-more" aria-labelledby="home-more-title">
          <h2 id="home-more-title">More tools</h2>
          <div>
            {moreTools.map(([route, label, Icon]) => {
              return (
                <Link key={route} to={route} preload={false}>
                  <Icon aria-hidden="true" />
                  <span>{label}</span>
                  <ArrowRight aria-hidden="true" />
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
