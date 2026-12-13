# Monitor requests in Session activity

> Use the current-source Session activity drawer to monitor requests in one tab, filter errors and reopen an endpoint without replaying the request.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/session-activity/)

Overview: [HTTP workbench](https://protopeek.shreyam1008.com.np/http-workbench/)

**Current source · v0.9 target.** The drawer provides read-only monitoring of explicit requests in this tab. It performs no passive capture and cannot stop running calls.

**Current source · v0.9.0 in development.** Stable v0.8.0 has a session history on Home.
The global drawer, running counts, search and error filter described here are in development.

## See what is running

1. Start a request in [HTTP](https://protopeek.shreyam1008.com.np/http-workbench/) or an invocation in [gRPC](https://protopeek.shreyam1008.com.np/grpc-workbench/).
2. Choose **Session activity** in the sidebar. On a phone, use the pulse icon in the top bar.
   From the keyboard, press **Ctrl+K** or **Cmd+K**, type `request monitoring` and press Enter.
3. Read **Running** for active calls or connections. Each count belongs to a protocol.
   A [WebSocket or SSE](https://protopeek.shreyam1008.com.np/event-streams/) session can deliver many messages in one connection.
4. Close the drawer with Escape to return to the editor. Use the tool's own **Cancel** or
   **Disconnect** control to stop work. Closing the drawer leaves the operation alone.

The drawer summarizes explicit work in this ProtoPeek tab. It does not watch other applications,
other tabs or all traffic on an interface. Use [agent activity](https://protopeek.shreyam1008.com.np/ai-agents/) for a paired
client and the [offline packet reader](https://protopeek.shreyam1008.com.np/pcap-reader/) for a capture you already have.

## Distinguish an error response from a failed request

Suppose a health endpoint returns HTTP 503. The client reached an HTTP server and received
a response. Open **Errors & partial**, then enter `503` and the host name in either order.
Return to the HTTP response to inspect its body, headers and timing. A 503 alone cannot tell
you whether the origin or an intermediary produced it.

| Result | What it means | Where to look next |
| --- | --- | --- |
| Completed | The operation finished without a recorded error status | Read the actual payload or result in its workbench |
| Error response | HTTP 4xx/5xx or a recorded nonzero gRPC status | Check HTTP headers or the gRPC trailers and final status |
| Failed | The operation reported a failure | Inspect the tool's connection, certificate or input error |
| Partial | Only some evidence was available | Check the stream or result limit before treating a count as complete |
| Cancelled or superseded | A stop or a newer operation interrupted this result | Verify the service state before repeating a write |

Durations come from the local client. They include time spent waiting for the response and
are not measurements of individual network links. For [Cap’n Proto](https://protopeek.shreyam1008.com.np/capnp-workbench/),
inspect the original schema and call results in its workbench.

## Reopen the endpoint without replaying the request

Choose **Resume an endpoint** when a successful, supported target is available and no tracked
protocol work is running. The list shows up to ten distinct targets from the filtered results.
For example, `https://example.org:8443/orders?limit=10` reopens as `https://example.org:8443/`.
Review the new draft, restore the intended path and choose **Send** yourself. A connected
gRPC target retains the address and transport choice, not credentials or method inputs.

## What is retained

The activity list holds at most 40 receipts and 32 KiB in memory, newest first. The fields
can include an endpoint, observation time, outcome, duration, status and count. Request and
response bodies, metadata values, HTTP paths and query parameters are excluded. Host names
and addresses may still identify private infrastructure.

**Clear all** removes receipts across this tab, even with a filter applied. An operation still
running can add a new receipt when it finishes. Reloading clears the activity list. Saved HTTP
requests, workbench histories, downloaded files and agent activity have separate controls.
