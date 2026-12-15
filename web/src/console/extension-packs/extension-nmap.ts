import type { ExtensionPack } from '../extension-pack';

const extension = {
  tool: 'nmap',
  download: 'https://nmap.org/download.html',
  guide: 'https://nmap.org/book/install.html',
  setup: {
    windows: 'Install Nmap and add its CLI to PATH.',
    darwin: 'Install Nmap for macOS and add it to PATH.',
    linux: 'Install the nmap package.',
  },
  afterSetup: 'Check the authorized scope before starting.',
  notes: ['Built-in TCP checks and offline XML import work without Nmap.'],
} satisfies ExtensionPack;

export default extension;
