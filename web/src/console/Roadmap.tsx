import { Link } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import { EmptyState } from '@/console/shell/EmptyState';
import { PageHeader } from '@/console/shell/PageHeader';
import type { FeatureRoute } from './app/feature-registry';
import './roadmap.css';

type Milestone = {
  state: string;
  slug: string;
  version: string;
  items: [title: string, detail: string, route?: FeatureRoute][];
};

const roadmap: Milestone[] = [
  {
    state: 'New in this build',
    slug: 'new',
    version: 'v0.12.0 · JSON graph',
    items: [
      [
        'Explore a JSON response',
        'Follow linked cards in HTTP, gRPC, Cap’n Proto, WebSocket and SSE. Find nested values, copy a path or save an SVG. Open local JSON in HTTP → Body.',
        '/protocols/http',
      ],
      [
        'JSON in the terminal and MCP',
        'Use pp graph for a file or stdin and json_graph for a supplied document over the read-only paired CLI or MCP.',
        '/agents',
      ],
    ],
  },
  {
    state: 'v0.11.0',
    slug: 'desktop',
    version: 'Inspect for Desktop',
    items: [
      [
        'Inspect for Desktop',
        'Watch app connections on Linux and Windows or review requests from a browser tab. Use pp inspect or the read-only desktop_inspect and site_inspect tools over CLI and MCP.',
        '/desktop',
      ],
      [
        'Extension store',
        'Find tools by task, pin favorites and see versions and download sizes before installing.',
        '/extensions',
      ],
      [
        'Updates and changelog',
        'Select the running version to update a direct install in one click. Read changes offline with pp update --current.',
        '/updates',
      ],
    ],
  },
  {
    state: 'v0.10.0',
    slug: 'downloads',
    version: 'Downloads and sharing',
    items: [
      [
        'Optional extension library',
        'Get verified tools by name or task. Filter Installed to remove a copy. Adding kubectl brings the catalog to 21 managed companions.',
        '/extensions',
      ],
      [
        'Downloads and sharing',
        'Paste a link or choose files and media from a page. Capture links from a browser tab with the optional Chrome or Edge helper.',
        '/downloader',
      ],
      [
        'Terminal and agent controls',
        'Use pp download for files and media or pp share for local transfers. This release added three paired tools for a total of 29, including link inspection and transfer cancellation.',
        '/agents',
      ],
    ],
  },
  {
    state: 'Published',
    slug: 'published',
    version: 'v0.9.0 · Connected workbench',
    items: [
      [
        'One address, several tools',
        'Open HTTP, gRPC, next hop or network path from Home. Carry only the host into network tools and review the draft before running it.',
        '/',
      ],
      [
        'Request monitoring',
        'Open Session activity from any tool. See active HTTP, gRPC, WebSocket, SSE and Cap’n Proto work, filter outcomes and reopen a stripped endpoint without sending.',
        '/protocols',
      ],
      [
        'Private peers',
        'Choose a Tailscale, Headscale or NetBird peer address for Diagnostics, HTTP, gRPC, next hop or path. Check service access separately from peer status.',
        '/network/tailnet',
      ],
      [
        'Diagnose a route',
        'Open a TCP listener in Diagnostics. Review the port and TLS setting, then compare a connection check with a local routing decision and measured hops.',
        '/network/diagnostics',
      ],
      [
        'Review website evidence offline',
        'Interpret headers and package.json supplied by the owner. Separate declared dependencies and observed policy from assumptions about a live deployment.',
        '/security',
      ],
      [
        'Files and peer transfer',
        'Choose built-in HTTP(S) or aria2, review queued work and send files over LAN or VPN with approval on the receiving device.',
        '/files/local',
      ],
      [
        'Read-only transfer status for agents',
        'Inspect bounded transfer summaries from MCP or the JSON CLI. Keep local paths, pairing details and credentials out of agent receipts.',
        '/agents',
      ],
      [
        'Release checks',
        'Exercise cold starts and upgrades on all three desktop systems. Check small screens, cancellation, redaction, package identity and memory use against v0.8.',
      ],
    ],
  },
  {
    state: 'Available in this build',
    slug: 'available',
    version: 'Through v0.8.0',
    items: [
      [
        'Consistent local address',
        'Launch pp to prefer 127.0.0.1:8844. Review browser storage and host data separately in Settings → Workspace data.',
        '/settings',
      ],
      [
        'Workbench + themes',
        'Six destinations, paired themes, recent tools and step-by-step guides.',
      ],
      [
        'Local AI agents',
        'Offline tool search and schemas, read-only pairing, write permissions and cancellation. Check the running catalog for available CLI/MCP tools.',
        '/agents',
      ],
      [
        'Host port scanner',
        'Scan selected TCP ports on one IPv4 or IPv6 host. See open, refused and timed-out connections, or open a protocol draft.',
      ],
      [
        'WebSocket + SSE',
        'Connect with verified TLS, inspect WebSocket text or bytes and named SSE events, then disconnect.',
        '/protocols/events',
      ],
      [
        'gRPC workbench',
        'Load reflection or schema files. Inspect messages, deadlines, metadata, headers, trailers and final status across all stream modes.',
        '/protocols/grpc',
      ],
      [
        'Cap’n Proto RPC',
        'Load compiled schemas or use a source compiler. Inspect exact integers and typed capabilities, with verified TLS and plans up to eight steps.',
        '/protocols/capnp',
      ],
      [
        'HTTP workbench',
        'Bounded HTTP(S), native timing/TLS/body evidence, a reviewed shell-free cURL import subset, and bounded credential-redacted cURL export.',
        '/protocols/http',
      ],
      [
        'Saved HTTP requests',
        'Save named requests, merge a library or use environment templates. Secret values stay in memory. Opening a request creates a draft.',
      ],
      [
        'Bounded discovery',
        'Probe a selected endpoint with bounded TCP, TLS, gRPC and HTTP checks.',
      ],
      [
        'Next-hop evidence',
        'Read the local kernel route for each resolved address without sending hop probes.',
      ],
      [
        'Network Path · native platforms',
        'Trace a pinned destination with Linux UDP or Windows/macOS ICMP. Inspect responder round trips and save path evidence.',
        '/network/path',
      ],
      [
        'Authorized private discovery',
        'Preview discovery on an authorized private IPv4 /24 or smaller. Selected ports support HTTP/gRPC checks. Other ports use TCP connect.',
      ],
      [
        'Network map + history',
        'Arrange observed devices, annotate groups, compare saved snapshots and export JSON, GraphML or CSV.',
        '/network/history',
      ],
      [
        'Offline Nmap XML import',
        'Preview XML conversion losses before saving a map. Verify hinted protocols separately.',
      ],
      [
        'Installed Nmap scanner',
        'Review the target and ports, then use installed Nmap for TCP or light service detection. Export results or inspect one endpoint.',
      ],
      [
        'Packet inspection',
        'Inspect packet files, conversations and optional bounded TCP payloads, including gaps and conflicts. Metadata exports exclude payload.',
      ],
      [
        'Tailscale client workbench',
        'Inspect the installed client and peers. Review changes and use Tailscale or HTTPS Headscale sign-in in the native client.',
        '/network/tailnet',
      ],
      [
        'NetBird client evidence',
        'Inspect peers, relay, DNS, ICE and management status. Review connection changes before applying.',
        '/extensions/netbird',
      ],
      [
        'Network diagnostics',
        'Check DNS, TCP/TLS, IPv4/IPv6, proxies, h2c, HTTP/3 and raw TCP/UDP. Plan subnets offline.',
        '/network/diagnostics',
      ],
      [
        'Session activity + typed handoffs',
        'Review up to 40 sanitized receipts in memory. Reopen a supported endpoint as an unsent manual draft.',
      ],
      [
        'Browser proto folders',
        'Review relative paths before uploading schemas. Folder access and schema bytes stay out of saved profiles.',
      ],
      [
        'gRPC Health Check + Watch',
        'Run a canonical health check or watch status changes with headers, trailers, cancellation and final status.',
      ],
      [
        'Local transfer',
        'Send over an existing LAN or VPN route with TLS 1.3, receiver approval and SHA-256 receipts.',
        '/files/local',
      ],
      [
        'Downloader',
        'Standard Windows x64 and Linux builds include aria2. Queue HTTP(S) files, resume downloads and verify checksums in Files or the CLI.',
        '/downloader',
      ],
      [
        'Security evidence',
        'Inspect website HEAD/TLS, five metadata paths and indexed names. Export a report or open a draft for one target.',
        '/security',
      ],
      [
        'GoBarryGo bridge',
        'Preview settings and paused jobs before importing a copy. Review the receipt to roll back.',
      ],
      [
        'Cloudflare canonical operations',
        'Inspect connector provenance, routes, logs and metrics. Config changes require a verified user-owned file and a reviewed plan.',
        '/tunnels',
      ],
      [
        'Temporary publishing sessions',
        'Review audience and origin before starting Serve, Quick Tunnel or Funnel on Windows/Linux. Verify the endpoint and stop the owned session.',
        '/extensions/publish',
      ],
      [
        'Owned package channels',
        'Homebrew and Scoop install checksum-pinned stable archives, declare aria2 as a dependency and provide both CLI names.',
      ],
    ],
  },
  {
    state: 'Next',
    slug: 'next',
    version: 'Proposed · No release assigned',
    items: [
      [
        'Repeat a connection check',
        'Compare DNS, TLS, routes and response timings from two explicit runs. Require the same target and label any changed resolver, interface or address family.',
      ],
      [
        'Transfer recovery',
        'Test interrupted transfers across two real devices. Require matching file identity, checksum and recipient approval before resuming a peer transfer.',
      ],
      [
        'Portable request examples',
        'Preview a redacted request set offline. Verify deterministic exports, missing-secret prompts and a dry run before adding agent execution.',
      ],
      [
        'Native installed-tool acceptance',
        'Native CI checks macOS loopback and counters. Real routers, capture drivers, signed-in providers and services need separate acceptance.',
      ],
      [
        'Broader aria2 packaging',
        'Verify native transfers, sources and notices before adding more platforms beyond Windows x64 and Linux x64, arm64 and x86.',
      ],
      [
        'WinGet package',
        'Prepare and owner-submit a schema-valid Windows package only after the owned Scoop path and installer have initial user feedback.',
      ],
      [
        'Release and provider acceptance',
        'Verify the exact pushed commit, native packages and actual provider accounts. Publishing a public release or store submission remains a separate owner action.',
      ],
    ],
  },
  {
    state: 'Exploring',
    slug: 'exploring',
    version: 'v1.0 · Candidates',
    items: [
      [
        'Compatibility baseline',
        'Document supported hosts and version the workspace, CLI and MCP contracts. Verify import, recovery and upgrades from earlier releases on clean machines.',
      ],
      [
        'Persistent capability sessions',
        'Longer-lived Cap’n Proto capabilities need separate lifetime, revocation and recovery design. Current typed plans close their connection after at most eight steps.',
      ],
      [
        'Advanced QUIC inspection',
        'Current diagnostics perform a verified HTTP/3 HEAD and packet metadata recognizes version headers. Broader request and transport analysis needs its own evidence contract.',
      ],
    ],
  },
  {
    state: 'Gated',
    slug: 'gated',
    version: 'No release assigned',
    items: [
      [
        'Bundled Nmap execution',
        'Not planned for the core binary. Reconsider only as an opt-in companion with explicit executable choice, previewed scope, hard budgets, and an auditable command.',
      ],
      [
        'Broader/public range discovery',
        'Why: one authorized private /24 must not become ambient or Internet-wide crawling. Gate: a distinct workflow, previewed scope, harder budgets, and a defensible user need.',
      ],
      [
        'Automatic datacenter geolocation claims',
        'Why: SIN, BOM, provider-region labels, WHOIS, and IP geolocation are hints rather than measured facilities. Gate: user-supplied sources, attribution, freshness, and confidence.',
      ],
      [
        'Capture elevation and deeper decoding',
        'The installed-tool adapter uses existing permissions. Driver installation, integrated elevation, raw payload export and decryption remain separate workflows; bounded opt-in sequence evidence is available.',
      ],
      [
        'Administrator config + credentials',
        'Current writes cover a writable user-owned canonical cloudflared config. Administrator-owned files, credential rotation and cloud/account changes need explicit least-privilege design and native acceptance.',
      ],
    ],
  },
];

