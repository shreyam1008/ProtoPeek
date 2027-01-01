# Read a PCAP or PCAPNG file

> Open a packet capture locally without Wireshark. Filter retained rows, compare endpoint pairs, interpret TCP gaps and export metadata without payload.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/pcap-reader/)

Overview: [Network workbench: devices, packets and latency](https://protopeek.shreyam1008.com.np/network-workbench/)

**Stable · v0.13.0.** The built-in file reader contacts no captured endpoints. Payload reconstruction is opt-in and cannot decrypt traffic.

A capture file stores packets as seen at one interface or collection point.
[PCAPNG](https://www.wireshark.org/docs/wsug_html_chunked/ChIOOpenSection.html)
can store observations from multiple interfaces. Retain the interface and
timestamp when comparing a packet with a request. For live capture
prerequisites, see [Wireshark and dumpcap](https://protopeek.shreyam1008.com.np/wireshark/).

Open **Network → Packets**, choose a `.pcap`, `.pcapng` or `.cap` file from your own test
environment and select **Inspect file**. ProtoPeek sends the file to its local server for
analysis. It does not contact captured endpoints. Reading a file requires neither Wireshark
nor a capture driver.

## Find one conversation

Suppose a test run against your development API stalled. You have a saved capture and a log
entry for TCP port `8080`.

1. Read the format, packet count and warnings before applying filters.
   The input limit is 16 MiB. ProtoPeek parses at most 20,000 packet records and retains the
   first 2,000 rows. A summary of 4,500 parsed packets does not mean all 4,500 are searchable.
2. Enter `8080` in **Filter packets** and check the matching addresses and ports.
   The filter searches text, including decoded details. A text match alone does not establish
   that the number is a port. Select a row to inspect its timestamp and protocol details.
3. Expand **endpoint pairs** and select the matching conversation.
   Compare direction counts and the observed time span. Clear the text and protocol filters
   to see all retained rows for the selected pair. TCP and UDP remain separate, as do different
   PCAPNG sections and interfaces.

If the request appears without a reply, first check the capture window, recording interface
and retention warning. Missing rows do not prove that the server never responded.

## Decide whether TCP bytes will help

Metadata is the default. It can show TCP flags, DNS questions, HTTP methods or statuses and
TLS record signatures where decoded. A QUIC-like header does not identify the encrypted
application. The reader cannot decrypt traffic or attribute it to a process.

For a non-sensitive test fixture, select **Reconstruct TCP payload evidence** before
inspection, then **View TCP payload evidence**. Compare directions separately. A gap means bytes
are unavailable; conflicting overlap is withheld. Neither is a reason to join the surrounding
text into one message. The limits are 32 flows, 512 segments, 64 KiB per flow and 256 KiB total.
Choose **Forget retained payload** when finished.

## Export the right artifact

**Save metadata** writes JSON for the report, not a filtered capture. It excludes reconstructed
payload, but addresses, DNS names and the source name can still be sensitive. Review the file
before sharing it. **Clear results** leaves the original capture intact.

Keep that original for deeper work in Wireshark. [Live capture](https://protopeek.shreyam1008.com.np/network-workbench/#explicit-capture-through-installed-dumpcap)
is a separate, metadata-only workflow with [host prerequisites](https://protopeek.shreyam1008.com.np/extensions/#capture-setup).
For current process ownership, use [local listeners](https://protopeek.shreyam1008.com.np/local-listeners/) on a supported host.
