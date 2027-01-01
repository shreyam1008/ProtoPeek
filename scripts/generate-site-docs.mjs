import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { destinations, featureRegistry } from '../web/src/console/app/feature-registry.ts';
import { resolveDocumentLink } from './site-doc-links.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const docsRoot = path.join(repoRoot, 'docs');
const markdownDirectory = path.join(docsRoot, 'markdown');
const publicRoot = path.join(repoRoot, 'web', 'site', 'public');
const { screenshots } = JSON.parse(
  await fs.readFile(path.join(repoRoot, 'guides/screenshots.json'), 'utf8')
);
const siteBase = '';
const {
  latestRelease,
  distributions,
  canonicalUrl,
  repository: repoRootURL,
} = JSON.parse(await fs.readFile(path.join(repoRoot, 'product.json'), 'utf8'));
const siteRoot = new URL(canonicalUrl).origin;
const stableTag = `v${latestRelease.version}`;
const registryPath = path.join(repoRoot, 'web', 'src', 'site', 'public-pages.json');
const registry = JSON.parse(await fs.readFile(registryPath, 'utf8'));
const publicPages = registry.pages;
const publishedPages = publicPages.filter((page) => page.generator === 'markdown');
const hubPages = registry.groups.flatMap((group) =>
  publicPages.filter((page) => page.group === group.id)
);
// Preserve the established previous/next sequence even when the hub regroups guides.
const overviewPages = publicPages.filter((page) => page.group && !page.taskFor);
const downloaderPage = requirePage('downloader');
const extensionNames = new Map();
for (const file of ['community-catalog', 'extension-manifest']) {
  const catalog = await fs.readFile(path.join(repoRoot, `web/src/console/${file}.json`), 'utf8');
  for (const entry of JSON.parse(catalog)) extensionNames.set(entry.id, entry.name);
}
for (const name of ['yt-dlp', 'gallery-dl', 'FFmpeg', 'Deno']) {
  extensionNames.set(name.toLowerCase(), name);
}
const extensionGuides = Array.from(extensionNames, ([id, name]) => {
  const entries = publishedPages.filter((page) => page.extension === id);
  if (entries.length !== 1) throw new Error(`Expected one public guide for ${id}.`);
  return { name, page: entries[0] };
}).sort((a, b) => a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1);

validateRegistry();

// Use the console's labels and destinations at generation time. The public links go to
// documentation, never to a localhost workbench or an operation on a user's machine.
const toolGroups = destinations.map((destination) => ({
  label: destination.label,
  tools: featureRegistry
    .filter((feature) => feature.destination === destination.id)
    .sort((a, b) => a.order - b.order)
    .map(({ id, label }) => ({ label, href: registry.toolGuides[id] })),
}));

function tasksFor(page) {
  return publishedPages.filter((candidate) => candidate.taskFor === page.id);
}

async function main() {
  await fs.mkdir(markdownDirectory, { recursive: true });
  await Promise.all([
    ...publishedPages.map((page) => writeMarkdownPage(page)),
    writeDocsHubPage(),
    writeDownloaderPage(),
  ]);
  await writeDiscoveryMetadata();
}

function requirePage(id) {
  const page = publicPages.find((candidate) => candidate.id === id);
  if (!page) throw new Error(`Missing public page registry entry: ${id}`);
  return page;
}

function validateRegistry() {
  if (registry.schemaVersion !== 1 || !Array.isArray(publicPages)) {
    throw new Error('Unsupported ProtoPeek public page registry.');
  }
  const ids = new Set();
  const paths = new Set();
  const titles = new Set();
  const descriptions = new Set();
  for (const page of publicPages) {
    if (!page.id || ids.has(page.id)) throw new Error(`Duplicate or missing page id: ${page.id}`);
    if (!page.path?.startsWith('/') || (page.path !== '/' && !page.path.endsWith('/'))) {
      throw new Error(`Public page paths must use canonical trailing slashes: ${page.path}`);
    }
    if (page.path.includes('#') || paths.has(page.path)) {
      throw new Error(`Duplicate or fragment public page path: ${page.path}`);
    }
    if (
      !page.documentTitle ||
      !page.description ||
      titles.has(page.documentTitle) ||
      descriptions.has(page.description)
    ) {
      throw new Error(`Public page ${page.id} needs unique title and description metadata.`);
    }
    if (page.group && !registry.groups.some((group) => group.id === page.group)) {
      throw new Error(`Unknown guide group for ${page.id}: ${page.group}`);
    }
    if (page.extension && !extensionNames.has(page.extension)) {
      throw new Error(`Unknown extension: ${page.extension}`);
    }
    if (page.taskFor) {
      const overview = requirePage(page.taskFor);
      if (
        !overviewPages.includes(overview) ||
        overview.group !== page.group ||
        page.generator !== 'markdown' ||
        !page.sitemap ||
        !page.status
      ) {
        throw new Error(`Invalid task guide ${page.id} for ${page.taskFor}.`);
      }
    }
    if (page.generator === 'markdown' && !page.sourcePath) {
      throw new Error(`Markdown page ${page.id} is missing sourcePath.`);
    }
    if (
      page.kind !== 'root' &&
      (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(page.slug) || page.path !== `/${page.slug}/`)
    ) {
      throw new Error(`Expected a canonical guide slug for Markdown negotiation: ${page.path}`);
    }
    if (
      page.keywords !== undefined &&
      (!Array.isArray(page.keywords) ||
        page.keywords.some((keyword) => typeof keyword !== 'string'))
    ) {
      throw new Error(`Public page ${page.id} keywords must be an array of strings.`);
    }
    ids.add(page.id);
    paths.add(page.path);
    titles.add(page.documentTitle);
    descriptions.add(page.description);
  }
  for (const { id } of featureRegistry) {
    const href = registry.toolGuides[id];
    if (!href || !paths.has(href.split('#')[0]) || href.split('#')[0] === '/') {
      throw new Error(`Missing public guide or guide section for workbench: ${id}`);
    }
  }
  const capabilityIds = new Set();
  if (!Array.isArray(registry.currentCapabilities)) {
    throw new Error('Current-source capabilities must be declared in the public registry.');
  }
  for (const capability of registry.currentCapabilities) {
    if (
      typeof capability.id !== 'string' ||
      typeof capability.guide !== 'string' ||
      !/^[a-z][a-z0-9-]*$/.test(capability.id) ||
      capabilityIds.has(capability.id) ||
      typeof capability.label !== 'string' ||
      !capability.label.trim() ||
      typeof capability.summary !== 'string' ||
      !capability.summary.trim()
    ) {
      throw new Error(`Invalid current-source capability: ${capability.id}`);
    }
    requirePage(capability.guide);
    capabilityIds.add(capability.id);
  }
}

async function writeDiscoveryMetadata() {
  const sitemap = renderSitemap();
  const llms = renderLLMSText();
  const directory = publicPages
    .filter((page) => page.sitemap)
    .map(({ path, title, description, keywords = [], extension }) => ({
      path, title, description, extension,
      keywords: path === '/' ? ['about', ...keywords] :
        path === '/downloader/' ? ['GoBarryGo', 'migration', ...keywords] : keywords,
    }));
  await fs.mkdir(path.join(docsRoot, '.well-known'), { recursive: true });
  await Promise.all([
    fs.writeFile(
      path.join(docsRoot, '.well-known', 'search-index.json'),
      JSON.stringify(directory, null, 2) + '\n'
    ),
    fs.writeFile(path.join(publicRoot, 'sitemap.xml'), sitemap),
    fs.writeFile(path.join(docsRoot, 'sitemap.xml'), sitemap),
    fs.writeFile(path.join(publicRoot, 'llms.txt'), llms),
    fs.writeFile(path.join(docsRoot, 'llms.txt'), llms),
    // Cloudflare Pages serves the generated `docs` directory. Keep its
    // response metadata in sync with the source-site headers so discovery
    // documents receive their declared media types and Link signals.
    fs.copyFile(path.join(repoRoot, 'web', 'site', '_headers'), path.join(docsRoot, '_headers')),
    // Inline the same ranking function into each standalone entry point.
    // Pages serves _worker.js directly. Only /docs/ needs the hub script.
    buildSiteScript('web/site/_worker.js', '_worker.js'),
    buildSiteScript('web/src/site/guide-hub.ts', 'guide-hub.js'),
  ]);
}

