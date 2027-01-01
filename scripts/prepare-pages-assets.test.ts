import { afterEach, expect, mock, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import worker from '../web/site/_worker.js';
import { MAX_PAGES_ASSET_BYTES, preparePagesAssets } from './prepare-pages-assets.mjs';

const scratch = fileURLToPath(new URL('../.local/', import.meta.url));
const fixtures: string[] = [];
async function fixture() {
  await fs.mkdir(scratch, { recursive: true });
  const root = await fs.mkdtemp(path.join(scratch, 'pages-assets-test-'));
  fixtures.push(root);
  await fs.mkdir(path.join(root, 'docs'), { recursive: true });
  return root;
}
afterEach(async () => {
  for (const root of fixtures.splice(0)) {
    if (path.dirname(path.resolve(root)) !== path.resolve(scratch))
      throw new Error('Unsafe cleanup');
    await fs.rm(root, { recursive: true, force: true });
  }
});
const pool = 'apt/pool/main/d/protopeek';
const name = 'protopeek_0.7.0_amd64.deb';
const releaseURL = `https://github.com/shreyam1008/ProtoPeek/releases/download/v0.7.0/${name}`;

for (const method of ['GET', 'HEAD']) {
  for (const arch of ['amd64', 'arm64', 'i386']) {
    test(`redirects ${method} ${arch} APT bytes without querying ASSETS or forwarding query`, async () => {
      const fetch = mock(async () => new Response('must not be read'));
      const response = await worker.fetch(
        new Request(
          `https://protopeek.shreyam1008.com.np/${pool}/protopeek_0.7.0_${arch}.deb?url=https://attacker.example`,
          { method }
        ),
        { ASSETS: { fetch } }
      );
      expect(response.status).toBe(302);
      expect(response.headers.get('Location')).toBe(releaseURL.replace('_amd64.', `_${arch}.`));
      expect(await response.text()).toBe('');
      expect(fetch).not.toHaveBeenCalled();
    });
  }
}

test('keeps malformed paths, unrelated assets and non-GET methods in the existing ASSETS lane', async () => {
  for (const suffix of [
    'protopeek_01.7.0_amd64.deb',
    'protopeek_0.7.0-rc.1_amd64.deb',
    'protopeek_0.7.0_x86_64.deb',
    `${name}.sig`,
    `${name}%3fredirect=evil`,
  ]) {
    const fetch = mock(async () => new Response('ordinary asset'));
    const request = new Request(`https://protopeek.shreyam1008.com.np/${pool}/${suffix}`);
    expect(await (await worker.fetch(request, { ASSETS: { fetch } })).text()).toBe(
      'ordinary asset'
    );
    expect(fetch).toHaveBeenCalledWith(request);
  }
  for (const method of ['POST', 'PUT', 'DELETE']) {
    const fetch = mock(async () => new Response('ordinary asset'));
    const request = new Request(`https://protopeek.shreyam1008.com.np/${pool}/${name}`, { method });
    expect(await (await worker.fetch(request, { ASSETS: { fetch } })).text()).toBe(
      'ordinary asset'
    );
    expect(fetch).toHaveBeenCalledWith(request);
  }
});

test('search reads only the generated guide directory, including legacy product names', async () => {
  const origin = 'https://protopeek.shreyam1008.com.np';
  const directory = '/.well-known/search-index.json';
  const index = await fs.readFile(new URL(`../docs${directory}`, import.meta.url), 'utf8');
  const fetch = async (request: Request) => {
    expect(request.url).toBe(origin + directory);
    expect(request.headers.has('cookie')).toBe(false);
    return new Response(index);
  };
  const search = (q: string, method = 'GET') =>
    worker.fetch(
      new Request(`${origin}/.well-known/search?q=${q}`, {
        method,
        headers: { cookie: 'private' },
      }),
      { ASSETS: { fetch } }
    );
  expect(await (await search('about')).text()).toStartWith('# Search results\n\n- [ProtoPeek]');
  expect(await (await search('json+graph')).text()).toContain('/http-workbench/');
  for (const [query, slug] of [
    ['gobarrygo', 'downloader'],
    ['migration', 'downloader'],
    ['health_check', 'opentelemetry-collector'],
    ['grpc+health+check', 'grpc-health-probe'],
    ['TailScout', 'tailscale'],
    ['Headscale', 'tailscale-headscale'],
    ['Grafana', 'grafana'],
    ['IPFS', 'ipfs-content-ids'],
    ['grpcurl', 'grpcurl'],
    ['yt-dlp', 'yt-dlp'],
    ['NetBird', 'netbird-connection'],
    ['cloudflared', 'cloudflare-tunnels'],
    ['Microsoft+Store', 'install'],
    ['APT', 'install'],
    ['MCP+extensions_list', 'ai-agents'],
    ['P2P', 'ipfs-content-ids'],
    ['P2P+transfer', 'local-transfer'],
    ['REST', 'http-workbench'],
  ]) {
    const first = (await (await search(query)).text()).split('\n')[2];
    expect(first).toContain(`(${origin}/${slug}/)`);
  }
  expect(await (await search('unmatchedzzzz')).text()).toContain('No matching public guides');
  expect((await search('a'.repeat(129))).status).toBe(400);
  expect((await search('about', 'HEAD')).body).toBeNull();
  expect((await search('about', 'POST')).status).toBe(405);
});

test('negotiates Markdown for GET and HEAD on the home page and guides', async () => {
  for (const method of ['GET', 'HEAD']) {
    for (const [route, alternate, canonical] of [
      ['/', '/llms.txt', '/'],
      ['/install/', '/markdown/install.md', '/install/'],
      ['/install/index.html', '/markdown/install.md', '/install/'],
    ]) {
      const fetch = mock(
        async (_: Request) =>
          new Response(method === 'HEAD' ? null : '# Docs', { headers: { Vary: 'Origin' } })
      );
      const origin = 'https://protopeek.shreyam1008.com.np';
      const response = await worker.fetch(
        new Request(`${origin}${route}`, {
          method,
          headers: { Accept: 'text/html;q=0.5, text/markdown' },
        }),
        { ASSETS: { fetch } }
      );
      const fetched = fetch.mock.calls[0][0];
      expect(new URL(fetched.url).pathname).toBe(alternate);
      expect(fetched.method).toBe(method);
      expect(await response.text()).toBe(method === 'HEAD' ? '' : '# Docs');
      expect(response.headers.get('Content-Type')).toBe('text/markdown; charset=utf-8');
      expect(response.headers.get('Vary')).toBe('Origin, Accept');
      expect(response.headers.get('Link')).toContain(`<${origin}${canonical}>; rel="canonical"`);
      expect(response.headers.get('Content-Location')).toBe(alternate);
    }
  }
});

test('honors explicit Markdown opt-in and media range quality', async () => {
  for (const [accept, markdown] of [
    ['*/*', false],
    ['text/*', false],
    ['text/markdown;q=0', false],
    ['text/html, text/markdown;q=0.9', false],
    ['text/*, text/markdown;q=0.9', false],
    ['text/markdown;q=invalid', false],
    ['text/html;q=invalid, */*, text/markdown;q=0.5', false],
    ['text/markdown, */*;q=0.1', true],
    ['text/html;q=0, text/*, TEXT/MARKDOWN;q=0.2', true],
  ] as const) {
    const fetch = mock(async (_: Request) => new Response('fixture'));
    const response = await worker.fetch(
      new Request('https://protopeek.shreyam1008.com.np/docs/', { headers: { Accept: accept } }),
      { ASSETS: { fetch } }
    );
    expect(new URL(fetch.mock.calls[0][0].url).pathname).toBe(
      markdown ? '/markdown/docs.md' : '/docs/'
    );
    expect(response.headers.get('Vary')).toBe('Accept');
  }
});

test('falls back to HTML if the Markdown asset is missing', async () => {
  const cancel = mock(() => {});
  const fetch = mock(async (request: Request) =>
    request.url.endsWith('/llms.txt')
      ? new Response(new ReadableStream({ cancel }), { status: 404 })
      : new Response('HTML')
  );
  const response = await worker.fetch(
    new Request('https://protopeek.shreyam1008.com.np/', { headers: { Accept: 'text/markdown' } }),
    { ASSETS: { fetch } }
  );
  expect(await response.text()).toBe('HTML');
  expect(response.headers.get('Vary')).toBe('Accept');
  expect(cancel).toHaveBeenCalledTimes(1);
});

test('preserves a negotiated 304 and identifies the direct Markdown alternate', async () => {
  const origin = 'https://protopeek.shreyam1008.com.np';
  const fetch = mock(async (request: Request) =>
    request.headers.has('If-None-Match')
      ? new Response(null, { status: 304, headers: { ETag: '"guide"', Vary: '*' } })
      : new Response('# Install')
  );
  const cached = await worker.fetch(
    new Request(`${origin}/install/`, {
      headers: { Accept: 'text/markdown', 'If-None-Match': '"guide"' },
    }),
    { ASSETS: { fetch } }
  );
  expect(cached.status).toBe(304);
  expect(cached.headers.get('Vary')).toBe('*');
  expect(fetch).toHaveBeenCalledTimes(1);

  const direct = await worker.fetch(new Request(`${origin}/markdown/install.md`), {
    ASSETS: { fetch },
  });
  expect(direct.headers.get('Content-Type')).toBe('text/markdown; charset=utf-8');
  expect(direct.headers.get('Link')).toContain(`<${origin}/install/>; rel="canonical"`);
});

test('omits all six generated Debian copies, preserving source payloads, indexes and unrelated files', async () => {
  const root = await fixture();
  const source = path.join(root, 'web/site/public');
  const docs = path.join(root, 'docs');
  await fs.mkdir(path.join(source, pool), { recursive: true });
  const packages = ['0.6.1', '0.7.0'].flatMap((version) =>
    ['amd64', 'arm64', 'i386'].map((arch) => `protopeek_${version}_${arch}.deb`)
  );
  for (const filename of packages) await fs.writeFile(path.join(source, pool, filename), filename);
  await fs.truncate(path.join(source, pool, name), MAX_PAGES_ASSET_BYTES + 1);
  await fs.mkdir(path.join(source, 'apt/dists/stable'), { recursive: true });
  await fs.writeFile(path.join(source, 'apt/dists/stable/InRelease'), 'opaque signed bytes\n');
  await fs.writeFile(path.join(source, 'apt/key.gpg'), 'opaque public key\n');
  await fs.cp(source, docs, { recursive: true });
  await fs.writeFile(path.join(docs, pool, 'unrelated.deb'), 'retain');
  const hash = async (filename: string) =>
    createHash('sha256')
      .update(await fs.readFile(filename))
      .digest('hex');
  const before = await Promise.all(
    packages.map((filename) => hash(path.join(source, pool, filename)))
  );
  expect((await preparePagesAssets(docs)).removed).toEqual(
    packages.map((filename) => `${pool}/${filename}`).sort()
  );
  expect(
    await Promise.all(packages.map((filename) => hash(path.join(source, pool, filename))))
  ).toEqual(before);
  expect(await fs.readFile(path.join(docs, 'apt/dists/stable/InRelease'), 'utf8')).toBe(
    'opaque signed bytes\n'
  );
  expect(await fs.readFile(path.join(docs, 'apt/key.gpg'), 'utf8')).toBe('opaque public key\n');
  expect(await fs.readdir(path.join(docs, pool))).toEqual(['unrelated.deb']);
});

test('accepts the exact Pages boundary and fails any remaining oversized static asset', async () => {
  const docs = path.join(await fixture(), 'docs');
  const asset = path.join(docs, 'large.bin');
  await fs.writeFile(asset, '');
  await fs.truncate(asset, MAX_PAGES_ASSET_BYTES);
  await preparePagesAssets(docs);
  await fs.truncate(asset, MAX_PAGES_ASSET_BYTES + 1);
  await expect(preparePagesAssets(docs)).rejects.toThrow('exceeds 25 MiB');
});

test('refuses linked pool directories without deleting a package outside the generated pool', async () => {
  const root = await fixture();
  const external = path.join(root, 'source');
  await fs.mkdir(external);
  await fs.writeFile(path.join(external, name), 'preserve');
  await fs.mkdir(path.join(root, 'docs/apt'));
  await fs.symlink(external, path.join(root, 'docs/apt/pool'), 'junction');
  await expect(preparePagesAssets(path.join(root, 'docs'))).rejects.toThrow('must not be linked');
  expect(await fs.readFile(path.join(external, name), 'utf8')).toBe('preserve');
});

test('refuses a package-shaped directory and works in standalone Node without Bun globals', async () => {
  const root = await fixture();
  const docs = path.join(root, 'docs');
  await fs.mkdir(path.join(docs, pool, name), { recursive: true });
  await expect(preparePagesAssets(docs)).rejects.toThrow('regular file');
  await fs.rmdir(path.join(docs, pool, name));
  await fs.writeFile(path.join(docs, pool, name), 'generated copy');
  const helper = pathToFileURL(
    fileURLToPath(new URL('./prepare-pages-assets.mjs', import.meta.url))
  ).href;
  const result = spawnSync(
    'node',
    [
      '--input-type=module',
      '-e',
      `import { preparePagesAssets } from ${JSON.stringify(helper)}; console.log(JSON.stringify(await preparePagesAssets(process.argv[1])));`,
      docs,
    ],
    { encoding: 'utf8', timeout: 10000 }
  );
  expect(result.status).toBe(0);
  expect(JSON.parse(result.stdout).removed).toEqual([`${pool}/${name}`]);
});

test('checks APT lifecycle host, redirect and cleanup guards without installing on this host', () => {
  const filename = fileURLToPath(new URL('./verify-apt.test.py', import.meta.url));
  const result = spawnSync(process.platform === 'win32' ? 'python' : 'python3', ['-B', filename], {
    encoding: 'utf8',
    timeout: 30000,
  });
  expect(result.status).toBe(0);
  expect(result.stderr).toContain('OK');
});
