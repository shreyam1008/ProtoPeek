# WebSocket and SSE workbench

> Connect to WebSocket or SSE services locally, inspect bounded message timelines, send text or binary WebSocket data, and stop each session explicitly.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/event-streams/)

**Stable · v0.13.0.** Filter a bounded WebSocket or SSE timeline. Loading a WebSocket message into the composer does not send it.

Open **Inspect → Event streams** to observe live messages through the local Go
process. A [WebSocket](https://www.rfc-editor.org/rfc/rfc6455.html) carries text
or binary messages in both directions. [Server-Sent Events](https://html.spec.whatwg.org/multipage/server-sent-events.html)
deliver a stream of text events in a single HTTP response. A chat client might
use the first to send and receive messages. A build monitor can use the second
to receive progress updates. For typed RPC streams, use [gRPC](https://protopeek.shreyam1008.com.np/grpc-workbench/).

## Connect to one endpoint

1. Choose **WebSocket** or **SSE**.
2. Enter a `ws://` or `wss://` URL for WebSocket, or `http://` or `https://` for SSE.
3. Add headers only when needed. For WebSocket, optional subprotocol names are comma-separated.
4. Set the session duration and choose **Connect**.

Opening the tool or editing the form sends nothing. Connect opens a real upstream connection
from the machine running ProtoPeek, which may differ from the browser’s machine. URLs cannot
contain user/password credentials or a fragment. TLS certificates are verified and redirects
are not followed.

## Read and send messages

Choose a timeline row to read its details. WebSocket records received text or base64 binary
messages and the negotiated subprotocol. After connecting, choose text or base64 encoding,
prepare a message, and select **Send message** when you intend to deliver it. A send can change service
state; connection success alone does not prove the application accepted a message.

SSE is receive-only. Its timeline keeps multiline data, event names and event IDs together.
ProtoPeek does not reconnect automatically. If the service supports resumption, add an explicit
`Last-Event-ID` request header before a new connection.

Timeline offsets are browser observation times since Connect, not server emission times or
one-way latency. A disconnected or capped stream is not a complete history of the service.

<a id="inspect-and-reuse-events-current-source"></a>
### Inspect and reuse events

- **Ctrl+Enter** (**Cmd+Enter** on macOS) in the connection form opens a session. In the
  WebSocket message box the same shortcut sends one message on the open connection.
- **Filter events** searches retained data, direction labels (`sent` or `message`), event
  names, IDs and subprotocols. Press **Down** to reach the rows, then **Up**, **Down**,
  **Home** or **End** to inspect them. The selected detail stays readable when filtered out
  or when its row rolls off the timeline. **Escape** clears a focused filter or closes detail.
- For JSON text, choose [Graph](https://protopeek.shreyam1008.com.np/http-workbench/#explore-json-as-a-graph) in
  the event detail. Search the selected message and copy a value or its path.
  You can also inspect an unsent WebSocket text draft without sending it.
- **Copy data** copies the message as displayed, including base64 for binary messages.
  **Copy event ID** helps prepare an SSE resume header. Neither action reconnects.
- **Load into message** puts a sent or received WebSocket payload and its encoding into the
  composer. **Restore message** recovers the previous draft. Review before sending.

Activity records one outcome and duration per connection. Its count is received messages,
including ones no longer shown. Sends, filtering and **Clear events** do not change that
count. A duration or receive limit is partial; disconnecting or leaving is cancellation.
The entry excludes the endpoint, headers, event IDs and data.

## Stop and keep the limits visible

Choose **Disconnect** to stop waiting and close the upstream connection. Leaving Event streams
also cancels it. Previously delivered WebSocket messages may already have taken effect.

- Duration: 0.1–120 seconds, with a 60-second default.
- Each session stops at 500 received messages or 2 MiB, with a 64 KiB per-message limit.
- A WebSocket session allows at most 200 sends.
- The interface retains the latest 200 timeline rows; two stream sessions may run per server.
- Headers and payloads stay in memory and are not an automatic saved collection.

These are explicit finite sessions, with no background polling, cloud sync or hidden retry.
Network and service permissions still belong to the host and upstream service.

## Related workflows

- [Build an HTTP request](https://protopeek.shreyam1008.com.np/http-workbench/) for a response body, headers, redirects and timing.
- [Inspect gRPC streams](https://protopeek.shreyam1008.com.np/grpc-workbench/) for RPC messages, headers, trailers and final status.
- [Keep transport evidence distinct](https://protopeek.shreyam1008.com.np/transport-boundaries/).

## Task guides

- [WebSocket vs SSE](https://protopeek.shreyam1008.com.np/websocket-vs-sse/) — Stable · v0.13.0
- [websocat WebSocket text messages](https://protopeek.shreyam1008.com.np/websocat/) — Stable · v0.13.0
