import type { ExtensionPack } from '../extension-pack';

const extension = {
  tool: 'caddy',
  download: 'https://caddyserver.com/docs/install',
  guide: 'https://caddyserver.com/docs/api',
  setup: 'Get Caddy above or use an installation on PATH.',
  afterSetup: 'Start Caddy to check upstreams via the local admin API.',
  notes: ['Keep the admin port and upstream addresses private.'],
  commands: [
    {
      label: 'Check the managed Caddy version',
      text: 'pp extensions run caddy version',
    },
    {
      label: 'Check a Caddy on PATH',
      text: 'caddy version',
    },
  ],
  endpoint: {
    url: 'http://127.0.0.1:2019/reverse_proxy/upstreams',
    notice: 'Read upstreams only. Check the admin port first.',
  },
} satisfies ExtensionPack;

export default extension;
