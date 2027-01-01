import {
  ArrowRight,
  Check,
  ChevronRight,
  Copy,
  Download,
  House,
  Menu,
  Network,
  Puzzle,
  Search,
  SquareArrowOutUpRight,
  X,
} from 'lucide-react';
import type { ReactNode } from 'react';

import product from '../../../product.json';
import { enhanceSite } from './enhance-site';
import publicPagesRegistry from './public-pages.json';

function publicPagePath(id: string): string {
  const page = publicPagesRegistry.pages.find((candidate) => candidate.id === id);
  if (!page) throw new Error(`Missing public page registry entry: ${id}`);
  return page.path;
}

const { version: stableVersion, url: stableReleaseUrl } = product.latestRelease;
const repositoryUrl = product.repository;
const installChannels = product.distributions.filter(
  (entry) => entry.status === 'live' && entry.version && entry.channel !== 'GitHub Releases'
);

const siteNavigation = [
  { href: '#product', label: 'Product' },
  { href: '#screenshots', label: 'Screenshots' },
  { href: publicPagePath('docs'), label: 'Guides' },
] as const;

const protocolGuides = [
  ['HTTP', 'http-workbench'],
  ['gRPC', 'grpc-workbench'],
  ['WebSocket / SSE', 'event-streams'],
  ['Cap’n Proto', 'capnp-workbench'],
] as const;

const taskTracks = [
  {
    title: 'Inspect requests',
    destination: 'Inspect',
    summary:
      'HTTP, gRPC, WebSocket/SSE and Cap’n Proto, each in a workbench built for its protocol.',
    questions: [
      {
        question: 'Can I reach this service?',
        answer: 'Call gRPC or HTTP and see exactly what came back.',
        action: 'Make your first request',
        href: publicPagePath('http-workbench'),
      },
      {
        question: 'Which connections belong to this app?',
        answer: 'Watch a process and its helpers, or review requests from one browser tab.',
        action: 'Inspect for Desktop',
        href: publicPagePath('desktop'),
      },
      {
        question: 'What can I verify about this public website?',
        answer: 'See DNS, TLS, and response-header evidence when you ask.',
        action: 'See website evidence',
        href: publicPagePath('security'),
      },
    ],
  },
  {
    title: 'Diagnose paths',
    destination: 'Network',
    summary:
      'Follow a request from name lookup to the last hop, then check the device it started from.',
    questions: [
      {
        question: 'Why is this request slow?',
        answer: 'Check DNS, routes, hops, and timing in one path.',
        action: 'Trace the path',
        href: `${publicPagePath('network-workbench')}#network-path`,
      },
      {
        question: 'What is happening on this device?',
        answer: 'Network workspace: listeners, connections, IPs, and bounded speed evidence.',
        action: 'Preview This Device',
        href: publicPagePath('this-pc'),
      },
    ],
  },
  {
    title: 'Move files',
    destination: 'Files',
    summary: 'Save files and media from a link. Send them directly over LAN or VPN.',
    questions: [
      {
        question: 'Can I manage this download locally?',
        answer: 'Paste a URL or pick images, video, audio and files from a page.',
        action: 'Explore Downloads',
        href: publicPagePath('downloader'),
      },
      {
        question: 'Can I send this file to another device?',
        answer:
          'Send it directly to another ProtoPeek device with receiver approval and a SHA-256 receipt.',
        action: 'See local transfer',
        href: publicPagePath('local-transfer'),
      },
    ],
  },
] as const;

const optionalTools = {
  title: 'Add optional tools',
  destination: 'Extensions',
  question: 'Which optional tool does this task need?',
  answer:
    'Native workbenches for Tailscale, NetBird and Cloudflare Tunnel. Check local setup on demand.',
  action: 'Explore Extensions',
  href: publicPagePath('extensions'),
} as const;

