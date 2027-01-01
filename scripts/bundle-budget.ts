import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import extensionManifest from '../web/src/console/extension-manifest.json';

export type BundleAsset = {
  name: string;
  rawBytes: number;
  gzipBytes: number;
};

export type BundleBudget = {
  label: string;
  pattern: RegExp;
  mode?: 'single' | 'aggregate';
  maxRawBytes: number;
  maxGzipBytes: number;
  requiredMembers?: RegExp[];
};

const kibibyte = 1024;
// Use the repository's pinned Bun for gzip measurements. Node and other Bun
// versions may compress identical assets differently.

export const consoleBundleBudgets: BundleBudget[] = [
  {
    label: 'On-demand JSON graph JavaScript',
    pattern: /^(?:JsonGraph|GraphButton)-.+\.js$/,
    mode: 'aggregate',
    requiredMembers: [/^JsonGraph-.+\.js$/, /^GraphButton-.+\.js$/],
    maxRawBytes: 16 * kibibyte,
    maxGzipBytes: 6.5 * kibibyte,
  },
  {
    label: 'On-demand JSON graph CSS',
    pattern: /^JsonGraph-.+\.css$/,
    maxRawBytes: 5 * kibibyte,
    maxGzipBytes: 2 * kibibyte,
  },
  // Local transfer is an independently lazy native workflow; startup caps stay fixed.
  {
    label: 'Local transfer JavaScript',
    pattern: /^LocalTransfer-.+\.js$/,
    // Raw CID receipts reuse the transfer digest. Retain the 5 KiB wire limit.
    maxRawBytes: 13.25 * kibibyte,
    maxGzipBytes: 5 * kibibyte,
  },
  {
    label: 'Local transfer CSS',
    pattern: /^LocalTransfer-.+\.css$/,
    // Responsive file selection, device picker and approval layout. The Files
    // CSS allocation below shrinks by more than this 1.5 KiB increase.
    maxRawBytes: 6.5 * kibibyte,
    maxGzipBytes: 2 * kibibyte,
  },
  ...extensionManifest.map(({ id, name }) => ({
    label: `Optional ${name} setup JavaScript`,
    pattern: new RegExp(`^extension-${id}-.+\\.js$`),
    maxRawBytes: 1.5 * kibibyte,
    maxGzipBytes: 0.8 * kibibyte,
  })),
  {
    label: 'Complete optional extension library JavaScript',
    pattern: new RegExp(
      `^(?:Extensions|ExtensionDetails|AgentClientSetup|companion-change|endpoints|(?:community|extension)-catalog|extension-(?:library|details|${extensionManifest.map(({ id }) => id).join('|')}))-.+\\.js$`
    ),
    mode: 'aggregate',
    requiredMembers: [
      /^Extensions-.+\.js$/,
      /^ExtensionDetails-.+\.js$/,
      /^AgentClientSetup-.+\.js$/,
      /^extension-library-.+\.js$/,
      /^extension-details-.+\.js$/,
      /^companion-change-.+\.js$/,
      /^endpoints-.+\.js$/,
      ...extensionManifest.map(({ id }) => new RegExp(`^extension-${id}-.+\\.js$`)),
    ],
    // Includes the shared palette index, loopback examples and all 23 lazy packs.
    maxRawBytes: 57 * kibibyte,
    maxGzipBytes: 24.5 * kibibyte,
  },
  {
    label: 'Optional extension detail CSS',
    pattern: /^extension-details-.+\.css$/,
    maxRawBytes: 2.5 * kibibyte,
    maxGzipBytes: 1 * kibibyte,
  },
  // October networking family: independently lazy features. All assets still
  // count toward suite totals; existing workbench and startup caps stay below.
  {
    label: 'Connection diagnostics JavaScript',
    pattern: /^NetworkDiagnostics-.+\.js$/,
    maxRawBytes: 24 * kibibyte,
    maxGzipBytes: 8 * kibibyte,
  },
  {
    label: 'HTTP profile and import JavaScript',
    pattern: /^(?:HTTPEnvironmentControls|HTTPImportPanel|http-execution)-.+\.js$/,
    mode: 'aggregate',
    // Native browser cURL quoting/cookie support, bounded decoding and explicit
    // compression notices measure 16,484 raw / 6,789 gzip. No shell runtime.
    maxRawBytes: 17 * kibibyte,
    maxGzipBytes: 7 * kibibyte,
  },
  {
    label: 'HTTP shared library JavaScript',
    pattern: /^http-library-.+\.js$/,
    maxRawBytes: 14 * kibibyte,
    maxGzipBytes: 5 * kibibyte,
  },
  {
    label: 'Incremental gRPC evidence JavaScript',
    pattern: /^(?:grpc-invoke-stream|GrpcResponseEvidence)-.+\.js$/,
    mode: 'aggregate',
    maxRawBytes: 11 * kibibyte,
    maxGzipBytes: 4.5 * kibibyte,
  },
  {
    label: 'Network history additions JavaScript',
    pattern: /^(?:NetworkSnapshotComparison|NmapTopologyPreview|nmap-to-network)-.+\.js$/,
    mode: 'aggregate',
    maxRawBytes: 14 * kibibyte,
    maxGzipBytes: 5.5 * kibibyte,
  },
  {
    label: 'Packet payload and conversation additions JavaScript',
    pattern: /^(?:PacketReconstruction|PacketConversations)-.+\.js$/,
    mode: 'aggregate',
    maxRawBytes: 11 * kibibyte,
    maxGzipBytes: 4.5 * kibibyte,
  },
  {
    label: 'Temporary publishing and canonical config JavaScript',
    pattern: /^(?:PublishingWorkbench|CloudflareOperations)-.+\.js$/,
    mode: 'aggregate',
    // Hash-bound rollback reference recovery survives tab/route remounts without
    // retaining YAML or credentials: 22,956 raw / 8,284 gzip for both lazy views.
    maxRawBytes: 23 * kibibyte,
    maxGzipBytes: 8.5 * kibibyte,
  },
  {
    label: 'Private network additions JavaScript',
    pattern: /^(?:NetBirdWorkbench|HeadscaleAccount|TailnetOperationReview)-.+\.js$/,
    mode: 'aggregate',
    maxRawBytes: 13 * kibibyte,
    maxGzipBytes: 5 * kibibyte,
  },
  {
    label: 'Cap’n Proto call plans JavaScript',
    pattern: /^(?:CapnpAdvancedPanel|capnp-plan-api)-.+\.js$/,
    mode: 'aggregate',
    maxRawBytes: 10 * kibibyte,
    maxGzipBytes: 4 * kibibyte,
  },
  {
    label: 'Shared private peer picker JavaScript',
    pattern: /^PrivatePeerExplorer-.+\.js$/,
    // An opt-in MagicDNS target stays separate from the assigned route IP.
    maxRawBytes: 9.75 * kibibyte,
    maxGzipBytes: 3.75 * kibibyte,
  },
  {
    label: 'Offline website review JavaScript',
    pattern: /^SecurityOfflineReview-.+\.js$/,
    maxRawBytes: 6.25 * kibibyte,
    maxGzipBytes: 2.8 * kibibyte,
  },
  {
    label: 'Session activity JavaScript',
    pattern:
      /^(?:ActivityDrawer|OperationHistory|OperationHistoryControl|operation-receipts)-.+\.js$/,
    mode: 'aggregate',
    // Includes the global drawer, live counts and filtering as well as the inline view.
    requiredMembers: [/^ActivityDrawer-.+\.js$/, /^operation-receipts-.+\.js$/],
    maxRawBytes: 9 * kibibyte,
    maxGzipBytes: 4.25 * kibibyte,
  },
  {
    label: 'Networking family additions CSS',
    pattern:
      /^(?:NetworkDiagnostics|http-tools|snapshot-comparison|PacketReconstruction|PublishingWorkbench|CloudflareOperations|NetBirdWorkbench|CapnpAdvancedPanel|OperationHistory)-.+\.css$/,
    mode: 'aggregate',
    requiredMembers: [
      /^NetworkDiagnostics-.+\.css$/,
      /^http-tools-.+\.css$/,
      /^snapshot-comparison-.+\.css$/,
      /^PacketReconstruction-.+\.css$/,
      /^PublishingWorkbench-.+\.css$/,
      /^CloudflareOperations-.+\.css$/,
      /^NetBirdWorkbench-.+\.css$/,
      /^CapnpAdvancedPanel-.+\.css$/,
      /^OperationHistory-.+\.css$/,
    ],
    // Includes the responsive activity filters (14,611 / 5,258 for the family).
    maxRawBytes: 14.5 * kibibyte,
    maxGzipBytes: 5.25 * kibibyte,
  },
  {
    label: 'Extensions workspace JavaScript',
    pattern: /^Extensions-.+\.js$/,
    maxRawBytes: 12 * kibibyte,
    maxGzipBytes: 5 * kibibyte,
  },
  {
    label: 'Extensions workspace CSS',
    pattern: /^Extensions-.+\.css$/,
    // Responsive store cards, status and filter controls. Updates styles shrink below.
    maxRawBytes: 4.75 * kibibyte,
    maxGzipBytes: 1.5 * kibibyte,
  },
  // Updates is lazy; the version shortcut uses the shell's own HTML.
  {
    label: 'Update workspace JavaScript',
    pattern: /^Updates-.+\.js$/,
    maxRawBytes: 9 * kibibyte,
    maxGzipBytes: 3.5 * kibibyte,
  },
  {
    label: 'Update workspace CSS',
    pattern: /^Updates-.+\.css$/,
    maxRawBytes: 3 * kibibyte,
    maxGzipBytes: 1 * kibibyte,
  },
  {
    label: 'AI agent workspace JavaScript',
    pattern: /^AgentWorkbench-.+\.js$/,
    maxRawBytes: 14 * kibibyte,
    maxGzipBytes: 5 * kibibyte,
  },
  {
    label: 'AI agent workspace CSS',
    pattern: /^AgentWorkbench-.+\.css$/,
    maxRawBytes: 6 * kibibyte,
    maxGzipBytes: 2 * kibibyte,
  },
  {
    label: 'Saved HTTP request library JavaScript',
    pattern: /^HTTPRequestLibrary-.+\.js$/,
    maxRawBytes: 7 * kibibyte,
    maxGzipBytes: 3 * kibibyte,
  },
  {
    label: 'Packet inspection JavaScript',
    pattern: /^PacketWorkbench-.+\.js$/,
    maxRawBytes: 14 * kibibyte,
    maxGzipBytes: 5 * kibibyte,
  },
  {
    label: 'Packet report JavaScript',
    pattern: /^PacketReportView-.+\.js$/,
    maxRawBytes: 8 * kibibyte,
    maxGzipBytes: 3 * kibibyte,
  },
  {
    label: 'complete packet inspection JavaScript',
    pattern:
      /^(?:PacketWorkbench|PacketReportView|packet-api|packet-analysis|listener-handoff)-.+\.js$/,
    mode: 'aggregate',
    maxRawBytes: 21 * kibibyte,
    maxGzipBytes: 8 * kibibyte,
  },
  {
    label: 'Cap’n Proto workspace JavaScript',
    pattern: /^CapnpWorkbench-.+\.js$/,
    maxRawBytes: 16 * kibibyte,
    maxGzipBytes: 6 * kibibyte,
  },
  {
    label: 'Home workspace JavaScript',
    pattern: /^Dashboard-.+\.js$/,
    // More shortcuts, two network draft types and the compact launch-target client.
    maxRawBytes: 7 * kibibyte,
    maxGzipBytes: 3 * kibibyte,
  },
  {
    label: 'Home first view',
    // Expanded to include all transitive static JS imports in runBundleBudgetCheck.
    pattern: /^(?:Dashboard|index)-.+\.(?:css|js)$/,
    mode: 'aggregate',
    requiredMembers: [/^Dashboard-.+\.js$/, /^Dashboard-.+\.css$/, /^index-.+\.css$/],
    maxRawBytes: 460 * kibibyte,
    maxGzipBytes: 134 * kibibyte,
  },
  {
    label: 'Tailscale workspace JavaScript',
    pattern: /^TailnetWorkbench-.+\.js$/,
    maxRawBytes: 15 * kibibyte,
    maxGzipBytes: 5 * kibibyte,
  },
  {
    label: 'shared entry JavaScript',
    pattern: /^index-.+\.js$/,
    maxRawBytes: 320 * kibibyte,
    maxGzipBytes: 105 * kibibyte,
  },
  {
    label: 'console framework core JavaScript',
    pattern: /^console-core-.+\.js$/,
    // React, Router, Lucide's factory, and the tiny shared runtime are already required at start.
    maxRawBytes: 268 * kibibyte,
    maxGzipBytes: 89 * kibibyte,
  },
  {
    label: 'shared route icons JavaScript',
    pattern: /^console-icons-.+\.js$/,
    // Reused route icons share one lazy request; feature-only icons remain in their route chunks.
    maxRawBytes: 6 * kibibyte,
    maxGzipBytes: 3 * kibibyte,
  },
  {
    label: 'initial console JavaScript',
    pattern:
      /^(?:index|console-core|console-icons|rolldown-runtime|circle-alert|loader-circle|chevron-right)-.+\.js$/,
    mode: 'aggregate',
    // Bound the actual startup graph as well as each named chunk above.
    maxRawBytes: 340 * kibibyte,
    maxGzipBytes: 108 * kibibyte,
  },
  {
    label: 'gRPC workspace JavaScript',
    pattern: /^App-.+\.js$/,
    // Graph actions on the draft, catalog and repeat run share a lazy viewer.
    maxRawBytes: 117 * kibibyte,
    maxGzipBytes: 32 * kibibyte,
  },
  {
    label: 'HTTP workspace JavaScript',
    pattern: /^HTTPRoute-.+\.js$/,
    // OpenAPI import remains behind independent lazy parser/UI chunks. The
    // measured base route is 54.68 KiB / 16.35 KiB gzip; retain tight headroom.
    maxRawBytes: 56 * kibibyte,
    maxGzipBytes: 17 * kibibyte,
  },
  {
    label: 'event stream workspace JavaScript',
    pattern: /^EventStreamWorkbench-.+\.js$/,
    maxRawBytes: 10 * kibibyte,
    maxGzipBytes: 4 * kibibyte,
  },
  {
    label: 'port scanner JavaScript',
    pattern: /^PortScanner-.+\.js$/,
    // Includes bounded browser draft and observation recovery.
    maxRawBytes: 44 * kibibyte,
    maxGzipBytes: 14 * kibibyte,
  },
  {
    label: 'scan dialog JavaScript',
    pattern: /^ScanTargetDialog-.+\.js$/,
    maxRawBytes: 15 * kibibyte,
    maxGzipBytes: 5 * kibibyte,
  },
  {
    label: 'console CSS',
    pattern: /^index-.+\.css$/,
    // Shared navigation, responsive workspace grammar and recoverable route states.
    // September UI review: 156,669 raw / 28,912 gzip; see guides/ui-overhaul-2026-09.md.
    maxRawBytes: 155 * kibibyte,
    maxGzipBytes: 29 * kibibyte,
  },
  // Network diagnostics stay dependency-free and route-lazy. Budget every lazy stage together so
  // moving code between the shell, local scan, topology canvas, and shared model cannot hide growth.
  {
    label: 'network workbench shell JavaScript',
    pattern: /^NetworkWorkbench-.+\.js$/,
    maxRawBytes: 64 * kibibyte,
    maxGzipBytes: 20 * kibibyte,
  },
  {
    label: 'network workbench JavaScript',
    pattern:
      /^(?:NetworkWorkbench|NetworkPathPanel|HopAttribution|ip-attribution|LocalNetworkPanel|TopologyCanvas|network-model|bounded-response)-.+\.js$/,
    mode: 'aggregate',
    // Path controls now load only in the Path section. Include the optional IP
    // labels and shared validators in this aggregate: ~139 KiB raw / 44 KiB gzip.
    maxRawBytes: 144 * kibibyte,
    maxGzipBytes: 46 * kibibyte,
  },
  {
    label: 'network workbench CSS',
    pattern: /^NetworkWorkbench-.+\.css$/,
    maxRawBytes: 34 * kibibyte,
    maxGzipBytes: 6 * kibibyte,
  },
  {
    label: 'Nearby devices inventory JavaScript',
    pattern: /^LocalNetworkInventory-.+\.js$/,
    // Address filter, mDNS clues and separate OS-route evidence.
    maxRawBytes: 11 * kibibyte,
    maxGzipBytes: 4 * kibibyte,
  },
  {
    label: 'selected device actions JavaScript',
    pattern: /^NetworkNodeActions-.+\.js$/,
    maxRawBytes: 3 * kibibyte,
    maxGzipBytes: 2 * kibibyte,
  },
  {
    label: 'Nearby devices inventory model JavaScript',
    pattern: /^local-network-inventory-.+\.js$/,
    maxRawBytes: 6 * kibibyte,
    maxGzipBytes: 3 * kibibyte,
  },
  {
    label: 'Nearby devices inventory CSS',
    pattern: /^LocalNetworkInventory-.+\.css$/,
    maxRawBytes: 4 * kibibyte,
    maxGzipBytes: 2 * kibibyte,
  },
  {
    label: 'measured hop map JavaScript',
    pattern: /^NetworkPathMap-.+\.js$/,
    // Interactive RTT chart, only after a trace.
    maxRawBytes: 6 * kibibyte,
    maxGzipBytes: 2.5 * kibibyte,
  },
  {
    label: 'approximate hop geography JavaScript',
    pattern: /^NetworkPathGeography-.+\.js$/,
    // Includes simplified offline land outlines; no map dependency or tile requests.
    maxRawBytes: 16 * kibibyte,
    maxGzipBytes: 7 * kibibyte,
  },
  {
    label: 'complete network evidence JavaScript',
    pattern:
      /^(?:NetworkWorkbench|NetworkPathPanel|NetworkPathMap|NetworkPathGeography|NetworkNodeActions|HopAttribution|ip-attribution|LocalNetworkPanel|LocalNetworkInventory|local-network(?:-inventory|-values)?|network-path(?:-api|-draft|-geography)?|TopologyCanvas|network-model|bounded-response|listener-handoff)-.+\.js$/,
    mode: 'aggregate',
    // Includes every new lazy evidence stage and shared model. The existing base
    // view budget stays above, so neither initial loading nor splitting hides growth.
    maxRawBytes: 190 * kibibyte,
    maxGzipBytes: 65.5 * kibibyte,
  },
  {
    label: 'complete network evidence CSS',
    pattern:
      /^(?:NetworkWorkbench|NetworkPathPanel|NetworkPathMap|NetworkPathGeography|HopAttribution|LocalNetworkPanel|LocalNetworkInventory)-.+\.css$/,
    mode: 'aggregate',
    maxRawBytes: 44 * kibibyte,
    maxGzipBytes: 9 * kibibyte,
  },
  {
    label: 'File downloader workspace JavaScript',
    pattern: /^Downloader-.+\.js$/,
    // Route and file composer now load in one step, formerly 27 + 3 KiB.
    maxRawBytes: 27 * kibibyte,
    maxGzipBytes: 9 * kibibyte,
  },
  {
    label: 'File downloader workspace CSS',
    pattern: /^Downloader-.+\.css$/,
    maxRawBytes: 10 * kibibyte,
    maxGzipBytes: 3 * kibibyte,
  },
  {
    label: 'Media downloader, link detection and browser setup JavaScript',
    pattern: /^(?:MediaDownloader|download-source|BrowserCapture)-.+\.js$/,
    mode: 'aggregate',
    requiredMembers: [
      /^MediaDownloader-.+\.js$/,
      /^download-source-.+\.js$/,
      /^BrowserCapture-.+\.js$/,
    ],
    maxRawBytes: 11 * kibibyte,
    maxGzipBytes: 4.75 * kibibyte,
  },
  {
    label: 'Media downloader and browser setup CSS',
    pattern: /^(?:MediaDownloader|BrowserCapture)-.+\.css$/,
    mode: 'aggregate',
    requiredMembers: [/^MediaDownloader-.+\.css$/, /^BrowserCapture-.+\.css$/],
    maxRawBytes: 3 * kibibyte,
    maxGzipBytes: 2 * kibibyte,
  },
  {
    label: 'Shared Files workflow JavaScript',
    pattern: /^use-transfer-progress-.+\.js$/,
    maxRawBytes: 5 * kibibyte,
    maxGzipBytes: 2 * kibibyte,
  },
  {
    label: 'Shared Files layout CSS',
    pattern: /^use-transfer-progress-.+\.css$/,
    maxRawBytes: 6 * kibibyte,
    maxGzipBytes: 2 * kibibyte,
  },
  {
    label: 'Downloader advanced-options CSS',
    pattern: /^downloader-advanced-.+\.css$/,
    maxRawBytes: 4 * kibibyte,
    maxGzipBytes: 2 * kibibyte,
  },
  {
    label: 'Inspect for Desktop JavaScript',
    pattern: /^Desktop-.+\.js$/,
    maxRawBytes: 19 * kibibyte,
    maxGzipBytes: 7 * kibibyte,
  },
  {
    label: 'Inspect for Desktop CSS',
    pattern: /^Desktop-.+\.css$/,
    maxRawBytes: 6 * kibibyte,
    maxGzipBytes: 2 * kibibyte,
  },
  {
    label: 'Security workspace JavaScript',
    pattern: /^Security-.+\.js$/,
    maxRawBytes: 36 * kibibyte,
    maxGzipBytes: 10 * kibibyte,
  },
  {
    label: 'Security evidence-report JavaScript',
    pattern: /^WebsiteEvidenceReport-.+\.js$/,
    maxRawBytes: 12 * kibibyte,
    maxGzipBytes: 4 * kibibyte,
  },
  {
    label: 'Security workspace CSS',
    pattern: /^Security-.+\.css$/,
    maxRawBytes: 22 * kibibyte,
    maxGzipBytes: 5 * kibibyte,
  },
  {
    label: 'This Device workspace JavaScript',
    pattern: /^ThisPC-.+\.js$/,
    maxRawBytes: 58 * kibibyte,
    maxGzipBytes: 17 * kibibyte,
  },
  {
    label: 'This Device benchmark engine JavaScript',
    pattern: /^speedtest-.+\.js$/,
    maxRawBytes: 64 * kibibyte,
    maxGzipBytes: 18 * kibibyte,
  },
  {
    label: 'This Device sockets JavaScript',
    pattern: /^SocketsPanel-.+\.js$/,
    maxRawBytes: 10 * kibibyte,
    maxGzipBytes: 4 * kibibyte,
  },
  {
    label: 'complete This Device views JavaScript',
    pattern: /^(?:ThisPC|SocketsPanel|StatusFact|radio|listener-handoff)-.+\.js$/,
    mode: 'aggregate',
    // The separately budgeted benchmark engine is fetched only for that operation.
    maxRawBytes: 62 * kibibyte,
    maxGzipBytes: 19 * kibibyte,
  },
  {
    label: 'This Device workspace CSS',
    pattern: /^ThisPC-.+\.css$/,
    maxRawBytes: 24 * kibibyte,
    maxGzipBytes: 5 * kibibyte,
  },
  {
    label: 'Tunnels workspace JavaScript',
    pattern: /^Tunnels-.+\.js$/,
    // The route owns bounded API normalization, real host/setup evidence,
    // confirmed service actions, and workbench handoffs without a new state
    // or UI library. The verified state-aware baseline is 55,430 raw /
    // 14,555 gzip bytes; route planning is budgeted separately below.
    maxRawBytes: 58 * kibibyte,
    maxGzipBytes: 16 * kibibyte,
  },
  {
    label: 'Tunnels route planner JavaScript',
    pattern: /^RoutePlanner-.+\.js$/,
    // Loaded only when an operator opens the browser-only draft workflow.
    maxRawBytes: 8 * kibibyte,
    maxGzipBytes: 3 * kibibyte,
  },
  {
    label: 'Tunnels route model JavaScript',
    pattern: /^route-plan-.+\.js$/,
    // Shared pure validation/serialization stays small and independently visible.
    maxRawBytes: 3 * kibibyte,
    maxGzipBytes: 2 * kibibyte,
  },
  {
    label: 'Tunnels workspace CSS',
    pattern: /^Tunnels-.+\.css$/,
    // The verified real-host setup/control workspace is 45.96 KiB /
    // 7.14 KiB gzip and remains isolated in the route-lazy stylesheet.
    maxRawBytes: 48 * kibibyte,
    maxGzipBytes: 8 * kibibyte,
  },
  {
    label: 'suite shell pages CSS',
    pattern: /^suite-pages-.+\.css$/,
    maxRawBytes: 12 * kibibyte,
    maxGzipBytes: 3 * kibibyte,
  },
  {
    label: 'Settings workspace CSS',
    pattern: /^Settings-.+\.css$/,
    // Host controls, directory picker and vertical sections measure about 14 KiB raw.
    // This stylesheet remains route-lazy; startup and gzip caps are unchanged.
    maxRawBytes: 15 * kibibyte,
    maxGzipBytes: 3 * kibibyte,
  },
  // Downloader, Security, This Device, and Tunnels are route-lazy: none is transferred when Home
  // or another workbench opens. Keep their own budgets tight,
  // preserve the existing shared-entry ceiling above, and bound the installed
  // suite separately so adding a module cannot hide in code splitting.
  {
    label: 'all console JavaScript',
    pattern: /\.js$/,
    mode: 'aggregate',
    // September overhaul: bounded HTTP draft recovery, JSON formatting, protocol help,
    // and lazy TanStack fuzzy search measure 952,474 raw / 292,382 gzip bytes.
    // Search no longer enters the startup graph. Keep the startup budgets unchanged.
    // WebSocket/SSE adds a separately lazy 8.7 KiB / 3.4 KiB gzip route.
    // Keep all lazy tools counted, including the shared lightweight pagination helper.
    // Optional Nmap adds 8.2 KiB raw / 3.1 KiB gzip, wholly route-lazy.
    // Installed Tailscale workflows add 13.5 KiB / 4.3 KiB gzip, route-lazy.
    // Website path plan, TLS failure metadata, safe target memory and name handoffs
    // bring the measured aggregate to 1,056,816 raw / 329,045 gzip bytes.
    // Cap’n Proto adds 12.4 KiB / 4.4 KiB gzip. Home is now route-lazy too,
    // avoiding its API and rendering modules when another tool is opened.
    // Measured all-route total: 1,079,728 raw / 340,349 gzip; startup caps unchanged.
    // Includes the lazy packet reader UI (~13 KiB raw / 4.5 KiB gzip).
    // Native settings sections and truthful gRPC clipboard results: 1,106,550 raw / 350,226 gzip.
    // Local agent setup/activity adds a ~11 KiB route and reuses the HTTP response panel.
    // No model runtime, polling in other routes, or additional startup dependency.
    // Navigation resume and searchable roadmap: 1,125,024 raw / 370,820 gzip.
    // Nearby inventory, service advertisements, logical/geographic maps, website
    // handoffs and packet conversations expand the installed feature set. Measured
    // September 27 with pinned Bun 1.3.10: 1,196,780 raw / 398,463 gzip bytes before
    // the logical-map split. These features have individual and complete-journey
    // caps above. All existing startup and base-view ceilings remain unchanged.
    // October pinned-Bun baseline: 1,185,617 raw / 396,342 gzip. Final family
    // build: 1,331,085 raw / 454,213 gzip (+145,468 / 57,871). This measured
    // allocation includes protocol evidence, strict cURL decoding, rollback
    // recovery and all named lazy views, with no new frontend runtime dependency.
    // It exceeds the initial provisional 128/40 KiB estimate; the owner requested
    // the full family/roadmap. Admission is bounded here, with <18 KiB raw spare,
    // every asset counted, and original startup/base-workbench ceilings intact.
    // October 23: the requested20-entry optional library, client-format setup,
    // and workflow repairs measure 1,371,420 /473,640 (+40,335 /19,427).
    // Every pack has an individual cap and the complete lazy journey is capped.
    // Original startup, Home, HTTP/gRPC and shared/base CSS ceilings remain fixed.
    // The separately capped local-transfer route adds at most 12/5 KiB raw/gzip.
    // Media adds a separately capped 18 KiB view and 3 KiB mode switch.
    // The expanded Extensions and Downloader views measure 1,434,888 raw /
    // 495,127 gzip bytes across the suite. Startup caps stay fixed.
    // December dependency refresh: 1,449,742 raw bytes. The new benchmark
    // engine adds 8,800 bytes and still loads only when a run is started.
    // v0.9: drafts and response search, peer explorer, integrity handoff, offline
    // review and the roadmap bring all routes to ~1,499,000 raw / 511,000 gzip.
    // Home including CSS is now independently capped below the v0.8 first view.
    maxRawBytes: 1517 * kibibyte,
    // v0.10: page selection, paste/drop detection and tab capture setup add
    // ~1.6 KiB gzip across lazy routes. The helper runs only in its own popup.
    // Store search ranking, install feedback and one-click updates bring all
    // console scripts to 514,776 gzip bytes. Startup caps stay fixed.
    // Inspect for Desktop adds a lazy 18.4 KB script. Total: 1,524,615 / 521,582.
    // Graph and entry points: ~7.4 KB gzip across lazy routes. No change to Home.
    // Protocol drafts, device filters, selectable RTT and country maps and three
    // extension guides add ~3.5 KB gzip. Home and startup ceilings stay fixed.
    maxGzipBytes: 521 * kibibyte,
  },
  {
    label: 'all console CSS',
    pattern: /\.css$/,
    mode: 'aggregate',
    // The stable shared stylesheet remains independently capped above; the
    // aggregate includes every route-lazy feature stylesheet. The Tunnels
    // slice moves the measured suite baseline to 298,722 raw / 53,806 gzip
    // bytes; keep small explicit headroom without hiding route growth.
    // Complete UI normalization: 342,940 raw / 67,296 gzip across every route.
    // No dependency added; startup JS limits remain unchanged.
    // Pinned-Bun baseline 364,765 raw / 73,711 gzip; family 379,499 / 79,075.
    // Growth 14,734 / 5,364 covers lazy evidence/forms and accessible mobile
    // scrolling. Shared and existing base CSS caps stay fixed.
    // Twenty-entry library/detail and mobile access:384,591 raw (+5,092).
    // Local transfer and Downloader CSS are independently capped above.
    // Media and its mode switch add at most 5/2 KiB, independently capped.
    // Responsive extension filters and download recovery bring the suite to 400,238 raw bytes.
    // Splitting protocol styles reduces Home CSS by 39 KB. All lazy workspaces,
    // including peer and file review, now measure 404,985 raw / 86,068 gzip.
    // Desktop's responsive process and tab views bring CSS to 407,613 / 88,043.
    // Only opening a graph fetches its stylesheet.
    maxRawBytes: 404 * kibibyte,
    maxGzipBytes: 88 * kibibyte,
  },
];

