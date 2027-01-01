# websocat and WebSocket text messages

[websocat](https://github.com/vi/websocat) bridges a WebSocket and standard
input/output. An echo service lets you compare a terminal line with the
message shown in the ProtoPeek timeline.

## Exchange one message

Start your own local WebSocket echo fixture. Select **Extensions → websocat → Get**
and substitute its URL in this command:

```sh
pp extensions run websocat -t ws://127.0.0.1:8080/echo
```

Type `hello`, press Enter and look for the reply. End the terminal session.
In [Event streams](../event-streams.md) select WebSocket, enter the same URL
and connect. Send a single text message. Compare its type, direction and
contents with the terminal result.

## Explain discrepancies

Terminal line handling can change message boundaries and newlines. Inspect
the workbench's text and binary evidence before comparing lengths. A server
that requires a subprotocol can reject a connection even when the URL is
right. A `text/event-stream` endpoint uses [SSE](../websocket-vs-sse.md)
and won't accept a WebSocket upgrade.
