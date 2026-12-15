import type { ExtensionPack } from '../extension-pack';

const extension = {
  tool: 'aria2c',
  download: 'https://github.com/aria2/aria2/releases/latest',
  guide: 'https://aria2.github.io/',
  setup: {
    windows: 'Included on x64. Lite builds can use Get or the offline ZIP.',
    darwin: 'Install aria2 with your package manager.',
    linux: 'Included on x64, arm64 and x86 in standard builds.',
  },
  afterSetup: 'Start a download. Files checks the configured engine, PATH, then its companion.',
  notes: ['Removing the cache keeps the embedded engine.'],
} satisfies ExtensionPack;

export default extension;