export function evaluateBundleBudgets(assets: BundleAsset[], budgets: BundleBudget[]): string[] {
  const violations: string[] = [];

  for (const budget of budgets) {
    const matcher = new RegExp(budget.pattern.source, budget.pattern.flags);
    const matches = assets.filter((candidate) => {
      matcher.lastIndex = 0;
      return matcher.test(candidate.name);
    });
    if (matches.length === 0) {
      violations.push(`${budget.label}: no matching asset`);
      continue;
    }
    for (const required of budget.requiredMembers ?? []) {
      if (!matches.some((asset) => new RegExp(required.source, required.flags).test(asset.name)))
        violations.push(`${budget.label}: missing required member ${required.source}`);
    }
    if (budget.mode !== 'aggregate' && matches.length !== 1) {
      violations.push(`${budget.label}: expected one matching asset, found ${matches.length}`);
      continue;
    }
    const measured =
      budget.mode === 'aggregate'
        ? matches.reduce(
            (total, asset) => ({
              rawBytes: total.rawBytes + asset.rawBytes,
              gzipBytes: total.gzipBytes + asset.gzipBytes,
            }),
            { rawBytes: 0, gzipBytes: 0 }
          )
        : matches[0];
    if (measured.rawBytes > budget.maxRawBytes) {
      violations.push(
        `${budget.label}: ${measured.rawBytes} raw bytes exceeds ${budget.maxRawBytes}`
      );
    }
    if (measured.gzipBytes > budget.maxGzipBytes) {
      violations.push(
        `${budget.label}: ${measured.gzipBytes} gzip bytes exceeds ${budget.maxGzipBytes}`
      );
    }
  }

  return violations;
}

