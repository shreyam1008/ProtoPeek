import { describe, expect, it } from 'vitest';

import { offlineByteLimit, reviewWebsiteInput } from './security-offline';

function policies(input: string) {
  const result = reviewWebsiteInput('headers', input);
  if (result.kind !== 'headers') throw new Error('Expected a header review.');
  return new Map(result.checks.map((check) => [check.id, check]));
}

describe('offline response policies', () => {
  it('distinguishes report-only from enforcement and never promotes unrelated fields to evidence', () => {
    const checks = policies(
      [
        'HTTP/1.1 200 OK',
        "Content-Security-Policy-Report-Only: frame-ancestors 'none'; report-uri /private",
        'X-Powered-By: private',
        'Referrer-Policy: ',
        'x-content-type-options: NOSNIFF',
        'X-Content-Type-Options: nosniff',
        'X-Frame-Options: ALLOW-FROM https://private.invalid',
      ].join('\r\n')
    );
    expect(checks.get('csp')).toMatchObject({
      status: 'not observed',
      summary: expect.stringContaining('report-only'),
    });
    expect(checks.get('frame-embedding')?.status).toBe('attention');
    expect(checks.get('referrer-policy')?.status).toBe('attention');
    expect(checks.get('nosniff')?.status).toBe('observed');
    expect(JSON.stringify([...checks.values()])).not.toContain('private');
  });

  it('handles coalesced policies, disabled HSTS and conflicting headers without echoing raw values', () => {
    const checks = policies(
      [
        'Strict-Transport-Security: max-age=000; includeSubDomains',
        "content-security-policy: script-src 'nonce-private', frame-ancestors 'self'",
        'X-Content-Type-Options: nosniff',
        'x-content-type-options: private',
      ].join('\n')
    );
    expect(checks.get('hsts')?.summary).toContain('max-age=0');
    expect(checks.get('frame-embedding')?.status).toBe('observed');
    expect(checks.get('nosniff')?.status).toBe('attention');
    expect(JSON.stringify([...checks.values()])).not.toContain('private');
  });

  it('keeps omitted fields unknown and flags ambiguous max-age directives', () => {
    const checks = policies('Content-Type: text/html');
    expect([...checks.values()].every((check) => check.status === 'not observed')).toBe(true);
    expect(policies('Strict-Transport-Security: max-age=1; MAX-AGE=0').get('hsts')?.status).toBe(
      'attention'
    );
  });

  it.each([
    'https://example.com',
    'GET / HTTP/1.1\nHost: example.com',
    'HTTP/2 200',
    'Content-Type: text/html\n\nbody',
    'HTTP/2 301\nDate: now\nHTTP/2 200\nServer: example',
    'Authorization: private',
    'sEt-cookie: private',
    'X-API-Key: private',
    'Accept: text/plain\n'.repeat(129),
    `X-Test: ${'é'.repeat(offlineByteLimit / 2)}`,
  ])('rejects invalid, sensitive or oversized blocks (%#)', (input) => {
    const result = reviewWebsiteInput('headers', input);
    expect(result.kind).toBe('error');
    expect(JSON.stringify(result)).not.toContain('private');
  });
});

describe('offline package declarations', () => {
  it('uses exact direct names and keeps other keys, scripts and custom sources out of the result', () => {
    const result = reviewWebsiteInput(
      'manifest',
      JSON.stringify({
        name: 'private',
        dependencies: {
          '@private/react': '1',
          constructor: '1',
          'react-dom': 'https://private.invalid',
        },
        optionalDependencies: { vite: 'workspace:private' },
        peerDependencies: { react: '>=18' },
        scripts: { install: 'private' },
        nested: { dependencies: { next: '12' } },
      })
    );
    expect(result).toMatchObject({
      kind: 'manifest',
      total: 5,
      declarations: [
        { group: 'dependencies', name: 'react-dom', range: null },
        { group: 'optionalDependencies', name: 'vite', range: null },
        { group: 'peerDependencies', name: 'react', range: '>=18' },
      ],
    });
    expect(JSON.stringify(result)).not.toContain('private');
  });

  it('does not invent a role when only unfamiliar names are present', () => {
    expect(reviewWebsiteInput('manifest', '{"dependencies":{"my-react-app":"1"}}')).toEqual({
      kind: 'manifest',
      total: 1,
      declarations: [],
    });
  });

  it.each([
    'private-invalid-json',
    '[]',
    '{"name":"private"}',
    '{"devDependencies":null}',
    '{"dependencies":{"react":123}}',
    JSON.stringify({
      dependencies: Object.fromEntries(Array.from({ length: 513 }, (_, i) => [i, '1'])),
    }),
    JSON.stringify({ dependencies: {}, private: 'x'.repeat(offlineByteLimit) }),
  ])('reports a bounded validation error without exposing the manifest (%#)', (input) => {
    const result = reviewWebsiteInput('manifest', input);
    expect(result.kind).toBe('error');
    expect(JSON.stringify(result)).not.toContain('private');
  });
});
