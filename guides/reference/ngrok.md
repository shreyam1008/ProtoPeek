# ngrok endpoints for a local demo

[ngrok](https://ngrok.com/docs/start) runs an agent that connects a local
application to an endpoint on ngrok's network. An external request reaches that
endpoint first, then travels through the agent to your local listener.

## Check the private application

Use [HTTP](../http-workbench.md) to send a request to a known path on your
development server, for example `http://127.0.0.1:8080/health`. Record the
status and response type. Remove secrets and private test records before
making any part of the application reachable outside your machine.

## Review the endpoint lifetime

Open **Extensions → ngrok** to see the setup link and command example. Sign in
using the vendor client. Review access controls, audience and the local port
before running a command. The ngrok process and its credentials stay under
your control. Opening the guide creates no endpoint.

Check the same path through the approved endpoint. A redirect to sign-in can
be the intended edge policy. A gateway error calls for another check of the
local port and protocol. Stop the agent and verify the demo is closed.
For publishing sessions managed in ProtoPeek, see [Share a local service](../share-local-service.md).
