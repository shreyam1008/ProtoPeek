import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, readFile, stat } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { featureRegistry } from '../web/src/console/app/feature-registry.ts';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');
const { canonicalUrl, latestRelease } = JSON.parse(await read('../product.json'));
const { pages, toolGuides, lastModified } = JSON.parse(
  await read('../web/src/site/public-pages.json')
);
const site = new URL(canonicalUrl).origin;
const byId = new Map(pages.map((page) => [page.id, page]));
const guides = pages.filter((page) => page.group);
const ids = new Map();
const references = [];
const llms = await read('../docs/llms.txt');
assert.ok(llms.includes(`${site}/.well-known/search?q={query}`));
assert.ok((await read('../docs/index.html')).includes('name="agent:endpoint"'));
const directory = JSON.parse(await read('../docs/.well-known/search-index.json'));
assert.deepEqual(
  directory.map((entry) => entry.path),
  pages.filter((page) => page.sitemap).map((page) => page.path)
);
const [skill] = JSON.parse(await read('../docs/.well-known/agent-skills/index.json')).skills;
const source = await read(`../docs${new URL(skill.url).pathname}`);
assert.equal(skill.digest, `sha256:${createHash('sha256').update(source).digest('hex')}`);
assert.ok(source.includes(`description: ${skill.description}\n`));
const index = await read('../docs/markdown/docs.md');
const sitemap = new JSDOM(await read('../docs/sitemap.xml'), { contentType: 'text/xml' });
assert.deepEqual(
  [...sitemap.window.document.querySelectorAll('url')].map((item) => [
    item.querySelector('loc')?.textContent,
    item.querySelector('lastmod')?.textContent,
  ]),
  pages
    .filter((page) => page.sitemap)
    .map((page) => [new URL(page.path, canonicalUrl).href, page.lastModified ?? lastModified])
);
sitemap.window.close();

for (const page of pages) {
  const url = new URL(page.path, canonicalUrl).href;
  const html = await read(`../docs${page.path}index.html`);
  const { window } = new JSDOM(html, { url });
  const { document } = window;
  ids.set(page.path, new Set([...document.querySelectorAll('[id]')].map((node) => node.id)));
  for (const link of document.querySelectorAll('a[href]')) {
    const target = new URL(link.href, url);
    if (target.origin === site) references.push({ from: page.path, target });
  }
  const main = document.querySelector(page.id === 'home' ? '#root main' : 'main');
  assert.ok(main, `${page.path} must render its main content without JavaScript.`);
  assert.equal(main.querySelectorAll('h1').length, 1, `${page.path} must have one main heading.`);
  assert.ok(main.querySelector('h1').textContent.trim(), `${page.path} heading must have text.`);
  assert.equal(document.title, page.documentTitle, `${page.path} title`);
  assert.equal(document.querySelector('meta[name="description"]')?.content, page.description);
  assert.match(document.querySelector('meta[name="robots"]')?.content ?? '', /^index,follow\b/);
  assert.equal(document.querySelectorAll('link[rel="canonical"]').length, 1);
  assert.equal(document.querySelector('link[rel="canonical"]')?.href, url);
  assert.equal(document.querySelector('meta[property="og:url"]')?.content, url);

  const schema = [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap(
    (script) => {
      const value = JSON.parse(script.textContent);
      return value['@graph'] ?? [value];
    }
  );
  if (page.id === 'home') {
    const entry = document.querySelector('script[type="module"][src^="/assets/"]');
    assert.ok(entry, 'Missing the homepage enhancement module.');
    assert.equal(entry.dataset.cfasync, 'false', 'Keep native module timing on Cloudflare.');
    const attributes = entry.getAttributeNames();
    assert.ok(attributes.indexOf('data-cfasync') < attributes.indexOf('src'));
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
    const data = schema.find((value) => value.url === url);
    assert.ok(data, `${page.path} needs structured data.`);
    assert.equal(data.description, page.description);
    const types = {
      markdown: 'TechArticle',
      hub: 'CollectionPage',
      downloader: 'SoftwareApplication',
    };
    assert.equal(data['@type'], types[page.generator], `${page.path} schema type`);
    const trail = data.breadcrumb.itemListElement;
    assert.equal(trail.at(-1).item, url);
    const alternate = document.querySelector('link[rel="alternate"][type="text/markdown"]');
    const markdownPath = `/markdown/${page.slug}.md`;
    assert.equal(alternate?.href, new URL(markdownPath, canonicalUrl).href);
    const markdown = await read(`../docs${markdownPath}`);
    assert.ok(markdown.startsWith(`# ${page.title}\n`));
    assert.ok(markdown.includes(`[Read the HTML guide](${url})`));

    if (page.group) {
      assert.ok(index.includes(`](${url})`) && index.includes(`](${alternate.href})`), page.path);
      assert.ok(llms.includes(`${page.title}: ${url}`), `Missing ${page.path} in llms.txt`);
    }
    if (page.generator === 'hub') {
      for (const guide of guides) {
        assert.ok(main.querySelector(`#${guide.group} a[href="${guide.path}"]`), guide.path);
      }
      for (const { id, label } of featureRegistry) {
        const href = toolGuides[id];
        const link = main.querySelector(`#tools a[href="${href}"]`);
        assert.equal(link?.textContent, label, `Missing guide link for ${label}`);
        assert.ok(markdown.includes(`[${label}](${site}${href})`), `Missing ${label} in Markdown`);
      }
    }
    if (page.taskFor) {
      const overview = byId.get(page.taskFor);
      assert.equal(trail.at(-2).item, site + overview.path);
      assert.ok(main.querySelector(`.pp-breadcrumb a[href="${overview.path}"]`), page.path);
      assert.ok(markdown.includes(`](${site}${overview.path})`), page.path);
    }
    for (const task of guides.filter((guide) => guide.taskFor === page.id)) {
      assert.ok(main.querySelector(`.pp-task-guides a[href="${task.path}"]`), task.path);
      assert.ok(markdown.includes(`](${site}${task.path})`), task.path);
    }
  }
  window.close();
}

// A route can exist while a deep link silently stops working after a heading is renamed.
for (const { from, target } of references) {
  const { pathname, hash } = target;
  const message = `Broken link from ${from} to ${pathname}${hash}`;
  if (ids.has(pathname)) {
    if (hash) assert.ok(ids.get(pathname).has(decodeURIComponent(hash.slice(1))), message);
  } else {
    const file = await stat(new URL(`../docs${pathname}`, import.meta.url)).catch(() => null);
    assert.ok(file?.isFile(), message);
  }
}

console.log(
  `Verified ${pages.length} static pages, ${featureRegistry.length} tool guides, ${references.length} internal links, sitemap and discovery.`
);
