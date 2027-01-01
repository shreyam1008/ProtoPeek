import { Link } from '@tanstack/react-router';
import {
  Activity,
  ArrowRight,
  CircleAlert,
  Clock3,
  LoaderCircle,
  Search,
  ShieldCheck,
  Square,
} from 'lucide-react';
import { type FormEvent, lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { EmptyState } from '@/console/shell/EmptyState';
import { PageHeader } from '@/console/shell/PageHeader';
import { GraphButton } from './GraphButton';

import {
  type DomainCandidatesResult,
  fetchDomainCandidates,
  fetchWebsiteObservation,
  normalizeDomainHost,
  normalizeWebsiteURL,
  SecurityAPIError,
  type WebsiteObservationResult,
  type WebsiteTLSFailure,
} from './security-api';
import './security.css';
import { AccessibleTabs, TabPanel } from './AccessibleTabs';
import { preparePathTarget } from './network-path-draft';
import { ProtocolInfo } from './ProtocolInfo';
import { useProtocolShell } from './ProtocolShellContext';
import { useNarrowViewport } from './use-narrow-viewport';
import { readWebsiteTargets, rememberWebsiteTarget } from './website-draft';

type SearchPhase = 'idle' | 'loading' | 'success' | 'error' | 'cancelled';

const WebsiteEvidenceReport = lazy(() => import('./WebsiteEvidenceReport'));
const SecurityOfflineReview = lazy(() => import('./SecurityOfflineReview'));
const WebsitePathsPanel = lazy(() => import('./WebsitePathsPanel'));
type SecuritySection = 'website' | 'offline' | 'paths' | 'names' | 'related';
const securitySections: Array<{ value: SecuritySection; label: string }> = [
  { value: 'website', label: 'Response & TLS' },
  { value: 'offline', label: 'Offline review' },
  { value: 'paths', label: 'Standard paths' },
  { value: 'names', label: 'Subdomains' },
  { value: 'related', label: 'Related tools' },
];

const evidenceTools = [
  {
    title: 'DNS evidence',
    detail: 'Resolution and pinned addresses.',
    action: 'Open DNS evidence',
    to: '/network/path' as const,
  },
  {
    title: 'Next-hop route',
    detail: 'Kernel-selected route and interface.',
    action: 'Open route evidence',
    to: '/network/route' as const,
  },
  {
    title: 'Measured path',
    detail: 'Bounded hop trace, where supported.',
    action: 'Open network path',
    to: '/network/path' as const,
  },
  {
    title: 'Local discovery',
    detail: 'Authorized private /24-or-smaller scan.',
    action: 'Open local discovery',
    to: '/network/local' as const,
  },
] as const;

const observedAtFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'medium',
});

function observedAtLabel(value: string) {
  return observedAtFormatter.format(new Date(value));
}

function timingLabel(value: number | null) {
  if (value === null) return 'Not observed';
  return `${value < 10 ? value.toFixed(2) : value.toFixed(1)} ms`;
}