const networkJourneys = [
  {
    title: 'Check a connection',
    detail:
      '13 bounded modes for DNS, TCP, TLS, proxies, HTTP/2, HTTP/3 and offline subnet planning.',
    boundary: 'Connection evidence stays separate from application health.',
    label: 'Explore network diagnostics',
    href: publicPagePath('network-diagnostics'),
  },
  {
    title: 'Find answering TCP ports',
    detail:
      'Choose one host and a preset or the full 1–65,535 range, processed in bounded batches.',
    boundary: 'Open, refused, timeout and not scanned remain distinct. This is a TCP scan.',
    label: 'See port scanning',
    href: `${publicPagePath('network-workbench')}#current-source-host-port-scanner`,
  },
  {
    title: 'Read a packet file',
    detail:
      'Open PCAP, PCAPNG or .cap captures from tools such as Wireshark; filter packets and inspect conversations.',
    boundary: 'Core reader: no Wireshark install, endpoint contact or decryption.',
    label: 'Inspect capture-file support',
    href: publicPagePath('pcap-reader'),
  },
  {
    title: 'Capture this host',
    detail:
      'Use installed dumpcap for a finite recording on a selected local interface with an IP or port filter.',
    boundary: 'Optional capture support and OS permissions required; only host-visible traffic.',
    label: 'Review live capture requirements',
    href: `${publicPagePath('network-workbench')}#explicit-capture-through-installed-dumpcap`,
  },
] as const;

const downloadsScreenshot = {
  src: '/assets/protopeek-v0.13.0-downloads-20270101.webp',
  alt: 'ProtoPeek v0.13.0 Downloads with selected page links beside a live audio download and three completed files',
  width: 1440,
  height: 900,
  label: 'Downloads · Pick files from a page',
} as const;

const extensionsScreenshot = {
  src: '/assets/protopeek-v0.13.0-extensions-20270101.webp',
  alt: 'ProtoPeek v0.13.0 Extension store with search, filters and tool versions',
  width: 1440,
  height: 900,
  label: 'Extensions · Check requirements',
} as const;

const verifiedScreenshots = [
  downloadsScreenshot,
  {
    src: '/assets/protopeek-v0.13.0-desktop-20270101.webp',
    alt: 'ProtoPeek v0.13.0 Inspect for Desktop showing live TCP traffic for a Chromium process tree',
    width: 1440,
    height: 900,
    label: 'Inspect for Desktop · Find the process behind a connection',
  },
  {
    src: '/assets/protopeek-v0.13.0-activity-20270101.webp',
    alt: 'ProtoPeek v0.13.0 Session activity showing a successful HTTP request and a 503 response',
    width: 1440,
    height: 900,
    label: 'Session activity · Compare outcomes',
  },
  extensionsScreenshot,
] as const;

const tour = [
  {
    name: 'Home',
    icon: House,
    src: '/assets/protopeek-v0.13.0-home-20270101.webp',
    alt: 'ProtoPeek v0.13.0 Home with unsent HTTP and RPC drafts, streams and quick starts',
    action: 'Start with a service address',
    href: publicPagePath('open-a-service'),
  },
  {
    name: 'Inspect',
    icon: Search,
    src: '/assets/protopeek-v0.13.0-graph-20270101.webp',
    alt: 'ProtoPeek v0.13.0 JSON graph linking a local order response to its customer, items and delivery details',
    action: 'Find a nested value and copy its path',
    href: '/http-workbench/#explore-json-as-a-graph',
  },
  {
    name: 'Network',
    icon: Network,
    src: '/assets/protopeek-v0.13.0-path-20270101.webp',
    alt: 'ProtoPeek v0.13.0 Network path with a median RTT chart and one responding hop to the loopback address',
    action: 'Read hop replies and round-trip times',
    href: `${publicPagePath('network-workbench')}#network-path`,
  },
  {
    ...downloadsScreenshot,
    name: 'Files',
    icon: Download,
    action: 'Choose files from a page',
    href: publicPagePath('downloader'),
  },
  {
    ...extensionsScreenshot,
    name: 'Tools',
    icon: Puzzle,
    action: 'Find and install extensions',
    href: publicPagePath('extensions'),
  },
] as const;

