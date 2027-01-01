# OpenSSH local port forwarding

> Follow both ends of an SSH local port forward. Check the loopback listener, test the HTTP service from ProtoPeek and diagnose an early disconnect.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/openssh/)

Overview: [Extensions and setup](https://protopeek.shreyam1008.com.np/extensions/)

**Stable · v0.13.0.** The SSH client handles identity, authentication and forwarding. The workbench uses the local application endpoint.

[OpenSSH](https://www.openssh.org/) can carry a TCP connection through an
authenticated SSH session. With a local forward, the first listener is on
your computer and the final connection starts at the SSH server.

## Identify the two ends

Open **Extensions → OpenSSH** and read the example. A mapping from
`127.0.0.1:8080` here to `127.0.0.1:8080` there uses two different loopback
interfaces. Change the local port if [a listener](https://protopeek.shreyam1008.com.np/local-listeners/)
already owns it. Keep it bound to loopback.

## Test the approved forward

Start the forward in your own SSH client for a system you administer. Verify
the server identity and keep credentials in SSH. In ProtoPeek review the draft
for `http://127.0.0.1:8080/` and choose **Send**. Match the path and transport
to the application. An HTTPS application may require a specific certificate name.

If the local connection succeeds and immediately closes, inspect SSH's terminal
output and check the service from the server. Closing SSH ends the forward.
See [the ssh manual](https://man.openbsd.org/ssh) for local forwarding options.
