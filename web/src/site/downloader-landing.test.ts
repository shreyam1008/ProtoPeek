import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import product from '../../../product.json';

function readRepositoryFile(path: string) {
  return readFileSync(`${process.cwd()}/${path}`, 'utf8');
}

function parseHtml(path: string) {
  return new DOMParser().parseFromString(readRepositoryFile(path), 'text/html');
}

function pageText(document: Document) {
  return (document.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}

describe('Downloader public landing page', () => {
  it('ships a direct crawlable document with unique discovery metadata', () => {
    const downloader = parseHtml('docs/downloader/index.html');
    const homepage = parseHtml('docs/index.html');

    expect(downloader.title).toBe('ProtoPeek Downloader | Save Files, Images, Video and Audio');
    expect(downloader.title).not.toBe(homepage.title);
    expect(downloader.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://protopeek.shreyam1008.com.np/downloader/'
    );
    expect(downloader.querySelector('meta[name="description"]')?.getAttribute('content')).toBe(
      'Paste a link to download a file, choose media from a page or capture links from Chrome or Edge. Track progress and verify SHA-256 in one local queue.'
    );
    expect(downloader.querySelector('meta[name="description"]')?.getAttribute('content')).not.toBe(
      homepage.querySelector('meta[name="description"]')?.getAttribute('content')
    );
    expect(downloader.querySelector('meta[name="robots"]')?.getAttribute('content')).toMatch(
      /^index,follow,/
    );
    const fragmentLinks = Array.from(
      downloader.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')
    );
    expect(fragmentLinks.map((link) => link.getAttribute('href'))).toEqual(['#main-content']);
    expect(downloader.querySelector('#main-content')).not.toBeNull();
  });

  it('contains one parseable JSON-LD block with the stable product boundary', () => {
    const downloader = parseHtml('docs/downloader/index.html');
    const structuredDataBlocks = Array.from(
      downloader.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]')
    );

    expect(structuredDataBlocks).toHaveLength(1);
    const structuredData = JSON.parse(structuredDataBlocks[0]?.textContent ?? '') as {
      '@context': string;
      '@type': string;
      name: string;
      url: string;
      softwareVersion: string;
      softwareRequirements: string;
      screenshot: string[];
      additionalProperty: Array<{ name: string; value: string }>;
    };
    expect(structuredData).toEqual(
      expect.objectContaining({
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'ProtoPeek Downloader',
        url: 'https://protopeek.shreyam1008.com.np/downloader/',
        softwareVersion: product.latestRelease.version,
      })
    );
    expect(structuredData.softwareRequirements).toMatch(
      /Windows x64 and Linux x64, arm64 and x86 builds include aria2/
    );
    expect(structuredData.screenshot).toEqual([
      'https://protopeek.shreyam1008.com.np/assets/protopeek-v0.10.0-downloads-20261215.webp',
      'https://protopeek.shreyam1008.com.np/assets/protopeek-v0.10.0-downloads-mobile-20261215.webp',
    ]);
    expect(structuredData.additionalProperty).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: 'Release status',
          value: `Stable ProtoPeek v${product.latestRelease.version}`,
        }),
        expect.objectContaining({
          name: 'Package-manager status',
          value: expect.stringMatching(/Homebrew and Scoop/i),
        }),
      ])
    );
  });

  it('uses the manifest-backed real captures and publishes exact product truth', () => {
    const downloader = parseHtml('docs/downloader/index.html');
    const renderedText = pageText(downloader);
    const screenshots = Array.from(downloader.querySelectorAll<HTMLImageElement>('main img'));
    const screenshotManifest = JSON.parse(readRepositoryFile('guides/screenshots.json')) as {
      screenshots: Array<{ file: string; releaseStatus?: string }>;
    };
    const releaseScreenshotFiles = screenshotManifest.screenshots
      .filter(
        (entry) =>
          entry.releaseStatus === `published-v${product.latestRelease.version}` &&
          entry.file.includes('-downloads-')
      )
      .map((entry) => entry.file.replace('../web/site/public', ''));

    expect(screenshots.map((image) => image.getAttribute('src'))).toEqual(releaseScreenshotFiles);
    expect(renderedText).toContain(`Stable ProtoPeek v${product.latestRelease.version}`);
    expect(renderedText).toMatch(/Homebrew and Scoop/i);
    expect(renderedText).toContain('Built-in HTTP(S) or aria2');
    expect(renderedText).toContain('Pasting stays local');
    expect(
      downloader.querySelector('a[href="/media-downloads/#capture-from-a-tab"]')
    ).not.toBeNull();
    expect(downloader.querySelector(`main a[href="${product.latestRelease.url}"]`)).not.toBeNull();
    expect(renderedText).toMatch(/up to 32 independent jobs/i);
    expect(renderedText).toMatch(/pause or resume one job or the whole queue/i);
    expect(renderedText).toMatch(/bounded headers, and User-Agent/i);
    expect(renderedText).toContain('pp download -inspect "$PAGE"');
    expect(renderedText).toContain('pp download -as images -start 1 -end 3 "$PAGE"');
    expect(renderedText).toContain('download_add');
    expect(downloader.querySelector('a[href="/man/pp.1"]')).not.toBeNull();
    expect(downloader.querySelector('a[href="/man/protopeek.1"]')).not.toBeNull();
    expect(downloader.querySelector('a[href$="/blob/master/README.md"]')).not.toBeNull();
    expect(renderedText).toMatch(/GoBarryGo migration stays reversible/i);
    expect(renderedText).toMatch(/explicit bridge for GoBarryGo's one known local profile/i);
    expect(renderedText).toMatch(/keeps GoBarryGo files unchanged, and pauses imported jobs/i);
    expect(renderedText).toMatch(/public redirect and package retirement are not complete/i);
  });

  it('is discoverable from the public homepage, sitemap, and llms metadata', () => {
    const homepage = parseHtml('docs/index.html');
    const docsHub = parseHtml('docs/docs/index.html');
    const sitemap = readRepositoryFile('docs/sitemap.xml');
    const llms = readRepositoryFile('docs/llms.txt');

    expect(homepage.querySelectorAll('a[href="/downloader/"]').length).toBeGreaterThan(0);
    expect(docsHub.querySelector('a[href="/downloader/"]')).not.toBeNull();
    expect(sitemap).toContain('<loc>https://protopeek.shreyam1008.com.np/downloader/</loc>');
    expect(llms).toContain(
      'Downloader product page: https://protopeek.shreyam1008.com.np/downloader/'
    );
  });
});
