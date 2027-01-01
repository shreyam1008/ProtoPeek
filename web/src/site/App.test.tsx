import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import product from '../../../product.json';
import { App } from './App';
import { registerWebMCP } from './webmcp';

const publishedVersion = product.latestRelease.version;

afterEach(() => vi.restoreAllMocks());

describe('public site', () => {
  it('shows the version and check date of each live package independently', () => {
    render(<App />);
    const list = document.getElementById('package-versions');
    if (!list) throw new Error('Missing package comparison');
    for (const name of ['Homebrew Tap', 'Scoop Bucket', 'Signed APT', 'Microsoft Store']) {
      const channel = product.distributions.find((entry) => entry.channel === name);
      const link = within(list).getByRole('link', { name: `${name} ${channel?.version}` });
      expect(link).toHaveAttribute('href', channel?.url);
      expect(link.closest('li')?.querySelector('time')).toHaveAttribute(
        'datetime',
        channel?.verifiedAt
      );
    }
    expect(within(list).queryByText(/Snap|WinGet/)).toBeNull();
  });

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

    const toggle = screen.getByLabelText('Site menu');
    const disclosure = toggle.closest('details');
    const mobileNavigation = document.getElementById('mobile-site-navigation');
    expect(mobileNavigation).not.toBeNull();
    if (!mobileNavigation) throw new Error('Mobile navigation did not render.');
    expect(disclosure).not.toHaveAttribute('open');

    fireEvent.click(toggle);
    expect(disclosure).toHaveAttribute('open');
    expect(within(mobileNavigation).getByRole('link', { name: 'Guides' })).toHaveAttribute(
      'href',
      '/docs/'
    );
    expect(within(mobileNavigation).getByRole('link', { name: 'GitHub' })).toBeVisible();

    fireEvent.keyDown(screen.getByRole('navigation', { name: 'Primary' }), { key: 'Escape' });
    expect(toggle).toHaveFocus();
    expect(disclosure).not.toHaveAttribute('open');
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
      'Which connections belong to this app?',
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
    expect(within(product).getByRole('link', { name: /explore downloads/i })).toHaveAttribute(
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
    expect(images).toEqual(
      [
        'home',
        'graph',
        'path',
        'downloads',
        'extensions',
        'downloads',
        'desktop',
        'activity',
        'extensions',
      ].map((name) => `/assets/protopeek-v${publishedVersion}-${name}-20270101.webp`)
    );
    expect(page.querySelectorAll('script, iframe, video, audio, object, embed')).toHaveLength(0);
    expect(
      page.querySelectorAll('link:not([rel="preload"][as="image"][href^="/assets/"])')
    ).toHaveLength(0);
    expect(page.querySelectorAll('[style*="url("]')).toHaveLength(0);
  });

  it.each([
    ['Tailscale', '/tailscale/'],
    ['TailScout', '/tailscale/'],
    ['Windows', '/install/'],
    ['Microsoft Store', '/install/'],
    ['package versions', '/install/'],
    ['P2P transfer', '/local-transfer/'],
    ['JSON', '/http-workbench/'],
    ['REST', '/http-workbench/'],
    ['Headscale', '/tailscale-headscale/'],
    ['MagicDNS', '/tailscale/'],
    ['IPFS', '/ipfs-content-ids/'],
    ['pp share cid', '/ipfs-content-ids/'],
    ['OTel', '/opentelemetry-collector/'],
    ['health_check', '/opentelemetry-collector/'],
    ['gRPC health check', '/grpc-health-probe/'],
    ['kubectl', '/kubectl/'],
    ['jq', '/jq/'],
    ['NetBird', '/netbird-connection/'],
    ['request monitoring', '/session-activity/'],
    ['app traffic', '/inspect-desktop/'],
    ['JSON graph', '/http-workbench/'],
    ['pp graph', '/http-workbench/'],
    ['Grafana', '/grafana/'],
    ['median RTT', '/network-workbench/'],
    ['pp extensions list', '/extensions/'],
    ['MCP extensions_list', '/ai-agents/'],
    ['JSON Pointer', '/http-workbench/'],
    ['MCP json_graph', '/ai-agents/'],
    ['DevTools HAR', '/inspect-desktop/'],
    ['desktop_inspect', '/inspect-desktop/'],
    ['gallery-dl', '/gallery-dl/'],
    ['browser extension', '/media-downloads/'],
    ['extension store', '/extensions/'],
    ['changelog', '/settings/'],
    ['download images', '/downloader/'],
    ['GoBarryGo', '/downloader/'],
    ['migration', '/downloader/'],
    ['FFmpeg', '/ffmpeg/'],
    ['cloudflared', '/cloudflare-tunnels/'],
    ['Codex', '/codex-cli/'],
    ['aria2', '/aria2-downloads/'],
    ['cURL import', '/curl-import/'],
    ['pcapng', '/pcap-reader/'],
    ['compare network snapshots', '/network-snapshots/'],
  ])('finds %s by tool name', (term, destination) => {
    render(<App />);
    const product = screen.getByRole('region', { name: 'Start with the job in front of you.' });
    fireEvent.input(within(product).getByRole('searchbox'), { target: { value: term } });
    expect(within(product).getAllByRole('link')[0]).toHaveAttribute('href', destination);
  });

  it('finds protocol workbenches and recovers from an empty search', () => {
    render(<App />);
    const product = screen.getByRole('region', { name: 'Start with the job in front of you.' });
    const field = within(product).getByRole('searchbox');
    fireEvent.input(field, { target: { value: 'port scan' } });
    expect(within(product).getAllByRole('listitem')[0]).toHaveTextContent('See port scanning');
    fireEvent.input(field, { target: { value: 'WebSocket' } });
    expect(
      within(product).getByRole('link', { name: /WebSocket and SSE workbench/i })
    ).toHaveAttribute('href', '/event-streams/');
    fireEvent.input(field, { target: { value: 'nonexistent-protocol-xyz' } });
    expect(within(product).getByRole('status')).toHaveTextContent('No matching guides');
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(field).toHaveValue('');
    expect(within(product).getByRole('link', { name: /explore extensions/i })).toBeVisible();
  });

  it('returns public guide links to an agent without changing the visible search', async () => {
    render(<App />);
    const field = screen.getByRole('searchbox');
    fireEvent.input(field, { target: { value: 'aria2' } });
    const registerTool =
      vi.fn<NonNullable<NonNullable<Document['modelContext']>['registerTool']>>();
    Object.defineProperty(document, 'modelContext', {
      value: { registerTool },
      configurable: true,
    });
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    try {
      await registerWebMCP();
      const tool = registerTool.mock.calls.find(
        ([candidate]) => candidate.name === 'search_protopeek_guides'
      )?.[0];
      const result = tool?.execute({ query: 'TLS certificate' }) as { guides: { url: string }[] };
      expect(result.guides[0].url).toBe(
        new URL('/tls-certificate-check/', window.location.origin).href
      );
      expect(field).toHaveValue('aria2');
      expect(open).not.toHaveBeenCalled();
    } finally {
      Reflect.deleteProperty(document, 'modelContext');
    }
  });

  it('shows public package captures with their release, date and intrinsic dimensions', () => {
    render(<App />);

    const evidence = screen.getByRole('region', { name: 'One workbench. Real evidence.' });
    expect(within(evidence).getAllByRole('img')).toHaveLength(4);
    expect(
      within(evidence).getByRole('img', { name: /Downloads with selected page links/ })
    ).toHaveAttribute('loading', 'lazy');
    expect(evidence).toHaveTextContent('published v0.13.0 Linux package on 1 January 2027');
    for (const image of within(evidence).getAllByRole('img')) {
      expect(image).toHaveAttribute('width', '1440');
      expect(image).toHaveAttribute('height', '900');
      expect(image.closest('a')).toHaveAttribute('href', image.getAttribute('src'));
    }
    const tour = within(screen.getByRole('group', { name: 'Preview the workbench' }));
    const hero = tour.getByRole('img', { name: /Home with unsent HTTP/ });
    expect(tour.getByRole('radio', { name: 'Home' })).toBeChecked();
    expect(tour.getByRole('link', { name: 'Start with a service address' })).toHaveAttribute(
      'href',
      '/open-a-service/'
    );
    expect(screen.getByRole('link', { name: 'CLI and MCP' })).toHaveAttribute(
      'href',
      '/ai-agents/'
    );
    for (const name of ['Inspect', 'Network', 'Files', 'Tools']) {
      const choice = tour.getByRole('radio', { name });
      fireEvent.click(choice);
      expect(choice).toBeChecked();
      const link = tour.getByRole('link', { name: `Open full screenshot: ${name}` });
      expect(link.querySelector('img')).toHaveAttribute('loading', 'lazy');
      expect(link).toHaveAttribute('href', link.querySelector('img')?.getAttribute('src'));
    }
    expect(
      screen.getByRole('link', { name: /find a nested value and copy its path/i })
    ).toHaveAttribute('href', '/http-workbench/#explore-json-as-a-graph');
    expect(hero).toHaveAttribute('fetchpriority', 'high');
    expect(hero).not.toHaveAttribute('loading');
    expect(hero).toHaveAttribute('width', '1440');
    expect(hero).toHaveAttribute('height', '900');
    expect(hero.closest('a')).toHaveAttribute('href', hero.getAttribute('src'));
    expect(hero.closest('section')).toHaveAttribute('id', 'top');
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
      'Inspect capture-file support': '/pcap-reader/',
      'Review live capture requirements':
        '/network-workbench/#explicit-capture-through-installed-dumpcap',
      'Optional Nmap service detection': '/network-workbench/#installed-nmap-in-current-source',
    };
    for (const [name, href] of Object.entries(destinations)) {
      expect(within(family).getByRole('link', { name })).toHaveAttribute('href', href);
    }
    expect(family).toHaveTextContent('Stable includes expanded diagnostics');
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
