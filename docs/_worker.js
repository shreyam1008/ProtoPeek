// web/src/site/guide-search.ts
var words = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
function indexGuide(page) {
  return {
    ...page,
    titleWords: words(page.title),
    aliases: page.keywords.map((keyword) => words(keyword).join(" ")),
    keywordWords: words(page.keywords.join(" ")),
    details: words(page.description),
    tool: words(page.extension ?? "").join(" ")
  };
}
var indexes = new WeakMap;
function rankGuides(guides, query) {
  const terms = words(query.slice(0, 160)).slice(0, 12);
  if (!terms.length)
    return null;
  const phrase = terms.join(" ");
  return guides.map((guide) => {
    if (guide.tool === phrase)
      return { guide, rank: 100 };
    if (terms.length > 1 && guide.aliases.includes(phrase))
      return { guide, rank: 99 };
    const scores = terms.map((term) => {
      if (guide.titleWords.includes(term))
        return 8;
      if (guide.aliases.includes(term))
        return 6;
      if (guide.titleWords.some((word) => word.startsWith(term)))
        return 5;
      if (guide.keywordWords.some((word) => word.startsWith(term)))
        return 3;
      return guide.details.some((word) => word.startsWith(term)) ? 1 : 0;
    });
    return { guide, rank: scores.includes(0) ? 0 : scores.reduce((a, b) => a + b, 0) };
  }).filter(({ rank }) => rank > 0).sort((a, b) => b.rank - a.rank || Number(Boolean(a.guide.extension)) - Number(Boolean(b.guide.extension))).map(({ guide }) => guide);
}

// web/site/_worker.js
var SITE_ORIGIN = "https://protopeek.shreyam1008.com.np";
var PAGE_PATH = /^\/(?:([a-z0-9]+(?:-[a-z0-9]+)*)\/)?(?:index\.html)?$/;
var MARKDOWN_PATH = /^\/markdown\/([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;
var QUALITY_VALUE = /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/;
var APT_PACKAGE = /^\/apt\/pool\/main\/d\/protopeek\/protopeek_((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))_(amd64|arm64|i386)\.deb$/;
function prefersMarkdown(accept) {
  const weights = new Map;
  for (const range of accept?.split(",") ?? []) {
    const type = range.split(";", 1)[0].trim().toLowerCase();
    const q = /;\s*q\s*=\s*([^;]*)/i.exec(range)?.[1].trim();
    if (q !== undefined && !QUALITY_VALUE.test(q))
      continue;
    const weight = q === undefined ? 1 : Number(q);
    weights.set(type, Math.max(weights.get(type) ?? 0, weight));
  }
  const html = weights.get("text/html") ?? weights.get("text/*") ?? weights.get("*/*") ?? 0;
  const markdown = weights.get("text/markdown") ?? 0;
  return markdown > 0 && markdown >= html;
}
function copyResponse(response, { varies, canonicalPath, alternatePath } = {}) {
  const headers = new Headers(response.headers);
  if (varies) {
    const values = (headers.get("Vary") ?? "").split(",").map((value) => value.trim().toLowerCase());
    if (!values.includes("*") && !values.includes("accept"))
      headers.append("Vary", "Accept");
  }
  if (canonicalPath) {
    headers.set("Content-Type", "text/markdown; charset=utf-8");
    headers.append("Link", `<${SITE_ORIGIN}${canonicalPath}>; rel="canonical"`);
  }
  if (alternatePath)
    headers.set("Content-Location", alternatePath);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}
async function searchGuides(request, url, assets) {
  const headers = {
    "Content-Type": "text/markdown; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex",
    "Access-Control-Allow-Origin": "*",
    Allow: "GET, HEAD, OPTIONS"
  };
  const reply = (body, status = 200) => new Response(request.method === "HEAD" ? null : body, { status, headers });
  if (request.method === "OPTIONS")
    return reply(null, 204);
  if (!["GET", "HEAD"].includes(request.method))
    return reply("Use GET or HEAD.", 405);
  const queries = url.searchParams.getAll("q");
  const help = `# ProtoPeek guide search

Use ?q=downloader with 2–128 characters.
`;
  if (!queries.length)
    return reply(help);
  if (queries.length > 1 || queries[0].length > 128 || queries[0].trim().length < 2) {
    return reply(help, 400);
  }
  const query = queries[0].trim();
  const directory = new Request(new URL("/.well-known/search-index.json", url));
  const response = await assets.fetch(directory);
  if (!response.ok)
    return reply("Guide directory unavailable.", 503);
  const pages = await response.json();
  const lines = (rankGuides(pages.map(indexGuide), query) ?? []).slice(0, 10).map((page) => `- [${page.title}](${SITE_ORIGIN}${page.path}) — ${page.description}`);
  return reply(`# Search results

${lines.join(`
`) || "No matching public guides."}
`);
}
var _worker_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/.well-known/search")
      return searchGuides(request, url, env.ASSETS);
    if (request.method !== "GET" && request.method !== "HEAD")
      return env.ASSETS.fetch(request);
    const aptPackage = APT_PACKAGE.exec(url.pathname);
    if (aptPackage) {
      const [, version, architecture] = aptPackage;
      return Response.redirect(`https://github.com/shreyam1008/ProtoPeek/releases/download/v${version}/protopeek_${version}_${architecture}.deb`, 302);
    }
    const page = PAGE_PATH.exec(url.pathname);
    if (page && prefersMarkdown(request.headers.get("Accept"))) {
      const slug = page[1];
      const alternatePath = slug ? `/markdown/${slug}.md` : "/llms.txt";
      const markdownRequest = new Request(new URL(alternatePath, request.url), request);
      const response = await env.ASSETS.fetch(markdownRequest);
      if (response.ok || response.status === 304) {
        return copyResponse(response, {
          varies: true,
          canonicalPath: slug ? `/${slug}/` : "/",
          alternatePath
        });
      }
      await response.body?.cancel();
    }
    const response = await env.ASSETS.fetch(request);
    if (page)
      return copyResponse(response, { varies: true });
    const alternate = MARKDOWN_PATH.exec(url.pathname);
    if (alternate && (response.ok || response.status === 304)) {
      return copyResponse(response, { canonicalPath: `/${alternate[1]}/` });
    }
    return response;
  }
};
export {
  _worker_default as default
};
