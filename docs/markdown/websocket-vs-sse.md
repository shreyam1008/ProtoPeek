# WebSocket vs SSE

> Choose a WebSocket or Server-Sent Events client. Compare an echo message with an SSE progress event, check replay IDs and troubleshoot a quiet stream.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/websocket-vs-sse/)

Overview: [WebSocket and SSE workbench](https://protopeek.shreyam1008.com.np/event-streams/)

**Stable · v0.13.0.** WebSocket supports explicit sends. SSE is receive-only, with no automatic reconnection or replay.

Start with the service contract. Use **SSE** for an HTTP response that stays open and delivers
`text/event-stream`. Use **WebSocket** when the client and server exchange messages over one
connection. Seeing JSON arrive every few seconds does not distinguish them.

## Choose the right client

In a [WebSocket application](https://developer.mozilla.org/en-US/docs/Web/API/WebSockets_API),
`hello` can be a complete text message. In an
[SSE response](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events),
`data: hello` needs an empty line after it to dispatch the event. When bytes
arrive but the event timeline stays empty, check the terminator and any
buffering between the server and client.

Open **Inspect → Event streams** on the machine that can reach your service. These are examples
for your own development server; ProtoPeek does not start an echo server or event feed.

| Your endpoint | Choose | Look for |
| --- | --- | --- |
| `http://localhost:8080/jobs/42/events` | SSE | Named events, IDs and multiline text sent by the server |
| `ws://localhost:8080/jobs` | WebSocket | A negotiated subprotocol when required, then independent sent and received messages |
| `http://localhost:8080/jobs/42` returning a single JSON object | [HTTP](https://protopeek.shreyam1008.com.np/http-workbench/) | A completed response with status, headers and body |

For encrypted endpoints use `https://` or `wss://` respectively. Set a duration long enough to
include one expected update. **Connect** starts the session. Neither mode follows redirects:
use the service's final URL.

## Read one SSE event

A progress feed might write these lines followed by a blank line:

```text
id: 42
event: progress
data: build 17
data: 60% complete

```

Select the timeline row. Expect one `progress` event, ID `42`, with a newline between the two
data values. A server that writes lines without a blank delimiter or buffers its output can leave
the timeline quiet. Check the event framing and flush behavior on your server.

For a feed with documented replay support, disconnect, open **Connection options → Headers**,
add `Last-Event-ID: 42` and reconnect. Compare the next ID with your server log. ProtoPeek does
not reconnect automatically, and the server decides what it can replay.

## Check the WebSocket conversation

If your server requires a subprotocol, enter its documented name under **Connection options**
before connecting. Inspect the selected subprotocol in the connection details. Some services
wait for a subscription; an open connection alone can be silent.

For a local text echo endpoint, select **Text / JSON**, enter `{"job":42}` and choose
**Send message** once. An outgoing row records the send. A separate incoming row shows what
the application returned. For a binary echo contract, **Binary (base64)** with `SGk=` sends the
two bytes for `Hi`; text mode would send the four literal characters.

## Explain a missing update

Check whether the session ended, the timeline dropped an older row, or the application never
sent the update. Sessions run for at most 120 seconds and keep only the latest 200 rows.
Timestamps measure when the browser observed events, so a gap alone cannot locate a delay.
See the [session and message limits](https://protopeek.shreyam1008.com.np/event-streams/#stop-and-keep-the-limits-visible) or,
for an RPC with trailers and a final status, use the [gRPC workbench](https://protopeek.shreyam1008.com.np/grpc-workbench/).