export async function measureBundleDirectory(directory: string): Promise<BundleAsset[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const assetNames = entries
    .filter((entry) => entry.isFile() && /\.(?:css|js)$/.test(entry.name))
    .map((entry) => entry.name)
    .sort((left, right) => left.localeCompare(right));

  return Promise.all(
    assetNames.map(async (name) => {
      const content = await readFile(join(directory, name));
      return {
        name,
        rawBytes: content.byteLength,
        gzipBytes: gzipSync(content, { level: 9 }).byteLength,
      };
    })
  );
}

export async function runBundleBudgetCheck(
  directory: string,
  budgets: BundleBudget[] = consoleBundleBudgets,
  output: (line: string) => void = console.log
): Promise<number> {
  const assets = await measureBundleDirectory(directory);
  for (const asset of assets) {
    output(`${asset.name}: ${asset.rawBytes} raw bytes / ${asset.gzipBytes} gzip bytes`);
  }

  // Follow HTML modulepreloads and emitted static ESM imports. Lazy imports are
  // excluded; a new eager helper cannot evade startup accounting by its name.
  const effectiveBudgets: BundleBudget[] = [];
  for (const budget of budgets) {
    const home = budget.label === 'Home first view';
    if (!home && budget.label !== 'initial console JavaScript') {
      effectiveBudgets.push(budget);
      continue;
    }
    const extra = home ? assets.filter(({ name }) => budget.pattern.test(name)) : [];
    const names = await startupAssetNames(
      directory,
      extra.map(({ name }) => name)
    );
    const pattern = new RegExp(
      `^(?:${[...names].map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`
    );
    effectiveBudgets.push({ ...budget, pattern });
  }
  const violations = evaluateBundleBudgets(assets, effectiveBudgets);
  if (violations.length > 0) {
    output(`Bundle budget FAILED: ${violations.join('; ')}`);
    return 1;
  }

  output('Bundle budget OK.');
  return 0;
}