export function Security() {
  const narrow = useNarrowViewport();
  const [section, setSection] = useState<SecuritySection>('website');
  const inputID = useId();
  const disclosureID = useId();
  const [host, setHost] = useState(() => readWebsiteTargets().domain ?? '');
  const [websiteTarget, setWebsiteTarget] = useState(
    () => readWebsiteTargets().origin ?? readWebsiteTargets().domain ?? ''
  );
  const [storageError, setStorageError] = useState('');
  const [phase, setPhase] = useState<SearchPhase>('idle');
  const [result, setResult] = useState<DomainCandidatesResult | null>(null);
  const [message, setMessage] = useState('');
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      const controller = controllerRef.current;
      controllerRef.current = null;
      controller?.abort();
    },
    []
  );

  function changeHost(value: string) {
    setHost(value);

    setResult(null);
    setMessage('');
    setPhase('idle');
  }

  function changeWebsiteTarget(value: string) {
    setWebsiteTarget(value);
    try {
      changeHost(normalizeDomainHost(new URL(normalizeWebsiteURL(value)).hostname));
    } catch {
      changeHost('');
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase === 'loading') return;
    let normalizedHost: string;
    try {
      normalizedHost = normalizeDomainHost(host);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Enter a valid domain or host.');
      setPhase('error');
      return;
    }

    const controller = new AbortController();
    controllerRef.current?.abort();
    controllerRef.current = controller;
    setHost(normalizedHost);
    setStorageError(
      rememberWebsiteTarget('domain', normalizedHost)
        ? ''
        : 'This browser could not remember the domain.'
    );

    setResult(null);
    setMessage('');
    setPhase('loading');
    try {
      const next = await fetchDomainCandidates(normalizedHost, controller.signal);
      if (controllerRef.current !== controller) return;
      setResult(next);
      setPhase('success');
    } catch (cause) {
      if (controllerRef.current !== controller) return;
      if (cause instanceof Error && cause.name === 'AbortError') {
        setMessage('Lookup cancelled. No returned name was resolved or probed.');
        setPhase('cancelled');
      } else {
        setMessage(
          cause instanceof Error ? cause.message : 'Historical names could not be loaded.'
        );
        setPhase('error');
      }
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }

  function cancel() {
    const controller = controllerRef.current;
    controllerRef.current = null;
    controller?.abort();

    setMessage('Lookup cancelled. No returned name was resolved or probed.');
    setPhase('cancelled');
  }

  return (
    <div className="pp-security">
      <PageHeader className="pp-security-heading">
        <div>
          <h1>Security</h1>
          <p>
            Inspect website responses and certificates, or review headers and package.json offline.
          </p>
        </div>
        <ProtocolInfo protocol="website" />
      </PageHeader>

      <div className="pp-security-layout">
        <AccessibleTabs
          id="security-sections"
          label="Website tools"
          tabs={securitySections}
          value={section}
          orientation={narrow ? 'horizontal' : 'vertical'}
          className="pp-security-sections"
          onChange={(next) => {
            if (phase === 'loading') cancel();
            setSection(next);
          }}
        />
        <div className="pp-security-content">
          <TabPanel id="security-sections" tab="website" active={section === 'website'}>
            <WebsiteObservationPanel
              active={section === 'website'}
              url={websiteTarget}
              onTargetChange={changeWebsiteTarget}
              onExplore={(next) => setSection(next)}
            />
          </TabPanel>
          <TabPanel id="security-sections" tab="offline" active={section === 'offline'}>
            {section === 'offline' ? (
              <Suspense fallback={<p role="status">Loading offline review…</p>}>
                <SecurityOfflineReview />
              </Suspense>
            ) : null}
          </TabPanel>
          <TabPanel id="security-sections" tab="paths" active={section === 'paths'}>
            <Suspense fallback={<p role="status">Loading path checks…</p>}>
              <WebsitePathsPanel
                active={section === 'paths'}
                target={websiteTarget}
                onTargetChange={changeWebsiteTarget}
              />
            </Suspense>
          </TabPanel>
          <TabPanel id="security-sections" tab="names" active={section === 'names'}>
            <section className="pp-security-query" aria-labelledby="domain-query-title">
              <header>
                <div className="pp-security-query-title">
                  <span>Historical name index</span>
                  <h2 id="domain-query-title">Find historical names for a domain</h2>
                </div>
                <span className="pp-security-passive-state">Passive · no candidate probing</span>
              </header>
              <form onSubmit={(event) => void submit(event)}>
                <label htmlFor={inputID}>Apex or host</label>
                <div className="pp-security-query-row">
                  <input
                    id={inputID}
                    value={host}
                    type="text"
                    inputMode="url"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={1024}
                    disabled={phase === 'loading'}
                    placeholder="www.example.com"
                    aria-describedby={disclosureID}
                    onChange={(event) => changeHost(event.currentTarget.value)}
                  />
                  {phase === 'loading' ? (
                    <button type="button" className="pp-security-cancel" onClick={cancel}>
                      <Square aria-hidden="true" /> Cancel lookup
                    </button>
                  ) : (
                    <button type="submit" disabled={!host.trim()}>
                      <Search aria-hidden="true" /> Find historical names
                    </button>
                  )}
                </div>
                <div className="pp-security-disclosure">
                  <span id={disclosureID}>
                    <strong>Send this registrable domain to crt.name for this operation.</strong>
                    <small>
                      Only the apex, such as example.com, leaves ProtoPeek. Returned historical
                      names are listed here without DNS resolution, port checks, or requests.
                    </small>
                  </span>
                </div>
              </form>
              <div className="pp-security-remember">
                <span>
                  {storageError || 'Last submitted domain is remembered in this browser.'}
                </span>
                <button
                  type="button"
                  disabled={phase === 'loading' || !host}
                  onClick={() => {
                    changeHost('');
                    setStorageError(
                      rememberWebsiteTarget('domain', '')
                        ? ''
                        : 'Could not clear the remembered domain.'
                    );
                  }}
                >
                  Forget domain
                </button>
              </div>
            </section>

            <div className="pp-security-workspace" aria-busy={phase === 'loading'}>
              <section className="pp-security-results" aria-labelledby="domain-results-title">
                <header>
                  <div>
                    <span>Historical indexed names</span>
                    <h2 id="domain-results-title">Domain candidates</h2>
                  </div>
                  {result ? (
                    <span>
                      {result.candidates.length} retained{result.cached ? ' · cached' : ''}
                    </span>
                  ) : null}
                </header>

                {phase === 'idle' ? (
                  <div className="pp-security-empty">
                    <ShieldCheck aria-hidden="true" />
                    <h3>Nothing runs on page load.</h3>
                    <p>Enter a host, review the disclosure, then start one bounded lookup.</p>
                  </div>
                ) : null}
                {phase === 'loading' ? (
                  <div className="pp-security-empty" role="status" aria-live="polite">
                    <LoaderCircle className="is-spinning" aria-hidden="true" />
                    <h3>Asking crt.name for historical names…</h3>
                    <p>Looking up indexed names. Returned names are not contacted.</p>
                  </div>
                ) : null}
                {phase === 'error' ? (
                  <div className="pp-security-message is-error" role="alert">
                    <CircleAlert aria-hidden="true" />
                    <span>{message}</span>
                  </div>
                ) : null}
                {phase === 'cancelled' ? (
                  <div className="pp-security-message" role="status" aria-live="polite">
                    <Square aria-hidden="true" />
                    <span>{message}</span>
                  </div>
                ) : null}
                {phase === 'success' && result ? (
                  <CandidateResult
                    result={result}
                    onSelectWebsite={(name) => {
                      changeWebsiteTarget(`https://${name}`);
                      setSection('website');
                    }}
                  />
                ) : null}
              </section>

              <aside className="pp-security-boundary" aria-labelledby="evidence-boundary-title">
                <header>
                  <span>Interpretation boundary</span>
                  <h2 id="evidence-boundary-title">What this evidence means</h2>
                </header>
                <dl>
                  <div>
                    <dt>Source</dt>
                    <dd>crt.name · certificate transparency and other name sources</dd>
                  </div>
                  <div>
                    <dt>Observed</dt>
                    <dd>
                      {result ? observedAtLabel(result.observedAt) : 'After an explicit lookup'}
                    </dd>
                  </div>
                  <div>
                    <dt>Network contact</dt>
                    <dd>crt.name only; candidate names stay uncontacted</dd>
                  </div>
                  <div>
                    <dt>Conclusion</dt>
                    <dd>
                      Candidate names, not proof of a live host, open port, owner, or vulnerability
                    </dd>
                  </div>
                </dl>
                <p>
                  Wildcards remain patterns. A missing name does not prove that a subdomain never
                  existed or does not exist now.
                </p>
              </aside>
            </div>
          </TabPanel>
          <TabPanel id="security-sections" tab="related" active={section === 'related'}>
            <section className="pp-security-evidence" aria-labelledby="security-evidence-title">
              <header>
                <div className="pp-security-query-title">
                  <span>Available now</span>
                  <h2 id="security-evidence-title">Continue with shipped network evidence</h2>
                </div>
                <p>Each tool keeps its own method, scope, timing, and authorization visible.</p>
              </header>
              <div className="pp-security-evidence-grid">
                {evidenceTools.map((tool) => {
                  return (
                    <Link key={tool.title} to={tool.to} className="pp-security-evidence-card">
                      <span>
                        <strong>{tool.title}</strong>
                        <small>{tool.detail}</small>
                      </span>
                      <em>{tool.action}</em>
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  );
                })}
              </div>
            </section>

            <aside className="pp-security-planned" aria-label="Not in this build">
              <p>
                <strong>Not in this build:</strong> active vulnerability scans or authenticated
                security audits.
              </p>
            </aside>
          </TabPanel>
        </div>
      </div>
    </div>
  );
}

