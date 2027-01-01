# websocat WebSocket text messages

> Send one line to a local WebSocket echo service with websocat. Compare the terminal output with message types, lengths and replies in ProtoPeek.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/websocat/)

Overview: [WebSocket and SSE workbench](https://protopeek.shreyam1008.com.np/event-streams/)

**Stable · v0.13.0.** The terminal session and Event streams each open their own connection. The example requires a local echo service.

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
In [Event streams](https://protopeek.shreyam1008.com.np/event-streams/) select WebSocket, enter the same URL
and connect. Send a single text message. Compare its type, direction and
contents with the terminal result.

## Explain discrepancies

Terminal line handling can change message boundaries and newlines. Inspect
the workbench's text and binary evidence before comparing lengths. A server
that requires a subprotocol can reject a connection even when the URL is
right. A `text/event-stream` endpoint uses [SSE](https://protopeek.shreyam1008.com.np/websocket-vs-sse/)
and won't accept a WebSocket upgrade.
