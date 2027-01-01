# oha HTTP timing and status counts

> Take three serial HTTP samples against a local fixture with oha. Review status counts and connection reuse before comparing response times.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/oha/)

Overview: [HTTP workbench: REST requests and JSON](https://protopeek.shreyam1008.com.np/http-workbench/)

**Stable · v0.13.0.** Run the optional CLI explicitly against an approved test fixture. Short samples are useful for checking the setup.

[oha](https://github.com/hatoo/oha) measures HTTP requests and groups the
results by latency and response status. Start with a tiny, serial sample
against your own local health endpoint.

## Check the response first

Use [Inspect → HTTP](https://protopeek.shreyam1008.com.np/http-workbench/) to verify a read-only fixture
at `http://127.0.0.1:8080/health`. Choose **Extensions → oha → Get**.
Set both the count and concurrency explicitly:

```sh
pp extensions run oha -n 3 -c 1 http://127.0.0.1:8080/health
```

## Interpret the sample

Look for three responses with the expected status. A redirect or an error
can finish more quickly than the intended handler. Check the destination
and response in the workbench if the counts differ.

The first request may include a new connection while later requests reuse
it. Three values give a sanity check, with too few observations for reliable
tail percentiles. Use [k6](https://protopeek.shreyam1008.com.np/k6/) when you also need to assert something
about the body. Installing either companion sends no test traffic.
