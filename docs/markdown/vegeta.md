# Vegeta reports and latency percentiles

> Read a saved Vegeta result locally. Compare status codes, errors, median and p95 latency between HTTP tests without sending another request.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/vegeta/)

Overview: [HTTP workbench: REST requests and JSON](https://protopeek.shreyam1008.com.np/http-workbench/)

**Stable · v0.13.0.** The report command reads an existing local file. Treat recorded responses as private data.

[Vegeta](https://github.com/tsenart/vegeta) records HTTP test results in a
format that can be summarized again later. A saved result lets you compare
two builds without sending another request.

## Read an existing result

Choose **Extensions → Vegeta → Get**. Use a binary result file from an
authorized test you ran. Keep it private because it can contain response
data. To print a summary in your terminal:

```sh
pp extensions run vegeta report results.bin
```

Start with the time interval, request count, status codes and errors. A
changed mix of successful and failed requests can distort a comparison.
The report reads the file locally.

## Compare equivalent samples

If p95 increased while the median stayed constant, look at slow requests
and timeouts. Check that the request path, payload, test duration and
environment matched before attributing the change to a release. A route
hop's median RTT measures something different from HTTP latency.
Use [HTTP timing](https://protopeek.shreyam1008.com.np/http-workbench/) for an individual response and
[network path evidence](https://protopeek.shreyam1008.com.np/route-evidence/) for the route.
