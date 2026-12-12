import { Link } from '@tanstack/react-router';
import { ArrowRight, LoaderCircle, Route, Save, ShieldCheck, Square } from 'lucide-react';
import { lazy, Suspense, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { EmptyState } from '@/console/shell/EmptyState';
import { PageHeader } from '@/console/shell/PageHeader';
import { classNames, compactDate } from '@/shared/runtime';
import { handoffEvidence } from './app/handoff-display';
import type { ConsumedHandoffFor } from './app/handoff-store';
import type { IPAttribution } from './ip-attribution';
import { NetworkPathDrafts } from './NetworkPathDrafts';
import {
  buildHopRows,
  type PathCapabilities,
  type PathTrace,
  summarizePathTrace,
} from './network-path';
import { fetchPathCapabilities, type PathTraceRequest, traceNetworkPath } from './network-path-api';
import { parsePathDestination, takePathHandoff } from './network-path-draft';
import { focusNetworkControl, useNetworkOperation } from './network-path-operation';
import { OperationHistoryControl } from './OperationHistoryControl';
import { ProtocolInfo } from './ProtocolInfo';
import { protocolShellEvents } from './ProtocolShellContext';
import { OperationStatus } from './shell/OperationStatus';
import { rememberPathWebsiteTarget } from './website-draft';

const HopAttribution = lazy(() => import('./HopAttribution'));
const NetworkPathMap = lazy(() => import('./NetworkPathMap'));
const PathEvidenceNotes = lazy(() =>
  import('./NetworkPathMap').then((module) => ({ default: module.PathEvidenceNotes }))
);
const NetworkPathGeography = lazy(() => import('./NetworkPathGeography'));

function literalFamily(host: string): 'ipv4' | 'ipv6' | undefined {
  if (/^\d+(\.\d+){3}$/.test(host)) return 'ipv4';
  if (!host.includes(':')) return;
  try {
    // The native resolver unmaps IPv4-mapped IPv6 literals before checking the family.
    const address = new URL(`http://[${host.split('%')[0]}]/`).hostname;
    return /^\[::ffff:[\da-f]+:[\da-f]+\]$/.test(address) ? 'ipv4' : 'ipv6';
  } catch {
    return;
  }
}

export function NetworkPathPanel({
  onSaveTrace,
  initialDestination,
}: {
  onSaveTrace?: (trace: PathTrace) => unknown;
  initialDestination?: string;
}) {
  const [capabilities, setCapabilities] = useState<PathCapabilities | null>(null);
  const [capabilityError, setCapabilityError] = useState('');
  const [capabilityAttempt, setCapabilityAttempt] = useState(0);
  const [destination, setDestination] = useState(initialDestination || '1.1.1.1');
  const [family, setFamily] = useState<PathTraceRequest['family']>('auto');
  const [method, setMethod] = useState<PathTraceRequest['method']>('auto');
  const [maxHops, setMaxHops] = useState(24);
  const [probesPerHop, setProbesPerHop] = useState(3);
  const [perProbeTimeoutMs, setPerProbeTimeoutMs] = useState(750);
  const [wallTimeoutMs, setWallTimeoutMs] = useState(20_000);
  const [trace, setTrace] = useState<PathTrace | null>(null);
  const [traceError, setTraceError] = useState('');
  const { busy: running, start, cancel } = useNetworkOperation('path');
  const destinationRef = useRef<HTMLInputElement | null>(null);
  const [handoff, setHandoff] = useState<ConsumedHandoffFor<'path-target-draft'> | null>(null);

  const applyPathDraft = useEffectEvent((explicit?: string) => {
    const pending = takePathHandoff();
    const draft = explicit || pending?.draft.target.target;
    if (!draft) return;
    cancel('stale');
    setFamily('auto');
    setMethod('auto');
    setDestination(draft);
    setHandoff(explicit ? null : pending);
    setTrace(null);
    setTraceError('');
  });

  useEffect(() => {
    applyPathDraft(initialDestination);
  }, [initialDestination]);

  useEffect(() => {
    if (handoff || traceError) destinationRef.current?.focus();
  }, [handoff, traceError]);

  useEffect(() => {
    const apply = () => applyPathDraft();
    window.addEventListener(protocolShellEvents.pendingHandoff, apply);
    return () => window.removeEventListener(protocolShellEvents.pendingHandoff, apply);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    if (capabilityAttempt > 0) setCapabilities(null);
    setCapabilityError('');
    void fetchPathCapabilities(controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        setCapabilities(response);
        setMaxHops(response.limits.defaultMaxHops);
        setProbesPerHop(response.limits.defaultProbesPerHop);
        setPerProbeTimeoutMs(response.limits.defaultProbeTimeoutMs);
        setWallTimeoutMs(response.limits.defaultWallTimeoutMs);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setCapabilityError(
          error instanceof Error && error.message.trim()
            ? error.message.trim()
            : 'Path capability evidence is unavailable.'
        );
      });
    return () => controller.abort();
  }, [capabilityAttempt]);

  const { target, service, addressFamily, invalid } = useMemo(() => {
    try {
      const { target, service } = parsePathDestination(destination);
      return { target, service, addressFamily: literalFamily(target) };
    } catch (error) {
      return {
        invalid: error instanceof Error ? error.message : 'Enter a hostname or IP address.',
      };
    }
  }, [destination]);
  const requiredFamily = addressFamily ?? family;
  const familyMismatch = family !== 'auto' && family !== requiredFamily;
  const availableCapabilities =
    capabilities?.capabilities.filter(
      (capability) =>
        capability.available &&
        (requiredFamily === 'auto' || capability.families.includes(requiredFamily))
    ) ?? [];
  const selectedCapability = availableCapabilities
    .sort(
      (left, right) =>
        ['udp', 'icmp', 'tcp'].indexOf(left.method) - ['udp', 'icmp', 'tcp'].indexOf(right.method)
    )
    .find((capability) => method === 'auto' || capability.method === method);
  const unavailableReason = capabilities?.capabilities.find(
    (item) =>
      !item.available &&
      item.reason &&
      (method === 'auto' || item.method === method) &&
      (requiredFamily === 'auto' || item.families.includes(requiredFamily))
  )?.reason;
  const limits = capabilities?.limits;
  const plan = [
    { label: 'Max hops', value: maxHops, set: setMaxHops, min: 1, max: limits?.maxHops ?? 32 },
    {
      label: 'Probes / hop',
      value: probesPerHop,
      set: setProbesPerHop,
      min: 1,
      max: limits?.maxProbesPerHop ?? 4,
    },
    {
      label: 'Probe timeout',
      value: perProbeTimeoutMs,
      set: setPerProbeTimeoutMs,
      min: limits?.minProbeTimeoutMs ?? 100,
      max: limits?.maxProbeTimeoutMs ?? 2_000,
      step: 50,
      unit: 'ms',
    },
    {
      label: 'Wall limit',
      value: wallTimeoutMs / 1_000,
      set: (seconds: number) => setWallTimeoutMs(seconds * 1_000),
      min: 1,
      max: (limits?.maxWallTimeoutMs ?? 30_000) / 1_000,
      unit: 's',
    },
  ];
  const invalidField = plan.find(
    ({ value, min, max }) => !Number.isInteger(value) || value < min || value > max
  );
  const maximumProbes = maxHops * probesPerHop;
  const planValid =
    limits && !familyMismatch && !invalidField && maximumProbes <= limits.maxTotalProbes;

  function updatePlan(update: () => void) {
    if (running) return;
    update();

    setTrace(null);
    setTraceError('');
  }

  function updateDestination(target: string) {
    updatePlan(() => setDestination(target));
    setHandoff(null);
  }

  async function runTrace() {
    if (!selectedCapability || !planValid || running || !destination.trim()) return;
    if (invalid) {
      setTraceError(invalid);
      return;
    }
    if (!target) return;
    const request = start(target);
    if (!request) return;
    setTrace(null);
    setTraceError('');
    try {
      const result = await traceNetworkPath(
        {
          destination: target,
          family,
          method,
          destinationPort: limits.defaultUdpPort,
          maxHops,
          probesPerHop,
          perProbeTimeoutMs,
          wallTimeoutMs,
          consent: { activeProbe: true, publicTarget: true },
        },
        request.signal
      );
      const accepted = request.finish(
        result.reached
          ? 'success'
          : result.termination === 'cancelled'
            ? 'cancelled'
            : result.termination === 'unreachable'
              ? 'failed'
              : 'partial',
        result.hops.length
      );
      if (accepted) setTrace(result);
    } catch (error) {
      if (request.finish('failed'))
        setTraceError((error instanceof Error && error.message.trim()) || 'Path trace failed.');
    }
  }

  function cancelTrace() {
    cancel('cancelled');
    setTraceError('Path trace cancelled.');
  }

  return (
    <section className="pp-network-path" aria-labelledby="network-path-title">
      <PageHeader className="pp-network-page-heading">
        <div>
          <h1 id="network-path-title">Network path</h1>
          <p>Measure hop replies from the ProtoPeek host. This does not test a service port.</p>
        </div>
        <ProtocolInfo protocol="path" />
        {!running && !trace && (
          <NetworkPathDrafts
            key={destination}
            from="path"
            target={destination}
            provenance={handoff?.provenance}
          />
        )}
        {capabilities ? (
          selectedCapability ? (
            <span className="pp-path-capability is-ready">
              <ShieldCheck aria-hidden="true" /> Built in · no elevation
            </span>
          ) : (
            <span className="pp-path-capability is-unavailable">Trace unavailable</span>
          )
        ) : capabilityError ? (
          <span className="pp-path-capability is-unavailable">Capability unavailable</span>
        ) : (
          <span className="pp-path-capability">
            <LoaderCircle aria-hidden="true" /> Checking capability
          </span>
        )}
      </PageHeader>
      <OperationHistoryControl operations={['path']} />
      {handoff && !running && !trace && !traceError ? (
        <p role="status">
          {handoffEvidence(handoff.provenance, handoff.storage === 'memory')}. No trace was started
          by this draft.
        </p>
      ) : null}

      <details className="pp-path-target-examples">
        <summary>Example targets · Cloudflare / Google DNS</summary>
        <section className="pp-path-presets" aria-label="Trace target presets">
          {(
            [
              ['Cloudflare', '1.1.1.1', 'not a fixed datacenter'],
              ['Google', '8.8.8.8', 'path can change'],
            ] as const
          ).map(([provider, address, caveat]) => (
            <button
              key={address}
              type="button"
              className={destination === address ? 'is-selected' : ''}
              disabled={running}
              onClick={() => updateDestination(address)}
            >
              <strong>{provider} resolver</strong>
              <code>{address}</code>
              <small>Anycast target · {caveat}</small>
            </button>
          ))}
        </section>
      </details>

      <div className="pp-path-controls">
        <label className="pp-path-target">
          <span>Hostname or IP</span>
          <input
            ref={destinationRef}
            value={destination}
            disabled={running}
            onChange={(event) => updateDestination(event.target.value)}
            spellCheck={false}
            placeholder="example.com, a website URL, or an IP address"
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void runTrace();
              }
            }}
          />
        </label>
        <label>
          <span>Address family</span>
          <select
            value={family}
            disabled={running}
            onChange={(event) =>
              updatePlan(() => setFamily(event.target.value as PathTraceRequest['family']))
            }
          >
            <option value="auto">Auto</option>
            <option value="ipv4">IPv4</option>
            <option value="ipv6">IPv6</option>
          </select>
        </label>
        <label>
          <span>Probe method</span>
          <select
            value={method}
            disabled={running}
            onChange={(event) =>
              updatePlan(() => setMethod(event.target.value as PathTraceRequest['method']))
            }
          >
            <option value="auto">
              Auto · native {selectedCapability?.method.toUpperCase() ?? 'probe'}
            </option>
            {(['udp', 'icmp', 'tcp'] as const).map((probeMethod) => {
              const available = availableCapabilities.some((entry) => entry.method === probeMethod);
              return (
                <option key={probeMethod} value={probeMethod} disabled={!available}>
                  {probeMethod.toUpperCase()} {available ? '' : '· unavailable'}
                </option>
              );
            })}
          </select>
        </label>
        <button
          ref={running ? focusNetworkControl : undefined}
          type="button"
          className={classNames('pp-path-run', running && 'is-cancel')}
          disabled={!running && (!selectedCapability || !planValid || !destination.trim())}
          onClick={running ? cancelTrace : () => void runTrace()}
        >
          {running ? <Square aria-hidden="true" /> : <Route aria-hidden="true" />}
          {running ? 'Cancel trace' : 'Trace path'}
        </button>
      </div>

      <details className="pp-path-plan">
        <summary>Probe plan and limits</summary>
        <div>
          {plan.map(({ label, value, min, max, set, step, unit }) => (
            <label key={label}>
              {label}
              <input
                type="number"
                min={min}
                max={max}
                step={step}
                value={value}
                disabled={running || !limits}
                onChange={(event) => updatePlan(() => set(Number(event.target.value)))}
              />
              {unit}
            </label>
          ))}
        </div>
      </details>

      <OperationStatus busy={running} label="Tracing network path" />
      <div className="pp-path-consent">
        <div>
          Trace path sends active{' '}
          {method === 'auto'
            ? (selectedCapability?.method.toUpperCase() ?? 'native')
            : method.toUpperCase()}{' '}
          path probes, including probes to public Internet targets.
        </div>
        <span>
          {maxHops} hops × {probesPerHop} probes · {maximumProbes} maximum probes ·{' '}
          {perProbeTimeoutMs} ms each · {wallTimeoutMs / 1_000} s wall
        </span>
      </div>

      {limits && !planValid ? (
        <p className="pp-evidence-error" role="alert">
          {familyMismatch
            ? 'The address does not match the selected family. Choose Auto or change the destination.'
            : invalidField
              ? `${invalidField.label}: use a whole number from ${invalidField.min} to ${invalidField.max}${invalidField.unit ?? ''}.`
              : `This ${maximumProbes}-probe plan exceeds the ${limits.maxTotalProbes}-probe backend limit. Reduce hops or probes per hop.`}
        </p>
      ) : null}

      {capabilityError ? (
        <div className="pp-evidence-error" role="alert">
          <p>Could not load path tracing capabilities.</p>
          <details>
            <summary>Technical detail</summary>
            {capabilityError}
          </details>
          <button type="button" onClick={() => setCapabilityAttempt((attempt) => attempt + 1)}>
            Retry capability check
          </button>
        </div>
      ) : null}
      {capabilities && !selectedCapability ? (
        <div className="pp-path-unavailable" role="status">
          <strong>
            No {method === 'auto' ? 'native' : method.toUpperCase()} path tracer is available for{' '}
            {requiredFamily === 'auto' ? 'this platform' : requiredFamily.toUpperCase()}.
          </strong>
          {unavailableReason && <p>{unavailableReason}</p>}
          <p>
            ProtoPeek never runs a package manager or asks for root/admin. Next hop checks the
            kernel route without path probes.
          </p>
        </div>
      ) : null}
      {traceError ? (
        <p className="pp-path-status" role={traceError.endsWith('cancelled.') ? 'status' : 'alert'}>
          {traceError}
        </p>
      ) : null}
      {trace && service ? (
        <PathEvidence
          trace={trace}
          destination={service}
          onAttribution={(attribution) =>
            setTrace((current) => (current === trace ? { ...trace, attribution } : current))
          }
          onSave={onSaveTrace}
        />
      ) : selectedCapability && !running && !traceError && planValid && !handoff ? (
        <EmptyState title="No active trace yet">
          Choose Trace path to measure this host. For a service URL, only the host is traced.
        </EmptyState>
      ) : null}
    </section>
  );
}

