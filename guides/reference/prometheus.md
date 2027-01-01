# Prometheus readiness and scrape health

[Prometheus](https://prometheus.io/docs/introduction/overview/) collects time
series by scraping metrics from targets. Its own readiness check answers a
different question from the health of an application it monitors.

## Check whether queries can run

Choose **Extensions → Prometheus**. Review the GET draft for
`http://127.0.0.1:9090/-/ready`. Adjust the scheme, host, port and any reverse
proxy prefix for your server. Select **Send** and inspect the response status
and plain text in [HTTP](../http-workbench.md).

HTTP 200 means the server is ready to handle queries. During startup, readiness
can lag behind process health while the server replays data. Compare `/-/healthy`
if you need to distinguish those cases. A proxy login page with status 200
doesn't establish Prometheus readiness.

## When a dashboard still has gaps

In Prometheus, inspect the target's last scrape time and error. Compare the
labels and time range with the dashboard. If Prometheus has recent samples,
check the [Grafana data source](grafana.md). The ProtoPeek extension prepares
one request and never starts a scrape loop.

See [Prometheus management endpoints](https://prometheus.io/docs/prometheus/latest/management_api/).
