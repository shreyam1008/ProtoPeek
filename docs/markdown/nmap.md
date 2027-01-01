# Nmap results and local listeners

> Reconcile a saved Nmap report from your lab with the listening addresses on a host. Compare time, port and address family before interpreting differences.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/nmap/)

Overview: [Network workbench: devices, packets and latency](https://protopeek.shreyam1008.com.np/network-workbench/)

**Stable · v0.13.0.** Compare existing observations in context. Listener tables come from the host operating system.

[Nmap](https://nmap.org/) is a network inventory tool. A saved result records
what was observable from a particular machine at a particular time. ProtoPeek
keeps that observation separate from the operating system's list of listeners.

## Reconcile an existing result

For an authorized report from your own lab, note its date, destination IP,
transport and port. Compare those fields with [This Device](https://protopeek.shreyam1008.com.np/local-listeners/)
on the application host. A service bound only to `127.0.0.1` can appear in the
local table while being unavailable through the machine's LAN address.

## Interpret differences

A port number alone does not identify the application or its version.
An inconclusive result leaves reachability unknown. A restarted process, a
different address family or a changed network policy can explain a mismatch.
Keep the original report with its scope and timestamps.

The optional entry under **Extensions** relies on a separately installed
client. [Network snapshots](https://protopeek.shreyam1008.com.np/network-snapshots/) help compare observations
without treating old data as current. Review reports for private identifiers
before sharing them.
