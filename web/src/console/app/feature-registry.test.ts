import { describe, expect, it } from 'vitest';
import pages from '@/site/public-pages.json';
import { commandDestinationFeatures } from './feature-commands';
import {
  destinationForPath,
  destinations,
  featureForPath,
  featureRegistry,
  getCompatibilityRouteTargets,
  homeEntryFeatures,
  inspectEntryFeatures,
} from './feature-registry';
import { handoffDraftKinds, handoffKinds } from './handoff-types';
import {
  currentSourceCapabilityIndex,
  currentSourceFeatures,
  handoffDestinationRoutes,
  releaseCapabilities,
  stableReleaseFeatures,
} from './release-capabilities';

const publicDocsSlugs = new Set(pages.pages.map((page) => page.slug));

describe('feature registry', () => {
  it('owns the six permanent destinations in deterministic product order', () => {
    expect(destinations.map((destination) => destination.id)).toEqual([
      'home',
      'inspect',
      'network',
      'extensions',
      'files',
      'settings',
    ]);
    expect(destinations.map((destination) => destination.order)).toEqual([10, 20, 30, 40, 50, 60]);
    expect(destinations.map(({ route }) => route)).toEqual([
      '/',
      '/protocols',
      '/network',
      '/extensions',
      '/downloader',
      '/settings',
    ]);
    expect(destinations.map(({ label }) => label)).toEqual([
      'Home',
      'Inspect',
      'Network',
      'Extensions',
      'Files',
      'Settings',
    ]);
  });

  it('maps every canonical feature, alias, and trailing slash to exactly one owner', () => {
    for (const feature of featureRegistry) {
      for (const pathname of [feature.route, `${feature.route}/`]) {
        expect(featureForPath(pathname)?.id).toBe(feature.id);
        expect(destinationForPath(pathname)?.id).toBe(feature.destination);
      }
      if ('compatibilityRoutes' in feature) {
        for (const alias of feature.compatibilityRoutes) {
          for (const pathname of [alias, `${alias}/`]) {
            expect(featureForPath(pathname)?.id).toBe(feature.id);
            expect(destinationForPath(pathname)?.id).toBe(feature.destination);
          }
        }
      }
    }

    expect(featureForPath('/networking')).toBeUndefined();
    expect(featureForPath('/protocols-extra')).toBeUndefined();
    expect(featureForPath('/network/path/extra')).toBeUndefined();
    expect(destinationForPath('/not-a-route')).toBeUndefined();
  });

  it('keeps feature IDs, canonical paths, aliases, and ordering unique', () => {
    const compatibilityRouteTargets = getCompatibilityRouteTargets();
    const ids = featureRegistry.map((feature) => feature.id);
    const routes = featureRegistry.map((feature) => feature.route);
    const routeSet = new Set<string>(routes);
    const orders = featureRegistry.map((feature) => feature.order);
    const aliases = compatibilityRouteTargets.map(({ route }) => route);

    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(routes).size).toBe(routes.length);
    expect(new Set(orders).size).toBe(orders.length);
    expect(new Set(aliases).size).toBe(aliases.length);
    expect(commandDestinationFeatures.map((feature) => feature.order)).toEqual([
      10, 20, 30, 40, 45, 47, 54, 55, 60, 65, 66, 67, 70, 80, 90, 100, 110, 115, 120, 122, 125, 128,
      130, 140, 150, 155, 156, 160,
    ]);
    expect(aliases.every((alias) => !routeSet.has(alias))).toBe(true);
  });

  it('maps every compatibility path to an existing canonical feature', () => {
    const compatibilityRouteTargets = getCompatibilityRouteTargets();
    expect(compatibilityRouteTargets).toEqual([
      { route: '/grpc', target: '/protocols/grpc' },
      { route: '/http', target: '/protocols/http' },
      { route: '/routes', target: '/network/route' },
      { route: '/downloads', target: '/downloader' },
    ]);
    expect(
      compatibilityRouteTargets.every(({ target }) =>
        featureRegistry.some((feature) => feature.route === target)
      )
    ).toBe(true);
  });

  it('uses only published, canonical documentation slugs', () => {
    expect(releaseCapabilities.map(({ featureId }) => featureId).sort()).toEqual(
      featureRegistry.map(({ id }) => id).sort()
    );
    for (const capability of releaseCapabilities) {
      expect(pages.toolGuides[capability.featureId].split('#')[0]).toBe(`/${capability.docsSlug}/`);
      expect(featureRegistry.some((feature) => feature.id === capability.featureId)).toBe(true);
      expect(capability.docsSlug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
      expect(publicDocsSlugs.has(capability.docsSlug)).toBe(true);
    }
  });

  it('derives commands, Home entries, and Inspect entries from registry entries', () => {
    for (const surface of [homeEntryFeatures, inspectEntryFeatures]) {
      expect(surface.every((feature) => featureRegistry.includes(feature))).toBe(true);
    }
    for (const feature of commandDestinationFeatures) {
      expect(featureForPath(feature.route)?.id).toBe(feature.id);
      expect(featureForPath(feature.route)?.destination).toBe(feature.destination);
    }

    expect(commandDestinationFeatures.map((feature) => feature.command.label)).toEqual([
      'Open Home',
      'Open Inspect',
      'Open gRPC workbench',
      'Open HTTP workbench',
      'Open WebSocket and SSE',
      'Open Cap’n Proto',
      'Diagnose a connection',
      'Scan host ports',
      'Open next-hop route evidence',
      'Open Nmap scanner',
      'Open NetBird',
      'Inspect captured packets',
      'Trace a measured network path',
      'See nearby devices',
      'Open the network evidence map',
      'Open network history',
      'Open This Device',
      'Open Tailscale workbench',
      'Open Downloader',
      'Send files to a nearby device',
      'Open Extensions',
      'Share a local service',
      'Open Cloudflare tunnel operations',
      'Open Security evidence',
      'Open Settings',
      'Connect an AI agent',
      'Check for ProtoPeek updates',
      'Open product roadmap',
    ]);
    expect(homeEntryFeatures.map((feature) => feature.homeEntry.label)).toEqual([
      'Send an API request',
      'Trace a network path',
      'See nearby devices',
      'Check this device',
      'Add optional tools',
      'Download a file',
      'Send a local file',
      'Check a public website',
    ]);
    expect(inspectEntryFeatures.map((feature) => feature.label)).toEqual([
      'gRPC',
      'HTTP',
      'Event streams',
      'Cap’n Proto',
      'Security',
    ]);
    expect(featureRegistry.every((feature) => !('navigation' in feature))).toBe(true);
  });

  it('cannot promote planned entries into stable or current-source capability claims', () => {
    const fixture = [
      { id: 'stable', releaseStatus: 'stable' as const },
      { id: 'source', releaseStatus: 'source' as const },
      { id: 'planned', releaseStatus: 'planned' as const },
    ];

    expect(stableReleaseFeatures(fixture).map(({ id }) => id)).toEqual(['stable']);
    expect(currentSourceFeatures(fixture).map(({ id }) => id)).toEqual(['stable', 'source']);
    expect(releaseCapabilities.map((capability) => capability.releaseStatus)).not.toContain(
      'planned'
    );
  });

  it('keeps the handoff vocabulary limited to current unsent protocol drafts', () => {
    expect(handoffKinds).toEqual(['grpc-target-draft', 'http-url-draft']);
  });

  it('routes every typed draft to an accepting owner and records current producers', () => {
    for (const kind of handoffDraftKinds) {
      const owner = featureForPath(handoffDestinationRoutes[kind]);
      const capability = currentSourceCapabilityIndex.find(
        ({ featureId }) => featureId === owner?.id
      );
      expect(owner).toBeDefined();
      expect(capability?.accepts).toContain(kind);
    }

    const producedBy = (featureId: string) => {
      const capability = releaseCapabilities.find((entry) => entry.featureId === featureId);
      return capability && 'produces' in capability ? capability.produces : [];
    };
    expect(producedBy('grpc')).toEqual(['grpc-target-draft', 'http-url-draft']);
    expect(producedBy('network')).toEqual(['grpc-target-draft', 'http-url-draft']);
    expect(producedBy('this-pc')).toEqual([
      'grpc-target-draft',
      'http-url-draft',
      'next-hop-target-draft',
      'publish-origin-draft',
    ]);
    expect(producedBy('security')).toEqual(['path-target-draft']);
    expect(producedBy('network-diagnostics')).toEqual(['grpc-target-draft', 'http-url-draft']);
    expect(producedBy('tunnels')).toEqual(['grpc-target-draft', 'http-url-draft']);
    for (const id of ['overview', 'tailnet', 'netbird', 'network-diagnostics']) {
      const current = currentSourceCapabilityIndex.find(({ featureId }) => featureId === id);
      expect(current?.produces).toEqual([
        'grpc-target-draft',
        'http-url-draft',
        'next-hop-target-draft',
        'path-target-draft',
        ...(['tailnet', 'netbird'].includes(id) ? ['diagnostic-target-draft'] : []),
      ]);
      expect(producedBy(id)).not.toContain('path-target-draft');
    }
    expect(
      currentSourceCapabilityIndex.find(({ featureId }) => featureId === 'this-pc')?.produces
    ).toContain('diagnostic-target-draft');
    for (const feature of currentSourceCapabilityIndex) {
      expect(new Set(feature.produces).size).toBe(feature.produces.length);
      for (const kind of feature.produces) expect(handoffDestinationRoutes[kind]).toBeTruthy();
    }
  });
});
