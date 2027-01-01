import { communityCatalog, communityExtension } from './community-catalog';
import { capabilityLabels, type ExtensionDefinition, extensionCatalog } from './extension-catalog';
import { type MediaPack, mediaPacks } from './media-packs';

export type LibraryEntry = {
  id: string;
  name: string;
  description: string;
  group: string;
  keywords: string;
  managed: boolean;
  guide?: ExtensionDefinition;
  media?: MediaPack;
};

// A tool with both a setup guide and a standalone package has just one row.
const integrations = extensionCatalog.map((guide) => ({
  ...guide,
  guide,
  description: guide.summary,
  keywords: `${capabilityLabels[guide.capability]} ${guide.id === 'tailscale' ? 'tailscout headscale magicdns taildrop vpn wireguard' : ''}`,
  managed: ['cloudflared', 'aria2'].includes(guide.id) || !!communityExtension(guide.id),
}));
export const library: LibraryEntry[] = [
  ...integrations.filter(({ managed }) => managed),
  ...mediaPacks.map((media) => ({
    ...media,
    media,
    managed: true,
    group: 'Media',
    keywords: `${media.keywords} download`,
  })),
  ...communityCatalog
    .filter(({ id }) => !integrations.some((guide) => guide.id === id))
    .map((entry) => ({ ...entry, managed: true, keywords: 'cli terminal' })),
  ...integrations.filter(({ managed }) => !managed),
];

export const managedIds = library.filter(({ managed }) => managed).map(({ id }) => id);

export function matchesTool(entry: LibraryEntry, tokens: string[]) {
  const text =
    `${entry.id} ${entry.name} ${entry.group} ${entry.description} ${entry.keywords} ${entry.managed ? 'get manage uninstall remove' : 'setup'}`.toLowerCase();
  return tokens.every((token) => text.includes(token));
}
