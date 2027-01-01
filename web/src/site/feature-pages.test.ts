import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import product from '../../../product.json';
import { featureRegistry } from '../console/app/feature-registry';
import { parseCurlCommand } from '../console/http-curl-import';
import { pointer, readGraph, searchGraph } from '../console/json-graph';
import { parseOpenAPIText } from '../console/openapi';

function readRepositoryFile(path: string) {
  return readFileSync(`${process.cwd()}/${path}`, 'utf8');
}

function parseHtml(path: string) {
  return new DOMParser().parseFromString(readRepositoryFile(path), 'text/html');
}

type PublicPage = {
  id: string;
  path: string;
  slug: string;
  kind: string;
  generator: string;
  group?: string;
  taskFor?: string;
  extension?: string;
  sourcePath?: string;
  lastModified?: string;
  title: string;
  documentTitle: string;
  description: string;
  status?: { label: string; detail: string; tone: string };
  sitemap?: { changefreq: string; priority: string };
};

const registry = JSON.parse(readRepositoryFile('web/src/site/public-pages.json')) as {
  lastModified: string;
  groups: Array<{ id: string; title: string }>;
  toolGuides: Record<string, string>;
  pages: PublicPage[];
};
const generatedPages = registry.pages.filter((page) => page.kind !== 'root');
const taskPages = generatedPages.filter((page) => page.taskFor);

