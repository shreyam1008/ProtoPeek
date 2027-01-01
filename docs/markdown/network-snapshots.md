# Compare network snapshots

> Compare two saved network observations, read added, missing or ambiguous records, and restore the editable map while preserving snapshot history.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/network-snapshots/)

Overview: [Network workbench: devices, packets and latency](https://protopeek.shreyam1008.com.np/network-workbench/)

**Stable · v0.13.0.** Snapshots are browser-local. A missing observation does not prove an outage, and map lines do not establish physical links.

To investigate a change, keep the **editable map** separate from the **saved observations**.
Moving a node or correcting a device label on today's map does not rewrite the snapshot
you saved yesterday.

## Save two comparable observations

For example, suppose a lab service moved to a different network interface. In
**Network → Network path**, use **Save trace** for the [original path](https://protopeek.shreyam1008.com.np/route-evidence/).
After the change, save another observation of the same destination from the same machine.
Check that both observations appear under the same workspace in **Network history**.

You can also compare saved [Nearby devices](https://protopeek.shreyam1008.com.np/network-workbench/#start-with-nearby-devices)
observations. Record the scope, source interface and observation conditions; different inputs
can explain differences in the result. Snapshots from separate workspaces do not form an A/B pair.

## Annotate the evidence map

Open **Network evidence map**. Add a meaningful label or note to the relevant node and choose
**Save edits**. A manual group called `Lab` records your context, not observed VLAN membership.
A trace line records an inferred sequence, not a cable. A silent hop can appear as a placeholder
without identifying a router.

Saving edits updates the current map. To compare two moments, you still need two saved
observations. If the interactive canvas is unavailable on a large workspace, use the paged
inventory to inspect nodes and relationships.

## Interpret the comparison

Open **Network history → Compare observations**. Choose the earlier snapshot as **Observation A**
and the later one as **Observation B**. Expand a change to read its details and sources.

| Result | Example interpretation |
| --- | --- |
| Added | A new responder appears in B. It may have existed earlier without answering. |
| Not observed | A responder in A did not appear in B. A timeout or shorter observation could explain it. |
| Changed | Check whether the difference is service evidence, an annotation or a provider label. Layout and time alone are excluded. |
| Ambiguous | Shared identities prevent a unique match. Do not merge the records on the strength of a label. |

## Restore or export without losing context

For a backup choose **JSON**. The `protopeek-network` document retains history and sources.
GraphML drops snapshots and service details. CSV is a flat export for a spreadsheet.
Review internal addresses and notes before sharing any format.

To make an older snapshot editable, save or discard pending map edits, then choose
**Use as current map → Confirm restore current map**. This replaces the current view while
keeping the timeline. It makes no change to the network. If storage is session-only, export
before leaving. See [browser storage limits](https://protopeek.shreyam1008.com.np/network-workbench/#local-storage-and-exchange-formats).