async function buildSiteScript(source, output) {
  const build = await Bun.build({
    entrypoints: [path.join(repoRoot, source)],
    format: 'esm',
    target: 'browser',
    minify: output === 'guide-hub.js',
  });
  if (!build.success || build.outputs.length !== 1) throw new AggregateError(build.logs, source);
  await fs.writeFile(path.join(docsRoot, output), await build.outputs[0].text());
}

function extensionLinks() {
  return extensionGuides.map(({ name, page }) =>
    `<li><a href="${page.path}" title="${escapeAttr(page.title)}">${escapeHtml(name)}</a></li>`).join('');
}

function extensionMarkdown() {
  return extensionGuides.map(({ name, page }) => `[${name}](${siteRoot}${page.path})`).join(' · ');
}

function renderSitemap() {
  const entries = publicPages
    .filter((page) => page.sitemap)
    .map(
      (page) => `  <url>
    <loc>${escapeXml(`${siteRoot}${page.path}`)}</loc>
    <lastmod>${page.lastModified ?? registry.lastModified}</lastmod>
    <changefreq>${escapeXml(page.sitemap.changefreq)}</changefreq>
    <priority>${escapeXml(page.sitemap.priority)}</priority>
  </url>`
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}

function renderLLMSText() {
  const pages = hubPages
    .map(
      (page) =>
        `- ${page.title}: ${siteRoot}${page.path}${page.status ? ` — ${page.status.label}` : ''}`
    )
    .join('\n');
  const currentCapabilities = registry.currentCapabilities
    .map((capability) => {
      const guide = requirePage(capability.guide);
      return `- ${capability.label}: ${capability.summary} Guide: ${siteRoot}${guide.path}`;
    })
    .join('\n');
  return `---
agent:
  instructions: Find public ProtoPeek guides by feature or topic.
  endpoint: "${siteRoot}/.well-known/search?q={query}"
  method: GET
  documentation: ${siteRoot}/openapi.json
---

# ProtoPeek

> ProtoPeek is a lightweight local workbench for finding, reaching, and inspecting services without flattening protocol-specific evidence.

Primary site: ${siteRoot}/
Author: https://shreyam1008.com.np/
Repository: ${repoRootURL}

## Release truth

- [Compare package versions](${siteRoot}/#package-versions): ${distributions.filter((item) => item.status === 'live' && item.version && item.channel !== 'GitHub Releases').map((item) => `${item.channel} ${item.version} (checked ${item.verifiedAt})`).join(', ')}. Store versions refer to the US x64 catalog.
- Downloader product page: ${siteRoot}/downloader/

- ${stableTag} is the current stable release with Home, Inspect, Network, Extensions, Files and Settings. Release notes: ${latestRelease.url}
- ${stableTag} direct installs and upgrades from v0.12.1 passed on Linux x64 and Windows x64. Homebrew passed on Linux and macOS. Native macOS direct installer and upgrade checks are pending. See ${siteRoot}/install/.
- See ${siteRoot}/feature-roadmap/ for the release history, proposed changes and remaining platform checks.
- Nightly is the opt-in rolling preview built from main/master, not a stable promotion. Read its release page for the source in the current archive: ${repoRootURL}/releases/tag/v0.0.0-nightly. Source guides can describe changes that have not reached a published archive.
- Stable builds since v0.7.0 and compatible Nightly builds include pp update and protopeek update for verified direct installs on Windows, macOS and Linux. Settings > Updates provides manual checks, confirmation, cancellation and restart guidance. Managed installs show their package-manager commands. Older binaries, including v0.6.1, need one installer upgrade first.
- The Extension store shows versions and sizes on tool cards. Select the running version for Update now on direct installs. Read changes offline with pp update --current or check GitHub with pp update --changelog. The paired workbench_info tool accepts changelog: current or latest.
- Home prepares HTTP, gRPC, WebSocket, SSE and Cap’n Proto drafts. In Network, filter nearby IPs by advertised name or service and compare median round trips per responder. Public IP location lookup is optional.
- Run pp extensions list offline for the same catalog as extensions_list over paired CLI or MCP. The exampleGETs field includes editable loopback URLs for Prometheus, Grafana and OpenTelemetry Collector.
- Open Graph on a JSON response or choose HTTP → Body → Open JSON. Use pp graph for files and stdin, or json_graph over paired CLI/MCP for supplied text. Keys are visible; previews are opt-in. See ${siteRoot}/http-workbench/#explore-json-as-a-graph.
- Inspect for Desktop: pp inspect --apps, --pid PID --children --seconds 30, or --har FILE. Linux and Windows expose process ownership, Linux can report TCP bytes, browser DevTools reports individual requests. The 32 tools include desktop_inspect and site_inspect. See ${siteRoot}/inspect-desktop/.
- Legacy Edge (v0.0.0-edge) is an older manual prerelease retained with dated browser evidence. It is not the rolling preview channel; stable installers do not select it. Historical acceptance: ${siteRoot}/workspace-ui/.
- Stable Inspect provides gRPC, HTTP saved requests, WebSocket/SSE, Cap’n Proto bootstrap RPC and bounded capability plans and explicit website/TLS/header/path evidence. Stable Network includes bounded diagnostics, Linux/Windows/macOS paths, TCP port scans, private discovery, Nmap input, packet metadata with opt-in TCP payload evidence, snapshots and device evidence. See each guide for platform and local-tool requirements.
- Stable Cloudflare Tunnel provides host/config inspection and guarded canonical service operations. Reviewed config writes and Windows/Linux publishing have separate native/provider prerequisites; account administration remains user-owned.
- Downloads combines files and media in one local queue. Press Enter for one direct file, or Ctrl/Command + Enter for up to 32 links. Pasting alone makes no request. Check link requests a page and lets you select images, video, audio, documents or archives. Extensions offers an optional Chrome and Edge helper for links loaded in a tab. See ${siteRoot}/media-downloads/#capture-from-a-tab.
- Built-in HTTP(S) downloads work without aria2. Safe resume requires a strong ETag. Standard builds include aria2 1.37.0 on Windows x64 and Linux x64, arm64 and x86. ProtoPeek prepares it offline on first use unless built-in HTTP only is selected. Expand a completed row for the path and checksum, or use Share to select a file for local transfer.
- pp download supports inspection, batches and media. pp share nearby, receive and send work in a terminal. Check a completed file up to 2 MiB with pp share cid. A raw IPFS CID identifies bytes without publishing them. See ${siteRoot}/ipfs-content-ids/. The 32 paired CLI/MCP tools include download_inspect, download_engine and local_transfer_cancel. See ${siteRoot}/ai-agents/.
- The verified resolvers install latest stable from checksum-pinned archives. Homebrew and Scoop manifests identify their package versions and supply aria2 as a dependency.
- Plain launches prefer http://127.0.0.1:8844/. Drafts, saved HTTP recipes, appearance and path snapshots use browser-origin storage. Host download settings, queue and bounded history use local files. Settings > Workspace data links to existing tools and exports. Closing the browser leaves jobs running while the server stays open.
- Nmap, dumpcap, Tailscale and cloudflared require their respective installed tools. Cap’n Proto source compilation uses the optional capnp compiler; compiled schemas work without it.
- Hop country/ASN attribution is optional provider evidence, not proof of a datacenter or return path. Port hints are not verified protocols. Website checks never produce a security score.
- GoBarryGo files and history remain independent; its public redirect and retirement are not complete.

## Published capabilities

Home prepares unsent HTTP, gRPC, WebSocket, SSE, Cap’n Proto, Next hop and Network path drafts. Discovery is a separate action. Choose Guide for a tour of the current workbench, or Search tools to open the command palette. Check native-client availability, provider access and package versions on the user's machine.

${currentCapabilities}

Extensions has 40 entries, including six native workbenches and 21 managed companions. Search by task or tool, choose Get beside the download size, then open the workbench or copy a terminal command. Filter by Installed to remove a verified copy. Opening the library reads local availability once without polling, opening the media queue, installing tools or signing in. Drivers, services and accounts use separate setup. Pins and setup-platform choices stay in this browser. ChatGPT web has no direct ProtoPeek stdio connector or hosted relay; local Codex setup is separate. Guide: ${siteRoot}/extensions/.

Search for TailScout in Extensions to find Tailscale. Use MagicDNS for eligible service drafts while checking routes by IP. See ${siteRoot}/tailscale/.\n\nNative macOS socket/process ownership and foreground publishing remain unavailable. Integrated sign-in/elevation and provider administration remain user-owned. Local AI setup and activity: ${siteRoot}/ai-agents/.

## Public features and guides

[Find a guide by workbench](${siteRoot}/docs/#tools), [browse all guides in Markdown](${siteRoot}/markdown/docs.md), or send \`Accept: text/markdown\`
to a guide’s canonical URL to read its Markdown version.

${pages}

## Stable install

- Homebrew: \`brew install shreyam1008/tap/protopeek\`
- Scoop: \`scoop bucket add shreyam https://github.com/shreyam1008/scoop-bucket\`, then \`scoop install shreyam/protopeek\`
- Unix resolver: \`curl -fsSL https://raw.githubusercontent.com/shreyam1008/ProtoPeek/master/install.sh | sh\`
- PowerShell resolver: \`irm https://raw.githubusercontent.com/shreyam1008/ProtoPeek/master/install.ps1 | iex\`

## Agent discovery

- Public guide search: ${siteRoot}/.well-known/search?q=downloader
- API catalog: ${siteRoot}/.well-known/api-catalog
- OpenAPI document: ${siteRoot}/openapi.json
- ARD capability manifest: ${siteRoot}/.well-known/ai-catalog.json
- MCP Server Card: ${siteRoot}/.well-known/mcp/server-card.json
- Auth metadata: ${siteRoot}/auth.md
- Agent Skill index: ${siteRoot}/.well-known/agent-skills/index.json
`;
}

async function writeDownloaderPage() {
  const downloaderCanonicalURL = `${siteRoot}${downloaderPage.path}`;
  const downloaderDescription = downloaderPage.description;
  const [desktop, mobile] = ['downloads', 'downloads-mobile'].map((name) => {
    const capture = screenshots.find(
      (item) =>
        item.releaseStatus === `published-${stableTag}` &&
        path.basename(item.file) === `protopeek-${stableTag}-${name}-${item.capturedAt.replaceAll('-', '')}.webp`
    );
    if (!capture) throw new Error(`Missing published ${name} capture for ${stableTag}`);
    return { ...capture, src: `${siteBase}/assets/${path.basename(capture.file)}` };
  });
  const destination = path.join(docsRoot, 'downloader', 'index.html');
  await fs.mkdir(path.dirname(destination), { recursive: true });

  const structuredData = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'ProtoPeek Downloader',
    description: downloaderDescription,
    url: downloaderCanonicalURL,
    applicationCategory: 'DeveloperApplication',
    applicationSubCategory: 'Local download manager',
    operatingSystem: ['Linux', 'macOS', 'Windows'],
    isAccessibleForFree: true,
    softwareVersion: latestRelease.version,
    softwareRequirements:
      'Built-in HTTP(S) works on its own. Standard Windows x64 and Linux x64, arm64 and x86 builds include aria2. Some sites require optional media tools.',
    screenshot: [desktop, mobile].map(({ src }) => `${siteRoot}${src}`),
    featureList: [
      'Choose image, video, audio and file links from a page or a Chrome or Edge tab',
      'One to 32 independent HTTP and HTTPS transfer jobs with partial-success reporting',
      'Per-job and whole-queue pause and resume controls, plus retry and cancel',
      'Explicit destination, bounded request headers, and User-Agent',
      'Single-job output naming and expected SHA-256 enforcement',
      'Standalone pp download and pp share commands, paired CLI and MCP controls',
    ],
    additionalProperty: [
      {
        '@type': 'PropertyValue',
        name: 'Release status',
        value: `Stable ProtoPeek ${stableTag}`,
      },
      {
        '@type': 'PropertyValue',
        name: 'Package-manager status',
        value: 'Homebrew and Scoop supply aria2 as a package dependency',
      },
    ],
    softwareHelp: `${siteRoot}/docs/`,
    codeRepository: repoRootURL,
    author: {
      '@type': 'Person',
      name: 'Shreyam Adhikari',
      url: 'https://shreyam1008.com.np/',
    },
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
    breadcrumb: breadcrumbSchema(downloaderPage),
  }).replaceAll('<', '\\u003c');

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(downloaderPage.documentTitle)}</title>
    <meta name="description" content="${escapeAttr(downloaderDescription)}" />
    <meta name="author" content="Shreyam Adhikari" />
    <meta name="creator" content="Shreyam Adhikari" />
    <meta name="application-name" content="ProtoPeek" />
    <meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1" />
    <meta name="theme-color" content="#0b5cff" />
    <meta name="referrer" content="strict-origin-when-cross-origin" />
    <link rel="canonical" href="${downloaderCanonicalURL}" />
    <link rel="alternate" type="text/markdown" href="${siteRoot}/markdown/${downloaderPage.slug}.md" title="Markdown guide" />
    <link rel="icon" type="image/svg+xml" href="${siteBase}/favicon.svg" />
    <link rel="manifest" href="${siteBase}/site.webmanifest" />
    <link rel="stylesheet" href="${siteBase}/docs.css" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="ProtoPeek" />
    <meta property="og:title" content="${escapeAttr(downloaderPage.documentTitle)}" />
    <meta property="og:description" content="${escapeAttr(downloaderDescription)}" />
    <meta property="og:url" content="${downloaderCanonicalURL}" />
    <meta property="og:locale" content="en_US" />
    <meta property="og:image" content="${siteRoot}${desktop.src}" />
    <meta property="og:image:secure_url" content="${siteRoot}${desktop.src}" />
    <meta property="og:image:type" content="image/webp" />
    <meta property="og:image:width" content="${desktop.width}" />
    <meta property="og:image:height" content="${desktop.height}" />
    <meta property="og:image:alt" content="${escapeAttr(desktop.alt)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeAttr(downloaderPage.documentTitle)}" />
    <meta name="twitter:description" content="${escapeAttr(downloaderDescription)}" />
    <meta name="twitter:image" content="${siteRoot}${desktop.src}" />
    <meta name="twitter:image:alt" content="${escapeAttr(desktop.alt)}" />
    <script type="application/ld+json">${structuredData}</script>
  </head>
  <body>
    <a class="pp-skip-link" href="#main-content">Skip to content</a>
    <div class="pp-doc-shell pp-download-shell">
      <div class="pp-doc-container">
        ${renderTopbar()}

        <main class="pp-download-main" id="main-content">
          ${renderBreadcrumb(downloaderPage)}
          <section class="pp-download-hero" aria-labelledby="downloader-title">
            <div class="pp-download-hero-copy">
              <h1 id="downloader-title">Paste a link. Save a file.</h1>
              <p>
                Press Enter to download a direct link. For a webpage, pick the images,
                video, audio or documents you want. Follow every download in one local queue.
              </p>
              ${renderStatus(downloaderPage.status)}
              <p class="pp-download-boundary">${escapeHtml(downloaderPage.status.detail)}</p>
              <div class="pp-download-actions">
                <a class="pp-download-action-primary" href="${siteBase}/install/">Install ProtoPeek</a>
                <a class="pp-download-action-secondary" href="${escapeAttr(latestRelease.url)}" rel="noreferrer" target="_blank">Download ${stableTag}</a>
              </div>
              <dl class="pp-download-truth">
                <div>
                  <dt>Available now</dt>
                  <dd>Stable ProtoPeek ${stableTag}</dd>
                </div>
                <div>
                  <dt>Package channels</dt>
                  <dd>APT, Homebrew and Scoop</dd>
                </div>
                <div>
                  <dt>Transfer engine</dt>
                  <dd>Built-in HTTP(S) or aria2</dd>
                </div>
              </dl>
            </div>

            <figure class="pp-download-media pp-download-media-hero">
              <a href="${desktop.src}" target="_blank" rel="noreferrer">
                <img
                  src="${desktop.src}"
                  alt="${escapeAttr(desktop.alt)}"
                  width="${desktop.width}"
                  height="${desktop.height}"
                  fetchpriority="high"
                  decoding="async"
                />
              </a>
              <figcaption>
                Select a cover image and captions while an audio file downloads. Linux ${stableTag}, local example page.
              </figcaption>
            </figure>
          </section>

          ${renderTaskNavigation(downloaderPage)}

          <section class="pp-download-section" aria-labelledby="media-source-title">
            <div class="pp-download-section-heading">
              <h2 id="media-source-title">Media, galleries and webpages.</h2>
              <p>Pasting stays local. In <strong>Files → Downloads</strong>, use <strong>Check link</strong> to request a page. Filter by type and download your selection. Choose <strong>Save as</strong> for original HTML, a gallery, video quality or audio only.</p>
            </div>
            <div class="pp-download-section-heading">
              <p>Missing something the browser loaded? In Extensions, open <a href="/media-downloads/#capture-from-a-tab">Capture from a tab</a> to get the Chrome or Edge helper. Copy selected links from the popup and paste them into Downloads.</p>
              <p>For supported sites, choose <strong>Get</strong> beside a missing tool. See <a href="/media-downloads/">formats and setup</a> for yt-dlp, FFmpeg and gallery-dl.</p>
            </div>
          </section>

          <section class="pp-download-section" aria-labelledby="workflow-title">
            <div class="pp-download-section-heading">
              <h2 id="workflow-title">Download a file and check the result.</h2>
              <p>Choose a folder beside the queue. On a phone the form folds down when work starts. <a href="/download-and-share/">Follow the walkthrough</a>.</p>
            </div>
            <ol class="pp-download-steps">
              <li><strong>Paste one or more links.</strong><span>Press Enter for one direct file or Ctrl/⌘ + Enter for up to 32 independent jobs, one link per line. The destination, bounded headers, and User-Agent apply to every URL in a pasted batch.</span></li>
              <li><strong>Watch progress.</strong><span>Search the queue by name. Check speed and time left. For direct files, pause or resume one job or the whole queue.</span></li>
              <li><strong>Check the result.</strong><span>For a single file, enter the expected SHA-256 under Options before downloading. Expand the row for the saved path and checksum result, then choose Open folder or Share.</span></li>
            </ol>
          </section>

          <section class="pp-download-section" aria-labelledby="local-transfer-title">
            <h2 id="local-transfer-title">Direct device-to-device transfer.</h2>
            <p>Files → Local transfer discovers nearby ProtoPeek devices and streams accepted files
            over encrypted LAN or existing VPN connections, with progress, cancellation, and SHA-256
            verification. Enable a temporary session on both workbenches. Compare the receiver’s fingerprint
            and approve each file on the receiving device.</p>
            <p>A receiver can also run <code>pp share receive</code>
            and accept offers in the terminal. On the sending computer, use <code>pp share nearby</code>,
            then <code>pp share send -to "$CONNECTION" build.zip</code> with the verified connection text.</p>
            <p><a href="/local-transfer/">Read the local transfer guide</a> or <a href="/file-checksums/">compare download and transfer checksums</a>.</p>
          </section>

          <section class="pp-download-split" aria-labelledby="cli-title">
            <figure class="pp-download-media pp-download-media-mobile">
              <img
                src="${mobile.src}"
                alt="${escapeAttr(mobile.alt)}"
                width="${mobile.width}"
                height="${mobile.height}"
                loading="lazy"
                decoding="async"
              />
              <figcaption>Downloads at 390 × 844. Tap Paste a link to start another job.</figcaption>
            </figure>

            <div class="pp-download-cli">
              <h2 id="cli-title">Download from the command line.</h2>
              <p>
                Run <code>pp download</code> with a direct link or inspect a page before choosing a range.
                Progress goes to stderr and completed paths go to stdout.
              </p>
              <pre tabindex="0" role="group" aria-labelledby="cli-title"><code>pp download "$URL"
