export type WebsiteEvidenceStatus = 'observed' | 'not observed' | 'attention';

export const policyHeaders = {
  hsts: ['strict-transport-security'],
  csp: ['content-security-policy'],
  'frame-embedding': ['content-security-policy', 'x-frame-options'],
  nosniff: ['x-content-type-options'],
  'referrer-policy': ['referrer-policy'],
  'permissions-policy': ['permissions-policy'],
} as const;

type Evidence = { status: WebsiteEvidenceStatus; summary: string };
export type BrowserPolicyCheck = Evidence & { id: keyof typeof policyHeaders; label: string };

function presence(label: string, values: string[]): Evidence {
  if (!values.length)
    return { status: 'not observed', summary: `No ${label} header was observed.` };
  if (values.includes('')) {
    return { status: 'attention', summary: `${label} included an empty value.` };
  }
  return {
    status: 'observed',
    summary: `${label} was present${values.length > 1 ? ` with ${values.length} distinct values` : ''}.`,
  };
}

function hsts(values: string[], protocol?: string): Evidence {
  const label = 'Strict-Transport-Security';
  if (!values.length || values.includes('')) return presence(label, values);
  if (protocol === 'http:') {
    return {
      status: 'attention',
      summary: `${label} was observed on HTTP, where browsers do not accept it.`,
    };
  }
  if (values.length > 1) {
    return { status: 'attention', summary: `Multiple distinct ${label} values were observed.` };
  }
  const directives = values[0]
    .split(';')
    .map((part) => part.trim())
    .filter((part) => /^max-age(?:\s|=|$)/i.test(part));
  const match = directives[0]?.match(/^max-age\s*=\s*(?:"(\d+)"|(\d+))$/i);
  const seconds = match?.[1] ?? match?.[2];
  if (directives.length !== 1 || !seconds) {
    return { status: 'attention', summary: `${label} needs a single numeric max-age directive.` };
  }
  if (/^0+$/.test(seconds)) {
    return {
      status: 'attention',
      summary: `${label} has max-age=0, asking browsers to clear this host’s policy.`,
    };
  }
  return {
    status: 'observed',
    summary: protocol
      ? `${label} was retained with max-age=${seconds}.`
      : `${label} has a positive max-age. A paste cannot verify HTTPS delivery.`,
  };
}

function framing(csp: string[], options: string[]): Evidence {
  const ancestors = csp
    .flatMap((policy) => policy.split(/[;,]/))
    .map((part) => part.trim())
    .filter((part) => /^frame-ancestors(?:\s|$)/i.test(part));
  if (ancestors.length) {
    if (ancestors.some((part) => /^frame-ancestors$/i.test(part))) {
      return {
        status: 'attention',
        summary: 'A CSP frame-ancestors directive has no source list.',
      };
    }
    return {
      status: 'observed',
      summary: ancestors.some((part) => /^frame-ancestors\s+'none'$/i.test(part))
        ? "CSP frame-ancestors 'none' asks browsers to block all embedding."
        : 'CSP includes a frame-ancestors directive.',
    };
  }
  if (!options.length) {
    return {
      status: 'not observed',
      summary: 'Neither CSP frame-ancestors nor X-Frame-Options was observed.',
    };
  }
  if (options.length === 1 && /^(deny|sameorigin)$/.test(options[0])) {
    return {
      status: 'observed',
      summary: `X-Frame-Options specifies ${options[0].toUpperCase()}.`,
    };
  }
  return {
    status: 'attention',
    summary: 'X-Frame-Options needs a consistent DENY or SAMEORIGIN value.',
  };
}

function nosniff(values: string[]): Evidence {
  const label = 'X-Content-Type-Options';
  if (!values.length) return presence(label, values);
  if (values.length === 1 && values[0] === 'nosniff') {
    return { status: 'observed', summary: `${label}: nosniff was present.` };
  }
  return {
    status: 'attention',
    summary: values.includes('nosniff')
      ? `Conflicting ${label} values were present.`
      : `${label} was present without the nosniff value.`,
  };
}

// Both sources supply lower-case names. A pasted block has no URL, TLS session or request.
export function reviewBrowserPolicies(
  headers: Record<string, string[]>,
  protocol?: string
): BrowserPolicyCheck[] {
  function values(name: string, foldCase = false) {
    const trimmed = (headers[name] ?? []).map((value) => value.trim());
    return [...new Set(foldCase ? trimmed.map((value) => value.toLowerCase()) : trimmed)];
  }
  const csp = values('content-security-policy');
  return [
    { id: 'hsts', label: 'HSTS', ...hsts(values('strict-transport-security'), protocol) },
    {
      id: 'csp',
      label: 'Content-Security-Policy',
      ...(!csp.length && values('content-security-policy-report-only').some(Boolean)
        ? {
            status: 'not observed' as const,
            summary: 'Only a report-only CSP was supplied. It does not enforce a policy.',
          }
        : presence('Content-Security-Policy', csp)),
    },
    {
      id: 'frame-embedding',
      label: 'Frame embedding',
      ...framing(csp, values('x-frame-options', true)),
    },
    { id: 'nosniff', label: 'MIME sniffing', ...nosniff(values('x-content-type-options', true)) },
    {
      id: 'referrer-policy',
      label: 'Referrer-Policy',
      ...presence('Referrer-Policy', values('referrer-policy')),
    },
    {
      id: 'permissions-policy',
      label: 'Permissions-Policy',
      ...presence('Permissions-Policy', values('permissions-policy')),
    },
  ];
}
