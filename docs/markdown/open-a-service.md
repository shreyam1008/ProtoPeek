# Open a service from Home

> Prepare an HTTP, gRPC, WebSocket, SSE or Cap’n Proto draft from Home. Check the destination, transport and port before connecting to a service.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/open-a-service/)

Overview: [Workspace navigation and design](https://protopeek.shreyam1008.com.np/workspace-ui/)

**Stable · v0.13.0.** Choose HTTP, gRPC, WebSocket, SSE, Cap’n Proto, Next hop or Network path. Opening the draft does not connect, resolve a name or send a probe.

Start with the address your application actually uses. If you already know the protocol,
**Home → Open a service** can fill an HTTP, gRPC, WebSocket, SSE or Cap’n Proto draft without contacting that address.
This is useful when you want to check a path, port or transport before the first request.

## Tell the two addresses apart

After [installing ProtoPeek](https://protopeek.shreyam1008.com.np/install/), run `protopeek` or `pp`. A plain launch
prefers `http://127.0.0.1:8844/`. Use the address printed by the launcher to open
the **workbench** in your browser. Leave the process running.

The **Service address** on Home is different. For example, if your local app serves jobs
on port `8080`, enter its URL there. `localhost` refers to the machine or container running
ProtoPeek, which also makes the outgoing connection. Entering the workbench's own address
would point the request back at ProtoPeek.

## Prepare an HTTP or gRPC draft

Use these as examples for your own development services. The editors can open even when
the example server is stopped.

| Workbench | Service address | What to check in the editor |
| --- | --- | --- |
| HTTP request | `http://localhost:8080/jobs/42?detail=true` | The path and query are part of the request URL. Check the method before choosing Send. |
| gRPC · TLS | `jobs.lab.test:8443` | The target keeps the port and uses verified TLS. Check the name on the certificate. |
| gRPC · plaintext | `localhost:50051` | Use only for an endpoint configured for plaintext. The target form should show that transport before Connect. |

Choose **Open HTTP** or **Open gRPC**. If there is already a draft in the destination,
review which one to keep. **Send** runs the [HTTP request](https://protopeek.shreyam1008.com.np/http-workbench/).
**Connect** starts the [gRPC connection](https://protopeek.shreyam1008.com.np/grpc-workbench/); invoking a method is a separate
step. If you have a command rather than an address, use [Import cURL](https://protopeek.shreyam1008.com.np/curl-import/).

## Prepare a stream or Cap’n Proto draft

Home keeps these drafts in memory until the destination opens:

| Workbench | Example service address | Next action |
| --- | --- | --- |
| WebSocket | `ws://localhost:8080/echo` | Choose **Connect** in [Event streams](https://protopeek.shreyam1008.com.np/event-streams/). Use `wss://` for TLS. |
| SSE | `http://localhost:8080/events` | Choose **Connect** to receive server-sent events. Use `https://` for TLS. |
| Cap’n Proto · TCP or TLS | `[::1]:7000` | Load the [schema](https://protopeek.shreyam1008.com.np/capnp-workbench/), check the transport and choose a method to call. |

The address stays unsent until you take that action. Use a full URL for a remote stream.
Omit fragments and embedded credentials. After a successful gRPC connection, the
request editor opens with the selected method.

For remote HTTP services include `http://` or `https://`. For gRPC, supply a host and port
without an HTTP path, query or fragment. Enclose IPv6 addresses in brackets, as in
`[::1]:50051`. Remove credentials from URLs and use the appropriate workbench's auth fields.

**Find a service instead** is different: with a target entered it can start active discovery.
It is unnecessary for a known endpoint. **Recent services** lists previous discovery results;
an empty list does not indicate that your service is down.

## Find your workspace again

Use **Search tools** to go straight to another workbench. Choose **Guide** there for a
walkthrough of its controls. If saved data seems to disappear after restarting, compare
the browser profile and exact workbench address, including its port. If port `8844` was
busy, a temporary address has its own browser storage. See [where settings live](https://protopeek.shreyam1008.com.np/settings/#know-where-each-value-lives).

<a id="current-source-only-open-a-route-draft"></a>
## Open a route draft

Home also offers **Next hop** and **Network path**.
For `https://jobs.lab.test:8443/jobs/42`, both prepare only `jobs.lab.test`. The port,
path and query do not describe a route. Review the destination before choosing
[Look up route or Trace path](https://protopeek.shreyam1008.com.np/route-evidence/).
