# Docker published ports and localhost

> Read docker port output, select the host side of a TCP mapping and test a container’s HTTP endpoint from the machine running ProtoPeek.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/docker/)

Overview: [Extensions and setup](https://protopeek.shreyam1008.com.np/extensions/)

**Stable · v0.13.0.** The Docker engine owns port mappings. The extension prepares a request for an existing application.

[Docker](https://docs.docker.com/) runs a process in a container with its own
network environment. A published port maps a host address to a container port.
An image can declare a port without making it reachable from your browser.

## Read one port mapping

Open **Extensions → Docker**. In a terminal connected to your own Docker engine,
run `docker port example-container` with the name of an existing container.
For `80/tcp -> 127.0.0.1:8080`, a client on the host uses `8080`. Port `80`
is the destination inside the container.

## Test from the correct host

Review the HTTP draft, set the host port and add your application's health
path. Choose **Send**. A 404 means an HTTP server answered; compare the path
and virtual host. A refusal calls for checking the container state and
whether the application is listening on the container interface.

If ProtoPeek runs in another container, its loopback points to itself. Check
the network boundary before changing any bindings. See [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/)
and [ProtoPeek's local listener view](https://protopeek.shreyam1008.com.np/local-listeners/).