function WebsiteObservationPanel({
  active,
  url,
  onTargetChange,
  onExplore,
}: {
  active: boolean;
  url: string;
  onTargetChange: (value: string) => void;
  onExplore: (section: 'paths' | 'names') => void;
}) {
  const inputID = useId();
  const disclosureID = useId();
  const [storageError, setStorageError] = useState('');
  const [phase, setPhase] = useState<SearchPhase>('idle');
  const [result, setResult] = useState<WebsiteObservationResult | null>(null);
  const [tlsFailure, setTLSFailure] = useState<WebsiteTLSFailure | null>(null);
  const [message, setMessage] = useState('');
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!active || !result) return;
    let currentURL = '';
    try {
      currentURL = normalizeWebsiteURL(url);
    } catch {
      /* An incomplete draft has no evidence. */
    }
    if (currentURL !== result.url) {
      setResult(null);
      setPhase('idle');
      setMessage('');
    }
  }, [active, url, result]);

  useEffect(() => {
    if (!active && controllerRef.current) {
      controllerRef.current.abort();
      controllerRef.current = null;

      setPhase('cancelled');
      setMessage('Observation cancelled when leaving this section.');
    }
  }, [active]);

  useEffect(
    () => () => {
      const controller = controllerRef.current;
      controllerRef.current = null;
      controller?.abort();
    },
    []
  );

  function changeURL(value: string) {
    setTLSFailure(null);
    onTargetChange(value);

    setResult(null);
    setMessage('');
    setPhase('idle');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (phase === 'loading') return;
    let normalizedURL: string;
    try {
      normalizedURL = normalizeWebsiteURL(url);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Enter a valid public website URL.');
      setPhase('error');
      return;
    }

    const controller = new AbortController();
    controllerRef.current?.abort();
    controllerRef.current = controller;
    onTargetChange(normalizedURL);
    setStorageError(
      rememberWebsiteTarget('origin', normalizedURL)
        ? ''
        : 'This browser could not remember the website origin.'
    );
    setTLSFailure(null);

    setResult(null);
    setMessage('');
    setPhase('loading');
    try {
      const next = await fetchWebsiteObservation(normalizedURL, controller.signal);
      if (controllerRef.current !== controller) return;
      setResult(next);
      setPhase('success');
    } catch (cause) {
      if (controllerRef.current !== controller) return;
      if (cause instanceof Error && cause.name === 'AbortError') {
        setMessage('Observation cancelled. No redirect was followed and no body was read.');
        setPhase('cancelled');
      } else {
        setMessage(
          cause instanceof Error ? cause.message : 'Website evidence could not be loaded.'
        );
        setTLSFailure(cause instanceof SecurityAPIError ? (cause.tlsFailure ?? null) : null);
        setPhase('error');
      }
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  }

  function cancel() {
    const controller = controllerRef.current;
    controllerRef.current = null;
    controller?.abort();

    setMessage('Observation cancelled. No redirect was followed and no body was read.');
    setPhase('cancelled');
  }

  return (
    <section className="pp-security-website" aria-labelledby="website-observer-title">
      <header>
        <div>
          <h2 id="website-observer-title">Observe one public website response</h2>
          <p>
            Resolve and pin the target, send one credential-free HEAD request, and retain bounded
            DNS, HTTP, TLS, and timing evidence.
          </p>
        </div>
        <span className="pp-security-website-method">1 × HEAD · no redirects · no body</span>
      </header>

      <form onSubmit={(event) => void submit(event)}>
        <label htmlFor={inputID}>Public website URL</label>
        <div className="pp-security-query-row">
          <input
            id={inputID}
            value={url}
            type="text"
            inputMode="url"
            autoComplete="url"
            spellCheck={false}
            maxLength={8 * 1024}
            disabled={phase === 'loading'}
            placeholder="example.com or https://example.com/"
            aria-describedby={disclosureID}
            onChange={(event) => changeURL(event.currentTarget.value)}
          />
          {phase === 'loading' ? (
            <button type="button" className="pp-security-cancel" onClick={cancel}>
              <Square aria-hidden="true" /> Cancel observation
            </button>
          ) : (
            <button type="submit" disabled={!url.trim()}>
              <Activity aria-hidden="true" /> Observe website
            </button>
          )}
        </div>
        <div className="pp-security-disclosure">
          <span id={disclosureID}>
            <strong>Make one public HEAD request from this ProtoPeek host.</strong>
            <small>
              The URL path and this host’s public source address reach the website. ProtoPeek
              rejects queries and credentials, pins ordinary public addresses only, reads no body,
              and does not follow redirects.
            </small>
          </span>
        </div>
      </form>

      <div className="pp-security-remember">
        <span>
          {storageError ||
            'Only the website origin is remembered; paths and results stay in memory.'}
        </span>
        <button
          type="button"
          disabled={phase === 'loading' || !url}
          onClick={() => {
            changeURL('');
            setStorageError(
              rememberWebsiteTarget('origin', '') ? '' : 'Could not clear the remembered origin.'
            );
          }}
        >
          Forget website
        </button>
      </div>

      <div className="pp-security-website-workspace" aria-busy={phase === 'loading'}>
        <div className="pp-security-website-result">
          {phase === 'idle' ? (
            <EmptyState title="No website request has run.">
              Enter a website name and choose Observe website. HTTPS is used by default.
            </EmptyState>
          ) : null}
          {phase === 'loading' ? (
            <div className="pp-security-empty" role="status" aria-live="polite">
              <LoaderCircle className="is-spinning" aria-hidden="true" />
              <h3>Resolving, pinning, and observing one response…</h3>
              <p>Measuring DNS, connection, TLS, and the first response.</p>
            </div>
          ) : null}
          {phase === 'error' ? (
            <div className="pp-security-message is-error" role="alert">
              <CircleAlert aria-hidden="true" />
              <span>
                {message}
                <small className="pp-security-recovery">
                  {tlsFailure
                    ? 'For your site, check the hostname and validity dates, then confirm your server sends the intermediate certificates and the issuer is trusted.'
                    : 'Review the website and your connection, then choose Observe website to retry.'}
                </small>
                <Link to="/network/diagnostics" search={{ mode: 'diagnose' }}>
                  Use Diagnostics for a private endpoint or TLS trust check
                </Link>
              </span>
            </div>
          ) : null}
          {phase === 'cancelled' ? (
            <div className="pp-security-message" role="status" aria-live="polite">
              <Square aria-hidden="true" />
              <span>{message}</span>
            </div>
          ) : null}
          {phase === 'error' && tlsFailure ? (
            <section aria-label="Unverified certificate evidence">
              <h3>Unverified certificate evidence</h3>
              <p>
                The peer supplied this certificate, but verification rejected it. No HTTP request
                was sent.
              </p>
              <dl>
                <dt>Reason</dt>
                <dd>{tlsFailure.reason}</dd>
                <dt>Subject</dt>
                <dd>{tlsFailure.subject || 'Not reported'}</dd>
                <dt>Issuer</dt>
                <dd>{tlsFailure.issuer || 'Not reported'}</dd>
                <dt>Valid from</dt>
                <dd>{observedAtLabel(tlsFailure.notBefore)}</dd>
                <dt>Valid until</dt>
                <dd>{observedAtLabel(tlsFailure.notAfter)}</dd>
                <dt>Certificate names (up to eight)</dt>
                <dd>{tlsFailure.dnsNames.join(', ') || 'None reported'}</dd>
              </dl>
            </section>
          ) : null}
          {phase === 'success' && result ? (
            <WebsiteObservationResultView
              key={`${result.observedAt}:${result.url}`}
              result={result}
              onExplore={onExplore}
            />
          ) : null}
        </div>
      </div>
    </section>
  );
}

