import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const { canonicalUrl, latestRelease } = JSON.parse(await read('../product.json'));
const { pages } = JSON.parse(await read('../web/src/site/public-pages.json'));
const sitemap = new JSDOM(await read('../docs/sitemap.xml'), { contentType: 'text/xml' });
assert.deepEqual(
  [...sitemap.window.document.querySelectorAll('loc')].map((item) => item.textContent),
  pages.filter((page) => page.sitemap).map((page) => new URL(page.path, canonicalUrl).href)
);
sitemap.window.close();

for (const page of pages) {
  const url = new URL(page.path, canonicalUrl).href;
  const html = await read(`../docs${page.path}index.html`);
  const { window } = new JSDOM(html, { url });
  const { document } = window;
  const main = document.querySelector(page.id === 'home' ? '#root main' : 'main');
  assert.ok(main, `${page.path} must render its main content without JavaScript.`);
  assert.equal(main.querySelectorAll('h1').length, 1, `${page.path} must have one main heading.`);
  assert.ok(main.querySelector('h1').textContent.trim(), `${page.path} heading must have text.`);
  assert.equal(document.title, page.documentTitle, `${page.path} title`);
  assert.equal(document.querySelector('link[rel="canonical"]')?.href, url);
  assert.equal(document.querySelector('meta[property="og:url"]')?.content, url);

  const schema = [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap(
    (script) => {
      const value = JSON.parse(script.textContent);
      return value['@graph'] ?? [value];
    }
  );
  if (page.id === 'home') {
    assert.ok(schema.some((value) => value['@type'] === 'WebSite' && value.url === url));
    const app = schema.find((value) => value['@type'] === 'SoftwareApplication');
    assert.equal(app?.softwareVersion, latestRelease.version);
    assert.equal(app.downloadUrl, latestRelease.url);
    for (const href of ['/install/', '/docs/']) {
      assert.ok(main.querySelector(`a[href="${href}"]`), `Missing homepage link to ${href}.`);
    }
    const screenshots = [...main.querySelectorAll('img[src^="/assets/"]')];
    assert.ok(screenshots.length > 0, 'The homepage must show at least one app screenshot.');
    for (const screenshot of screenshots) {
      assert.ok(screenshot.alt.trim() && screenshot.width > 0 && screenshot.height > 0);
      await access(new URL(`../docs${new URL(screenshot.src).pathname}`, import.meta.url));
    }
  } else {
    assert.ok(
      schema.some((value) => value.url === url),
      `${page.path} needs structured data.`
    );
  }

  if (page.generator === 'markdown' || page.generator === 'hub') {
    const alternate = document.querySelector('link[rel="alternate"][type="text/markdown"]');
    const markdownPath = `/markdown/${page.slug}.md`;
    assert.equal(alternate?.href, new URL(markdownPath, canonicalUrl).href);
    const markdown = await read(`../docs${markdownPath}`);
    assert.ok(markdown.startsWith(`# ${page.title}\n`));
    assert.ok(markdown.includes(`[Read the HTML guide](${url})`));
  }
  window.close();
}

console.log(
  `Prerender, canonical URLs, sitemap, and discovery verified for ${pages.length} pages.`
);
