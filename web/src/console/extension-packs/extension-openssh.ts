import type { ExtensionPack } from '../extension-pack';

const extension = {
  tool: 'ssh client',
  download: 'https://www.openssh.org/portable.html',
  guide:
    'https://learn.microsoft.com/en-us/windows-server/administration/openssh/openssh_install_firstuse',
  setup: {
    windows: 'Enable the OpenSSH Client optional feature.',
    darwin: 'Use the built-in ssh client.',
    linux: 'Install the OpenSSH client.',
  },
  afterSetup: 'Set the account and host in your SSH client.',
  notes: ['The example connects your loopback port to the remote host’s loopback service.'],
  commands: [
    {
      label: 'Example: local-only HTTP forward',
      text: 'ssh -N -L 127.0.0.1:8080:127.0.0.1:8080 user@example.test',
    },
  ],
  endpoint: {
    url: 'http://127.0.0.1:8080/',
    notice: 'Start the forward and confirm its local port.',
  },
} satisfies ExtensionPack;

export default extension;
