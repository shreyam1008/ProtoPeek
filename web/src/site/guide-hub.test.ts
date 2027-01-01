import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { enableGuideSearch } from './guide-hub';

describe('search the Guides directory offline', () => {
  it('ranks the complete catalog and preserves the original links after clearing', () => {
    const html = readFileSync('docs/docs/index.html', 'utf8');
    const hub = new DOMParser().parseFromString(html, 'text/html').querySelector('main');
    if (!hub) throw new Error('Missing Guides directory');
    const field = hub.querySelector<HTMLInputElement>('#guide-query');
    const results = hub.querySelector('#guide-matches');
    const directory = hub.querySelector<HTMLElement>('.pp-doc-main');
    const search = hub.querySelector<HTMLElement>('.pp-guide-search');
    if (!field || !results || !directory || !search) throw new Error('Missing guide controls');
    const links = Array.from(directory.querySelectorAll('.pp-guide-row'));
    expect(search.hidden).toBe(true);
    expect(directory.hidden).toBe(false);
    enableGuideSearch(hub);
    expect(search.hidden).toBe(false);
    const first = (text: string) => {
      field.value = text;
      field.dispatchEvent(new Event('input'));
      return results.querySelector('a')?.getAttribute('href');
    };
    for (const link of links) {
      const id = link.getAttribute('data-extension');
      if (id) expect(first(id), id).toBe(link.getAttribute('href'));
    }
    for (const [query, slug] of [
      ['TailScout', 'tailscale'],
      ['Headscale', 'tailscale-headscale'],
      ['Web3', 'ipfs-content-ids'],
      ['otEL', 'opentelemetry-collector'],
      ['health_check', 'opentelemetry-collector'],
      ['gRPC health check', 'grpc-health-probe'],
      ['GoBarryGo', 'downloader'],
      ['migration', 'downloader'],
      ['Server Sent Events', 'event-streams'],
      ['JSON graph', 'http-workbench'],
      ['gRPC', 'grpc-workbench'],
      ['Windows', 'install'],
      ['Microsoft Store', 'install'],
      ['signed APT', 'install'],
      ['REST', 'http-workbench'],
      ['JSON', 'http-workbench'],
      ['latency', 'network-workbench'],
      ['P2P transfer', 'local-transfer'],
      ['P2P', 'ipfs-content-ids'],
      ['agent tools', 'ai-agents'],
    ]) {
      expect(first(query), query).toBe(`/${slug}/`);
    }
    expect(directory.hidden).toBe(true);
    expect(first('zzzzzz unmatched')).toBeUndefined();
    expect(hub.querySelector('[role="status"]')?.textContent).toContain('No matching');
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(field.value).toBe('');
    expect(directory.hidden).toBe(false);
    expect(results.childElementCount).toBe(0);
    first('cloudflared');
    search.querySelector('button')?.click();
    expect(directory.hidden).toBe(false);
    expect(Array.from(directory.querySelectorAll('.pp-guide-row'))).toEqual(links);
  });
});