function WorkbenchTour() {
  return (
    <fieldset className="min-w-0 hero:col-start-2 hero:row-span-2 hero:row-start-1 hero:self-center">
      <legend className="sr-only">Preview the workbench</legend>
      <div className="site-tour rounded-xl border border-white/15 bg-ink-raised shadow-2xl shadow-black/60">
        {tour.map(({ name, icon: Icon, src, alt, action, href }, index) => (
          <div className="contents" key={name}>
            <input
              className="sr-only"
              id={`preview-${name}`}
              name="preview"
              value={name}
              type="radio"
              defaultChecked={index === 0}
            />
            <label htmlFor={`preview-${name}`}>
              <Icon aria-hidden="true" className="size-4" />
              {name}
            </label>
            <figure className="col-span-full row-start-2 min-w-0">
              <a
                href={src}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open full screenshot: ${name}`}
                className="block cursor-zoom-in"
              >
                <img
                  src={src}
                  alt={alt}
                  width="1440"
                  height="900"
                  decoding="async"
                  loading={index === 0 ? undefined : 'lazy'}
                  fetchPriority={index === 0 ? 'high' : undefined}
                  className="block h-auto w-full"
                />
              </a>
              <figcaption className="flex flex-wrap items-center justify-between gap-x-3 px-3 py-1">
                <a className="site-link" href={href}>
                  {action} <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
                </a>
                <span className="font-mono text-xs text-neutral-400">Linux · v{stableVersion}</span>
              </figcaption>
            </figure>
          </div>
        ))}
      </div>
    </fieldset>
  );
}

const installOptions = [
  {
    id: 'unix',
    label: 'macOS / Linux',
    command:
      'curl -fsSL https://raw.githubusercontent.com/shreyam1008/ProtoPeek/master/install.sh | sh',
  },
  {
    id: 'windows',
    label: 'Windows',
    command: 'irm https://raw.githubusercontent.com/shreyam1008/ProtoPeek/master/install.ps1 | iex',
  },
] as const;

export function App() {
  return (
    <div ref={enhanceSite} className="min-h-screen bg-paper text-neutral-950">
      <a
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-60 focus:rounded-lg focus:bg-white focus:px-4 focus:py-3"
        href="#main-content"
      >
        Skip to content
      </a>
      <Nav />
      <main id="main-content">
        <Hero />
        <ProductTasks />
        <NetworkFamily />
        <Evidence />
        <Install />
        <Privacy />
      </main>
      <Footer />
    </div>
  );
}

function Nav() {
  return (
    <nav
      className="site-dark sticky top-0 z-50 border-b border-white/10 bg-ink text-white"
      aria-label="Primary"
    >
      <div className="site-container flex min-h-14 items-center justify-between gap-4">
        <a
          className="flex min-h-11 min-w-0 items-center gap-2.5"
          href="#top"
          aria-label="ProtoPeek home"
        >
          <ProtoPeekMark />
          <strong className="text-sm font-semibold">ProtoPeek</strong>
        </a>

        <div className="hidden items-center gap-1 md:flex">
          {siteNavigation.map((link) => (
            <a
              key={link.href}
              className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm text-neutral-300 transition-colors hover:bg-white/10 hover:text-white"
              href={link.href}
            >
              {link.label}
            </a>
          ))}
          <a
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm text-neutral-300 transition-colors hover:bg-white/10 hover:text-white"
            href={repositoryUrl}
            target="_blank"
            rel="noreferrer"
          >
            GitHub
            <SquareArrowOutUpRight className="size-3.5" aria-hidden="true" />
          </a>
          <a
            className="ml-2 inline-flex min-h-9 items-center rounded-lg bg-white px-3.5 text-sm font-semibold text-ink transition-colors hover:bg-neutral-200"
            href="#install"
          >
            Download
          </a>
        </div>

        <details className="group md:hidden">
          <summary
            className="flex size-11 cursor-pointer list-none items-center justify-center rounded-lg border border-white/20 text-white hover:bg-white/10 [&::-webkit-details-marker]:hidden"
            aria-label="Site menu"
          >
            <Menu className="size-5 group-open:hidden" aria-hidden="true" />
            <X className="hidden size-5 group-open:block" aria-hidden="true" />
          </summary>
          <div
            id="mobile-site-navigation"
            className="absolute inset-x-0 top-full border-b border-white/10 bg-ink px-5 py-3 shadow-xl"
          >
            <div className="mx-auto grid max-w-7xl gap-1">
              {[...siteNavigation, { href: '#install', label: 'Download' }].map((link) => (
                <a
                  key={link.href}
                  className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-neutral-200 hover:bg-white/10"
                  href={link.href}
                >
                  {link.label}
                </a>
              ))}
              <a
                className="flex min-h-11 items-center justify-between rounded-lg px-3 text-sm font-medium text-neutral-200 hover:bg-white/10"
                href={repositoryUrl}
                target="_blank"
                rel="noreferrer"
              >
                GitHub
                <SquareArrowOutUpRight className="size-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </details>
      </div>
    </nav>
  );
}

function Hero() {
  return (
    <section
      id="top"
      className="site-dark relative isolate overflow-hidden bg-ink text-white"
      aria-labelledby="hero-title"
    >
      <div className="site-glow pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />
      <div className="site-grid pointer-events-none absolute inset-0 -z-10" aria-hidden="true" />

      <div className="site-container grid gap-x-8 gap-y-7 pb-10 pt-7 sm:pb-12 sm:pt-12 hero:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-x-12 lg:pb-16 lg:pt-16">
        <div className="hero:self-end">
          <p className="site-eyebrow flex items-center gap-2 text-wire-soft">
            <span className="size-1.5 rounded-full bg-signal" aria-hidden="true" />
            Local service workbench
          </p>
          <h1
            id="hero-title"
            className="mt-4 text-[2.5rem] font-semibold leading-[1.02] tracking-[-0.045em] text-balance sm:text-5xl lg:text-[3.5rem] xl:text-6xl"
          >
            Find, reach, and inspect services <span className="text-wire-soft">locally.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-relaxed text-neutral-300 sm:text-lg">
            Test an API, trace a connection or move files between devices. Automate tasks with the{' '}
            <a
              className="text-wire-soft underline underline-offset-4"
              href={publicPagePath('ai-agents')}
            >
              CLI and MCP
            </a>
            . A local Go app does the work; your browser provides the interface.
          </p>
          <div className="mt-7 flex max-w-md flex-wrap gap-3">
            <a
              className="inline-flex min-h-12 grow items-center justify-center gap-2 rounded-xl bg-wire px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0a4fe0]"
              href="#install"
            >
              <Download className="size-4" aria-hidden="true" />
              Install stable v{stableVersion}
            </a>
            <a
              className="inline-flex min-h-12 grow items-center justify-center gap-2 rounded-xl border border-white/25 px-5 text-sm font-semibold text-white transition-colors hover:bg-white/10"
              href={publicPagePath('docs')}
            >
              Read the guides
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
          </div>
        </div>

        <WorkbenchTour />

        <div className="hero:col-start-1 hero:row-start-2 hero:self-start">
          <p className="flex flex-wrap items-center gap-x-4 text-sm text-neutral-400">
            <span>Local-first. No account.</span>
            <a className="site-link" href="#find-tool" data-site-control>
              Find a tool or guide
            </a>
          </p>
          <nav aria-label="Protocol guides" className="mt-2 flex flex-wrap gap-2">
            {protocolGuides.map(([label, id]) => (
              <a
                key={id}
                href={publicPagePath(id)}
                className="inline-flex min-h-10 items-center rounded-md border border-white/15 bg-white/5 px-3 font-mono text-xs text-neutral-200 transition-colors hover:border-wire-soft hover:text-white"
              >
                {label}
              </a>
            ))}
          </nav>
        </div>
      </div>

      <div className="flex items-center text-wire-soft" aria-hidden="true">
        <span className="h-px w-[12%] bg-white/15" />
        <svg
          viewBox="0 0 56 24"
          className="site-trace h-6 w-14 shrink-0"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M0 12h10l4-8 7 16 8-19 6 11h21"
            pathLength="1"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span className="h-px flex-1 bg-white/15" />
      </div>

      <div className="site-container pb-10 pt-6">
        <h2 className="site-eyebrow text-neutral-400">How it runs</h2>
        <ol className="mt-4 grid gap-5 md:grid-cols-3 md:gap-8">
          <LocalStep index="01" title="Install once">
            One command or a release package. Stable is the default; Nightly is opt-in.
          </LocalStep>
          <LocalStep
            index="02"
            title={
              <>
                Run <code className="font-mono text-ok">pp</code>
              </>
            }
          >
            A local Go app starts on your machine and does the work.
          </LocalStep>
          <LocalStep index="03" title="Your browser is the interface">
            The app serves the workbench to your browser. There is no hosted account to sign into.
          </LocalStep>
        </ol>
      </div>
    </section>
  );
}

function LocalStep({
  index,
  title,
  children,
}: {
  index: string;
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span className="pt-0.5 font-mono text-xs text-wire-soft" aria-hidden="true">
        {index}
      </span>
      <span>
        <strong className="block text-sm font-semibold text-white">{title}</strong>
        <span className="mt-1 block text-sm leading-relaxed text-neutral-400">{children}</span>
      </span>
    </li>
  );
}

const searchableGuides = [
  ...networkJourneys.map((journey) => ({
    path: journey.href,
    title: journey.label,
    description: journey.detail,
    keywords: journey.title,
    extension: undefined,
    aliases: [] as string[],
  })),
  ...publicPagesRegistry.pages
    .filter((page) => page.kind === 'feature' || page.kind === 'guide')
    .map((page) => ({
      path: page.path,
      title: page.title,
      description: page.description,
      extension: page.extension,
      keywords: (page.highlights ?? []).join(' '),
      aliases: page.keywords ?? [],
    })),
];

function TaskQuestion({
  item,
  className = '',
}: {
  item: { question: string; answer: string; action: string; href: string };
  className?: string;
}) {
  return (
    <div className={`border-t border-black/10 pt-4 ${className}`}>
      <h4 className="text-base font-semibold tracking-tight">{item.question}</h4>
      <p className="mt-1 text-sm leading-relaxed text-neutral-600">{item.answer}</p>
      <a className="site-link" href={item.href}>
        {item.action}
        <ChevronRight className="size-4" aria-hidden="true" />
      </a>
    </div>
  );
}

function ProductTasks() {
  return (
    <section id="product" className="border-b border-black/10" aria-labelledby="product-title">
      <div className="site-container py-14 sm:py-20">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,24rem)] lg:items-end">
          <div>
            <p className="site-eyebrow text-wire">Start from the work</p>
            <h2 id="product-title" className="site-title mt-3">
              Start with the job in front of you.
            </h2>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-neutral-600 sm:text-lg">
              Each job has its own destination in the workbench sidebar. Pick one and follow the
              question you need answered.
            </p>
          </div>
          <label className="grid gap-2 text-sm font-semibold" htmlFor="find-tool" data-site-control>
            Find a tool or guide
            <input
              id="find-tool"
              type="search"
              disabled
              maxLength={160}
              autoComplete="off"
              aria-controls="guide-results"
              placeholder="Try DNS, aria2, Tailscale or gRPC"
              className="min-h-12 scroll-mt-12 rounded-xl border border-neutral-500 bg-white px-4 font-normal text-neutral-950 placeholder:text-neutral-500"
            />
          </label>
        </div>
        <div id="guide-results" className="mt-8" hidden>
          <p role="status" className="text-sm text-neutral-600" />
          <ul className="mt-3 divide-y divide-black/10 overflow-hidden rounded-2xl border border-black/10 bg-white empty:hidden">
            {searchableGuides.map((page) => (
              <li
                key={page.path}
                data-extension={page.extension}
                data-aliases={page.aliases.join('|')}
                data-terms={page.keywords}
              >
                <a className="block px-5 py-4 hover:bg-paper" href={page.path}>
                  <strong className="text-base text-wire">{page.title}</strong>
                  <span className="mt-1 block text-sm text-neutral-600">{page.description}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div id="guide-starts">
          <nav aria-label="Popular workflows" className="mt-5 flex flex-wrap gap-2">
            {[
              ['Import cURL', 'curl-import'],
              ['Use OpenAPI', 'openapi-import'],
              ['gRPC without reflection', 'grpc-reflection'],
              ['Compare DNS', 'dns-lookup'],
              ['Check TLS', 'tls-certificate-check'],
              ['Capture from a tab', 'media-downloads', '#capture-from-a-tab'],
              ['Choose aria2', 'aria2-downloads'],
              ['Verify a file', 'file-checksums'],
            ].map(([label, id, section = '']) => (
              <a
                className="site-link rounded-lg border border-black/10 bg-white px-3"
                key={id}
                href={`${publicPagePath(id)}${section}`}
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {taskTracks.map((track, index) => (
              <article
                key={track.title}
                className="grid content-start gap-4 rounded-2xl border border-black/10 bg-white p-6"
              >
                <p className="site-eyebrow flex justify-between gap-3 text-neutral-600">
                  <span className="text-wire">{`0${index + 1}`}</span>
                  <span>In the app · {track.destination}</span>
                </p>
                <div>
                  <h3 className="text-2xl font-semibold tracking-[-0.03em]">{track.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-600">{track.summary}</p>
                </div>
                {track.questions.map((item) => (
                  <TaskQuestion key={item.question} item={item} />
                ))}
              </article>
            ))}
            <article className="grid content-start gap-x-10 gap-y-4 rounded-2xl border border-black/10 bg-white p-6 lg:col-span-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <div className="grid content-start gap-4">
                <p className="site-eyebrow flex justify-between gap-3 text-neutral-600">
                  <span className="text-wire">04</span>
                  <span>In the app · {optionalTools.destination}</span>
                </p>
                <h3 className="text-2xl font-semibold tracking-[-0.03em]">{optionalTools.title}</h3>
              </div>
              <TaskQuestion item={optionalTools} className="lg:border-t-0 lg:pt-0" />
            </article>
          </div>
        </div>
        <div className="site-dark mt-5 flex flex-col gap-x-8 gap-y-2 rounded-2xl bg-ink px-6 py-5 text-white lg:flex-row lg:items-center lg:justify-between">
          <p className="max-w-xl text-sm leading-relaxed text-neutral-300 sm:text-base">
            Follow one connected map through every feature, its evidence, and its limits.
          </p>
          <div className="flex flex-wrap gap-x-6">
            <a className="site-link" href={publicPagePath('docs')}>
              Explore all features
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
            <a className="site-link" href={publicPagePath('workspace-ui')}>
              Workspace history
            </a>
            <a className="site-link" href={publicPagePath('ai-agents')}>
              Connect an agent
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

function NetworkFamily() {
  return (
    <section
      id="network-tools"
      className="border-b border-black/10 bg-white"
      aria-labelledby="network-tools-title"
    >
      <div className="site-container py-14 sm:py-20">
        <p className="site-eyebrow text-wire">Network family</p>
        <h2 id="network-tools-title" className="site-title mt-3">
          From service checks to packet evidence.
        </h2>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-neutral-600 sm:text-lg">
          Use protocol clients for requests, network checks for connection evidence, and capture
          files for recorded traffic. Stable includes expanded diagnostics, full-range batches and
          TCP payload evidence; installed-tool and native acceptance remain separate.
        </p>
        <div className="mt-10 border-t border-black/15">
          {networkJourneys.map((journey, index) => (
            <article
              key={journey.title}
              className="grid gap-x-10 gap-y-3 border-b border-black/15 py-6 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)_minmax(0,17rem)]"
            >
              <div className="flex gap-4">
                <span className="pt-1.5 font-mono text-xs text-wire" aria-hidden="true">
                  {`0${index + 1}`}
                </span>
                <h3 className="text-xl font-semibold tracking-[-0.025em]">{journey.title}</h3>
              </div>
              <div>
                <p className="text-base leading-relaxed text-neutral-700">{journey.detail}</p>
                <p className="mt-3 border-l-2 border-signal pl-3 text-sm leading-relaxed text-neutral-600">
                  <span className="site-eyebrow mr-2 text-neutral-700">Boundary</span>
                  {journey.boundary}
                </p>
              </div>
              <a
                className="site-link self-start md:col-start-2 lg:col-start-3 lg:justify-self-end"
                href={journey.href}
              >
                {journey.label}
                <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
              </a>
            </article>
          ))}
        </div>
        <nav className="mt-5 flex flex-wrap gap-x-6" aria-label="Related network workflows">
          <a
            className="site-link"
            href={`${publicPagePath('network-workbench')}#start-with-nearby-devices`}
          >
            Nearby devices and evidence maps
          </a>
          <a className="site-link" href={`${publicPagePath('network-workbench')}#network-path`}>
            Routes and measured hops
          </a>
          <a
            className="site-link"
            href={`${publicPagePath('network-workbench')}#installed-nmap-in-current-source`}
          >
            Optional Nmap service detection
          </a>
        </nav>
      </div>
    </section>
  );
}

function Evidence() {
  return (
    <section
      id="screenshots"
      className="site-dark bg-ink text-white"
      aria-labelledby="evidence-title"
    >
      <div className="site-container py-14 sm:py-20">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] lg:items-end">
          <div>
            <p className="site-eyebrow text-wire-soft">Screenshot record</p>
            <h2 id="evidence-title" className="site-title mt-3">
              One workbench. Real evidence.
            </h2>
          </div>
          <p className="max-w-xl text-base leading-relaxed text-neutral-400 lg:justify-self-end">
            Pick files from a page, watch app traffic or check a result. Captured from the published
            v0.13.0 Linux package on 1 January 2027.
          </p>
        </div>

        <div className="mt-10 grid items-start gap-8 md:grid-cols-2">
          {verifiedScreenshots.map((screenshot) => (
            <figure key={screenshot.src} className="min-w-0">
              <a
                href={screenshot.src}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open full screenshot: ${screenshot.label}`}
                className="block overflow-hidden rounded-xl border border-white/15 bg-ink-raised"
              >
                <img
                  src={screenshot.src}
                  alt={screenshot.alt}
                  width={screenshot.width}
                  height={screenshot.height}
                  loading="lazy"
                  decoding="async"
                  className="block h-auto w-full"
                />
              </a>
              <figcaption className="site-eyebrow mt-3 text-neutral-400">
                {screenshot.label}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

function Install() {
  const activeOption = installOptions[0];

  return (
    <section id="install" className="border-b border-black/10" aria-labelledby="install-title">
      <div className="site-container grid gap-10 py-14 sm:py-20 lg:grid-cols-[minmax(0,0.75fr)_minmax(0,1.25fr)] lg:gap-16">
        <div>
          <p className="site-eyebrow text-wire">Stable v{stableVersion}</p>
          <h2 id="install-title" className="site-title mt-3">
            Ready when you are.
          </h2>
          <p className="mt-5 text-lg leading-relaxed text-neutral-600">
            Install once, then run <code className="font-mono text-base text-neutral-950">pp</code>{' '}
            to open the local workbench in your browser.
          </p>
          <div className="mt-5 grid justify-items-start">
            <a className="site-link" href={publicPagePath('install')}>
              Other install options
              <ArrowRight className="size-4" aria-hidden="true" />
            </a>
            <a className="site-link" href={stableReleaseUrl}>
              Download a release archive
              <Download className="size-4" aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="min-w-0">
          <div className="site-dark overflow-hidden rounded-2xl border border-neutral-800 bg-ink text-white shadow-xl shadow-black/10">
            <fieldset
              className="flex gap-1 overflow-x-auto border-b border-white/10 px-4 pt-3 sm:px-6"
              data-site-control
            >
              <legend className="sr-only">Operating system</legend>
              {installOptions.map((option) => {
                const selected = option.id === activeOption.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    data-command={option.command}
                    data-platform={option.id}
                    className="min-h-11 shrink-0 border-b-2 border-transparent px-3 text-sm font-semibold text-neutral-400 transition-colors hover:text-neutral-200 aria-pressed:border-wire-soft aria-pressed:text-white"
                  >
                    {option.label}
                  </button>
                );
              })}
            </fieldset>

            <div id="install-command-panel" className="p-4 sm:p-6">
              <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-white/10 bg-black/30 p-3 sm:flex-row sm:items-center">
                <input
                  type="text"
                  readOnly
                  defaultValue={activeOption.command}
                  aria-label={`${activeOption.label} install command`}
                  className="min-h-10 min-w-0 flex-1 rounded-md bg-transparent px-1 font-mono text-xs leading-relaxed text-ok selection:bg-emerald-400/30 sm:text-sm"
                />
                <button
                  type="button"
                  data-site-control
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-white/20 px-3 text-xs font-semibold text-neutral-200 transition-colors hover:bg-white/10 hover:text-white"
                  aria-label={`Copy ${activeOption.label} command`}
                >
                  <Copy className="size-4" aria-hidden="true" /> <span>Copy command</span>
                </button>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-neutral-400">
                <span role="status" />
                <span data-note="windows" hidden>
                  Installs the stable GitHub release and adds a Start-menu shortcut. Windows x64
                  includes aria2.
                </span>
                <span data-note="unix">
                  Tested on Linux x64. Homebrew passed on macOS. The macOS direct installer and
                  upgrade checks for v0.13.0 are pending.
                </span>
              </p>
              <noscript>
                <p className="mt-4 break-all text-xs leading-relaxed text-neutral-300">
                  Windows PowerShell:{' '}
                  <code>{installOptions.find((option) => option.id === 'windows')?.command}</code>
                </p>
              </noscript>
            </div>
          </div>

          <details className="mt-5 border-t border-black/15 pt-2">
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
              Package versions, Microsoft Store and other downloads
            </summary>
            <p className="mt-2 text-neutral-600">
              Each channel updates separately. Check the installed build with{' '}
              <code className="whitespace-nowrap">pp -version</code>. Store versions refer to the US
              x64 catalog.
            </p>
            <ul id="package-versions" className="mt-2">
              {installChannels.map(({ channel, url, version, verifiedAt }) => (
                <li key={channel} className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <a className="site-link" href={url}>
                    {channel} {version}
                  </a>
                  <small className="text-neutral-600">
                    Checked <time dateTime={verifiedAt}>{verifiedAt}</time>
                  </small>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-neutral-600">
              A checksummed Snap candidate is attached to v{stableVersion}. Snap Store publication
              requires desktop acceptance and classic review. There is no Flatpak release.
            </p>
            <div className="mt-2 grid justify-items-start">
              <a className="site-link" href="/install/#install-through-an-owned-package-channel">
                Install with APT, Homebrew or Scoop
              </a>
              <a className="site-link" href={`${repositoryUrl}/releases/latest`}>
                Browse release packages
              </a>
            </div>
          </details>
          <details className="mt-2 border-y border-black/15 py-2">
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold">
              Nightly builds
            </summary>
            <p className="mt-2 text-neutral-600">
              Nightly is a manually refreshed preview from the default branch.
            </p>
            <a className="site-link" href={`${repositoryUrl}/releases/tag/v0.0.0-nightly`}>
              Download Nightly
            </a>
          </details>
        </div>
      </div>
    </section>
  );
}

function Privacy() {
  return (
    <section id="privacy" className="bg-white" aria-labelledby="privacy-title">
      <div className="site-container grid gap-10 py-14 sm:py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)] lg:items-center lg:gap-16">
        <div>
          <p className="site-eyebrow text-wire">Privacy boundaries</p>
          <h2 id="privacy-title" className="site-title mt-3">
            Your machine stays yours.
          </h2>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-neutral-600">
            ProtoPeek opens locally. External checks run only when you ask. The interface is served
            by the app on your machine; there is no hosted account to sign into.
          </p>
          <a className="site-link mt-3" href="https://shreyam1008.com.np/log/local-web-surfaces/">
            Why a Browser User Interface?
            <ArrowRight className="size-4" aria-hidden="true" />
          </a>
        </div>

        <ul className="border-t border-black/15" aria-label="Privacy boundaries">
          {['No account', 'No ProtoPeek cloud sync', 'Clear consent before external checks'].map(
            (boundary) => (
              <li
                key={boundary}
                className="flex items-center gap-3 border-b border-black/15 py-5 text-base font-medium"
              >
                <span className="flex size-6 items-center justify-center rounded-full bg-wire/10 text-wire">
                  <Check className="size-3.5" aria-hidden="true" />
                </span>
                {boundary}
              </li>
            )
          )}
        </ul>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="site-dark bg-ink text-neutral-400">
      <div className="site-container flex flex-col gap-x-8 gap-y-4 py-8 text-sm lg:flex-row lg:items-center lg:justify-between">
        <p className="flex items-center gap-3">
          <ProtoPeekMark />
          <span>
            ProtoPeek · Built by{' '}
            <a
              className="text-white underline-offset-4 hover:underline"
              href="https://shreyam1008.com.np/"
              target="_blank"
              rel="noreferrer"
            >
              Shreyam Adhikari
            </a>
          </span>
        </p>
        <div className="flex flex-wrap gap-x-6">
          <a className="site-link" href={publicPagePath('docs')}>
            Guides
          </a>
          <a className="site-link" href="/markdown/docs.md">
            Markdown guides
          </a>
          <a className="site-link" href="#install">
            Download
          </a>
          <a className="site-link" href={stableReleaseUrl} target="_blank" rel="noreferrer">
            Release notes
          </a>
          <a
            className="site-link"
            href="https://shreyam1008.com.np/projects/#distribution-protopeek"
          >
            Install channels and publication status
          </a>
          <a className="site-link" href={repositoryUrl} target="_blank" rel="noreferrer">
            GitHub <SquareArrowOutUpRight className="size-3" aria-hidden="true" />
          </a>
        </div>
      </div>
    </footer>
  );
}

function ProtoPeekMark() {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-wire text-white">
      <svg viewBox="0 0 32 32" className="size-5" aria-hidden="true">
        <path
          d="M3.5 17h4l2.2-9 4.1 17 4.4-19 3.1 12H28.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="28.5" cy="18" r="1.6" fill="currentColor" />
      </svg>
    </span>
  );
}
