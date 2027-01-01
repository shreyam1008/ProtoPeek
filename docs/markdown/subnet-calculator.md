# Calculate an IPv4 or IPv6 subnet

> Work through a /26 example in ProtoPeek’s offline subnet planner. Calculate the address range, usable hosts, /31 exceptions and exact IPv6 counts.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/subnet-calculator/)

Overview: [Network diagnostics](https://protopeek.shreyam1008.com.np/network-diagnostics/)

**Stable · v0.13.0.** Address arithmetic is local. It cannot tell which addresses are already assigned or reachable.

A [CIDR prefix](https://www.rfc-editor.org/rfc/rfc4632.html) fixes the first
bits of the address. Each extra bit halves the range. IPv4 has 32 bits;
[IPv6](https://www.rfc-editor.org/rfc/rfc4291.html) has 128. A range describes
possible addresses, including ones with no device assigned.

Use **Network → Diagnostics → Subnet planner** to check a CIDR boundary before assigning
addresses in a lab. Enter an address with its prefix length and choose **Calculate**.
ProtoPeek computes the range locally without contacting or enumerating the addresses.

## Find the network that contains an address

Enter `10.20.0.77/26`. An IPv4 address has 32 bits. A `/26` leaves six bits for addresses,
so each block contains `2^6 = 64` values. Blocks in this last octet start at 0, 64, 128 and 192.
The address ending in 77 belongs to the block starting at 64.

| Result | Expected value |
| --- | --- |
| Network prefix | `10.20.0.64/26` |
| Address range | `10.20.0.64` through `10.20.0.127` |
| Usable range | `10.20.0.65` through `10.20.0.126` |
| Total / usable | 64 / 62 |

If you planned to assign `.128` to another host in that block, it is already in the
next subnet. A gateway, DHCP pool or other reservation can further reduce the addresses
available to you. This calculation does not read those assignments.

## Know when subtracting two is wrong

For IPv4 through `/30`, the planner excludes the network and broadcast addresses from
the usable count. Try `10.20.0.76/31` for a point-to-point link: both `.76` and `.77`
count. A `/32` contains one address.

IPv6 has 128 bits. `2001:db8:1::7/64` normalizes to `2001:db8:1::/64` and contains
`18446744073709551616` addresses, including both ends of the range. That exact count
describes address space, not capacity, ownership or active devices.

## Compare a plan with the host

Check the address and prefix in [This Device](https://protopeek.shreyam1008.com.np/this-pc/#local-overview) for the actual
interface. An address inside your calculated range can still use a different interface
because of a more specific [kernel route](https://protopeek.shreyam1008.com.np/route-evidence/). The planner does not change
routes, reserve addresses or establish reachability.

Only an RFC 1918 IPv4 block of `/24` or narrower can prepare a
[Nearby devices](https://protopeek.shreyam1008.com.np/network-workbench/#start-with-nearby-devices) plan. That optional
handoff is separate from the calculation and sends no discovery probes by itself.
