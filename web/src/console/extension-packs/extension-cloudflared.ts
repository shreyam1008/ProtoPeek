import type { ExtensionPack } from '../extension-pack';

const extension = {
  tool: 'cloudflared',
  download:
    'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/',
  guide: 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/',
  setup: 'Get cloudflared above or add it to PATH.',
  afterSetup: 'Open Cloudflare Tunnel to inspect it. Publishing is a separate action.',
  notes: ['Quick Tunnels run on Windows and Linux. Manage your account in Cloudflare.'],
} satisfies ExtensionPack;

export default extension;
