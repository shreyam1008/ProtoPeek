import type { FeatureId, FeatureRoute } from './feature-registry';
import type { HandoffKind } from './handoff-types';

export type ReleaseStatus = 'stable' | 'source' | 'planned';

export type ReleaseCapability = {
  featureId: FeatureId;
  releaseStatus: ReleaseStatus;
  docsSlug?: string;
  accepts?: readonly HandoffKind[];
  produces?: readonly HandoffKind[];
};

export const handoffDestinationRoutes = {
  'grpc-target-draft': '/protocols/grpc',
  'http-url-draft': '/protocols/http',
  'stream-url-draft': '/protocols/events',
  'capnp-target-draft': '/protocols/capnp',
  'diagnostic-target-draft': '/network/diagnostics',
  'next-hop-target-draft': '/network/route',
  'path-target-draft': '/network/path',
  'publish-origin-draft': '/tunnels',
} as const satisfies Record<HandoffKind, FeatureRoute>;

const serviceDrafts = [
  'grpc-target-draft',
  'http-url-draft',
  'next-hop-target-draft',
  'path-target-draft',
] as const;
const peerDrafts = [...serviceDrafts, 'diagnostic-target-draft'] as const;

export const releaseCapabilities = [
  {
    featureId: 'overview',
    releaseStatus: 'stable',
    docsSlug: 'open-a-service',
    produces: [...serviceDrafts, 'stream-url-draft', 'capnp-target-draft'],
  },
  { featureId: 'protocols', releaseStatus: 'stable', docsSlug: 'docs' },
  {
    featureId: 'grpc',
    releaseStatus: 'stable',
    docsSlug: 'grpc-workbench',
    accepts: ['grpc-target-draft'],
    produces: ['grpc-target-draft', 'http-url-draft'],
  },
  {
    featureId: 'http',
    releaseStatus: 'stable',
    docsSlug: 'http-workbench',
    accepts: ['http-url-draft'],
  },
  {
    featureId: 'events',
    releaseStatus: 'stable',
    docsSlug: 'event-streams',
    accepts: ['stream-url-draft'],
  },
  {
    featureId: 'capnp',
    releaseStatus: 'stable',
    docsSlug: 'capnp-workbench',
    accepts: ['capnp-target-draft'],
  },
  {
    featureId: 'network',
    releaseStatus: 'stable',
    docsSlug: 'network-workbench',
    produces: ['grpc-target-draft', 'http-url-draft'],
  },
  {
    featureId: 'network-route',
    releaseStatus: 'stable',
    docsSlug: 'route-evidence',
    accepts: ['next-hop-target-draft'],
    produces: ['path-target-draft'],
  },
  {
    featureId: 'this-pc',
    releaseStatus: 'stable',
    docsSlug: 'this-pc',
    produces: [
      'grpc-target-draft',
      'http-url-draft',
      'next-hop-target-draft',
      'publish-origin-draft',
      'diagnostic-target-draft',
    ],
  },
  {
    featureId: 'tunnels',
    releaseStatus: 'stable',
    docsSlug: 'cloudflare-tunnels',
    accepts: ['publish-origin-draft'],
    produces: ['grpc-target-draft', 'http-url-draft'],
  },
  {
    featureId: 'tailnet',
    releaseStatus: 'stable',
    docsSlug: 'tailscale-headscale',
    produces: peerDrafts,
  },
  {
    featureId: 'netbird',
    releaseStatus: 'stable',
    docsSlug: 'netbird-connection',
    produces: peerDrafts,
  },
  {
    featureId: 'network-diagnostics',
    releaseStatus: 'stable',
    docsSlug: 'network-diagnostics',
    accepts: ['diagnostic-target-draft'],
    produces: serviceDrafts,
  },
  { featureId: 'publishing', releaseStatus: 'stable', docsSlug: 'share-local-service' },
  {
    featureId: 'network-path',
    releaseStatus: 'stable',
    docsSlug: 'route-evidence',
    accepts: ['path-target-draft'],
    produces: ['next-hop-target-draft'],
  },
  { featureId: 'downloader', releaseStatus: 'stable', docsSlug: 'downloader' },
  { featureId: 'local-transfer', releaseStatus: 'stable', docsSlug: 'local-transfer' },
  { featureId: 'network-ports', releaseStatus: 'stable', docsSlug: 'network-workbench' },
  { featureId: 'network-local', releaseStatus: 'stable', docsSlug: 'network-workbench' },
  { featureId: 'network-map', releaseStatus: 'stable', docsSlug: 'network-snapshots' },
  { featureId: 'network-nmap', releaseStatus: 'stable', docsSlug: 'route-and-nmap-evidence' },
  { featureId: 'network-packets', releaseStatus: 'stable', docsSlug: 'pcap-reader' },
  { featureId: 'network-history', releaseStatus: 'stable', docsSlug: 'network-snapshots' },
  { featureId: 'desktop', releaseStatus: 'stable', docsSlug: 'inspect-desktop' },
  {
    featureId: 'security',
    releaseStatus: 'stable',
    docsSlug: 'security',
    produces: ['path-target-draft'],
  },
  { featureId: 'settings', releaseStatus: 'stable', docsSlug: 'settings' },
  { featureId: 'updates', releaseStatus: 'stable', docsSlug: 'settings' },
  { featureId: 'agents', releaseStatus: 'stable', docsSlug: 'ai-agents' },
  { featureId: 'extensions', releaseStatus: 'stable', docsSlug: 'extensions' },
  { featureId: 'roadmap', releaseStatus: 'stable', docsSlug: 'feature-roadmap' },
] as const satisfies readonly ReleaseCapability[];

export function stableReleaseFeatures<Capability extends Pick<ReleaseCapability, 'releaseStatus'>>(
  capabilities: readonly Capability[]
) {
  return capabilities.filter((capability) => capability.releaseStatus === 'stable');
}

export function currentSourceFeatures<Capability extends Pick<ReleaseCapability, 'releaseStatus'>>(
  capabilities: readonly Capability[]
) {
  return capabilities.filter((capability) => capability.releaseStatus !== 'planned');
}

export const stableReleaseCapabilityIndex =
  stableReleaseFeatures<ReleaseCapability>(releaseCapabilities);
export const currentSourceCapabilityIndex =
  currentSourceFeatures<ReleaseCapability>(releaseCapabilities);
