# Caddy reverse proxy upstreams

> Review a Caddy admin API request in ProtoPeek and compare upstream addresses and failures with a direct request to the application behind the proxy.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/caddy/)

Overview: [Extensions and setup](https://protopeek.shreyam1008.com.np/extensions/)

**Stable · v0.13.0.** The managed Caddy CLI and the running Caddy service can be separate installations.

[Caddy](https://caddyserver.com/docs/) is a web server and reverse proxy. A
client can reach its public listener even when the application behind it is down.
Start with the address Caddy uses for that application.

## Identify the running instance

Choose **Extensions → Caddy**. **Get** installs a managed executable where
supported. `pp extensions run caddy version` checks that copy. A Caddy service
started earlier may use a different binary or config. Installing a CLI does
nothing to the running service.

## Read the upstream list

If you administer a local Caddy instance with the default admin listener,
review the HTTP draft for `http://127.0.0.1:2019/reverse_proxy/upstreams`.
Keep the admin interface private. Choose **Send** and compare upstream addresses,
request counts and failures with the [Caddy API reference](https://caddyserver.com/docs/api).

A refused admin request can mean the listener moved or was disabled. Check
the active config before drawing conclusions about the public route. For a
gateway error, compare the proxied path with a separate [HTTP request](https://protopeek.shreyam1008.com.np/http-workbench/)
to your application. Preserve the expected host, path and TLS settings.