export function staticJavaScriptImports(source: string): string[] {
  return [
    ...source.matchAll(
      /(?:^|[;\n]|\*\/)\s*(?:import|export)\s*(?!\s*\()(?:[^;]*?\bfrom\s*)?["']\.\/([^"']+\.js)["']/g
    ),
  ].map((match) => match[1]);
}

export async function startupAssetNames(
  directory: string,
  extra: string[] = []
): Promise<Set<string>> {
  const html = await readFile(join(directory, '..', 'index.html'), 'utf8');
  const pending = [...html.matchAll(/(?:src|href)=["']\.?\/assets\/([^"']+\.js)["']/g)].map(
    (match) => match[1]
  );
  if (!pending.some((name) => /^index-.+\.js$/.test(name)))
    throw new Error('Missing console startup index JavaScript in emitted HTML');
  pending.push(...extra);
  const result = new Set<string>();
  while (pending.length > 0) {
    const name = pending.pop();
    if (!name) continue;
    if (result.has(name)) continue;
    if (name.includes('/') || name.includes('\\'))
      throw new Error('Unexpected nested startup asset');
    result.add(name);
    if (name.endsWith('.css')) continue;
    pending.push(...staticJavaScriptImports(await readFile(join(directory, name), 'utf8')));
  }
  return result;
}

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const defaultAssetDirectory = resolve(
  scriptDirectory,
  '..',
  'internal',
  'resources',
  'app',
  'dist',
  'assets'
);

if (import.meta.main) {
  const directory = process.argv[2] ? resolve(process.argv[2]) : defaultAssetDirectory;
  process.exitCode = await runBundleBudgetCheck(directory);
}
