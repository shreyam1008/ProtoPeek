# Reading Nmap results alongside local listeners

[Nmap](https://nmap.org/) is a network inventory tool. A saved result records
what was observable from a particular machine at a particular time. ProtoPeek
keeps that observation separate from the operating system's list of listeners.

## Reconcile an existing result

For an authorized report from your own lab, note its date, destination IP,
transport and port. Compare those fields with [This Device](../local-listeners.md)
on the application host. A service bound only to `127.0.0.1` can appear in the
local table while being unavailable through the machine's LAN address.

## Interpret differences

A port number alone does not identify the application or its version.
An inconclusive result leaves reachability unknown. A restarted process, a
different address family or a changed network policy can explain a mismatch.
Keep the original report with its scope and timestamps.

The optional entry under **Extensions** relies on a separately installed
client. [Network snapshots](../network-snapshots.md) help compare observations
without treating old data as current. Review reports for private identifiers
before sharing them.