function WebsiteObservationResultView({
  result,
  onExplore,
}: {
  result: WebsiteObservationResult;
  onExplore: (section: 'paths' | 'names') => void;
}) {
  const { openScan } = useProtocolShell();
  const [handoffError, setHandoffError] = useState('');
  const endpoint = new URL(result.url);
  const headers = Object.entries(result.http.headers).sort(([left], [right]) =>
    left.localeCompare(right)
  );
  return (
    <div className="pp-security-website-evidence">
      <div className="pp-security-website-summary" role="status" aria-live="polite">
        <span className="pp-security-status-code">{result.http.statusCode}</span>
        <span>
          <strong>{result.http.status}</strong>
          <code>{result.url}</code>
        </span>
        <span>
          {result.method} · {result.http.protocol || 'Protocol not reported'}
          <small>{observedAtLabel(result.observedAt)}</small>
        </span>
      </div>

      <p className="pp-security-response-context">
        {result.http.statusCode >= 300 && result.http.statusCode < 400
          ? 'This is the redirect response, not the destination page. Its headers may differ from the final page; no redirect was followed.'
          : result.http.statusCode === 405 || result.http.statusCode === 501
            ? 'The server did not accept HEAD for this resource. This response does not describe what a browser GET would return. ProtoPeek did not retry with another method.'
            : result.http.statusCode >= 400
              ? 'The server returned an error or access response to this HEAD request. These headers describe that response, not necessarily the page a signed-in browser sees.'
              : 'One response from this device, at this time. CDN routing, request method, and server configuration can change the evidence on another run.'}
      </p>

      <nav className="pp-website-next-actions" aria-label="Explore this website">
        <Link
          to="/network/path"
          onClick={(event) => {
            if (
              !preparePathTarget(result.dns.hostname, {
                source: 'website-observation',
                quality: 'observed',
                observedAt: result.observedAt,
                path: '/security',
              })
            ) {
              event.preventDefault();
              setHandoffError(
                'This observation is stale or has an invalid target. Refresh it before opening a path draft.'
              );
            }
          }}
        >
          Trace route <ArrowRight aria-hidden="true" />
        </Link>
        <Link to="/network/ports" search={{ host: result.dns.hostname }}>
          Scan ports <ArrowRight aria-hidden="true" />
        </Link>
        <button
          type="button"
          onClick={() =>
            openScan({
              initialTarget: `${endpoint.hostname}:${endpoint.port || (endpoint.protocol === 'https:' ? '443' : '80')}`,
            })
          }
        >
          Inspect endpoint <ArrowRight aria-hidden="true" />
        </button>
        <button type="button" onClick={() => onExplore('names')}>
          Find subdomains <ArrowRight aria-hidden="true" />
        </button>
        <button type="button" onClick={() => onExplore('paths')}>
          Check standard paths <ArrowRight aria-hidden="true" />
        </button>
      </nav>
      {handoffError ? <p role="alert">{handoffError}</p> : null}

      <div className="pp-security-observation-grid">
        <article>
          <span>DNS pin</span>
          <strong>{result.dns.hostname}</strong>
          <div className="pp-security-addresses">
            {result.dns.pinnedAddresses.map((address) => (
              <code key={address}>{address}</code>
            ))}
          </div>
          <small>Resolution {timingLabel(result.dns.resolutionMs)}</small>
        </article>

        <article>
          <span>HTTP evidence</span>
          <strong>{result.http.protocol || 'Protocol not reported'}</strong>
          {result.http.redirectLocation ? (
            <p>
              Redirect reported, not followed: <code>{result.http.redirectLocation}</code>
            </p>
          ) : (
            <p>No redirect location was reported.</p>
          )}
          <small>{headers.length} selected header fields retained</small>
        </article>

        <article>
          <span>TLS evidence</span>
          {result.tls ? (
            <>
              <strong>{result.tls.version}</strong>
              <p>{result.tls.cipherSuite}</p>
              <small>
                {result.tls.verifiedChains} verified chain
                {result.tls.verifiedChains === 1 ? '' : 's'} reported
              </small>
            </>
          ) : (
            <>
              <strong>No TLS session</strong>
              <p>The observed URL did not return TLS connection evidence.</p>
            </>
          )}
        </article>

        <article>
          <span>Measured timing</span>
          <strong>{timingLabel(result.timings.totalMs)} total</strong>
          <dl className="pp-security-timings">
            <div className="pp-security-timing">
              <dt>Connect</dt>
              <dd>{timingLabel(result.timings.connectMs)}</dd>
            </div>
            <div className="pp-security-timing">
              <dt>TLS</dt>
              <dd>{timingLabel(result.timings.tlsHandshakeMs)}</dd>
            </div>
            <div className="pp-security-timing">
              <dt>First byte</dt>
              <dd>{timingLabel(result.timings.firstByteMs)}</dd>
            </div>
          </dl>
        </article>
      </div>

      <Suspense
        fallback={
          <div className="pp-security-report-loading" role="status" aria-live="polite">
            Preparing the local HEAD evidence report…
          </div>
        }
      >
        <WebsiteEvidenceReport result={result} />
      </Suspense>

      {result.tls ? (
        <details className="pp-security-tls-detail">
          <summary>Certificate detail</summary>
          <dl>
            <div>
              <dt>Subject</dt>
              <dd>{result.tls.subject}</dd>
            </div>
            <div>
              <dt>Issuer</dt>
              <dd>{result.tls.issuer}</dd>
            </div>
            <div>
              <dt>Validity</dt>
              <dd>
                {observedAtLabel(result.tls.notBefore)} — {observedAtLabel(result.tls.notAfter)}
              </dd>
            </div>
            <div>
              <dt>Server name</dt>
              <dd>{result.tls.serverName || 'Not reported'}</dd>
            </div>
            <div>
              <dt>Certificate names</dt>
              <dd>
                {result.tls.dnsNames.join(', ') || 'None reported'}
                <small>
                  Names covered by this certificate; this does not prove a live subdomain.
                </small>
              </dd>
            </div>
          </dl>
        </details>
      ) : null}

      <details className="pp-security-header-detail">
        <summary>Selected response headers ({headers.length})</summary>
        {headers.length ? (
          <dl>
            {headers.map(([name, values]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{values.join('\n')}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p>No selected response header was returned.</p>
        )}
      </details>
    </div>
  );
}

function CandidateResult({
  result,
  onSelectWebsite,
}: {
  result: DomainCandidatesResult;
  onSelectWebsite: (name: string) => void;
}) {
  const { openScan } = useProtocolShell();
  const [query, setQuery] = useState('');
  const candidates = result.candidates.filter((candidate) =>
    candidate.name.includes(query.trim().toLowerCase())
  );
  function saveNames() {
    const objectURL = URL.createObjectURL(
      new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' })
    );
    const link = document.createElement('a');
    link.href = objectURL;
    link.download = 'protopeek-domain-names.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(objectURL), 1000);
  }
  return (
    <div className="pp-security-result">
      <div className="pp-security-result-summary" role="status" aria-live="polite">
        <span>
          <strong>{result.apex}</strong>
          <small>{observedAtLabel(result.observedAt)}</small>
        </span>
        <span>{result.cached ? 'Cached provider result' : 'Fresh provider result'}</span>
      </div>
      {result.truncated ? (
        <p className="pp-security-result-note">
          The bounded result was truncated. No omitted candidate was contacted.
        </p>
      ) : null}
      {result.discarded ? (
        <p className="pp-security-result-note">
          {result.discarded}{' '}
          {result.discarded === 1
            ? 'invalid or out-of-scope provider entry was omitted.'
            : 'invalid or out-of-scope provider entries were omitted.'}
        </p>
      ) : null}
      {result.candidates.length ? (
        <>
          <div className="pp-security-name-actions">
            <input
              type="search"
              aria-label="Filter historical names"
              value={query}
              maxLength={253}
              placeholder="Filter names…"
              onChange={(event) => setQuery(event.target.value)}
            />
            <GraphButton name="Domain names" source={() => JSON.stringify(result, null, 2)} />
            <button type="button" onClick={saveNames}>
              Save names
            </button>
          </div>
          <ol
            className="pp-security-candidate-list"
            aria-label={`Historical indexed names for ${result.apex}`}
          >
            {candidates.map((candidate, index) => (
              <li key={candidate.name}>
                <span>{String(index + 1).padStart(2, '0')}</span>
                <code>{candidate.name}</code>
                <em>{candidate.wildcard ? 'Wildcard pattern' : 'Historical name'}</em>
                {!candidate.wildcard ? (
                  <span className="pp-domain-candidate-actions">
                    <button
                      type="button"
                      aria-label={`Observe ${candidate.name}`}
                      onClick={() => onSelectWebsite(candidate.name)}
                    >
                      Website
                    </button>
                    <button
                      type="button"
                      aria-label={`Inspect ${candidate.name}`}
                      onClick={() => openScan({ initialTarget: `${candidate.name}:443` })}
                    >
                      Inspect…
                    </button>
                  </span>
                ) : (
                  <span />
                )}
              </li>
            ))}
          </ol>
          {candidates.length === 0 ? (
            <p className="pp-security-result-note">No names match this filter.</p>
          ) : null}
        </>
      ) : (
        <div className="pp-security-no-results">
          <Clock3 aria-hidden="true" />
          <span>
            <strong>No in-scope names were returned.</strong>
            <small>This is not proof that no current or historical subdomain exists.</small>
          </span>
        </div>
      )}
    </div>
  );
}
