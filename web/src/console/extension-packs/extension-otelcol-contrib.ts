import endpoints from '../../../../internal/extensions/endpoints.json';
import type { ExtensionPack } from '../extension-pack';

export default {
  tool: 'otelcol-contrib',
  download: 'https://opentelemetry.io/docs/collector/installation/',
  guide:
    'https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/extension/healthcheckextension',
  setup:
    'Use a Collector distribution with the health_check extension. Local detection looks for otelcol-contrib.',
  afterSetup: 'Check that health_check is enabled under service.extensions and bound to loopback.',
  notes: [
    'A health response describes the Collector. Confirm delivery of traces and metrics at the destination.',
  ],
  endpoint: {
    url: endpoints['otelcol-contrib'],
    notice: 'Use the configured health port and path. OTLP ingestion uses different ports.',
  },
} satisfies ExtensionPack;