function PathEvidence({
  trace,
  destination,
  onSave,
  onAttribution,
}: {
  trace: PathTrace;
  destination: string;
  onSave?: (trace: PathTrace) => unknown;
  onAttribution: (result: IPAttribution) => void;
}) {
  const [saved, setSaved] = useState<PathTrace>();
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  async function save() {
    if (!onSave || saving) return;
    setSaving(true);
    setSaveError('');
    try {
      if ((await onSave(trace)) !== false) setSaved(trace);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Path evidence could not be saved.');
    } finally {
      setSaving(false);
    }
  }
  const rows = useMemo(() => buildHopRows(trace), [trace]);
  const summary = summarizePathTrace(trace, rows);
  const { route, resolution } = trace;
  const { pinnedAddress, input } = resolution;
  const interfaceLabel = route.interfaceName || `Interface ${route.interfaceIndex || 'unknown'}`;
  const gateway = route.local
    ? 'local'
    : route.onLink
      ? 'on-link'
      : route.nextHop || 'gateway unknown';
  const samples = rows.reduce((total, row) => total + row.samples.length, 0);
  const outcome = trace.reached
    ? 'Destination reached'
    : trace.termination === 'unreachable'
      ? 'Unreachable response'
      : trace.termination === 'cancelled'
        ? 'Trace cancelled'
        : trace.termination === 'deadline'
          ? 'Time limit reached'
          : trace.termination === 'max-hops' || trace.termination === 'hop-limit'
            ? 'Hop limit reached'
            : 'Partial path';
  const rtt =
    summary.destinationRTT === null
      ? ''
      : `${formatMilliseconds(summary.destinationRTT)} median RTT`;
  const stages = [
    [
      resolution.source === 'literal' ? 'Literal address' : 'DNS resolution',
      resolution.answers.map(({ address }) => address).join(', ') || 'No answers reported',
      `${resolution.source} · ${formatMilliseconds(resolution.durationMs)}`,
    ],
    [
      'Kernel route',
      route.status === 'ok' ? `${interfaceLabel} · ${gateway}` : route.status,
      `${route.error || route.sourceIp || 'source not reported'} · ${route.backend}`,
    ],
    ['Active hop trace', `${summary.responderCount} distinct responders`, trace.backend],
    [
      trace.reached ? 'Destination reached' : 'Destination not confirmed',
      pinnedAddress,
      rtt || trace.termination,
      trace.reached ? 'is-reached' : 'is-partial',
    ],
  ];
  return (
    <section
      className="pp-path-evidence"
      aria-labelledby="path-outcome"
      tabIndex={-1}
      ref={focusNetworkControl}
    >
      <div className="pp-path-result-heading">
        <div>
          <span className="pp-kicker">Hop evidence from this machine</span>
          <h2 id="path-outcome">
            {outcome} · {input === pinnedAddress ? '' : `${input} → `}
            {pinnedAddress}
          </h2>
          <p>
            {resolution.pinnedFamily.toUpperCase()} · {trace.method.toUpperCase()} ·{' '}
            {samples
              ? `${summary.respondingHopSlots}/${summary.hopSlots} responding hop slots · ${samples} samples`
              : 'No hop samples returned'}
            {rtt && ` · ${rtt}`}
          </p>
          <p>
            {compactDate(trace.observedAt)} · {formatMilliseconds(trace.durationMs)} total ·{' '}
            {trace.reached
              ? 'Service health was not tested.'
              : 'Destination not confirmed. Missing replies do not prove an outage.'}
          </p>
        </div>
        {onSave ? (
          <button type="button" onClick={save} disabled={saving || saved === trace}>
            <Save aria-hidden="true" />{' '}
            {saving ? 'Saving…' : saved === trace ? 'Trace saved' : 'Save trace'}
          </button>
        ) : null}
      </div>
      {saveError && <p role="alert">{saveError}</p>}
      <nav className="pp-path-next-actions" aria-label="Explore this destination">
        <NetworkPathDrafts from="path" target={pinnedAddress} observedAt={trace.observedAt} />
        <Link to="/network/diagnostics" search={{ mode: 'diagnose', target: destination }}>
          Prepare connection check
        </Link>
        <Link to="/network/ports" search={{ host: pinnedAddress }}>
          Scan destination ports <ArrowRight aria-hidden="true" />
        </Link>
        <Link to="/security" onClick={() => rememberPathWebsiteTarget(input)}>
          Website response &amp; TLS <ArrowRight aria-hidden="true" />
        </Link>
      </nav>
      <details className="pp-path-resolution-details">
        <summary>Resolution and route details</summary>
        <section className="pp-evidence-spine" aria-label="Network evidence spine">
          {stages.map(([label, value, detail, status], index) => (
            <article key={label} className={status}>
              <span>0{index + 1}</span>
              <div>
                <small>{label}</small>
                <strong>{value}</strong>
                <p>{detail}</p>
              </div>
              {index < stages.length - 1 && <ArrowRight aria-hidden="true" />}
            </article>
          ))}
        </section>
      </details>

      {samples > 0 && (
        <Suspense fallback={<p role="status">Preparing the measured hop map…</p>}>
          <NetworkPathMap trace={trace} />
        </Suspense>
      )}
      {summary.responderCount > 0 && (
        <Suspense fallback={<p>Loading optional hop labels…</p>}>
          <HopAttribution
            addresses={rows.flatMap((row) => row.responders)}
            result={trace.attribution}
            onResult={onAttribution}
          />
        </Suspense>
      )}

      {trace.attribution ? (
        <Suspense fallback={<p>Preparing the approximate location map…</p>}>
          <NetworkPathGeography trace={trace} />
        </Suspense>
      ) : null}

      <div className="pp-hop-spine">
        {rows.map((row) => (
          <article key={row.ttl} className={`is-${row.state}`}>
            <span className="pp-hop-ttl">{String(row.ttl).padStart(2, '0')}</span>
            <i aria-hidden="true" />
            <div>
              <header>
                <strong>
                  {row.responders.length
                    ? row.responders.join(' · ')
                    : row.samples.length
                      ? 'No reply · this hop may still forward traffic'
                      : 'No samples returned'}
                </strong>
                <small>{row.state === 'mixed' ? 'Mixed reply' : row.state}</small>
              </header>
              {row.responders.map((address) => {
                const label = trace.attribution?.entries.find((entry) => entry.ip === address);
                return label ? (
                  <p className="pp-hop-location" key={address}>
                    {address} ·{' '}
                    {label.status === 'observed'
                      ? [
                          label.asn ? `AS${label.asn}` : '',
                          label.isp || label.organization || 'Provider unknown',
                          [label.city, label.region, label.country].filter(Boolean).join(', ') ||
                            'Location unknown',
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : label.note}{' '}
                    {label.status === 'observed'
                      ? `· approximate · ${compactDate(label.observedAt)}${label.cached ? ' · cached' : ''}`
                      : ''}
                  </p>
                ) : null;
              })}
              {row.rtt ? (
                <p>RTT from this machine · {formatRTT(row.rtt)}</p>
              ) : row.responderRTTs.length > 1 ? (
                <ul
                  className="pp-hop-responder-rtts"
                  aria-label={`Hop ${row.ttl} RTT by responder`}
                >
                  {row.responderRTTs.map(({ responder, rtt }) => (
                    <li key={responder}>
                      <code>{responder}</code> · RTT {formatRTT(rtt)}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>RTT from this machine · no timed reply</p>
              )}
              <ul className="pp-hop-samples" aria-label={`Hop ${row.ttl} probe samples`}>
                {row.samples.map((sample) => (
                  <li key={sample.sequence} className={`is-${sample.status}`}>
                    #{sample.sequence} {sample.status !== 'reply' && sample.status}{' '}
                    {sample.rttMs !== null && formatMilliseconds(sample.rttMs)}
                  </li>
                ))}
              </ul>
            </div>
          </article>
        ))}
      </div>

      <Suspense fallback={<p role="status">Loading trace notes and raw evidence…</p>}>
        <PathEvidenceNotes trace={trace} />
      </Suspense>
    </section>
  );
}

function formatMilliseconds(value: number) {
  return `${value < 10 ? value.toFixed(2) : value.toFixed(1)} ms`;
}

function formatRTT(rtt: { min: number; median: number; max: number }) {
  return `min ${formatMilliseconds(rtt.min)} · median ${formatMilliseconds(rtt.median)} · max ${formatMilliseconds(rtt.max)}`;
}
