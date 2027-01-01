# Podman ports and rootless containers

> Interpret podman port output for a rootless container, account for a Podman machine on Windows or macOS and check the forwarded service in ProtoPeek.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/podman/)

Overview: [Extensions and setup](https://protopeek.shreyam1008.com.np/extensions/)

**Stable · v0.13.0.** Check the Podman account and machine before testing the host port. The setup guide leaves container state alone.

[Podman](https://podman.io/) runs containers, including containers owned by an
ordinary user. Which user and machine you query matters: a rootless container
may be absent from a different user's list.

## Match the container to the host

Open **Extensions → Podman**. Use `podman port example-container` with your
running container. Read the host side of each mapping and its transport.
For `8000/tcp -> 127.0.0.1:18080`, set the draft to `http://127.0.0.1:18080/`
if the application serves plain HTTP.

## Troubleshoot a refused request

Check [local listeners](https://protopeek.shreyam1008.com.np/local-listeners/) on the machine running ProtoPeek.
On macOS and Windows the engine can run inside a Podman machine. Check that
the machine is running and that forwarding reaches the host before changing
the application. A UDP mapping can't carry a plain HTTP/1.1 request.

ProtoPeek supplies the setup guide and editable request. Container creation,
VM settings and port publication stay in Podman. See the
[podman port reference](https://docs.podman.io/en/latest/markdown/podman-port.1.html).
