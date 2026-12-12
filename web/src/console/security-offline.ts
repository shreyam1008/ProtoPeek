import {
  type BrowserPolicyCheck,
  policyHeaders,
  reviewBrowserPolicies,
} from './website-evidence-policies';

export const offlineByteLimit = 32 * 1024;
export type OfflineSource = 'headers' | 'manifest';

type Declaration = { name: string; role: string; group: string; range: string | null };
export type OfflineReview =
  | { kind: 'error'; message: string }
  | { kind: 'headers'; checks: BrowserPolicyCheck[] }
  | { kind: 'manifest'; declarations: Declaration[]; total: number };

const acceptedHeaders = new Set<string>([
  ...Object.values(policyHeaders).flat(),
  'content-security-policy-report-only',
]);

function reviewHeaders(text: string): OfflineReview {
  const lines = text.trim().split(/\r?\n/);
  if (/^HTTP\/(?:1\.[01]|[23](?:\.0)?) [1-5]\d\d(?: |$)/i.test(lines[0])) lines.shift();
  if (!lines.length || lines.length > 128) {
    return { kind: 'error', message: 'Include 1–128 header lines from one response.' };
  }
  const headers: Record<string, string[]> = {};
  for (const line of lines) {
    const field = /^([!#$%&'*+.^_`|~0-9A-Za-z-]+):(.*)$/.exec(line);
    if (!field || /^https?:\/\//i.test(line)) {
      return {
        kind: 'error',
        message: 'Use one response block with one Name: value per line. Remove any body.',
      };
    }
    const name = field[1].toLowerCase();
    if (/^(?:(?:set-)?cookie2?|(?:proxy-)?authorization|(?:x-)?api-key|x-auth-token)$/.test(name)) {
      return { kind: 'error', message: 'Remove cookies and credential headers before review.' };
    }
    if (!acceptedHeaders.has(name)) continue;
    headers[name] ??= [];
    headers[name].push(field[2]);
  }
  return { kind: 'headers', checks: reviewBrowserPolicies(headers) };
}

// Exact package keys only. No registry, script, file, URL or dependency resolution.
const packageRoles: Record<string, string> = {
  react: 'React UI library',
  'react-dom': 'React browser renderer',
  next: 'Next.js framework for React',
  vue: 'Vue UI framework',
  nuxt: 'Nuxt framework for Vue',
  '@angular/core': 'Angular application framework',
  svelte: 'Svelte component compiler',
  '@sveltejs/kit': 'SvelteKit web framework',
  astro: 'Astro site framework',
  express: 'Express HTTP server framework',
  fastify: 'Fastify HTTP server framework',
  '@nestjs/core': 'NestJS backend framework',
  '@prisma/client': 'Prisma database client',
  typescript: 'TypeScript compiler and type checker',
  vite: 'Vite development server and build tool',
  webpack: 'Webpack module bundler',
  tailwindcss: 'Tailwind CSS styling',
  vitest: 'Vitest test runner',
};

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function reviewManifest(text: string): OfflineReview {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    // A parser error can contain private input.
    return { kind: 'error', message: 'Paste valid package.json JSON with double-quoted keys.' };
  }
  const declarations: Declaration[] = [];
  let total = 0;
  const groups = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
  if (!isObject(data) || !groups.some((group) => Object.hasOwn(data, group))) {
    return {
      kind: 'error',
      message: 'Include a dependency section such as dependencies in the JSON.',
    };
  }
  for (const group of groups) {
    if (!Object.hasOwn(data, group)) continue;
    const entries = data[group];
    const invalid = {
      kind: 'error',
      message: `Use a map of package names to strings in ${group}.`,
    } as const;
    if (!isObject(entries)) return invalid;
    for (const [name, spec] of Object.entries(entries)) {
      if (typeof spec !== 'string' || !name.trim()) return invalid;
      total += 1;
      if (total > 512) {
        return { kind: 'error', message: 'Include at most 512 direct dependency declarations.' };
      }
      if (!Object.hasOwn(packageRoles, name)) continue;
      // Only show simple numeric requests. Aliases, paths and registry URLs can contain secrets.
      const range = /^(?:[~^]|[<>]=?)?\d{1,9}(?:\.(?:\d{1,9}|[x*])){0,2}$/.test(spec) ? spec : null;
      declarations.push({ name, group, range, role: packageRoles[name] });
    }
  }
  return { kind: 'manifest', declarations, total };
}

export function reviewWebsiteInput(source: OfflineSource, text: string): OfflineReview {
  if (text.length > offlineByteLimit || new TextEncoder().encode(text).length > offlineByteLimit) {
    return { kind: 'error', message: 'Reduce the sanitized input to 32 KiB or less.' };
  }
  if (!text.trim()) return { kind: 'error', message: 'Paste sanitized input before review.' };
  return source === 'headers' ? reviewHeaders(text) : reviewManifest(text);
}
