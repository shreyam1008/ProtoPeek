import type { ExtensionPack } from '../extension-pack';

const extension = {
  tool: 'netbird',
  download: 'https://docs.netbird.io/get-started/install',
  guide: 'https://docs.netbird.io/manage/peers/peer-management',
  setup: {
    windows: 'Install NetBird and its Windows service.',
    darwin: 'Install the NetBird client and daemon.',
    linux: 'Install the NetBird package.',
  },
  afterSetup: 'Sign in with the NetBird client.',
  notes: ['Check daemon and peer status in the workbench.'],
} satisfies ExtensionPack;

export default extension;
