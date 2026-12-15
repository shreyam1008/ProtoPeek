import type { ExtensionPack } from '../extension-pack';

const extension = {
  tool: 'dumpcap from Wireshark',
  download: 'https://www.wireshark.org/download.html',
  guide: 'https://wiki.wireshark.org/CaptureSetup/CapturePrivileges',
  setup: {
    windows: 'Install dumpcap and Npcap. Choose capture permissions.',
    darwin: 'Install Wireshark and ChmodBPF.',
    linux: 'Install dumpcap and configure capture-group access.',
  },
  afterSetup: 'Open Live capture to check interfaces and permissions.',
  notes: ['Offline reading needs no driver. Captured data can be private.'],
} satisfies ExtensionPack;

export default extension;