pp download -inspect "$PAGE"
pp download -as images -start 1 -end 3 "$PAGE"
pp download -as audio "$VIDEO"</code></pre>
              <p class="pp-download-note">
                Use <code>-dir</code> for an existing directory or <code>-choose-folder</code> for the desktop picker.
                To control a running queue, use <code>download_inspect</code> and <code>download_add</code>
                through the <a href="/ai-agents/">paired CLI or MCP</a>.
              </p>
              <div class="pp-download-link-list" aria-label="Downloader documentation">
                <a href="${siteBase}/man/pp.1">Read the pp(1) manual</a>
                <a href="${siteBase}/man/protopeek.1">Read the protopeek(1) manual</a>
                <a href="${repoRootURL}/blob/master/README.md" rel="noreferrer" target="_blank">Build and installation notes</a>
              </div>
            </div>
          </section>

          <section class="pp-download-section pp-download-requirements" aria-labelledby="requirements-title">
            <div>
              <h2 id="requirements-title">Which download engine runs?</h2>
              <p>
                The built-in engine uses one connection per download and needs a strong ETag for safe
                resume. Standard Windows x64 and Linux x64, arm64 and x86 builds include aria2.
                Select <strong>Use built-in HTTP only</strong> to skip aria2. See
                <a href="/aria2-downloads/">engine settings and resume</a>.
              </p>
              <p>Downloads continue after you close the browser while ProtoPeek stays open.
                Each media job gets a folder named by host, date and ID.
                Removing history keeps the saved files.</p>
            </div>
            <div class="pp-download-requirement-links">
              <a href="/markdown/downloader.md">Read Markdown</a>
              <a href="${siteBase}/docs/">Published documentation</a>
              <a href="${repoRootURL}/blob/master/README.md" rel="noreferrer" target="_blank">Release setup</a>
              <a href="${escapeAttr(latestRelease.url)}" rel="noreferrer" target="_blank">Stable ${stableTag} release</a>
            </div>
          </section>

          <section class="pp-download-migration" aria-labelledby="migration-title">
            <h2 id="migration-title">GoBarryGo migration stays reversible.</h2>
            <p>
              ProtoPeek v0.5.0 has an explicit bridge for GoBarryGo's one known local profile.
              Preview is read-only; import accepts only bounded regular files and allowlisted aria2
              session options, keeps GoBarryGo files unchanged, and pauses imported jobs. Private
              receipts make rollback possible only while ProtoPeek state still matches. The public
              redirect and package retirement are not complete; repository retirement is also
              incomplete, and GoBarryGo v0.0.9 plus its public history remain independently available.
            </p>
            <a href="${repoRootURL}/blob/master/guides/gobarrygo-consolidation.md" rel="noreferrer" target="_blank">Read the consolidation and migration record</a>
          </section>
          ${renderRelatedNavigation(downloaderPage.id)}
        </main>

        ${renderFooter()}
      </div>
    </div>
  </body>
