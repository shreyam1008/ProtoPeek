# OpenTelemetry Collector health checks

> Check the health_check extension on a running OpenTelemetry Collector. Verify its listener and path, then distinguish HTTP health from OTLP delivery.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/opentelemetry-collector/)

Overview: [Extensions and setup](https://protopeek.shreyam1008.com.np/extensions/)

**Stable · v0.13.0.** The example uses a Collector distribution with health_check enabled. ProtoPeek sends no traces or metrics.

The [OpenTelemetry Collector](https://opentelemetry.io/docs/collector/) receives
telemetry, processes it and exports it to a destination. A health endpoint is
an optional extension. OTLP receivers have their own protocols and ports.

## Check the active configuration

Use a distribution that includes `health_check`, such as Collector Contrib.
Look for it under both `extensions` and `service.extensions` in the running
configuration. Defining a component alone does not enable it. Check the
configured bind address, port and path.

## Send a single health request

Under **Extensions → OpenTelemetry Collector**, review the example
`GET http://127.0.0.1:13133/` and choose **Send**. A refusal can mean the
extension is disabled, bound elsewhere or inside a container. A 404 can mean
the configured path differs. Avoid sending health requests to a telemetry
ingestion port.

A successful response describes the health extension's configured checks.
To verify delivery, follow one known trace through the relevant pipeline to
the backend. Review export errors and queue pressure if it never appears.
See the [health check configuration](https://github.com/open-telemetry/opentelemetry-collector-contrib/tree/main/extension/healthcheckextension)
and [local HTTP checks](https://protopeek.shreyam1008.com.np/http-workbench/).
