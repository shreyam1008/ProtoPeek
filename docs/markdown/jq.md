# jq filters for JSON responses

> Translate a JSON Pointer from the ProtoPeek graph into a jq filter. Try a small array on standard input and extract strings locally in a shell.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/jq/)

Overview: [HTTP workbench: REST requests and JSON](https://protopeek.shreyam1008.com.np/http-workbench/)

**Stable · v0.13.0.** The managed jq executable reads standard input. Use the built-in graph to locate a field visually.

[jq](https://jqlang.org/manual/) reads JSON and prints the result of a filter.
Use it when you need the same field from many responses, or when a teammate
needs a reproducible alternative to expanding the same tree by hand.

## Turn a graph node into a filter

Open an [HTTP response](https://protopeek.shreyam1008.com.np/http-workbench/#explore-json-as-a-graph), choose
**Graph** and find a value such as `/items/0/name`. This is a JSON Pointer.
The corresponding jq expression is `.items[0].name`. A key containing a dot
needs brackets and quotes, for example `.["api.version"]`.

## Check a small example offline

Choose **Extensions → jq → Get** on a supported host. The managed command
accepts standard input. In a POSIX shell:

```sh
printf '%s\n' '{"items":[{"name":"tea"},{"name":"coffee"}]}' | pp extensions run jq -r '.items[].name'
```

Expect `tea` and `coffee` on separate lines. Removing `-r` keeps the JSON
quotes. If a filter returns `null`, check the parent and the spelling of
the key before assuming the server omitted the data. Keep real response
bodies and selected values out of shared shell histories.
