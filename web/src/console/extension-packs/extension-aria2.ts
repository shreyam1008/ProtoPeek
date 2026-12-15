import type { ExtensionPack } from '../extension-pack';

const extension = {
  tool: 'aria2c',
  download: 'https://github.com/aria2/aria2/releases/latest',
  guide: 'https://aria2.github.io/',
  setup: {
    windows: 'Standard x64 builds include aria2. Start a download in Files to use it.',
    darwin: 'Install aria2 with your package manager.',
    linux: 'Standard x64, arm64 and x86 builds include aria2. Start a download in Files to use it.',
  },
  afterSetup:
    'Downloader checks your configured engine, PATH, then its companion. Lite builds can use system aria2c.',
  notes: [
    'Windows x64 lite builds can install here or use the offline ZIP.',
    'Checking status reads the cache. Installation and transfers are separate actions.',
  ],
} satisfies ExtensionPack;

export default extension;
