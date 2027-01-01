# gRPC health probe and serving status

[grpc-health-probe](https://github.com/grpc-ecosystem/grpc-health-probe) calls
the standard `grpc.health.v1.Health/Check` method. A server can accept a TCP
connection and answer RPCs while a particular service reports `NOT_SERVING`.

## Compare the overall and named checks

Install the managed CLI in **Extensions**. For a local, plaintext test server
that implements the health protocol, try:

```sh
pp extensions run grpc-health-probe -addr=127.0.0.1:50051
pp extensions run grpc-health-probe -addr=127.0.0.1:50051 -service=demo.Catalog
```

Replace `demo.Catalog` with the registered service name. The first command
asks about the empty service name, commonly used for overall health.
In [Inspect → gRPC](../grpc-workbench.md#ask-health-directly), use the same
target, transport and service name. The health RPC can work with reflection off.

## Interpret a nonzero exit

Separate a connection error from a missing health implementation, an unknown
service and a reported unhealthy state. Check the status and error text.
`SERVING` reports the server's own assessment. Verify application behavior
with a suitable read-only call. See [gRPC health checking](https://grpc.io/docs/guides/health-checking/).
