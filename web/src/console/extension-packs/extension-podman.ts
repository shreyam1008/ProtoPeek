import type { ExtensionPack } from '../extension-pack';

const extension = {
  tool: 'podman CLI',
  download: 'https://podman.io/docs/installation',
  guide: 'https://docs.podman.io/en/latest/markdown/podman-port.1.html',
  setup: {
    windows: 'Install Podman and set up its WSL2 machine.',
    darwin: 'Install Podman and initialize its VM.',
    linux: 'Install Podman and configure rootless operation if needed.',
  },
  afterSetup: 'Start the container in Podman, then check its port.',
  notes: ['Use the loopback host port, which can differ from the guest port.'],
  commands: [
    {
      label: 'Example: inspect existing mapped ports',
      text: 'podman port example-container',
    },
  ],
  endpoint: {
    url: 'http://127.0.0.1:8080/',
    notice: 'Confirm the mapped host port.',
  },
} satisfies ExtensionPack;

export default extension;
