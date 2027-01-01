# ngrok endpoints for a local demo

> Check a development service before sharing it with ngrok. Compare private and external responses, review edge access and close the demo endpoint.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/ngrok/)

Overview: [Extensions and setup](https://protopeek.shreyam1008.com.np/extensions/)

**Stable · v0.13.0.** Use a separately installed agent and your own ngrok account. The guide never starts a tunnel.

[ngrok](https://ngrok.com/docs/start) runs an agent that connects a local
application to an endpoint on ngrok's network. An external request reaches that
endpoint first, then travels through the agent to your local listener.

## Check the private application

Use [HTTP](https://protopeek.shreyam1008.com.np/http-workbench/) to send a request to a known path on your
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
For publishing sessions managed in ProtoPeek, see [Share a local service](https://protopeek.shreyam1008.com.np/share-local-service/).