</html>
`;

  await fs.writeFile(destination, html.replace(/[ \t]+$/gm, ''));
  await writeMarkdownAlternate(
    downloaderPage,
    `## Download a file

${downloaderPage.flow.map((step, index) => `${index + 1}. **${step.title}.** ${step.detail}`).join('\n')}

One URL per line creates independent jobs, not mirrors. File naming and expected SHA-256 are single-job options. Closing the browser leaves jobs running while ProtoPeek remains open.

The built-in engine uses one connection per download. Safe resume requires a strong ETag. A configured or installed aria2 enables advanced connection settings. Review [host settings](${siteRoot}/settings/#configure-downloader-on-the-host) before changing engines.

Check the active engine beside New download. Select a job to review its destination and integrity result before [sending the file to another device](${siteRoot}/file-checksums/).

Pasting stays local. Check link requests the page. Use Save as to choose the format. For links loaded in Chrome or Edge, try [Capture from a tab](${siteRoot}/media-downloads/#capture-from-a-tab). Choose a desktop folder, watch speed and ETA in one queue, then Open folder or Share. Each media job gets a folder named by host, date and ID. Standard Windows x64 and Linux x64, arm64 and x86 builds include aria2. Choose Use built-in HTTP only to skip extraction.

## One-shot CLI

\`\`\`sh
pp download "$URL"
pp download -inspect "$PAGE"
pp download -as images -start 1 -end 3 "$PAGE"
pp download -as audio "$VIDEO"
\`\`\`

This command runs its own HTTP(S) download session. It writes progress to stderr and the completed path to stdout. See the [pp manual](${siteRoot}/man/pp.1).

Use \`-dir\`, \`-choose-folder\`, \`-open-folder\` and [media and webpage modes](${siteRoot}/media-downloads/) with \`-as\`. Control a running queue via \`download_inspect\` and \`download_add\` in the [paired CLI or MCP](${siteRoot}/ai-agents/).

For [direct file sharing](${siteRoot}/local-transfer/) enable Local transfer on both devices and [compare the checksums](${siteRoot}/file-checksums/). In the terminal run \`pp share receive\` on the receiver. On the sender, use \`pp share nearby\`, check the receiver's fingerprint, then run \`pp share send -to "$CONNECTION" build.zip\`. Approve each offer on the receiver.`
  );
}

