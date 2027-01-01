const SITE_ORIGIN = 'https://protopeek.shreyam1008.com.np';
const PAGE_PATH = /^\/(?:([a-z0-9]+(?:-[a-z0-9]+)*)\/)?(?:index\.html)?$/;
const MARKDOWN_PATH = /^\/markdown\/([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;
const QUALITY_VALUE = /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/;
const APT_PACKAGE =
  /^\/apt\/pool\/main\/d\/protopeek\/protopeek_((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))_(amd64|arm64|i386)\.deb$/;

function prefersMarkdown(accept) {
  const weights = new Map();
  for (const range of accept?.split(',') ?? []) {
    const type = range.split(';', 1)[0].trim().toLowerCase();
    const q = /;\s*q\s*=\s*([^;]*)/i.exec(range)?.[1].trim();
    if (q !== undefined && !QUALITY_VALUE.test(q)) continue;
    const weight = q === undefined ? 1 : Number(q);
    weights.set(type, Math.max(weights.get(type) ?? 0, weight));
  }

  // Wildcards help determine HTML's quality. Markdown requires an explicit
  // opt-in, and a more specific HTML range overrides a wildcard.
  const html = weights.get('text/html') ?? weights.get('text/*') ?? weights.get('*/*') ?? 0;
  const markdown = weights.get('text/markdown') ?? 0;
  return markdown > 0 && markdown >= html;
}

function copyResponse(response, { varies, canonicalPath, alternatePath } = {}) {
  const headers = new Headers(response.headers);
  if (varies) {
    const values = (headers.get('Vary') ?? '')
      .split(',')
      .map((value) => value.trim().toLowerCase());
    if (!values.includes('*') && !values.includes('accept')) headers.append('Vary', 'Accept');
  }
  if (canonicalPath) {
    headers.set('Content-Type', 'text/markdown; charset=utf-8');
    headers.append('Link', `<${SITE_ORIGIN}${canonicalPath}>; rel="canonical"`);
  }
  if (alternatePath) headers.set('Content-Location', alternatePath);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function searchGuides(request, url, assets) {
  const headers = {
    'Content-Type': 'text/markdown; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
    'Access-Control-Allow-Origin': '*',
    Allow: 'GET, HEAD, OPTIONS',
  };
  const reply = (body, status = 200) =>
    new Response(request.method === 'HEAD' ? null : body, { status, headers });
  if (request.method === 'OPTIONS') return reply(null, 204);
  if (!['GET', 'HEAD'].includes(request.method)) return reply('Use GET or HEAD.', 405);
  const queries = url.searchParams.getAll('q');
  const help = '# ProtoPeek guide search\n\nUse ?q=downloader with 2–128 characters.\n';
  if (!queries.length) return reply(help);
  if (queries.length > 1 || queries[0].length > 128 || queries[0].trim().length < 2) {
    return reply(help, 400);
  }
  const query = queries[0].trim().toLowerCase();
  const terms = query.split(/\s+/);
  // Read one build artifact. Do not pass caller headers, query text or a
  // user-supplied target to the asset binding.
  const directory = new Request(new URL('/.well-known/search-index.json', url));
  const response = await assets.fetch(directory);
  if (!response.ok) return reply('Guide directory unavailable.', 503);
  const pages = await response.json();
  const titleMatch = (page) => Number(page.title.toLowerCase().includes(query));
  const lines = pages
    .filter(({ title, description, keywords }) => {
      const text = [title, description, ...keywords].join(' ').toLowerCase();
      return terms.every((term) => text.includes(term));
    })
    .sort((a, b) => titleMatch(b) - titleMatch(a))
    .slice(0, 10)
    .map((page) => `- [${page.title}](${SITE_ORIGIN}${page.path}) — ${page.description}`);
  return reply(`# Search results\n\n${lines.join('\n') || 'No matching public guides.'}\n`);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/.well-known/search') return searchGuides(request, url, env.ASSETS);
    if (request.method !== 'GET' && request.method !== 'HEAD') return env.ASSETS.fetch(request);

    // Signed APT indexes retain their canonical paths and hashes. Package bytes
    // live in the official release because Pages caps each static file at 25 MiB.
    const aptPackage = APT_PACKAGE.exec(url.pathname);
    if (aptPackage) {
      const [, version, architecture] = aptPackage;
      return Response.redirect(
        `https://github.com/shreyam1008/ProtoPeek/releases/download/v${version}/protopeek_${version}_${architecture}.deb`,
        302
      );
    }

    const page = PAGE_PATH.exec(url.pathname);
    if (page && prefersMarkdown(request.headers.get('Accept'))) {
      const slug = page[1];
      const alternatePath = slug ? `/markdown/${slug}.md` : '/llms.txt';
      const markdownRequest = new Request(new URL(alternatePath, request.url), request);
      const response = await env.ASSETS.fetch(markdownRequest);
      if (response.ok || response.status === 304) {
        return copyResponse(response, {
          varies: true,
          canonicalPath: slug ? `/${slug}/` : '/',
          alternatePath,
        });
      }
      await response.body?.cancel();
    }

    const response = await env.ASSETS.fetch(request);
    if (page) return copyResponse(response, { varies: true });
    const alternate = MARKDOWN_PATH.exec(url.pathname);
    if (alternate && (response.ok || response.status === 304)) {
      return copyResponse(response, { canonicalPath: `/${alternate[1]}/` });
    }
    return response;
  },
};
