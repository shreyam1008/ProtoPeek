# Use gRPC without reflection

> Load a gRPC service contract from a browser folder, host proto paths or a compiled protoset. Resolve imports and distinguish schema errors from TLS failures.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/grpc-reflection/)

Overview: [gRPC workbench](https://protopeek.shreyam1008.com.np/grpc-workbench/)

**Stable · v0.13.0.** A local descriptor provides the method list. The running server determines whether a call is implemented.

The [reflection service](https://grpc.io/docs/guides/reflection/) is an optional
API that describes other APIs. When you already have the matching
[Protocol Buffers definitions](https://protobuf.dev/programming-guides/proto3/),
you can build the method list locally. A mismatch in field numbers or types
can produce misleading results even if a method has the same name.

Server reflection supplies the method list and message types. An internal service can accept
RPCs while withholding that schema. If you own the service, use the contract from the deployed
build to populate the gRPC client without changing the server.

## Separate connection and schema failures

In **Inspect → gRPC**, enter the host and port, for example `localhost:50051`. Use the
transport your service expects. **Reflection** asks the server for its contract when you choose
**Connect**. A refused TCP connection or a failed [TLS identity check](https://protopeek.shreyam1008.com.np/tls-certificate-check/)
comes earlier: changing the schema source cannot fix either one.

If the server does not offer reflection, keep the same address and transport. Change **Schema
source** to match the files you have.

| Source | Use it when | Check first |
| --- | --- | --- |
| Browser folder | Your browser has a local checkout | Pick a common root containing the imported files. Select it again after a reload. |
| Host proto paths | The machine running ProtoPeek can read the source tree | Enter the service definition and import roots, one path per line. |
| Host protoset paths | Your build produces a compiled descriptor set | Include imported descriptors and provide the host path to the set. |

## Fix an unresolved import

Suppose your repository looks like this and `jobs.proto` contains `import "common/id.proto";`:

```text
proto/
  jobs/v1/jobs.proto
  common/id.proto
```

For **Browser folder**, select `proto`, not `jobs/v1`. For **Host proto paths**, put
`jobs/v1/jobs.proto` in **Proto files** and the absolute path to `proto` in **Import paths**.
The import root is the folder from which both relative names make sense. If multiple roots
contain the same name, order matters. In a container, use paths visible inside that container.

## Reuse a compiled descriptor set

If your build already uses the Protocol Buffers compiler, run this from the repository root
to include the dependency in `jobs.protoset`:

```sh
protoc -I proto --include_imports --descriptor_set_out=jobs.protoset jobs/v1/jobs.proto
```

This is an external build command. Choose **Host protoset paths**, enter its output path
in **Protoset files**, then connect. Confirm that the expected package, service and method
are present before invoking a read-only example on your test server.

A local descriptor can list a method that the running server does not implement. If the RPC
returns `UNIMPLEMENTED`, compare the fully qualified method and build revisions. Check the
[headers, trailers and final status](https://protopeek.shreyam1008.com.np/grpc-workbench/#read-the-response-in-order) before
concluding that the service is down.
