import endpoints from '../../../../internal/extensions/endpoints.json';
import type { ExtensionPack } from '../extension-pack';

export default {
  tool: 'grafana',
  download: 'https://grafana.com/grafana/download',
  guide: 'https://grafana.com/docs/grafana/latest/developers/http_api/other/',
  setup:
    'Install Grafana for your platform or use a local container with a published loopback port.',
  afterSetup: 'Start the server and check its HTTP port. The default is 3000.',
  notes: [
    'Look for database: ok in the JSON response. Dashboard data sources have their own health checks.',
  ],
  endpoint: { url: endpoints.grafana, notice: 'Match your local port and any configured subpath.' },
} satisfies ExtensionPack;
