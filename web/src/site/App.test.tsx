import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import product from '../../../product.json';
import { App } from './App';

const publishedVersion = product.latestRelease.version;

afterEach(() => vi.restoreAllMocks());

describe('public site', () => {
  it('keeps Nightly an explicit opt-in beside the Stable install path', () => {
    render(<App />);
    const install = screen.getByRole('region', { name: 'Ready when you are.' });
    const nightly = within(install).getByText(
      'Nightly is a manually refreshed preview from the default branch.'
    );
    expect(nightly.closest('details')).not.toHaveAttribute('open');
    expect(within(install).getByRole('link', { name: 'Download Nightly' })).toHaveAttribute(
      'href',
      'https://github.com/shreyam1008/ProtoPeek/releases/tag/v0.0.0-nightly'
    );
    expect(
      within(install).getByRole('link', { name: 'Download a release archive' })
    ).toHaveAttribute('href', product.latestRelease.url);
    expect(within(install).getByText(`Stable v${publishedVersion}`)).toBeVisible();
  });

  it('keeps the mobile navigation small and keyboard dismissible', () => {
    render(<App />);

    const toggle = screen.getByRole('button', { name: 'Open site navigation' });
    const mobileNavigation = document.getElementById('mobile-site-navigation');
    expect(mobileNavigation).not.toBeNull();
    if (!mobileNavigation) throw new Error('Mobile navigation did not render.');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(mobileNavigation).toHaveAttribute('hidden');

    fireEvent.click(toggle);
    expect(within(mobileNavigation).getByRole('link', { name: 'Guides' })).toHaveAttribute(
      'href',
      '/docs/'
    );
    expect(within(mobileNavigation).getByRole('link', { name: 'GitHub' })).toBeVisible();

    fireEvent.keyDown(screen.getByRole('navigation', { name: 'Primary' }), { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Open site navigation' })).toHaveFocus();
    expect(mobileNavigation).toHaveAttribute('hidden');
  });

  it('leads with a plain promise, a Stable install and a guide path', () => {
    render(<App />);

    const hero = screen.getByRole('region', {
      name: 'Find, reach, and inspect services locally.',
    });
    expect(
      within(hero).getByRole('heading', {
        level: 1,
        name: 'Find, reach, and inspect services locally.',
      })
    ).toBeVisible();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(within(hero).getByText('Local-first. No account.')).toBeVisible();
    expect(
      within(hero).getByRole('link', { name: `Install stable v${publishedVersion}` })
    ).toHaveAttribute('href', '#install');
    expect(within(hero).getByRole('link', { name: 'Read the guides' })).toHaveAttribute(
      'href',
      '/docs/'
    );
    expect(within(hero).getByRole('link', { name: 'Find a tool or guide' })).toHaveAttribute(
      'href',
      '#find-tool'
    );
  });

  it('explains that a local app does the work and the browser is the interface', () => {
    render(<App />);

    const hero = screen.getByRole('region', {
      name: 'Find, reach, and inspect services locally.',
    });
    expect(hero).toHaveTextContent(
      'A local Go app does the work; your browser provides the interface.'
    );
    expect(within(hero).getByRole('heading', { level: 2, name: 'How it runs' })).toBeVisible();
    expect(
      within(hero)
        .getAllByRole('listitem')
        .map((step) => step.querySelector('strong')?.textContent)
    ).toEqual(['Install once', 'Run pp', 'Your browser is the interface']);
    expect(hero).toHaveTextContent('A local Go app starts on your machine and does the work.');
    expect(hero).toHaveTextContent('There is no hosted account to sign into.');
  });

  it('leads from concrete jobs to question-led guides', () => {
    render(<App />);

    const product = screen.getByRole('region', { name: 'Start with the job in front of you.' });
    expect(
      within(product)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent)
    ).toEqual(['Inspect requests', 'Diagnose paths', 'Move files', 'Add optional tools']);
    expect(
      within(product)
        .getAllByRole('heading', { level: 4 })
        .map((heading) => heading.textContent)
    ).toEqual([
      'Can I reach this service?',
      'What can I verify about this public website?',
      'Why is this request slow?',
      'What is happening on this device?',
      'Can I manage this download locally?',
      'Can I send this file to another device?',
      'Which optional tool does this task need?',
    ]);
    for (const destination of ['Inspect', 'Network', 'Files', 'Extensions']) {
      expect(within(product).getByText(`In the app · ${destination}`)).toBeVisible();
    }
    expect(within(product).getByRole('link', { name: /see local transfer/i })).toHaveAttribute(
      'href',
      '/local-transfer/'
    );
    expect(within(product).getByRole('link', { name: /meet downloader/i })).toHaveAttribute(
      'href',
      '/downloader/'
    );
    expect(within(product).getByRole('link', { name: /preview this device/i })).toHaveAttribute(
      'href',
      '/this-pc/'
    );
    expect(within(product).getByText(/network workspace/i)).toBeVisible();
    expect(within(product).getByRole('link', { name: 'Explore Extensions' })).toHaveAttribute(
      'href',
      '/extensions/'
    );
    expect(within(product).getByText(/Native workbenches/)).toBeVisible();
    expect(within(product).getByRole('link', { name: /make your first request/i })).toHaveAttribute(
      'href',
      '/http-workbench/'
    );
    const protocols = screen.getByRole('navigation', { name: 'Protocol guides' });
    expect(
      within(protocols)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'))
    ).toEqual(['/http-workbench/', '/grpc-workbench/', '/event-streams/', '/capnp-workbench/']);
    expect(within(product).getByRole('link', { name: /trace the path/i })).toHaveAttribute(
      'href',
      '/network-workbench/#network-path'
    );
    expect(within(product).getByRole('link', { name: /see website evidence/i })).toHaveAttribute(
      'href',
      '/security/'
    );
    expect(within(product).getByRole('link', { name: /explore all features/i })).toHaveAttribute(
      'href',
      '/docs/'
    );
    expect(within(product).getByRole('link', { name: 'Workspace history' })).toHaveAttribute(
      'href',
      '/workspace-ui/'
    );
    expect(within(product).getByRole('link', { name: 'Connect an agent' })).toHaveAttribute(
      'href',
      '/ai-agents/'
    );
  });

  it('keeps published fragments and every in-page link resolvable', () => {
    const { container } = render(<App />);

    for (const id of [
      'top',
      'product',
      'find-tool',
      'network-tools',
      'screenshots',
      'install',
      'privacy',
    ]) {
      expect(container.querySelector(`#${id}`)).not.toBeNull();
    }
    const fragments = Array.from(container.querySelectorAll('a[href^="#"]'), (link) =>
      link.getAttribute('href')
    );
    expect(fragments.length).toBeGreaterThan(0);
    for (const fragment of fragments) {
      expect(container.querySelector(fragment ?? '#missing')).not.toBeNull();
    }
  });

  it('prerenders crawlable content and loads only first-party assets', () => {
    const page = new DOMParser().parseFromString(renderToString(<App />), 'text/html');
    const text = page.body.textContent ?? '';

    expect(page.querySelectorAll('main h1')).toHaveLength(1);
    for (const content of [
      'Find, reach, and inspect services locally.',
      'A local Go app does the work; your browser provides the interface.',
      'Inspect requests',
      'Diagnose paths',
      'Move files',
      'What is happening on this device?',
      'From service checks to packet evidence.',
      'Your machine stays yours.',
    ]) {
      expect(text).toContain(content);
    }
    for (const path of ['/docs/', '/install/', '/downloader/', '/http-workbench/', '/this-pc/']) {
      expect(page.querySelector(`main a[href="${path}"]`)).not.toBeNull();
    }
    const images = Array.from(page.querySelectorAll('img'), (image) => image.getAttribute('src'));
    expect(images).toHaveLength(3);
    for (const src of images) expect(src).toMatch(/^\/assets\/protopeek-v0\.7\.0-/);
    expect(page.querySelectorAll('script, iframe, video, audio, object, embed')).toHaveLength(0);
    expect(
      page.querySelectorAll('link:not([rel="preload"][as="image"][href^="/assets/"])')
    ).toHaveLength(0);
    expect(page.querySelectorAll('[style*="url("]')).toHaveLength(0);
  });

  it.each([
    ['Tailscale', '/extensions/'],
    ['NetBird', '/extensions/'],
    ['gallery-dl', '/media-downloads/'],
    ['FFmpeg', '/media-downloads/'],
    ['cloudflared', '/cloudflare-tunnels/'],
    ['Codex', '/ai-agents/'],
  ])('finds %s by tool name', (term, destination) => {
    render(<App />);
    const product = screen.getByRole('region', { name: 'Start with the job in front of you.' });
    fireEvent.change(within(product).getByRole('searchbox'), { target: { value: term } });
    expect(within(product).getAllByRole('link')[0]).toHaveAttribute('href', destination);
  });

  it('finds protocol workbenches and recovers from an empty search', () => {
    render(<App />);
    const product = screen.getByRole('region', { name: 'Start with the job in front of you.' });
    const field = within(product).getByRole('searchbox');
    fireEvent.change(field, { target: { value: 'port scan' } });
    expect(within(product).getAllByRole('listitem')[0]).toHaveTextContent('See port scanning');
    fireEvent.change(field, { target: { value: 'WebSocket' } });
    expect(
      within(product).getByRole('link', { name: /WebSocket and SSE workbench/i })
    ).toHaveAttribute('href', '/event-streams/');
    fireEvent.change(field, { target: { value: 'nonexistent-protocol-xyz' } });
    expect(within(product).getByRole('status')).toHaveTextContent('No matching guides');
    fireEvent.change(field, { target: { value: '' } });
    expect(within(product).getByRole('link', { name: /explore extensions/i })).toBeVisible();
  });

  it('shows actual v0.7.0 package captures with honest stage and intrinsic dimensions', () => {
    render(<App />);

    const evidence = screen.getByRole('region', { name: 'One workbench. Real evidence.' });
    expect(
      within(evidence)
        .getAllByRole('img')
        .map((image) => image.getAttribute('src'))
    ).toEqual([
      '/assets/protopeek-v0.7.0-extensions-20261023.png',
      '/assets/protopeek-v0.7.0-home-20261023.png',
    ]);
    expect(within(evidence).getByText('v0.7.0 Windows package · Extensions')).toBeVisible();
    expect(within(evidence).getByText('v0.7.0 Windows package · Home')).toBeVisible();
    expect(evidence).toHaveTextContent('taken before publication');
    expect(evidence).toHaveTextContent('public bytes were later verified unchanged');
    for (const image of within(evidence).getAllByRole('img')) {
      expect(image).toHaveAttribute('width', '1366');
      expect(image).toHaveAttribute('height', '900');
      expect(image.closest('a')).toHaveAttribute('href', image.getAttribute('src'));
    }
    const homeImages = screen.getAllByRole('img', {
      name: 'ProtoPeek v0.7.0 Home with direct unsent HTTP or gRPC entry',
    });
    expect(homeImages).toHaveLength(2);
    expect(homeImages[0]).toHaveAttribute('fetchpriority', 'high');
    expect(homeImages[0]).not.toHaveAttribute('loading');
    expect(homeImages[0]).toHaveAttribute('width', '1366');
    expect(homeImages[0]).toHaveAttribute('height', '900');
    expect(homeImages[0].closest('a')).toHaveAttribute('href', homeImages[0].getAttribute('src'));
    expect(homeImages[0].closest('section')).toHaveAttribute('id', 'top');
    expect(screen.getByText(/captured 23 October 2026 before publication/)).toBeVisible();
  });

  it('connects the network family with direct guides and explicit optional capture boundaries', () => {
    render(<App />);
    const family = screen.getByRole('region', {
      name: 'From service checks to packet evidence.',
    });
    expect(
      within(family)
        .getAllByRole('heading', { level: 3 })
        .map((node) => node.textContent)
    ).toEqual([
      'Check a connection',
      'Find answering TCP ports',
      'Read a packet file',
      'Capture this host',
    ]);
    const destinations = {
      'Explore network diagnostics': '/network-diagnostics/',
      'See port scanning': '/network-workbench/#current-source-host-port-scanner',
      'Inspect capture-file support': '/network-workbench/#current-source-packet-inspection',
      'Review live capture requirements':
        '/network-workbench/#explicit-capture-through-installed-dumpcap',
      'Optional Nmap service detection': '/network-workbench/#installed-nmap-in-current-source',
    };
    for (const [name, href] of Object.entries(destinations)) {
      expect(within(family).getByRole('link', { name })).toHaveAttribute('href', href);
    }
    expect(family).toHaveTextContent('included in v0.7.0');
    expect(family).toHaveTextContent('installed-tool and native acceptance remain separate');
    expect(family).toHaveTextContent('full 1–65,535 range');
    expect(family).toHaveTextContent('Core reader: no Wireshark install');
    expect(family).toHaveTextContent('OS permissions required; only host-visible traffic');
  });

  it('shows one concise install command and switches it by operating system', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('unknown');
    render(<App />);

    const install = screen.getByRole('region', { name: 'Ready when you are.' });
    expect(within(install).getByRole('button', { name: 'macOS / Linux' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(
      within(install).getByRole('textbox', { name: 'macOS / Linux install command' })
    ).toHaveValue(
      'curl -fsSL https://raw.githubusercontent.com/shreyam1008/ProtoPeek/master/install.sh | sh'
    );
    expect(within(install).getAllByRole('textbox')).toHaveLength(1);

    fireEvent.click(within(install).getByRole('button', { name: 'Windows' }));
    expect(within(install).getByRole('textbox', { name: 'Windows install command' })).toHaveValue(
      'irm https://raw.githubusercontent.com/shreyam1008/ProtoPeek/master/install.ps1 | iex'
    );
    expect(within(install).getByRole('link', { name: /other install options/i })).toHaveAttribute(
      'href',
      '/install/'
    );
  });

  it('prerenders a working neutral command and a Windows fallback without browser detection', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32');
    const html = renderToString(<App />);
    expect(html).toContain('aria-label="macOS / Linux install command"');
    expect(html).toContain(
      'curl -fsSL https://raw.githubusercontent.com/shreyam1008/ProtoPeek/master/install.sh | sh'
    );
    expect(html).toContain('<noscript>');
    expect(html).toContain('Windows PowerShell:');
    expect(html).toContain(
      'irm https://raw.githubusercontent.com/shreyam1008/ProtoPeek/master/install.ps1 | iex'
    );
  });

  it('suggests Windows only after mount and preserves a manual platform selection', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32');
    const view = render(<App />);
    expect(screen.getByRole('textbox', { name: 'Windows install command' })).toBeVisible();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    fireEvent.click(screen.getByRole('button', { name: 'macOS / Linux' }));
    view.rerender(<App />);
    expect(screen.getByRole('textbox', { name: 'macOS / Linux install command' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Windows' })).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('reports copy success only after the active command is written', async () => {
    let resolveWrite: (() => void) | undefined;
    const writeText = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveWrite = resolve;
        })
    );
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'Copy macOS / Linux command' }));
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(
      screen.queryByRole('button', { name: 'macOS / Linux command copied' })
    ).not.toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(
      'curl -fsSL https://raw.githubusercontent.com/shreyam1008/ProtoPeek/master/install.sh | sh'
    );

    resolveWrite?.();
    expect(
      await screen.findByRole('button', { name: 'macOS / Linux command copied' })
    ).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Command copied.');
  });

  it('selects the command for manual copy and states the privacy boundary', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: vi.fn().mockRejectedValue(new Error('clipboard denied')) },
    });
    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: 'macOS / Linux' }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy macOS / Linux command' }));
    expect(await screen.findByText(/clipboard unavailable/i)).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent('Clipboard unavailable.');

    const command = screen.getByRole('textbox', { name: 'macOS / Linux install command' });
    await waitFor(() => expect(command).toHaveFocus());
    expect(command).toHaveProperty('selectionStart', 0);
    expect(command).toHaveProperty('selectionEnd', command.getAttribute('value')?.length);

    const privacy = screen.getByRole('region', { name: 'Your machine stays yours.' });
    expect(within(privacy).getByText(/external checks run only when you ask/i)).toBeVisible();
    expect(within(privacy).getByText('No ProtoPeek cloud sync')).toBeVisible();
  });
});
