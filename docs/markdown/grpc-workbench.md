# gRPC workbench

> Use ProtoPeek’s local gRPC workbench for reflection, proto files, streaming RPCs, metadata, trailers, Health checks, repeat runs, and saved requests.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/grpc-workbench/)

**Stable · v0.13.0.** Graph a JSON request or a selected message. Filter a stream while keeping headers, trailers and the final gRPC status separate.

[gRPC](https://grpc.io/docs/what-is-grpc/core-concepts/) lets a client call a
typed method on a remote service. A Protocol Buffers schema commonly defines
the service, request and response. A unary call returns one response; streaming
methods can carry a sequence in either direction. Messages and the final gRPC
status are separate parts of the result.

ProtoPeek keeps a gRPC request, its schema, and the evidence returned by the selected service in one local workspace. The workbench ships in stable v0.5.0.

## Connect one target

Home can prepare the target directly: select **gRPC · TLS** or
**gRPC · plaintext**, enter the address, and choose **Open gRPC**. This does not connect or
run discovery. The target form keeps the selected transport visible before **Connect**.

When a connection selects a callable method, **Compose** opens with its request
editor. If the service exposes no methods, check the selected contract. On a
connection failure, correct the target before editing the message. For a terminal
comparison, [grpcurl](https://protopeek.shreyam1008.com.np/grpcurl/) can list the same descriptors.

Enter a host and port, then choose plaintext or verified TLS deliberately. Successful targets can stay in this browser so moving between local services does not require restarting ProtoPeek.

The bounded target check distinguishes four useful outcomes: reflected gRPC, gRPC without reflection, an HTTP response, or open TCP. It does not silently probe arbitrary public networks.

## Choose the schema source

ProtoPeek can learn a service through:

- server reflection;
- one temporary browser-selected `.proto` folder;
- host `.proto` files and import roots available to the ProtoPeek process; or
- a compiled protoset produced by a build pipeline.

A browser folder is a bounded in-memory snapshot. ProtoPeek saves no browser handle, file bytes, folder name, or host path, so the folder must be selected again after reload.

v0.7.0 shows required host proto/protoset fields beside the schema selector. Enter in
the address field submits Connect; multiline path fields retain normal newline editing. Discovery
starts from an explicit action or a target supplied on the command line.

For host schemas in v0.7.0, an entry such as `test.proto` resolves against the import
roots in order. Preflight file-size checks use the same resolution as the compiler, including
absolute entries and duplicate filenames across roots. CA, client-certificate and key paths are
files on the machine running ProtoPeek; a custom CA preserves certificate verification.

## Send the native RPC shape

Search the service and method rail, then edit the schema-generated JSON request. Unary, server-streaming, client-streaming, and bidirectional methods stay visibly different.

The request keeps metadata, Bearer auth, deadlines, TLS choices, and cancellation beside the payload. Binary metadata and credential-like values are excluded from automatic history and default exports.

<a id="iterate-from-the-keyboard-current-source"></a>
### Iterate from the keyboard

Press **/** outside an editor to focus method search. **Down** moves into the results,
**Enter** selects a single match, and **Escape** clears the search. Selecting a method
prepares its schema. Selecting the current method again in Invoke keeps its call and evidence.

**Format** preserves JSON tokens, including numeric spelling. After Format or **Reset**, use
**Undo** before editing again to recover the previous JSON in the open editor. For protobuf
64-bit integers, use decimal strings to preserve precision during invocation.

In **Metadata**, **Bearer auth** focuses an existing authorization value or adds a new field.
Use **Enter** to move from key to value and advance to the next field. **Ctrl+Enter**
(**Cmd+Enter** on macOS) in the request controls invokes the RPC, or cancels the active call.
If you keep Invoke open and edit the JSON, metadata or deadline after starting a call, an
editor-changed notice distinguishes those edits from the call. This comparison is local to
the open editor and ends when you switch views.

## Read the response in order

ProtoPeek separates:

1. response headers;
2. ordered response messages;
3. response trailers;
4. the final gRPC status; and
5. lifecycle timing observed by the local ProtoPeek handler and browser relay.

Those timings are not packet arrival, server processing time, or universal TTFB. If a local response limit ends the call, retained messages remain visible and the unobserved server status is not invented.

v0.7.0 puts request/metadata and response-evidence tabs beside the editors. Arrow Up/Down
navigates those lists. Copy actions report success or failure, and changing the displayed response
invalidates pending clipboard feedback.

On narrow screens, invoking reveals Response immediately with cancellation still available.
Later messages do not move focus. A failed method-schema load keeps the method navigator and
target controls available, with Retry and a way to reconnect. Startup failures have a separate
retry. Leaving this tool cancels its active call.

Choose [Graph](https://protopeek.shreyam1008.com.np/http-workbench/#explore-json-as-a-graph) beside a request or one
selected message. On **Status**, choose **Graph full response** for the response
export with filtered metadata. For a structured error, use **Graph** next to
the details and search for `reason` or `domain`. The graph is a snapshot:
close it to see later messages or cancel the stream.

**Filter responses** searches messages and shows the matching count.
**Escape** clears it. Tab to the selected message and use **Up**, **Down**, **Home** or
**End** to inspect the visible messages. Timing gaps still use consecutive messages in the
original stream. A final RPC error leaves earlier messages available. Choose **View status**
to inspect its code, message and any structured error details. Since v0.9.0, standard
`google.rpc` details such as `ErrorInfo` decode even when the service schema does not import them.
For example, check `reason` and `domain` alongside the status message. An unknown custom type
retains its type URL and base64 `@value` when no descriptor is available.

## Reuse a request carefully

Saved requests, environments, assertions, recent calls, and workspace import/export stay in local browser storage. Default exports redact sensitive metadata, but saved request bodies are deliberate workspace data and must be reviewed before sharing.

Unary Repeat runs 2–50 sequential real RPCs with cancellation, explicit deadlines, partial evidence, and separate transport versus gRPC-status outcomes. It is a diagnostic aid, not a load generator; every call may change server data.

## Ask Health directly

When the selected service exposes canonical `grpc.health.v1.Health`, ProtoPeek can run one Check or a bounded Watch. Watch is one user-started server stream, never background polling or fleet-wide health proof.

## Go deeper

- [Learn the protocol concepts behind the workbench](https://protopeek.shreyam1008.com.np/learn-grpc/).
- [See the shared transport and safety boundary](https://protopeek.shreyam1008.com.np/transport-boundaries/).
- [Install stable ProtoPeek](https://protopeek.shreyam1008.com.np/install/).

## Task guides

- [Use gRPC without reflection](https://protopeek.shreyam1008.com.np/grpc-reflection/) — Stable · v0.13.0
- [grpcurl service discovery and descriptors](https://protopeek.shreyam1008.com.np/grpcurl/) — Stable · v0.13.0
- [gRPC health probe and serving status](https://protopeek.shreyam1008.com.np/grpc-health-probe/) — Stable · v0.13.0
