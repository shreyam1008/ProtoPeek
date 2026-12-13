import type { WebsiteEvidenceCheck, WebsiteEvidenceStatus } from './website-evidence';

type Check = Omit<WebsiteEvidenceCheck, 'sourceFields'>;

const statusLabels: Record<WebsiteEvidenceStatus, string> = {
  observed: 'Observed',
  'not observed': 'Not observed',
  attention: 'Attention',
};

function ownerGuidance({ id, status }: Check) {
  const observed = status === 'observed';
  switch (id) {
    case 'https-tls':
      return observed
        ? 'Schedule certificate renewal before expiry and check that the renewed chain reaches your edge server.'
        : 'Configure HTTPS with a current certificate for this hostname and serve the intermediate certificates.';
    case 'hsts':
      return observed
        ? 'HSTS keeps future visits on HTTPS. Check that every subdomain supports HTTPS before using includeSubDomains.'
        : 'Once HTTPS works reliably, send Strict-Transport-Security: max-age=300 over HTTPS. Increase it gradually to keep future visits on HTTPS.';
    case 'csp':
      return 'CSP limits which resources a page can load. Trial required sources with Content-Security-Policy-Report-Only on HTML pages before enforcing changes.';
    case 'frame-embedding':
      return "To control who can embed your page, list trusted parents in CSP frame-ancestors. Use frame-ancestors 'none' if embedding is unnecessary.";
    case 'nosniff':
      return 'Serve scripts and styles with the right Content-Type and set X-Content-Type-Options: nosniff so browsers reject mismatched types.';
    case 'referrer-policy':
      return 'To keep URL paths out of cross-origin referrers, use Referrer-Policy: strict-origin-when-cross-origin or a stricter policy.';
    case 'permissions-policy':
      return 'Restrict unused browser features. For example, Permissions-Policy: camera=(), microphone=() disables access to both devices.';
    case 'server-disclosure':
      return observed
        ? 'Check your server and proxy settings for unnecessary product details. A banner cannot verify the software in use.'
        : 'A Server header is optional. Use your deployment records to identify the serving software.';
    case 'redirect-https':
      return 'Point HTTP redirects to the intended HTTPS URL and keep subsequent destinations on HTTPS.';
  }
}

export function SecurityEvidenceChecks({
  checks,
  pasted = false,
}: {
  checks: Check[];
  pasted?: boolean;
}) {
  const count = (status: WebsiteEvidenceStatus) =>
    checks.filter((check) => check.status === status).length;
  const attention = count('attention');
  const totals = `${count('observed')} observed · ${count('not observed')} not observed · ${attention} ${attention === 1 ? 'needs' : 'need'} review`;
  const content = (
    <>
      <p>
        Observed means the evidence is present, not that a browser enforces it. Not observed applies
        only to {pasted ? 'this paste' : 'this HEAD response'}. Attention flags a value or context
        to review.
      </p>
      <ul
        className="pp-security-check-list"
        aria-label={pasted ? 'Pasted browser policies' : 'HEAD response evidence checks'}
      >
        {checks.map((check) => (
          <li key={check.id} className={`is-${check.status.replace(' ', '-')}`}>
            <div>
              <strong>{check.label}</strong>
              <span>{statusLabels[check.status]}</span>
            </div>
            <div>
              <p>{check.summary}</p>
              <p>{ownerGuidance(check)}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
  return pasted ? (
    <section className="pp-website-header-checks" aria-label="Browser protections">
      <h3>Browser protections</h3>
      <p role="status">{totals}</p>
      {content}
    </section>
  ) : (
    <details className="pp-website-header-checks">
      <summary>Response policies · {totals}</summary>
      {content}
    </details>
  );
}