export function Roadmap() {
  const [status, setStatus] = useState('all');
  const [query, setQuery] = useState('');
  const results = useRef<HTMLElement>(null);
  const terms = query.trim().toLowerCase().split(/\s+/);

  const groups = roadmap.map((group) => ({
    ...group,
    items: group.items.filter(([title, detail]) => {
      const text = `${group.version} ${group.state} ${title} ${detail}`.toLowerCase();
      return terms.every((term) => text.includes(term));
    }),
  }));

  const visible = groups.filter(
    (group) => (status === 'all' || group.slug === status) && group.items.length
  );
  function filter(next: string, search = query) {
    setStatus(next);
    setQuery(search);
    if (results.current) results.current.scrollTop = 0;
  }

  return (
    <div className="pp-evidence-workbench pp-roadmap-page">
      <PageHeader className="pp-evidence-hero">
        <div>
          <h1>Product roadmap</h1>
          <p>Published releases, proposals and remaining checks.</p>
        </div>
        <input
          aria-label="Search roadmap"
          placeholder="Version, feature or tool"
          maxLength={100}
          value={query}
          onChange={(event) => filter(status, event.target.value)}
        />
      </PageHeader>
      <div className="pp-roadmap-layout">
        <nav className="pp-roadmap-filters" aria-label="Roadmap status">
          <button type="button" aria-pressed={status === 'all'} onClick={() => filter('all')}>
            All <span>{groups.reduce((total, group) => total + group.items.length, 0)}</span>
          </button>
          {groups.map((group) => (
            <button
              type="button"
              key={group.slug}
              aria-pressed={status === group.slug}
              onClick={() => filter(group.slug)}
            >
              {group.slug === 'available' ? 'Available' : group.state}
              <span>{group.items.length}</span>
            </button>
          ))}
        </nav>
        <section
          ref={results}
          className="pp-roadmap-grid"
          aria-label="Roadmap capabilities"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: This bounded capability region needs keyboard scrolling (WCAG 2.1.1).
          tabIndex={0}
        >
          {visible.map((group) => (
            <section key={group.slug} className={`pp-roadmap-group is-${group.slug}`}>
              <header>
                <h2>{group.state}</h2>
                <span>{group.version}</span>
              </header>
              <div>
                {group.items.map(([title, detail, route]) => (
                  <article key={title}>
                    <h3>
                      {route ? (
                        <Link to={route} preload={false}>
                          {title} <span aria-hidden="true">→</span>
                        </Link>
                      ) : (
                        title
                      )}
                    </h3>
                    <p>{detail}</p>
                  </article>
                ))}
              </div>
            </section>
          ))}
          {!visible.length && (
            <EmptyState title="No matching capabilities">
              <button type="button" onClick={() => filter('all', '')}>
                Clear search and filters
              </button>
            </EmptyState>
          )}
        </section>
      </div>
    </div>
  );
}
