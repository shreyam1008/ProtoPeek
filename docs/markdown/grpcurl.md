# grpcurl service discovery and descriptors

> Compare grpcurl service names with the gRPC workbench in ProtoPeek. Read a local descriptor set offline when a deployment has reflection disabled.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/grpcurl/)

Overview: [gRPC workbench](https://protopeek.shreyam1008.com.np/grpc-workbench/)

**Stable · v0.13.0.** The managed CLI runs in a terminal. Reflection requires an explicit request to a running service.

[grpcurl](https://github.com/fullstorydev/grpcurl) is a terminal client for
gRPC. It resolves method and message definitions using reflection or a schema
you supply. This makes it useful for comparing an editor selection with the
contract available to a command-line client.

## Compare one local service

Install grpcurl from **Extensions**. For your own plaintext development
server with reflection enabled, compare **Inspect → gRPC → Connect** with:

```sh
pp extensions run grpcurl -plaintext 127.0.0.1:50051 list
```

Expect fully qualified service names. Plaintext is appropriate here only
because the example server was configured for it. For TLS, use the certificate
name and remove `-plaintext`. Check authority and credentials before comparing
two apparently different service lists.

## Inspect a contract without contacting a server

With a self-contained descriptor set, run `pp extensions run grpcurl -protoset api.pb list`.
Import the same file in the [gRPC workbench](https://protopeek.shreyam1008.com.np/grpc-workbench/). The list
describes that file. The deployed service may speak a newer contract.
See [reflection and local descriptors](https://protopeek.shreyam1008.com.np/grpc-reflection/) for the difference.
