import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

import { registerWebMCP } from './webmcp';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

function readRepositoryBytes(path: string) {
  return readFileSync(resolve(repositoryRoot, path));
}

function readRepositoryFile(path: string) {
  return readRepositoryBytes(path).toString('utf8').replaceAll('\r\n', '\n');
}

const product = JSON.parse(readRepositoryFile('product.json')) as {
  latestRelease: { version: string; status: string; url: string };
  releaseCandidate?: { version: string; status: string };
  distributions: Array<{
    channel: string;
    status: string;
    url: string;
    version?: string;
    verifiedAt?: string;
  }>;
};
const stableVersion = product.latestRelease.version;
const packagedVersion = product.releaseCandidate?.version ?? stableVersion;

describe('release metadata', () => {
  it('aligns public discovery resource versions without inventing a hosted service', () => {
    const status = JSON.parse(readRepositoryFile('web/site/public/.well-known/status.json'));
    const card = JSON.parse(readRepositoryFile('web/site/public/.well-known/mcp/server-card.json'));
    const openapi = JSON.parse(readRepositoryFile('web/site/public/openapi.json'));
    expect(status.version).toBe(stableVersion);
    expect(status.scope).toContain('run locally');
    expect(card.serverInfo.version).toBe(stableVersion);
    expect(card.transports).toEqual([]);
    expect(card.capabilities.tools).toEqual([]);
    expect(card.capabilities.localOnly).toBe(true);
    expect(openapi.info.version).toBe(stableVersion);
    expect(openapi.openapi).toBe('3.1.0');
  });

  it('registers browser agent tools with their API receiver and published release data', async () => {
    type Context = NonNullable<Document['modelContext']>;
    const registerTool = vi.fn<NonNullable<Context['registerTool']>>();
    const modern: Context = {
      registerTool(tool) {
        expect(this).toBe(modern);
        return registerTool(tool);
      },
    };
    const legacy = { provideContext: vi.fn() };
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    Object.defineProperty(document, 'modelContext', { value: modern, configurable: true });
    Object.defineProperty(navigator, 'modelContext', { value: legacy, configurable: true });
    try {
      await registerWebMCP();
      expect(legacy.provideContext).not.toHaveBeenCalled();
      expect(registerTool).toHaveBeenCalledTimes(3);
      const [releaseTool, resourceTool, searchTool] = registerTool.mock.calls.map(([tool]) => tool);
      expect(releaseTool.name).toBe('get_protopeek_release');
      expect(releaseTool.execute()).toEqual({
        version: stableVersion,
        url: product.latestRelease.url,
      });
      expect(resourceTool.name).toBe('open_protopeek_resource');
      const markdown = new URL('/markdown/docs.md', window.location.origin).href;
      expect(resourceTool.execute({ resource: 'markdownGuides' })).toEqual({ url: markdown });
      expect(open).toHaveBeenCalledWith(markdown, '_blank', 'noopener,noreferrer');
      expect(searchTool.name).toBe('search_protopeek_guides');
      expect(searchTool.execute({ query: 42 })).toEqual({ guides: [] });
      expect(open).toHaveBeenCalledTimes(1);

      Reflect.deleteProperty(document, 'modelContext');
      await registerWebMCP();
      expect(legacy.provideContext).toHaveBeenCalledWith({
        tools: [
          expect.objectContaining({ name: releaseTool.name }),
          expect.objectContaining({ name: resourceTool.name }),
          expect.objectContaining({ name: searchTool.name }),
        ],
      });
    } finally {
      Reflect.deleteProperty(document, 'modelContext');
      Reflect.deleteProperty(navigator, 'modelContext');
      open.mockRestore();
    }
  });

  it('keeps the stable release and independently promoted package versions explicit', () => {
    const packageVersions = Object.fromEntries(
      product.distributions.map((channel) => [channel.channel, channel.version])
    );

    expect(product.latestRelease).toEqual({
      version: stableVersion,
      status: 'published',
      url: `https://github.com/shreyam1008/ProtoPeek/releases/tag/v${stableVersion}`,
    });
    expect(stableVersion).toMatch(/^\d+\.\d+\.\d+$/);
    expect(packageVersions['GitHub Releases']).toBe(stableVersion);
    for (const name of ['Homebrew Tap', 'Scoop Bucket']) {
      const channel = product.distributions.find((item) => item.channel === name);
      expect(channel?.status).toBe('live');
      expect(channel?.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(channel?.verifiedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(channel?.url).toMatch(/^https:\/\/github.com\/shreyam1008\//);
    }
    if (product.releaseCandidate) {
      expect(product.releaseCandidate.status).toBe('prepared');
      expect(product.releaseCandidate.version).toMatch(/^\d+\.\d+\.\d+$/);
      expect(product.releaseCandidate.version).not.toBe(stableVersion);
    }
    const readme = readRepositoryFile('README.md');
    expect(readme).toContain(`v${packagedVersion}`);
    if (packagedVersion !== stableVersion) {
      expect(readme).not.toContain(`Latest stable: v${stableVersion}`);
    }
    const stable = readRepositoryFile('.goreleaser.yml');
    expect(stable).toContain('use_existing_draft: true');
    expect(stable).toContain('replace_existing_artifacts: true');
    const checksumSection = stable.split('\nchecksum:\n')[1]?.split('\nsboms:')[0];
    for (const file of [
      './install.sh',
      './install.ps1',
      './.local/aria2-1.37.0-companion-sources.tar.gz',
    ]) {
      expect(checksumSection).toContain(`glob: ${file}`);
    }
    for (const recipe of [stable, readRepositoryFile('.goreleaser.edge.yml')]) {
      expect(recipe).not.toContain('protopeek_lite');
      expect(recipe).not.toContain('win-64bit-build1.zip');
    }
  });

  it('publishes preview builds manually and keeps stable promotion explicit', () => {
    const nightly = readRepositoryFile('.github/workflows/release-nightly.yml');
    const edge = readRepositoryFile('.github/workflows/release-edge.yml');
    const preview = readRepositoryFile('.github/workflows/release-preview.yml');
    const stable = readRepositoryFile('.github/workflows/release.yml');
    const packaging = readRepositoryFile('.goreleaser.edge.yml');
    for (const [workflow, channel] of [
      [nightly, 'nightly'],
      [edge, 'edge'],
    ]) {
      expect(workflow).toContain('  workflow_dispatch:');
      expect(workflow).not.toContain('  push:');
      expect(workflow).toContain('uses: ./.github/workflows/release-preview.yml');
      expect(workflow).toContain(`channel: ${channel}`);
    }
    expect(preview).toContain('  workflow_call:');
    expect(preview).not.toContain('  push:');
    expect(preview).toContain('refs/heads/main|refs/heads/master');
    expect(preview).toContain('scripts/require-green-ci.sh "$GITHUB_REF_NAME" "$GITHUB_SHA"');
    expect(preview).toContain('git ls-remote --exit-code origin "$GITHUB_REF"');
    expect(preview).toContain('"$branch_head" != "$GITHUB_SHA"');
    expect(preview).toContain('GORELEASER_CURRENT_TAG="$TAG"');
    expect(preview.match(/goreleaser release /g)).toHaveLength(1);
    expect(preview).toContain('--skip=publish --clean --config .goreleaser.edge.yml');
    expect(preview).toContain('--verify-tag --prerelease --latest=false');
    expect(preview).toContain('subject-checksums: ./dist/checksums.txt');
    expect(stable).toContain("      - '!v*-*'");
    expect(stable).toContain('scripts/require-green-ci.sh master "$source_sha"');
    expect(stable).toContain('needs: [release, snap]');
    expect(packaging).toContain('prerelease: true');
    expect(packaging).toContain('make_latest: false');
    expect(packaging).not.toMatch(/^(brews|scoops|dockers):/m);
    const manualSnap = readRepositoryFile('.github/workflows/snap.yml');
    expect(manualSnap).not.toContain('  push:');
    for (const workflow of [stable, manualSnap]) {
      expect(workflow).toContain('bash scripts/verify-snap.sh');
      expect(workflow).toContain('bash scripts/prepare-snap-version.sh');
      expect(workflow).toContain('snapcore/action-build@3bdaa03e1ba6bf59a65f84a751d943d549a54e79');
      expect(workflow).toContain('subject-path: ./dist/*.snap');
    }
    expect(manualSnap).not.toContain('--clobber');
    const snapVerification = readRepositoryFile('scripts/verify-snap.sh');
    expect(snapVerification).toContain('unsquashfs -d "$snap_root/root"');
    const snap = readRepositoryFile('snap/snapcraft.yaml');
    expect(snap).toContain('cat .protopeek-release-version');
    expect(snap).not.toContain('product.json');
    for (const license of [
      'go-capnp-MIT.txt',
      'zeropool-APACHE-2.0.txt',
      'quic-go-MIT.txt',
      'qpack-MIT.txt',
    ]) {
      expect(snap).toContain(license);
      expect(snapVerification).toContain(license);
    }
  });

  it('aligns public discovery metadata and packaged manual headers', () => {
    const siteIndex = readRepositoryFile('web/site/index.html');
    const llms = readRepositoryFile('web/site/public/llms.txt');
    const sitemap = readRepositoryFile('web/site/public/sitemap.xml');
    const manifest = JSON.parse(readRepositoryFile('web/site/public/site.webmanifest')) as {
      name: string;
      description: string;
      theme_color: string;
    };

    const registry = JSON.parse(readRepositoryFile('web/src/site/public-pages.json')) as {
      pages: Array<{ id: string; documentTitle: string; status?: { tone: string; label: string } }>;
    };
    const document = new DOMParser().parseFromString(siteIndex, 'text/html');
    expect(document.title).toBe(registry.pages.find((page) => page.id === 'home')?.documentTitle);
    expect(document.title).toContain('gRPC, HTTP');
    expect(siteIndex).toContain(`"softwareVersion": "${stableVersion}"`);
    expect(siteIndex).toContain(`/releases/tag/v${stableVersion}`);
    for (const page of registry.pages.filter((entry) => entry.status?.tone === 'stable')) {
      expect(page.status?.label).toBe(`Stable · v${stableVersion}`);
    }
    expect(siteIndex).toContain(
      'six areas: Home, Inspect, Network, Extensions, Files, and Settings'
    );
    expect(siteIndex).toContain(
      '<meta property="og:image" content="https://protopeek.shreyam1008.com.np/protopeek-social-v3.png" />'
    );
    expect(siteIndex).toContain('<meta property="og:image:width" content="1200" />');
    expect(siteIndex).toContain('<meta property="og:image:height" content="630" />');
    expect(manifest.theme_color).toBe('#0b5cff');
    expect(llms).toContain(`v${stableVersion} is the current stable release`);
    expect(llms).toContain('Homebrew and Scoop manifests identify their package versions');
    expect(llms).toContain('Pasting alone makes no request');
    expect(llms).toContain(
      'Standard builds include aria2 1.37.0 on Windows x64 and Linux x64, arm64 and x86'
    );
    expect(llms).toContain('/media-downloads/#capture-from-a-tab');
    expect(llms).toContain(
      'The 32 paired CLI/MCP tools include download_inspect, download_engine and local_transfer_cancel'
    );
    expect(llms).toContain('Headscale HTTPS login-server flow and native NetBird');
    expect(llms).toContain(
      'Native macOS socket/process ownership and foreground publishing remain unavailable'
    );
    expect(llms).toContain(
      'Downloader product page: https://protopeek.shreyam1008.com.np/downloader/'
    );
    expect(llms).toContain('explicit website/TLS/header/path evidence');
    expect(sitemap).toContain('<lastmod>2026-09-07</lastmod>');
    expect(sitemap).toContain('<loc>https://protopeek.shreyam1008.com.np/downloader/</loc>');
    for (const path of [
      '/install/',
      '/grpc-workbench/',
      '/http-workbench/',
      '/security/',
      '/settings/',
    ]) {
      expect(sitemap).toContain(`<loc>https://protopeek.shreyam1008.com.np${path}</loc>`);
    }
    expect(manifest).toEqual(
      expect.objectContaining({
        name: 'ProtoPeek — Local Systems Workbench',
        description: expect.stringContaining('bounded network and security evidence'),
      })
    );
    expect(manifest.description).not.toContain('Six-area');

    const protopeekMan = readRepositoryFile('web/site/public/man/protopeek.1');
    const ppMan = readRepositoryFile('web/site/public/man/pp.1');
    for (const man of [protopeekMan, ppMan]) {
      expect(man).toContain(
        'Standard source builds include aria2 1.37.0 on Windows x64 and Linux x64, arm64 and x86'
      );
    }
    // Match the stable-tag guard's exact fourth quoted field, including patch version.
    expect(protopeekMan.split('\n')[0]?.split('"')[3]).toBe(`ProtoPeek ${packagedVersion}`);
    expect(ppMan.split('\n')[0]?.split('"')[3]).toBe(`ProtoPeek ${packagedVersion}`);
    expect(protopeekMan).toContain('.B protopeek download');
    expect(protopeekMan).toContain('subcommand ships in ProtoPeek v0.5.0');
    expect(protopeekMan).toContain('Windows x64 offers pinned aria2 1.37.0');
    expect(protopeekMan).toContain('built-in HTTP(S) engine');
    expect(protopeekMan).toContain('does not attach to an\nalready-running ProtoPeek process');
    expect(protopeekMan).toContain('.B protopeek migrate-gobarry');
    expect(protopeekMan).toContain('observational preview');
    expect(ppMan).toContain('.B pp download');
    expect(ppMan).toContain('.B pp migrate-gobarry');
    expect(ppMan).toContain('aria2 1.37.0 as a separate companion');
  });

  it('keeps implemented source capabilities out of stale planned claims and labels legacy Edge', () => {
    const registry = JSON.parse(readRepositoryFile('web/src/site/public-pages.json')) as {
      currentCapabilities: Array<{ id: string; label: string; summary: string; guide: string }>;
      pages: Array<{ id: string; path: string; sourcePath?: string; lastModified?: string }>;
    };
    const llms = readRepositoryFile('web/site/public/llms.txt');
    const readme = readRepositoryFile('README.md');
    for (const capability of registry.currentCapabilities) {
      const guide = registry.pages.find((page) => page.id === capability.guide);
      expect(guide?.sourcePath).toBeTruthy();
      expect(llms).toContain(`${capability.label}: ${capability.summary}`);
      expect(llms).toContain(`Guide: https://protopeek.shreyam1008.com.np${guide?.path}`);
      expect(readme).toContain(guide?.sourcePath);
    }
    expect(llms).not.toContain('Config writes and account mutation remain unavailable');
    expect(llms).not.toContain('returned-capability RPC workflows remain planned');
    expect(readme).toContain(
      'configured/system `aria2c` in v0.5.0; Windows x64 fallback in v0.6.1'
    );
    expect(readme).toContain('<a id="install"></a>');
    expect(readme).toContain('<a id="usage"></a>');
    expect(readme).toContain('clearly labelled integration levels');
    expect(readme).not.toMatch(/\b\d+ UI tests\b/);
    expect(readme).not.toMatch(/nightly[^\n]{0,80}\b[0-9a-f]{7,40}\b/i);
    const source = new DOMParser().parseFromString(
      readRepositoryFile('web/site/index.html'),
      'text/html'
    );
    for (const selector of [
      'meta[name="description"]',
      'meta[property="og:description"]',
      'meta[name="twitter:description"]',
    ]) {
      const description = source.querySelector(selector)?.getAttribute('content') ?? '';
      if (/\bedge\b/i.test(description)) expect(description).toMatch(/\blegacy\b/i);
    }
    const graph = JSON.parse(
      source.querySelector('script[type="application/ld+json"]')?.textContent ?? '{}'
    ) as { '@graph': Array<Record<string, unknown>> };
    expect(graph['@graph'].find((item) => item['@type'] === 'WebSite')?.dateModified).toBe(
      registry.pages.find((page) => page.id === 'home')?.lastModified
    );
    expect(graph['@graph'].some((item) => 'review' in item || 'aggregateRating' in item)).toBe(
      false
    );
  });

  it('keeps consolidation and website-analysis guides split into current and planned work', () => {
    const consolidation = readRepositoryFile('guides/gobarrygo-consolidation.md');
    const security = readRepositoryFile('guides/website-analysis-security.md');

    expect(consolidation).toContain('No public redirect or repository\narchive has happened');
    expect(consolidation).toContain(
      'Homebrew and Scoop manifests identify their independently verified package versions'
    );
    expect(consolidation).toContain('GoBarryGo PR `#3` merged as `144c725c`');
    expect(consolidation).toContain('The permanent redirect remains disabled');
    expect(consolidation).toContain('pp download [--output NAME] [--sha256 64_HEX] URL');
    expect(consolidation).toContain('v0.10.0 adds [inspection, batches and media](downloader.md)');
    expect(consolidation).toContain('actions via [paired CLI and MCP](ai-agents.md)');
    expect(consolidation).toContain('canonical browser route is `/downloader`');
    expect(consolidation).toContain('## Implemented GoBarryGo state bridge');
    expect(consolidation).toContain(
      'pp migrate-gobarry                              # observational preview'
    );
    expect(consolidation).toContain('private mode-0600 state');
    expect(consolidation).toContain(
      'Rollback\nis allowed only while current ProtoPeek transfer state still matches'
    );

    expect(security).toContain('at most two concurrent client requests');
    expect(security).toContain('does not return per-candidate observation dates');
    expect(security).toContain('exactly one credential-free `HEAD` request');
    expect(security).toContain('redirects are returned as bounded evidence but never followed');
    expect(security).toContain('## Planned, not shipped');
    expect(security).toContain('multi-request website plans');
    expect(security).toMatch(/does\s+not emit a security score/);
  });

  it('keeps historical, source-preview and actual package captures independently identified', () => {
    const manifest = JSON.parse(readRepositoryFile('guides/screenshots.json')) as {
      screenshots: Array<{
        file: string;
        alt: string;
        capturedVersion: string;
        releaseStatus?: string;
        captureStage?: string;
        sourceCommit?: string;
        artifactSha256?: string;
        publicArtifactVerifiedAt?: string;
        width?: number;
        height?: number;
        sha256?: string;
        workflow: string;
      }>;
    };

    const previous = manifest.screenshots.filter(
      (item) => item.releaseStatus === 'published-v0.8.0'
    );
    expect(previous.map(({ file }) => file)).toEqual(
      ['http', 'home', 'extensions'].map(
        (name) => `../web/site/public/assets/protopeek-v0.8.0-${name}-20261212.webp`
      )
    );
    for (const item of previous) {
      expect(item.sourceCommit).toBe('471e5bb5a2f84ef28769c9bd68f341f8e295c4be');
      expect(item.artifactSha256).toBe(
        '8713d67c7ae8bf24f3ce1e4b6b6ea2e1d577f0763c384f070ed6b001d355ca11'
      );
    }
    const published = manifest.screenshots.filter(
      (item) => item.releaseStatus === 'published-v0.9.0'
    );
    expect(published.map(({ file }) => file)).toEqual(
      ['http', 'home', 'extensions', 'activity'].map(
        (name) => `../web/site/public/assets/protopeek-v0.9.0-${name}-20261213.webp`
      )
    );
    for (const item of published) {
      expect(item.sourceCommit).toBe('e46798a6936f9d3db2c71ec0b45a7749473b8f53');
      expect(item.artifactSha256).toBe(
        'd041a1e5c8ee32ba8c4d34a096d43e85f87b53cfba27e25415859dac313da2a4'
      );
    }
    const downloadsRelease = manifest.screenshots.filter(
      (item) => item.releaseStatus === 'published-v0.10.0'
    );
    expect(downloadsRelease.map(({ file }) => file)).toEqual(
      ['http', 'home', 'extensions', 'activity', 'downloads', 'downloads-mobile'].map(
        (name) => `../web/site/public/assets/protopeek-v0.10.0-${name}-20261215.webp`
      )
    );
    for (const item of downloadsRelease) {
      expect(item.sourceCommit).toBe('5520cec941e00399fb1909a25f8ff09ef7053b5b');
      expect(item.artifactSha256).toBe(
        '69421679a00afdd3e25562d1342e8d093d1928d32e315d1c0f503a43c3ceb1a9'
      );
    }
    const desktopRelease = manifest.screenshots.filter(
      (item) => item.releaseStatus === 'published-v0.11.0'
    );
    expect(desktopRelease.map(({ file }) => file)).toEqual(
      ['http', 'home', 'extensions', 'activity', 'downloads', 'downloads-mobile', 'desktop'].map(
        (name) => `../web/site/public/assets/protopeek-v0.11.0-${name}-20261218.webp`
      )
    );
    for (const item of desktopRelease) {
      expect(item.sourceCommit).toBe('2bf5ed25d751b11d255e172d06485e20b702da6d');
      expect(item.artifactSha256).toBe(
        '7dcca543b88479b51e283a187cb5151a52f4558b793338610d0e981a0cd66a3b'
      );
    }
    const graphRelease = manifest.screenshots.filter(
      (item) => item.releaseStatus === 'published-v0.12.1'
    );
    expect(graphRelease).toHaveLength(9);
    for (const item of graphRelease) {
      expect(item.sourceCommit).toBe('90d86245f61210e4a47390f999332cb67328cc6c');
      expect(item.artifactSha256).toBe(
        'a2a0ad730e6f26f79aafec51cc88f7ed0fa4307fccdf7c2254fff6864441508d'
      );
    }
    const current = manifest.screenshots.filter(
      (item) => item.releaseStatus === `published-v${stableVersion}`
    );
    expect(current.map(({ file }) => file)).toEqual(
      [
        'http',
        'home',
        'extensions',
        'activity',
        'downloads',
        'downloads-mobile',
        'desktop',
        'graph',
        'path',
      ].map((name) => `../web/site/public/assets/protopeek-v${stableVersion}-${name}-20270101.webp`)
    );
    const siteIndex = readRepositoryFile('web/site/index.html');
    for (const item of current) {
      expect(item.sourceCommit).toBe('c0ba9a5bc18bc14eecbf913de953afe5ecc5c681');
      expect(item.artifactSha256).toBe(
        '2b25da7700e87f358ecd2ea9c89fb9267c0e415e5398304ea586c3f301b0c438'
      );
      expect(siteIndex).toContain(item.file.replace('../web/site/public', ''));
    }
    for (const item of [
      ...previous,
      ...published,
      ...downloadsRelease,
      ...desktopRelease,
      ...graphRelease,
      ...current,
    ]) {
      expect(item.captureStage).toBe('post-publication');
      const image = readRepositoryBytes(`guides/${item.file}`);
      expect(image.subarray(8, 16).toString()).toBe('WEBPVP8L');
      const dimensions = image.readUInt32LE(21);
      expect((dimensions & 0x3fff) + 1).toBe(item.width);
      expect(((dimensions >> 14) & 0x3fff) + 1).toBe(item.height);
      expect(createHash('sha256').update(image).digest('hex')).toBe(item.sha256);
    }
    const releaseCaptures = manifest.screenshots.filter(
      (screenshot) => screenshot.releaseStatus === 'released-v0.5.0'
    );
    expect(releaseCaptures.map((screenshot) => screenshot.file)).toEqual([
      '../web/site/public/assets/protopeek-downloader-development.jpg',
      '../web/site/public/assets/protopeek-downloader-development-mobile.jpg',
    ]);
    expect(
      releaseCaptures.every(
        (screenshot) =>
          screenshot.capturedVersion === 'v0.5.0 release source' &&
          /Real Chrome capture/.test(screenshot.workflow) &&
          /promoted into v0\.5\.0/.test(screenshot.workflow)
      )
    ).toBe(true);

    const packageCaptures = manifest.screenshots.filter(
      (screenshot) => screenshot.releaseStatus === 'release-package-capture'
    );
    expect(packageCaptures.map((screenshot) => screenshot.file)).toEqual([
      '../web/site/public/assets/protopeek-v0.7.0-home-20261023.png',
      '../web/site/public/assets/protopeek-v0.7.0-extensions-20261023.png',
    ]);
    for (const capture of packageCaptures) {
      expect(capture.capturedVersion).toBe('v0.7.0 Windows x64 release-package draft');
      expect(capture.captureStage).toBe('pre-publication');
      expect(capture.publicArtifactVerifiedAt).toBe('2026-10-23');
      expect(capture.sourceCommit).toBe('16044643efb349f8586f4278a83988b35a0932d9');
      expect(capture.artifactSha256).toBe(
        '0ba38641b5e7d87ff714384a7ae845dd208100a3406f79ff027380966ea19b31'
      );
      expect(capture.workflow).toContain('Pixels are unchanged');
      expect(capture.alt).toMatch(/^ProtoPeek v0\.7\.0 (Home|Extensions)\b/);
      const png = readRepositoryBytes(`guides/${capture.file}`);
      expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(png.subarray(12, 16).toString()).toBe('IHDR');
      expect(png.readUInt32BE(16)).toBe(1366);
      expect(png.readUInt32BE(20)).toBe(900);
      expect(capture.width).toBe(1366);
      expect(capture.height).toBe(900);
      expect(createHash('sha256').update(png).digest('hex')).toBe(capture.sha256);
    }

    const sourceCaptures = manifest.screenshots.filter(
      (screenshot) => screenshot.releaseStatus === 'unreleased-source'
    );
    expect(sourceCaptures.map((screenshot) => screenshot.file)).toEqual([
      '../web/site/public/assets/protopeek-source-home-20261023.png',
      '../web/site/public/assets/protopeek-source-extensions-20261023.png',
      '../web/site/public/assets/protopeek-managed-tools-20261106.png',
    ]);
    for (const capture of sourceCaptures) {
      if (capture.captureStage === 'local-build') {
        expect(capture.capturedVersion).toBe('unreleased source preview, 6 November 2026');
        expect(capture.alt).toMatch(/^6 November ProtoPeek Extensions preview\b/);
        expect(capture.artifactSha256).toMatch(/^[a-f0-9]{64}$/);
        expect(capture.workflow).toContain('fresh profile and selected Managed');
      } else {
        expect(capture.capturedVersion).toBe('unreleased source preview, 23 October 2026');
        expect(capture.alt).toMatch(/^23 October ProtoPeek (Home|Extensions) preview\b/);
        expect(capture.workflow).toContain('This is UI evidence, not');
      }
      expect(capture.sha256).toMatch(/^[a-f0-9]{64}$/);
      const png = readRepositoryBytes(`guides/${capture.file}`);
      expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(png.subarray(12, 16).toString()).toBe('IHDR');
      expect(png.readUInt32BE(16)).toBe(capture.width);
      expect(png.readUInt32BE(20)).toBe(capture.height);
      expect(createHash('sha256').update(png).digest('hex')).toBe(capture.sha256);
    }
  });
});