async function writeMarkdownPage(page) {
  const source = await fs.readFile(path.join(repoRoot, page.sourcePath), 'utf8');
  const { body, toc } = renderMarkdownPage(source, page);
  const destination = path.join(docsRoot, page.slug, 'index.html');
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.writeFile(
    destination,
    renderPageTemplate({
      title: page.title,
      documentTitle: page.documentTitle,
      description: page.description,
      canonicalPath: page.path,
      intro: page.question || page.description,
      body,
      toc,
      sourceURL: `${repoRootURL}/blob/master/${page.sourcePath}`,
      sourcePath: page.sourcePath,
      highlights: page.highlights,
      heroVisual: page.taskFor ? '' : renderFeatureVisual(page),
      status: page.status,
      flow: page.flow,
      pageId: page.id,
      lastModified: page.lastModified,
      keywords: page.keywords,
    })
  );
  await writeMarkdownAlternate(page, guideMarkdown(source, page));
}

function guideMarkdown(source, page) {
  let fenced = false;
  return source
    .replace(/\r\n/g, '\n')
    .replace(/^# [^\n]+\n+/, '')
    .split('\n')
    .map((line) => {
      if (line.trimStart().startsWith('```')) {
        fenced = !fenced;
        return line;
      }
      if (fenced) return line;
      return line.replace(/`[^`]*`|\]\(([^()\s]+)\)/g, (match, href) => {
        if (!href || href.startsWith('#') || /^[a-z][a-z\d+.-]*:/i.test(href)) return match;
        const destination = href.startsWith('../web/site/public/assets/')
          ? `/assets/${path.basename(href)}`
          : resolveDocumentLink(href, page.sourcePath, publishedPages, repoRootURL);
        return `](${new URL(destination, `${siteRoot}${page.path}`).href})`;
      });
    })
    .join('\n');
}

function writeMarkdownAlternate(page, body) {
  const canonical = `${siteRoot}${page.path}`;
  const tasks = tasksFor(page);
  const overview = page.taskFor && requirePage(page.taskFor);
  const sections = [
    `# ${page.title}`,
    `> ${page.description}`,
    `[Read the HTML guide](${canonical})`,
    overview ? `Overview: [${overview.title}](${siteRoot}${overview.path})` : '',
    page.status ? `**${page.status.label}.** ${page.status.detail}` : '',
    page.id === 'extensions' ? `## Find an extension\n\n${extensionMarkdown()}` : '',
    body.trim(),
    tasks.length
      ? `## Task guides\n\n${tasks.map((task) => `- [${task.title}](${siteRoot}${task.path}) — ${task.status.label}`).join('\n')}`
      : '',
  ];
  return fs.writeFile(
    path.join(markdownDirectory, `${page.slug}.md`),
    `${sections.filter(Boolean).join('\n\n')}\n`
  );
}

async function writeDocsHubPage() {
  const docsPage = requirePage('docs');
  const destination = path.join(docsRoot, 'docs', 'index.html');
  await fs.mkdir(path.dirname(destination), { recursive: true });
  const groups = registry.groups
    .map((group) => {
      const pages = hubPages.filter((page) => page.group === group.id);
      if (!pages.length) return '';
      return `
        <section class="pp-guide-group" id="${escapeAttr(group.id)}">
          <header class="pp-guide-group-heading">
            <h2>${escapeHtml(group.title)}</h2>
            <p>${escapeHtml(group.description)}</p>
          </header>
          <div class="pp-guide-list">
            ${pages
              .map(
                (page, index) => `
                  <a class="pp-guide-row" href="${page.path}" data-keywords="${escapeAttr((page.keywords || []).join('|'))}"${page.extension ? ` data-extension="${escapeAttr(page.extension)}"` : ''}>
                    <span class="pp-guide-index" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
                    <span class="pp-guide-row-copy">
                      <strong>${escapeHtml(page.title)}</strong>
                      <small>${escapeHtml(page.description)}</small>
                    </span>
                    ${renderStatus(page.status, 'compact')}
                    <span class="pp-guide-arrow" aria-hidden="true">${arrowIcon()}</span>
                  </a>
                `
              )
              .join('')}
          </div>
        </section>
      `;
    })
    .join('');

  const tools = `<nav class="pp-guide-group pp-tool-index" id="tools" aria-labelledby="tools-title">
    <header class="pp-guide-group-heading">
      <h2 id="tools-title">Find by tool</h2>
      <p>Choose the name you see in the ProtoPeek sidebar to open its guide or section.</p>
    </header>
    ${toolGroups
      .map((group) => {
        const link = (tool) => `<a href="${escapeAttr(tool.href)}">${escapeHtml(tool.label)}</a>`;
        const root = group.tools.find((tool) => tool.label === group.label);
        const items = group.tools.filter((tool) => tool !== root);
        return `<div>
          <h3>${root ? link(root) : escapeHtml(group.label)}</h3>
          ${items.length ? `<ul>${items.map((tool) => `<li>${link(tool)}</li>`).join('')}</ul>` : ''}
        </div>`;
      })
      .join('')}
  </nav>`;
  const extensions = `<nav class="pp-guide-group pp-tool-index" id="extension-index" aria-labelledby="extension-index-title">
    <header class="pp-guide-group-heading">
      <h2 id="extension-index-title">Find an extension</h2>
      <p>Choose a name to see what it does, how it works with ProtoPeek and where to find the official documentation.</p>
    </header>
    <ul>${extensionLinks()}</ul>
  </nav>`;
  const intro = `Follow a request, check a connection or send a file. Browse ${featureRegistry.length} tools and ${extensionGuides.length} extensions by name. Stable guides cover ${stableTag}.`;
  await fs.writeFile(
    destination,
    renderPageTemplate({
      title: docsPage.title,
      documentTitle: docsPage.documentTitle,
      description: docsPage.description,
      canonicalPath: docsPage.path,
      intro,
      body: groups + tools + extensions,
      toc: [
        { id: 'tools', text: 'Find by tool', level: 2 },
        { id: 'extension-index', text: 'Find an extension', level: 2 },
        ...registry.groups.map((group) => ({ id: group.id, text: group.title, level: 2 })),
      ],
      sourceURL: `${repoRootURL}/blob/master/web/src/site/public-pages.json`,
      sourcePath: 'web/src/site/public-pages.json',
      schemaType: 'CollectionPage',
      pageId: docsPage.id,
      lastModified: docsPage.lastModified,
    })
  );
  const markdown = registry.groups
    .map((group) => {
      const links = hubPages
        .filter((page) => page.group === group.id)
        .map((page) => {
          const canonical = `${siteRoot}${page.path}`;
          const alternate = ` · [Markdown](${siteRoot}/markdown/${page.slug}.md)`;
          const status = page.status ? ` (${page.status.label})` : '';
          return `- [${page.title}](${canonical})${alternate}${status} — ${page.description}`;
        });
      return links.length ? `## ${group.title}\n\n${group.description}\n\n${links.join('\n')}` : '';
    })
    .filter(Boolean)
    .join('\n\n');
  const toolLinks = toolGroups
    .map(({ label, tools }) => {
      const links = tools.map((tool) => `[${tool.label}](${siteRoot}${tool.href})`);
      return `- **${label}:** ${links.join(' · ')}`;
    })
    .join('\n');
  await writeMarkdownAlternate(
    docsPage,
    `${intro}\n\n## Find by tool\n\n${toolLinks}\n\n## Find an extension\n\n${extensionMarkdown()}\n\n${markdown}`
  );
}

function renderMarkdownPage(markdown, page) {
  const renderInline = (text) => renderPageInline(text, page);
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  let index = 0;
  let title = page.title;
  const toc = [];
  const html = [];
  const slugCounts = new Map();
  let paragraph = [];

  const flushParagraph = () => {
    if (paragraph.length === 0) {
      return;
    }
    html.push(`<p>${renderInline(paragraph.join(' '))}</p>`);
    paragraph = [];
  };

  if (lines[0]?.startsWith('# ')) {
    title = lines[0].slice(2).trim();
    index = 1;
  }

  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();

    if (!trimmed) {
      flushParagraph();
      index += 1;
      continue;
    }

    const image = /^!\[([^\]]+)\]\((\.\.\/web\/site\/public\/assets\/[\w.-]+)\)$/.exec(trimmed);
    if (image) {
      const capture = screenshots.find((item) => item.file === image[2]);
      if (!capture) throw new Error(`Missing screenshot record for ${image[2]}`);
      flushParagraph();
      const src = `/assets/${path.basename(capture.file)}`;
      html.push(
        `<p><a href="${src}" aria-label="Open full-size screenshot: ${escapeAttr(image[1])}"><img src="${src}" alt="${escapeAttr(image[1])}" width="${capture.width}" height="${capture.height}" loading="lazy" decoding="async" style="max-width:100%;height:auto"></a></p>`
      );
      index += 1;
      continue;
    }

    // An explicit old fragment directly above a renamed guide heading keeps
    // bookmarks working on GitHub and the site. Never pass through raw HTML.
    const alias = /^<a id="([a-z][a-z0-9-]*)"><\/a>$/.exec(trimmed)?.[1];
    const heading = (alias ? lines[index + 1] : line)?.match(/^(#{2,6})\s+(.*)$/);
    if (heading) {
      flushParagraph();
      const level = heading[1].length;
      const text = heading[2].trim();
      const id = uniqueSlug(slugify(text), slugCounts);
      toc.push({ id, text, level });
      const label = renderInline(text);
      const content = alias ? `<span id="${alias}">${label}</span>` : label;
      html.push(`<h${level} id="${id}">${content}</h${level}>`);
      index += alias ? 2 : 1;
      continue;
    }

    if (trimmed.startsWith('```')) {
      flushParagraph();
      const language = trimmed.slice(3).trim();
      const code = [];
      index += 1;
      while (index < lines.length && !lines[index].trim().startsWith('```')) {
        code.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) {
        index += 1;
      }
      const headingId = toc.at(-1)?.id;
      const accessibleName = headingId
        ? `aria-labelledby="${escapeAttr(headingId)}"`
        : `aria-label="${escapeAttr(`${title} code example`)}"`;
      html.push(
        `<pre class="pp-doc-code" tabindex="0" role="group" ${accessibleName}><code data-lang="${escapeAttr(language)}">${escapeHtml(
          code.join('\n')
        )}</code></pre>`
      );
      continue;
    }

    // Callout blocks: > [!NOTE], > [!TIP], > [!WARNING], > [!IMPORTANT], > [!CAUTION]
    const calloutMatch = trimmed.match(/^>\s*\[!(NOTE|TIP|WARNING|IMPORTANT|CAUTION)\]/i);
    if (calloutMatch) {
      flushParagraph();
      const kind = calloutMatch[1].toLowerCase();
      const calloutLabels = {
        note: 'Note',
        tip: 'Tip',
        warning: 'Warning',
        important: 'Important',
        caution: 'Caution',
      };
      const calloutLines = [];
      index += 1;
      while (index < lines.length) {
        const nextLine = lines[index].trim();
        if (nextLine.startsWith('> ')) {
          calloutLines.push(nextLine.slice(2));
          index += 1;
        } else if (nextLine === '>') {
          calloutLines.push('');
          index += 1;
        } else {
          break;
        }
      }
      html.push(
        `<div class="pp-doc-callout pp-doc-callout-${kind}">` +
          `<div class="pp-doc-callout-label">${calloutLabels[kind]}</div>` +
          `<div>${renderInline(calloutLines.join(' ').trim())}</div>` +
          `</div>`
      );
      continue;
    }

    // Markdown tables: lines starting with |
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      flushParagraph();
      const tableLines = [];
      while (
        index < lines.length &&
        lines[index].trim().startsWith('|') &&
        lines[index].trim().endsWith('|')
      ) {
        tableLines.push(lines[index].trim());
        index += 1;
      }
      if (tableLines.length >= 2) {
        const parseRow = (row) =>
          row
            .slice(1, -1)
            .split('|')
            .map((cell) => cell.trim());
        const headerCells = parseRow(tableLines[0]);
        // Skip separator row (line with dashes/colons)
        const bodyStart = /^[\s|:-]+$/.test(tableLines[1]) ? 2 : 1;
        const bodyRows = tableLines.slice(bodyStart);
        const thead = `<thead><tr>${headerCells.map((c) => `<th>${renderInline(c)}</th>`).join('')}</tr></thead>`;
        const tbody =
          bodyRows.length > 0
            ? `<tbody>${bodyRows
                .map(
                  (row) =>
                    `<tr>${parseRow(row)
                      .map((c) => `<td>${renderInline(c)}</td>`)
                      .join('')}</tr>`
                )
                .join('')}</tbody>`
            : '';
        const headingId = toc.at(-1)?.id;
        const accessibleName = headingId
          ? `aria-labelledby="${escapeAttr(headingId)}"`
          : `aria-label="${escapeAttr(`${title} table`)}"`;
        html.push(`<table tabindex="0" ${accessibleName}>${thead}${tbody}</table>`);
      }
      continue;
    }

    if (/^-\s+/.test(trimmed)) {
      flushParagraph();
      const items = [];
      while (index < lines.length && /^-\s+/.test(lines[index].trim())) {
        const itemLines = [lines[index].trim().replace(/^-\s+/, '')];
        index += 1;
        while (
          index < lines.length &&
          lines[index].trim() &&
          /^\s{2,}\S/.test(lines[index]) &&
          !/^-\s+/.test(lines[index].trim())
        ) {
          itemLines.push(lines[index].trim());
          index += 1;
        }
        items.push(`<li>${renderInline(itemLines.join(' '))}</li>`);
      }
      html.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      flushParagraph();
      const items = [];
      while (index < lines.length && /^\d+\.\s+/.test(lines[index].trim())) {
        const current = lines[index].trim();
        const itemTitle = current.replace(/^\d+\.\s+/, '');
        const continuation = [];
        index += 1;
        while (index < lines.length) {
          const next = lines[index].trim();
          if (!next) {
            index += 1;
            break;
          }
          if (
            /^\d+\.\s+/.test(next) ||
            /^#{2,6}\s+/.test(next) ||
            next.startsWith('```') ||
            /^-\s+/.test(next)
          ) {
            break;
          }
          continuation.push(next);
          index += 1;
        }

        const parts = [`<div class="pp-doc-list-title">${renderInline(itemTitle)}</div>`];
        if (continuation.length > 0) {
          parts.push(`<p>${renderInline(continuation.join(' '))}</p>`);
        }
        items.push(`<li>${parts.join('')}</li>`);
      }
      html.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    paragraph.push(trimmed);
    index += 1;
  }

  flushParagraph();
  return {
    body: html.join('\n'),
    toc,
    title,
  };
}

function renderPageTemplate({
  title,
  documentTitle,
  description,
  canonicalPath,
  intro,
  body,
  toc,
  sourceURL,
  sourcePath,
  highlights = [],
  heroVisual = '',
  schemaType = 'TechArticle',
  status,
  flow,
  pageId,
  lastModified,
  keywords = [],
}) {
  const canonicalURL = `${siteRoot}${canonicalPath}`;
  const page = requirePage(pageId);
  const markdownURL = `${siteRoot}/markdown/${page.slug}.md`;
  const hub = page.generator === 'hub';
  const structuredData = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': schemaType,
    headline: title,
    description,
    url: canonicalURL,
    mainEntityOfPage: canonicalURL,
    dateModified: lastModified ?? registry.lastModified,
    isBasedOn: sourceURL,
    keywords: keywords.length > 0 ? keywords : undefined,
    author: {
      '@type': 'Person',
      name: 'Shreyam Adhikari',
      url: 'https://shreyam1008.com.np/',
    },
    isPartOf: {
      '@type': 'WebSite',
      name: 'ProtoPeek',
      url: `${siteRoot}/`,
    },
    about: {
      '@type': 'SoftwareApplication',
      '@id': `${siteRoot}/#software`,
      name: 'ProtoPeek',
      operatingSystem: ['Linux', 'macOS', 'Windows'],
      applicationCategory: 'DeveloperApplication',
    },
    breadcrumb: breadcrumbSchema(page),
    mainEntity: hub
      ? {
          '@type': 'ItemList',
          itemListElement: hubPages.map((guide, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            name: guide.title,
            url: `${siteRoot}${guide.path}`,
          })),
        }
      : undefined,
  }).replaceAll('<', '\\u003c');
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(documentTitle)}</title>
    <meta name="description" content="${escapeAttr(description)}" />
    <meta name="author" content="Shreyam Adhikari" />
    <meta name="creator" content="Shreyam Adhikari" />
    <meta name="application-name" content="ProtoPeek" />
    <meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1" />
    <meta name="theme-color" content="#0b5cff" />
    <meta name="referrer" content="strict-origin-when-cross-origin" />
    <link rel="canonical" href="${canonicalURL}" />
    <link rel="alternate" type="text/markdown" href="${markdownURL}" title="Markdown guide" />
    <link rel="icon" type="image/svg+xml" href="${siteBase}/favicon.svg" />
    <link rel="manifest" href="${siteBase}/site.webmanifest" />
    <link rel="stylesheet" href="${siteBase}/docs.css" />
    <meta property="og:type" content="${hub ? 'website' : 'article'}" />
    <meta property="og:site_name" content="ProtoPeek" />
    <meta property="og:title" content="${escapeAttr(documentTitle)}" />
    <meta property="og:description" content="${escapeAttr(description)}" />
    <meta property="og:url" content="${canonicalURL}" />
    <meta property="og:locale" content="en_US" />
    <meta property="og:image" content="${siteRoot}/protopeek-social-v3.png" />
    <meta property="og:image:secure_url" content="${siteRoot}/protopeek-social-v3.png" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="ProtoPeek local systems workbench with protocol, network, machine, security, and download evidence" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeAttr(documentTitle)}" />
    <meta name="twitter:description" content="${escapeAttr(description)}" />
    <meta name="twitter:image" content="${siteRoot}/protopeek-social-v3.png" />
    <meta name="twitter:image:alt" content="ProtoPeek local systems workbench with protocol, network, machine, security, and download evidence" />
    <script type="application/ld+json">${structuredData}</script>
    ${hub ? '<script data-cfasync="false" type="module" src="/guide-hub.js"></script>' : ''}
  </head>
  <body>
    <a class="pp-skip-link" href="#main-content">Skip to content</a>
    <div class="pp-doc-shell">
      <div class="pp-doc-container">
        ${renderTopbar()}

        <main id="main-content"${hub ? ' class="pp-guide-hub"' : ''}>
          ${renderBreadcrumb(page)}
          <section class="pp-doc-hero${heroVisual ? '' : ' is-compact'}" aria-labelledby="page-title">
          <div class="pp-doc-hero-grid">
            <div class="pp-doc-hero-copy">
              <h1 id="page-title">${escapeHtml(title)}</h1>
              <p>${escapeHtml(intro)}</p>
              ${renderStatus(status)}
              ${hub ? `<div class="pp-guide-search" role="search" hidden>
                <label for="guide-query">Search guides</label>
                <div>
                  <input type="search" id="guide-query" maxlength="160" autocomplete="off" aria-controls="guide-matches" placeholder="Try gRPC or IPFS" />
                  <button type="button">Clear</button>
                </div>
                <span role="status" id="guide-count"></span>
              </div>` : ''}
              ${
                highlights.length
                  ? `<ul class="pp-doc-highlights" aria-label="Page highlights">
                    ${highlights.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
                  </ul>`
                  : ''
              }
            </div>
            ${heroVisual}
          </div>
          </section>

          ${renderTaskNavigation(page)}
          ${renderFlow(flow)}
          ${hub ? '<div class="pp-doc-prose pp-guide-list" id="guide-matches" hidden></div>' : ''}

          <div class="pp-doc-main">
            <article class="pp-doc-article">
              <div class="pp-doc-prose">
                ${body}
              </div>
            </article>

            <aside class="pp-doc-aside">
              <nav class="pp-doc-side-card" aria-labelledby="contents-label">
                <div id="contents-label" class="pp-doc-side-label">${hub ? 'Browse guides' : 'On this page'}</div>
                <div class="pp-doc-toc">
                  ${
                    toc.length > 0
                      ? toc
                          .map(
                            (item) =>
                              `<a class="level-${item.level}" href="#${item.id}">${escapeHtml(item.text)}</a>`
                          )
                          .join('')
                      : '<span class="pp-doc-empty">Use the guide groups below.</span>'
                  }
                </div>
              </nav>

              <section class="pp-doc-side-card">
                <div class="pp-doc-side-label">Source</div>
                <div class="pp-doc-source-path">${escapeHtml(sourcePath)}</div>
                <a href="${sourceURL}" rel="noreferrer" target="_blank">Open source</a>
                · <a href="${markdownURL}">Read Markdown</a>
              </section>

              ${
                status
                  ? `<section class="pp-doc-side-card pp-doc-boundary-card">
                    <div class="pp-doc-side-label">Scope</div>
                    <p>${escapeHtml(status.detail)}</p>
                  </section>`
                  : ''
              }
            </aside>
          </div>

          ${renderRelatedNavigation(pageId)}
        </main>
        ${renderFooter()}
      </div>
    </div>
  </body>
