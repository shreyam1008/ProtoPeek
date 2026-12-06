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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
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
