# yq for reading YAML configuration

[Mike Farah's yq](https://mikefarah.gitbook.io/yq/) selects values from
structured documents. In YAML, indentation, quoted strings and multiple
documents can make a simple text search ambiguous.

## Read a nested value without editing the file

Choose **Extensions → yq → Get**. Start with this local example in a POSIX shell:

```sh
printf 'service:\n  name: tea\n  port: 8080\n' | pp extensions run yq '.service.port' -
```

The final `-` reads standard input. Expect `8080`. If the document contains
a list of services instead, try `.services[].port`. The command leaves
the source alone. Avoid printing an entire configuration that contains secrets.

## Compare with a running service

A declared port expresses intent. Check [local listeners](../local-listeners.md)
for the actual bind address before preparing a request. A container can also
publish a different [host port](docker.md). If the configuration is JSON,
use [jq](jq.md) to select equivalent fields.