describe('connected public feature guides', () => {
  it('keeps public labels and punctuation free of encoding corruption', () => {
    expect(JSON.stringify(registry)).not.toMatch(/\u00c2\u00b7|\u00e2\u20ac|\ufffd/);
    expect(registry.pages.find((page) => page.id === 'capnp-workbench')?.title).toContain(
      'Cap’n Proto'
    );
  });

  it('keeps route, title, and description metadata unique and search-sized', () => {
    expect(new Set(registry.pages.map((page) => page.path)).size).toBe(registry.pages.length);
    expect(new Set(registry.pages.map((page) => page.documentTitle)).size).toBe(
      registry.pages.length
    );
    expect(new Set(registry.pages.map((page) => page.description)).size).toBe(
      registry.pages.length
    );
    for (const page of registry.pages) {
      expect(page.documentTitle.length).toBeLessThanOrEqual(60);
      expect(page.description.length).toBeGreaterThanOrEqual(120);
      expect(page.description.length).toBeLessThanOrEqual(160);
    }
  });

  it.each(
    generatedPages
  )('$path publishes unique crawlable metadata and one clear page title', (page) => {
    const document = parseHtml(`docs/${page.slug}/index.html`);

    expect(document.title).toBe(page.documentTitle);
    expect(document.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(
      page.description
    );
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      `https://protopeek.shreyam1008.com.np${page.path}`
    );
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toMatch(
      /^index,follow,/
    );
    expect(document.querySelectorAll('h1')).toHaveLength(1);
    expect(document.querySelector('.pp-breadcrumb')).not.toBeNull();
    expect(document.querySelector('a[href="/docs/"]')).not.toBeNull();
    expect(document.querySelector('a[href="/install/"]')).not.toBeNull();

    const jsonLd = JSON.parse(
      document.querySelector('script[type="application/ld+json"]')?.textContent ?? '{}'
    ) as { '@type'?: string; breadcrumb?: { '@type'?: string } };
    expect(jsonLd['@type']).not.toMatch(/^(FAQPage|HowTo)$/);
    expect(jsonLd.breadcrumb?.['@type']).toBe('BreadcrumbList');

    if (page.status) {
      expect(document.body.textContent).toContain(page.status.label);
      expect(document.body.textContent).toContain(page.status.detail);
    }
  });

  it('derives the guide hub and internal links from the shared registry', () => {
    const hub = parseHtml('docs/docs/index.html');

    for (const group of registry.groups) {
      expect(hub.querySelector(`#${group.id}`)?.textContent).toContain(group.title);
    }
    for (const page of generatedPages.filter((candidate) => candidate.group)) {
      expect(hub.querySelector(`#${page.group} a[href="${page.path}"]`)).not.toBeNull();
    }
    const collection = JSON.parse(
      hub.querySelector('script[type="application/ld+json"]')?.textContent ?? '{}'
    );
    const rows = Array.from(hub.querySelectorAll('.pp-guide-row'));
    expect(collection.mainEntity.itemListElement).toEqual(
      rows.map((row, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: row.querySelector('strong')?.textContent,
        url: new URL(row.getAttribute('href') ?? '', product.canonicalUrl).href,
      }))
    );
  });

  it('links every sidebar tool directly to a public guide or a live section', () => {
    const hub = parseHtml('docs/docs/index.html');
    const links = Array.from(hub.querySelectorAll('#tools a'));
    expect(links).toHaveLength(featureRegistry.length);
    expect(Object.keys(registry.toolGuides).sort()).toEqual(
      featureRegistry.map(({ id }) => id).sort()
    );
    for (const { id, label } of featureRegistry) {
      const href = registry.toolGuides[id];
      expect(links.find((a) => a.textContent === label)?.getAttribute('href')).toBe(href);
      const [path, fragment] = href.split('#');
      const page = generatedPages.find((candidate) => candidate.path === path);
      expect(page, label).toBeDefined();
      if (fragment) {
        const guide = parseHtml(`docs/${page?.slug}/index.html`);
        expect(guide.getElementById(fragment)?.textContent?.trim(), href).toBeTruthy();
      }
    }
  });

  it('covers each extension once with an example and an external reference', () => {
    const catalog = ['community-catalog', 'extension-manifest'].flatMap(
      (file) =>
        JSON.parse(readRepositoryFile(`web/src/console/${file}.json`)) as Array<{ id: string }>
    );
    const expected = new Set([
      ...catalog.map(({ id }) => id),
      'yt-dlp',
      'gallery-dl',
      'deno',
      'ffmpeg',
    ]);
    const pages = generatedPages.filter((page) => page.extension);
    expect(pages.map((page) => page.extension).sort()).toEqual([...expected].sort());
    const hub = parseHtml('docs/docs/index.html');
    const extensions = parseHtml('docs/extensions/index.html');
    for (const page of pages) {
      const link = `a[href="${page.path}"]`;
      expect(hub.querySelectorAll(`#extension-index ${link}`)).toHaveLength(1);
      expect(extensions.querySelector(`.pp-task-guides ${link}`)).not.toBeNull();
      const prose = parseHtml(`docs/${page.slug}/index.html`).querySelector('.pp-doc-prose');
      expect(prose?.querySelectorAll('h2').length, page.id).toBeGreaterThan(1);
      expect(prose?.querySelector('a[href^="https://"]'), page.id).not.toBeNull();
      expect(prose?.querySelector('code, strong'), page.id).not.toBeNull();
    }
  });

  it('links installed clients, peer drafts and tab-local monitoring from their parent guides', () => {
    const hub = parseHtml('docs/docs/index.html');
    const tools = Array.from(hub.querySelectorAll('#tools a'));
    for (const [label, slug] of [
      ['Tailscale', 'tailscale'],
      ['NetBird', 'netbird-connection'],
    ]) {
      expect(tools.find((link) => link.textContent === label)?.getAttribute('href')).toBe(
        `/${slug}/`
      );
      const provider = parseHtml(`docs/${slug}/index.html`);
      expect(provider.querySelector('.pp-page-status.is-stable')?.textContent).toContain(
        product.latestRelease.version
      );
      expect(provider.querySelector('.pp-doc-prose a[href="/private-networks/"]')).not.toBeNull();
    }
    for (const [parent, slug] of [
      ['extensions', 'private-networks'],
      ['http-workbench', 'session-activity'],
      ['security', 'offline-security-review'],
      ['downloader', 'download-and-share'],
    ]) {
      const overview = parseHtml(`docs/${parent}/index.html`);
      const link = overview.querySelector(`.pp-task-guides a[href="/${slug}/"]`);
      expect(link).not.toBeNull();
      const task = parseHtml(`docs/${slug}/index.html`);
      expect(task.querySelector('.pp-page-status.is-stable')?.textContent).toContain(
        product.latestRelease.version
      );
    }
    const activity = parseHtml('docs/session-activity/index.html');
    expect(activity.body.textContent).toMatch(/read-only monitoring.*this tab.*no passive capture/);
  });

  it.each(
    taskPages
  )('$path is a distinct task with a navigable parent and release scope', (page) => {
    const guide = parseHtml(`docs/${page.slug}/index.html`);
    const overview = generatedPages.find((candidate) => candidate.id === page.taskFor);
    expect(overview?.group).toBe(page.group);
    const parent = parseHtml(`docs/${overview?.slug}/index.html`);
    const related = parent.querySelector(`nav[aria-label="Task guides"] a[href="${page.path}"]`);
    if (page.extension && page.taskFor === 'extensions') {
      expect(related?.getAttribute('title')).toBe(page.title);
      expect(related?.textContent).toBeTruthy();
    } else {
      expect(related?.textContent).toBe(page.title);
    }
    if (page.status?.tone === 'current') {
      expect(related?.parentElement?.textContent).toContain(page.status.label);
    }
    const article = JSON.parse(
      guide.querySelector('script[type="application/ld+json"]')?.textContent ?? '{}'
    );
    expect(article).toMatchObject({
      '@type': 'TechArticle',
      headline: page.title,
      dateModified: page.lastModified,
      isBasedOn: `${product.repository}/blob/master/${page.sourcePath}`,
      mainEntityOfPage: new URL(page.path, product.canonicalUrl).href,
    });
    expect(guide.querySelector('.pp-breadcrumb a:last-of-type')?.getAttribute('href')).toBe(
      overview?.path
    );
    const body = guide.querySelector('.pp-doc-prose');
    expect(body?.querySelectorAll('h2').length).toBeGreaterThan(1);
    expect(body?.querySelector('a[href^="/"]')).not.toBeNull();
    expect(body?.textContent).not.toMatch(/__PP_TOKEN_|\*\*/);
  });

  it('keeps the published import examples usable in the HTTP editor', () => {
    const curl = parseHtml('docs/curl-import/index.html');
    const command = curl.querySelector('pre code[data-lang="sh"]')?.textContent ?? '';
    const request = parseCurlCommand(command);
    expect(request.draft).toMatchObject({
      method: 'GET',
      url: 'http://localhost:8080/jobs?state=ready&state=waiting',
      timeoutSeconds: 5,
      headers: [{ name: 'Accept', value: 'application/json' }],
    });
    expect(request.notices?.[0]).toMatch(/gzip/);
    const openapi = parseHtml('docs/openapi-import/index.html');
    const definition = openapi.querySelector('pre code[data-lang="json"]')?.textContent ?? '';
    expect(parseOpenAPIText(definition).operations).toMatchObject([
      {
        method: 'GET',
        url: 'http://localhost:8080/v1/jobs/42',
        query: [{ name: 'detail', value: 'true' }],
      },
    ]);
  });

  it('uses the same JSON, path and exact amount in the viewer, CLI and MCP examples', () => {
    const guide = parseHtml('docs/http-workbench/index.html');
    const sample =
      guide.querySelector('pre[aria-labelledby="explore-json-as-a-graph"] code')?.textContent ?? '';
    const agents = parseHtml('docs/ai-agents/index.html');
    const args = agents.body.textContent?.match(/echo '(.+)' \| pp agent call json_graph/)?.[1];
    const input = JSON.parse(args ?? '{}');
    expect(input.source).toBe(sample);
    const { root, fields } = readGraph(sample);
    const matches = searchGraph(root, fields, input.find);
    expect(matches).toHaveLength(1);
    const { path, ambiguous } = pointer(matches[0]);
    expect(ambiguous).toBe(false);
    expect(matches[0].value).toBe('19.90');
    expect(guide.body.textContent).toContain(`pp graph --path ${path} --value response.json`);
    expect(agents.body.textContent).toContain(path);
  });

  it('distinguishes file integrity from publisher identity with a reproducible digest', () => {
    const guide = parseHtml('docs/file-checksums/index.html');
    expect(guide.querySelector('pre code')?.textContent?.trim()).toBe(
      createHash('sha256').update('abc').digest('hex')
    );
    expect(guide.body.textContent).toContain('separately trusted digest');
  });

  it('keeps transport results separate from application and reachability claims', () => {
    const prose = (slug: string) =>
      parseHtml(`docs/${slug}/index.html`)
        .querySelector('.pp-doc-prose')
        ?.textContent?.replace(/\s+/g, ' ');
    expect(prose('dns-lookup')).toMatch(/CNAME.*inconclusive/);
    expect(prose('tls-certificate-check')).toMatch(/Received certificates.*Verified chain/);
    expect(prose('http3-check')).toMatch(
      /HEAD \/.*no 0-RTT request, automatic redirect or TCP fallback/
    );
    expect(prose('pcap-reader')).toContain('does not contact captured endpoints');
    expect(prose('local-listeners')).toContain('does not prove Internet reachability');
    expect(prose('aria2-downloads')).toMatch(/strong ETag.*same final URL.*valid range response/);
  });

  it('lets keyboard readers scroll named guide tables without changing their table semantics', () => {
    const guide = parseHtml('docs/extensions/index.html');
    const tables = Array.from(guide.querySelectorAll('.pp-doc-prose table'));
    expect(tables.length).toBeGreaterThan(0);
    for (const table of tables) {
      expect(table.getAttribute('tabindex')).toBe('0');
      expect(table.hasAttribute('role')).toBe(false);
      const headingId = table.getAttribute('aria-labelledby');
      expect(headingId).toBeTruthy();
      expect(guide.getElementById(headingId ?? '')?.textContent?.trim()).toBeTruthy();
      expect(table.querySelectorAll('th').length).toBeGreaterThan(0);
    }
    expect(tables[0]?.getAttribute('aria-labelledby')).toBe('six-native-workbenches');
    expect(
      guide.querySelector('table[aria-labelledby="check-a-local-service"]')?.textContent
    ).toContain('Grafana');
  });

  it('keeps complete guide commands in named keyboard-focusable scroll regions', () => {
    let codeBlocks = 0;
    for (const page of generatedPages) {
      const guide = parseHtml(`docs/${page.slug}/index.html`);
      for (const block of guide.querySelectorAll('pre')) {
        codeBlocks += 1;
        expect(block.getAttribute('tabindex')).toBe('0');
        expect(block.getAttribute('role')).toBe('group');
        const headingId = block.getAttribute('aria-labelledby');
        const accessibleName = headingId
          ? guide.getElementById(headingId)?.textContent
          : block.getAttribute('aria-label');
        expect(accessibleName?.trim()).toBeTruthy();
        expect(block.querySelector('code')?.textContent?.trim()).toBeTruthy();
      }
    }
    expect(codeBlocks).toBeGreaterThan(0);
    const install = parseHtml('docs/install/index.html');
    expect(install.querySelector('pre code[data-lang="sh"]')?.textContent).toBe(
      'brew install shreyam1008/tap/protopeek'
    );
    const installCommands = Array.from(install.querySelectorAll('pre code')).map(
      (code) => code.textContent ?? ''
    );
    expect(installCommands).toContain(
      'irm https://raw.githubusercontent.com/shreyam1008/ProtoPeek/master/install.ps1 -OutFile install.ps1\nGet-Content .\\install.ps1\n.\\install.ps1'
    );
    const css = readRepositoryFile('web/site/public/docs.css');
    expect(css).toMatch(
      /\.pp-doc-code:focus-visible,[\s\S]*?\.pp-doc-prose table:focus-visible\s*\{[^}]*outline: 2px solid var\(--pp-brand\)/
    );
    expect(css).toMatch(
      /\.pp-doc-prose a,\s*\.pp-download-main p a\s*\{[^}]*text-decoration: underline/
    );
  });

  it('groups tasks by what readers need to do, keeping optional tools under Extensions', () => {
    const groupByPage = Object.fromEntries(registry.pages.map((page) => [page.id, page.group]));

    expect(groupByPage).toMatchObject({
      'grpc-workbench': 'protocols',
      'http-workbench': 'protocols',
      'event-streams': 'protocols',
      'websocket-vs-sse': 'protocols',
      'curl-import': 'protocols',
      'openapi-import': 'protocols',
      security: 'protocols',
      'network-diagnostics': 'diagnostics',
      'dns-lookup': 'diagnostics',
      'http3-check': 'diagnostics',
      'network-workbench': 'network',
      'route-evidence': 'network',
      'pcap-reader': 'network',
      'network-snapshots': 'network',
      'this-pc': 'network',
      extensions: 'publish',
      'cloudflare-tunnels': 'publish',
      'share-local-service': 'publish',
      downloader: 'files',
      'aria2-downloads': 'files',
      'file-checksums': 'files',
      settings: 'preferences',
    });
    expect(registry.groups.map((group) => group.id)).not.toContain('system');
  });

  it('documents the managed library and the original integration levels', () => {
    const page = registry.pages.find((candidate) => candidate.id === 'extensions');
    expect(page?.status?.label).toBe(`Stable · v${product.latestRelease.version}`);
    expect(page?.status?.detail).toContain('six native workbenches');
    const guide = parseHtml('docs/extensions/index.html');
    const text = guide.body.textContent?.replace(/\s+/g, ' ') ?? '';
    const catalog = JSON.parse(
      readRepositoryFile('web/src/console/extension-manifest.json')
    ) as Array<{ name: string; capability: string }>;
    expect(catalog).toHaveLength(23);
    expect(text).toContain('pp extensions list');
    expect(text).toContain('40 entries');
    expect(catalog.filter((entry) => entry.capability === 'native-workbench')).toHaveLength(6);
    for (const entry of catalog) {
      expect(text).toContain(entry.name);
    }
    for (const status of ['Detected', 'Included', 'Not found', 'Unavailable']) {
      expect(text).toContain(status);
    }
    expect(text).toContain('machine running ProtoPeek');
    expect(text).toContain('Detected does not mean ready');
    expect(text).toContain('Detection does not start a process');
    expect(text).toContain('does not require Wireshark, dumpcap or Npcap');
    for (const level of [
      'Native workbench',
      'Command guide',
      'MCP setup',
      'Endpoint guide',
      'External link',
    ])
      expect(text).toContain(level);
    const standalone = JSON.parse(readRepositoryFile('web/src/console/community-catalog.json')) as {
      name: string;
    }[];
    const managedCount = `${standalone.length + 6} managed companions`;
    expect(page?.status?.detail).toContain(managedCount);
    expect(text).toContain(managedCount);
    for (const entry of standalone) expect(text).toContain(entry.name);
    expect(text).toContain('one local inventory request');
    expect(text).toContain(
      'does not open the media queue, poll, fetch packages or load every guide'
    );
    expect(text).toContain('pp extensions run kubectl version --client');
    expect(text).toContain('Confirm remove');
    expect(text).toContain('Pins and manual setup-platform choices');
    expect(text).toContain('only catalog and platform IDs in this browser');
    expect(text).toContain('Check this host');
    expect(text).toContain('Never publish the Caddy admin port');
    expect(text).toContain('Windows x64 can install a verified companion');
    expect(text).toContain('Safe resume requires a strong ETag');
    expect(text).toContain('Native-client/account acceptance remains separate');
    expect(text).toContain(
      'Standard v0.13.0 builds include aria2 on Windows x64 and Linux x64, arm64 and x86'
    );
    expect(text).toContain('Headscale administration and integrated sign-in/elevation');
    expect(text).not.toContain(
      'NetBird, Tailscale Serve/Funnel, integrated sign-in and automatic tool installation remain outside'
    );
    for (const href of [
      'https://tailscale.com/download',
      'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/',
      'https://www.wireshark.org/download.html',
      'https://npcap.com/#download',
      'https://nmap.org/download.html',
      'https://aria2.github.io/',
    ]) {
      expect(guide.querySelector(`a[href="${href}"]`)).not.toBeNull();
    }
    for (const route of ['/tunnels', '/network/tailnet', '/network/nmap']) {
      expect(text).toContain(route);
    }
  });

  it('places Event streams between gRPC and Capnp with its real finite-session contract', () => {
    const protocols = registry.pages.filter((page) => page.group === 'protocols');
    expect(protocols.slice(0, 6).map((page) => page.id)).toEqual([
      'http-workbench',
      'grpc-workbench',
      'event-streams',
      'capnp-workbench',
      'desktop',
      'security',
    ]);
    const event = parseHtml('docs/event-streams/index.html');
    const text = event.body.textContent?.replace(/\s+/g, ' ') ?? '';
    expect(text).toContain('500 received messages or 2 MiB');
    expect(text).toContain('64 KiB per-message limit');
    expect(text).toContain('latest 200 timeline rows');
    expect(text).toContain('does not reconnect automatically');
    expect(text).toContain('browser observation times');
    const related = event.querySelector('nav[aria-label="Related ProtoPeek guides"]');
    expect(
      Array.from(related?.querySelectorAll('a') ?? []).map((link) => link.getAttribute('href'))
    ).toEqual(['/grpc-workbench/', '/capnp-workbench/']);
    expect(
      parseHtml('docs/grpc-workbench/index.html').querySelector(
        'nav[aria-label="Related ProtoPeek guides"] a[href="/event-streams/"]'
      )
    ).not.toBeNull();
    expect(
      parseHtml('docs/capnp-workbench/index.html').querySelector(
        'nav[aria-label="Related ProtoPeek guides"] a[href="/event-streams/"]'
      )
    ).not.toBeNull();
  });

  it('documents core packet files, optional capture and full-range TCP batches as distinct evidence', () => {
    const network = parseHtml('docs/network-workbench/index.html');
    const text = network.body.textContent?.replace(/\s+/g, ' ') ?? '';
    for (const id of [
      'choose-the-evidence-you-need',
      'current-source-host-port-scanner',
      'current-source-packet-inspection',
      'explicit-capture-through-installed-dumpcap',
      'installed-nmap-in-current-source',
    ])
      expect(network.getElementById(id)).not.toBeNull();
    for (const link of network.querySelectorAll('.pp-doc-prose table a[href^="#"]')) {
      expect(network.getElementById(link.getAttribute('href')?.slice(1) ?? '')).not.toBeNull();
    }
    const trace = network.getElementById('follow-one-destination');
    expect(trace?.textContent).toBe('Follow one destination');
    expect(
      trace?.contains(network.getElementById('follow-one-destination-in-current-source'))
    ).toBe(true);
    for (const boundary of [
      'Core PCAP/PCAPNG/.cap reader',
      'no Wireshark install or contact with captured endpoints',
      'not a claim of equivalent dissector coverage',
      'sequentially in 256-port batches',
      'at most 32 concurrent connections',
      '30-second deadline per batch',
      'no 30-second whole-run cutoff',
      'Larger results remain in this tab only',
      'These typed handoffs preserve their source',
      'encrypted traffic stays encrypted',
    ])
      expect(text).toContain(boundary);
    expect(text).not.toContain('Each run allows 1024 unique ports');
    const diagnostics = parseHtml('docs/network-diagnostics/index.html');
    expect(diagnostics.querySelectorAll('.pp-doc-prose table tbody tr')).toHaveLength(13);
    expect(diagnostics.body.textContent).toContain(
      'not arbitrary application requests or packet decryption'
    );
    const nmap = parseHtml('docs/route-and-nmap-evidence/index.html');
    expect(nmap.getElementById('optional-installed-nmap')).not.toBeNull();
    expect(nmap.body.textContent).toContain(
      'separate XML importer never executes an external tool'
    );
  });

  it('keeps wrapped Cloudflare guide bullets inside their list items', () => {
    const guide = parseHtml('docs/cloudflare-tunnels/index.html');
    const listItems = Array.from(guide.querySelectorAll('.pp-doc-prose li')).map((item) =>
      item.textContent?.replace(/\s+/g, ' ').trim()
    );

    expect(listItems).toContain(
      'which YAML candidate is selected as authoritative, why it won, and whether it is readable and valid, while keeping competing candidates visible;'
    );
    expect(listItems).toContain(
      'the current user’s .cloudflared/config.yml and .cloudflared/config.yaml on every supported platform;'
    );
  });

  it('derives fragment-free sitemap and llms discovery files from the same registry', () => {
    const publicSitemap = readRepositoryFile('web/site/public/sitemap.xml');
    const deployedSitemap = readRepositoryFile('docs/sitemap.xml');
    const publicLlms = readRepositoryFile('web/site/public/llms.txt');
    const deployedLlms = readRepositoryFile('docs/llms.txt');

    expect(deployedSitemap).toBe(publicSitemap);
    expect(deployedLlms).toBe(publicLlms);
    expect(publicSitemap).not.toContain('#');
    expect(publicSitemap).toContain(`<lastmod>${registry.lastModified}</lastmod>`);

    for (const page of registry.pages.filter((candidate) => candidate.sitemap)) {
      expect(publicSitemap).toContain(
        `<loc>https://protopeek.shreyam1008.com.np${page.path}</loc>`
      );
    }
    for (const page of generatedPages.filter((candidate) => candidate.group)) {
      expect(publicLlms).toContain(
        `${page.title}: https://protopeek.shreyam1008.com.np${page.path}`
      );
    }
  });
});