</html>
`;
  return html.replace(/[ \t]+$/gm, '');
}

function renderFeatureVisual(page) {
  if (page.shortcuts?.length) {
    return `
      <nav class="pp-doc-visual pp-guide-shortcuts" aria-label="${escapeAttr(page.title)} shortcuts">
        ${page.shortcuts
          .map(
            ({ section, label, detail }) => `
              <a href="#${escapeAttr(section)}">
                <strong>${escapeHtml(label)}</strong>
                <span>${escapeHtml(detail)}</span>
              </a>`
          )
          .join('')}
      </nav>
    `;
  }
  const specs = {
    hub: ['Request', 'Path', 'Machine', 'Transfer'],
    install: ['Channel', 'Checksum', 'Binary'],
    grpc: ['Schema', 'RPC', 'Evidence'],
    capnp: ['Schema', 'Capability', 'Response'],
    http: ['Request', 'TLS', 'Response'],
    'learn-grpc': ['Contract', 'Stream', 'Status'],
    network: ['DNS', 'Route', 'Hop', 'Evidence'],
    'network-boundary': ['Passive', 'Active', 'Imported'],
    'this-pc': ['Local', 'Public', 'Quality'],
    tunnels: ['Host + version', 'OS service', 'Config + routes'],
    extensions: ['Local detection', 'Official setup', 'Open workbench'],
    downloader: ['Queue', 'Control', 'Verify'],
    security: ['DNS', 'TLS', 'HTTP'],
    settings: ['Browser', 'Bridge', 'Host'],
    roadmap: ['Shipped', 'Next', 'Gated'],
    architecture: ['Shell', 'Adapter', 'Evidence'],
    research: ['Observe', 'Compare', 'Decide'],
    extension: ['Proto file', 'Launch', 'Workbench'],
  };
  const nodes = specs[page.visual] || page.highlights || ['Start', 'Observe', 'Decide'];
  const visualId = `visual-${page.id}`;
  const nodeWidth = nodes.length === 4 ? 88 : 116;
  const gap = nodes.length === 4 ? 14 : 20;
  const start = nodes.length === 4 ? 14 : 20;
  const centers = nodes.map((_, index) => start + nodeWidth / 2 + index * (nodeWidth + gap));
  const lines = centers
    .slice(0, -1)
    .map(
      (center, index) =>
        `<path class="pp-visual-link" d="M ${center + nodeWidth / 2 - 6} 94 H ${centers[index + 1] - nodeWidth / 2 + 6}" />`
    )
    .join('');
  const nodeMarkup = nodes
    .map((node, index) => {
      const x = start + index * (nodeWidth + gap);
      return `
        <g class="pp-visual-node">
          <rect x="${x}" y="56" width="${nodeWidth}" height="76" rx="10" />
          <circle cx="${x + 18}" cy="75" r="5" />
          <text x="${x + 14}" y="108">${escapeHtml(node)}</text>
        </g>
      `;
    })
    .join('');

  return `
    <figure class="pp-doc-visual pp-visual-${escapeAttr(page.visual)}">
      <div class="pp-doc-visual-heading">
        <span>Evidence path</span>
        <strong>${escapeHtml(page.question || page.title)}</strong>
      </div>
      <svg viewBox="0 0 420 172" role="img" aria-labelledby="${visualId}-title ${visualId}-description">
        <title id="${visualId}-title">${escapeHtml(page.title)} evidence path</title>
        <desc id="${visualId}-description">${escapeHtml(nodes.join(' to '))}</desc>
        ${lines}
        ${nodeMarkup}
      </svg>
      <figcaption>One local path. Each boundary stays visible.</figcaption>
    </figure>
  `;
}

function renderTopbar() {
  return `
    <header class="pp-doc-topbar">
      <a class="pp-doc-brand" href="${siteBase}/" aria-label="ProtoPeek home">
        <span class="pp-doc-brand-mark" aria-hidden="true">
          <svg viewBox="0 0 32 32"><path d="M3.5 17h4l2.2-9 4.1 17 4.4-19 3.1 12H28.5"/><circle cx="28.5" cy="18" r="1.6"/></svg>
        </span>
        <strong>ProtoPeek</strong>
      </a>
      <nav class="pp-doc-nav" aria-label="Primary">
        <a href="${siteBase}/#product">Product</a>
        <a href="${siteBase}/docs/" aria-current="page">Guides</a>
        <a href="${siteBase}/install/">Download</a>
        <a href="${repoRootURL}" rel="noreferrer" target="_blank">GitHub ${externalIcon()}</a>
      </nav>
    </header>
  `;
}

function breadcrumbTrail(page) {
  const trail = [
    { title: 'Home', path: '/' },
    { title: 'Guides', path: '/docs/' },
  ];
  if (page.taskFor) trail.push(requirePage(page.taskFor));
  if (page.generator !== 'hub') trail.push(page);
  return trail;
}

function breadcrumbSchema(page) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbTrail(page).map(({ title, path }, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: title,
      item: `${siteRoot}${path}`,
    })),
  };
}

function renderBreadcrumb(page) {
  const items = breadcrumbTrail(page).map(({ title, path }) =>
    path === page.path
      ? `<span aria-current="page">${escapeHtml(title)}</span>`
      : `<a href="${escapeAttr(path)}">${escapeHtml(title)}</a>`
  );
  return `
    <nav class="pp-breadcrumb" aria-label="Breadcrumb">
      ${items.join(arrowIcon())}
    </nav>
  `;
}

function renderTaskNavigation(page) {
  const tasks = tasksFor(page);
  if (!tasks.length) return '';
  const links = tasks.filter((task) => !task.extension || page.id !== 'extensions').map((task) => {
    const status = task.status.tone === 'stable' ? '' : ` · ${escapeHtml(task.status.label)}`;
    return `<li><a href="${task.path}">${escapeHtml(task.title)}</a>${status}</li>`;
  });
  return `<nav class="pp-task-guides" aria-label="Task guides">
    <h2>Task guides</h2>
    <ul>${links.join('')}</ul>
    ${page.id === 'extensions' ? `<details><summary>Find an extension (${extensionGuides.length})</summary><ul>${extensionLinks()}</ul></details>` : ''}
  </nav>`;
}

function renderStatus(status, variant = 'full') {
  if (!status) return '';
  return `
    <span class="pp-page-status is-${escapeAttr(status.tone || 'guide')} is-${escapeAttr(variant)}">
      <i aria-hidden="true"></i>${escapeHtml(status.label)}
    </span>
  `;
}

function renderFlow(flow) {
  if (!flow?.length) return '';
  return `
    <section class="pp-feature-flow" aria-label="Workflow steps">
      ${flow
        .map(
          (step, index) => `
            <article>
              <span>${String(index + 1).padStart(2, '0')} · ${escapeHtml(step.verb)}</span>
              <h2>${escapeHtml(step.title)}</h2>
              <p>${escapeHtml(step.detail)}</p>
            </article>
          `
        )
        .join('')}
    </section>
  `;
}

function renderRelatedNavigation(pageId) {
  if (!pageId || pageId === 'docs') return '';
  const page = requirePage(pageId);
  const index = overviewPages.indexOf(page);
  if (index < 0 && !page.taskFor) return '';
  const previous = page.taskFor ? requirePage(page.taskFor) : overviewPages.at(index - 1);
  const next = page.taskFor
    ? {
        path: `/docs/#${page.group}`,
        title: registry.groups.find((g) => g.id === page.group).title,
      }
    : overviewPages[index + 1] || overviewPages[0];
  return `
    <nav class="pp-related-navigation" aria-label="Related ProtoPeek guides">
      <a href="${previous.path}">
        <span>${arrowIcon('back')} ${page.taskFor ? 'Overview' : 'Previous guide'}</span>
        <strong>${escapeHtml(previous.title)}</strong>
      </a>
      <a href="${next.path}">
        <span>${page.taskFor ? 'More guides' : 'Next guide'} ${arrowIcon()}</span>
        <strong>${escapeHtml(next.title)}</strong>
      </a>
    </nav>
  `;
}

