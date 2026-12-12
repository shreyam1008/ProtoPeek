import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveDocumentLink } from './site-doc-links.mjs';

test('resolve Markdown links relative to their source, not the generated page', () => {
  const pages = [{ sourcePath: 'guides/capnp-workbench.md', path: '/capnp/' }];
  const link = (href) =>
    resolveDocumentLink(href, 'guides/feature-roadmap.md', pages, 'https://github.com/owner/repo');
  assert.equal(link('capnp-workbench.md#schema'), '/capnp/#schema');
  assert.equal(link('../README.md'), 'https://github.com/owner/repo/blob/master/README.md');
  assert.equal(
    link('unpublished.md'),
    'https://github.com/owner/repo/blob/master/guides/unpublished.md'
  );
  for (const href of [
    '#section',
    '/install/',
    'https://example.org/readme.md',
    'mailto:hello@example.org',
    'photo.png',
  ])
    assert.equal(link(href), href);
  assert.throws(() => link('../../outside.md'), /escapes repository/);
});

test('map GitHub heading separators to site IDs only in published guide fragments', () => {
  const pages = [{ sourcePath: 'guides/network-workbench.md', path: '/network-workbench/' }];
  const link = (href) =>
    resolveDocumentLink(
      href,
      'guides/network-diagnostics.md',
      pages,
      'https://github.com/owner/repo'
    );
  assert.equal(
    link('network-workbench.md?view=a--b#follow-one-destination--current-source'),
    '/network-workbench/?view=a--b#follow-one-destination-current-source'
  );
  assert.equal(
    link('notes.md#draft--example'),
    'https://github.com/owner/repo/blob/master/guides/notes.md#draft--example'
  );
});
