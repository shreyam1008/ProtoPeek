import endpoints from '../../../../internal/extensions/endpoints.json';
import type { ExtensionPack } from '../extension-pack';

export default {
  tool: 'prometheus',
  download: 'https://prometheus.io/download/',
  guide: 'https://prometheus.io/docs/prometheus/latest/management_api/',
  setup: 'Use the Prometheus server for your platform or an existing local instance.',
  afterSetup: 'Check the web listen address. The default HTTP port is 9090.',
  notes: [
    'A 200 on /-/ready means the server can serve queries. Individual scrape targets can still be down.',
  ],
  endpoint: {
    url: endpoints.prometheus,
    notice: 'Adjust the port and route prefix for your server.',
  },
} satisfies ExtensionPack;