function renderFooter() {
  return `
    <footer class="pp-doc-footer">
      <div>
        <strong>ProtoPeek</strong>
        <p>Built by <a href="https://shreyam1008.com.np/" rel="noreferrer" target="_blank">Shreyam Adhikari</a>.</p>
      </div>
      <nav aria-label="Footer">
        <a href="${siteBase}/docs/">Guides</a>
        <a href="${siteBase}/install/">Download</a>
        <a href="${escapeAttr(latestRelease.url)}" rel="noreferrer" target="_blank">Release notes</a>
        <a href="${repoRootURL}" rel="noreferrer" target="_blank">GitHub</a>
      </nav>
    </footer>
  `;
}

function arrowIcon(direction = 'forward') {
  return `<svg class="pp-inline-icon${direction === 'back' ? ' is-back' : ''}" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12M11 5l5 5-5 5"/></svg>`;
}

function externalIcon() {
  return '<svg class="pp-inline-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M11 4h5v5M16 4l-7 7"/><path d="M14 11v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h4"/></svg>';
}

function renderPageInline(text, page) {
  const tokens = [];
  let value = text.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
    href = resolveDocumentLink(href, page.sourcePath, publicPages, repoRootURL);
    const key = `__PP_TOKEN_${tokens.length}__`;
    tokens.push(
      `<a href="${escapeAttr(href)}"${isExternal(href) ? ' rel="noreferrer" target="_blank"' : ''}>${escapeHtml(label)}</a>`
    );
    return key;
  });

  value = value.replace(/`([^`]+)`/g, (_, code) => {
    const key = `__PP_TOKEN_${tokens.length}__`;
    tokens.push(`<code>${escapeHtml(code)}</code>`);
    return key;
  });

  value = escapeHtml(value);
  value = value.replace(
    /(^|[\s(])(https?:\/\/[^\s)]+)(?=($|[\s).]))/g,
    (_, prefix, url) =>
      `${prefix}<a href="${escapeAttr(url)}" rel="noreferrer" target="_blank">${escapeHtml(url)}</a>`
  );
  value = value.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  value = value.replace(/\*([^*]+)\*/g, '<em>$1</em>');

  for (const [index, token] of tokens.entries()) {
    value = value.replace(`__PP_TOKEN_${index}__`, token);
  }
  return value;
}

function uniqueSlug(base, counts) {
  const current = counts.get(base) ?? 0;
  counts.set(base, current + 1);
  return current === 0 ? base : `${base}-${current + 1}`;
}

function slugify(text) {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'section'
  );
}

function escapeHtml(text) {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function escapeAttr(text) {
  return escapeHtml(text);
}

function escapeXml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function isExternal(href) {
  return /^https?:\/\//.test(href);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
