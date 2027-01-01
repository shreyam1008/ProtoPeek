# Grafana health and data sources

> Check Grafana’s /api/health response in ProtoPeek. Recognize a login redirect and tell a working dashboard database from a reachable data source.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/grafana/)

Overview: [Extensions and setup](https://protopeek.shreyam1008.com.np/extensions/)

**Stable · v0.13.0.** The health endpoint describes the Grafana server. Test each dashboard data source separately.

[Grafana](https://grafana.com/docs/grafana/latest/) queries data sources and
displays results in panels. A dashboard can load even when its source is
unavailable, its query returns no series or its time window excludes the data.

## Read the server health response

Choose **Extensions → Grafana** and open the draft for
`http://127.0.0.1:3000/api/health`. If Grafana lives under `/grafana`, keep
that prefix before `/api/health`. Check the target and choose **Send**.

Look for JSON and a `database` value of `ok`. That refers to Grafana's own
database. The optional version and commit fields identify the responding
instance. If HTML comes back, inspect the redirect chain or login page
before treating the request as successful.

## Isolate an empty panel

Check the panel's time range, variables and selected data source. Use the
vendor's source test from the Grafana server's perspective. A successful
[Prometheus readiness check](https://protopeek.shreyam1008.com.np/prometheus/) from your laptop cannot establish
connectivity from a Grafana container. `localhost` means a different machine
inside that container.

See [Grafana's health API](https://grafana.com/docs/grafana/latest/developer-resources/api-reference/http-api/api-legacy/other/)
and [Docker port mappings](https://protopeek.shreyam1008.com.np/docker/).
