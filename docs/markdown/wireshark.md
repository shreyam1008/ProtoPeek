# Wireshark capture and saved packets

> Choose between opening a PCAP in ProtoPeek and using Wireshark’s dumpcap helper. Check capture privileges and identify the right local interface.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/wireshark/)

Overview: [Network workbench: devices, packets and latency](https://protopeek.shreyam1008.com.np/network-workbench/)

**Stable · v0.13.0.** Live capture depends on host permissions. Opening a saved PCAP or PCAPNG uses the built-in reader.

[Wireshark](https://www.wireshark.org/docs/wsug_html_chunked/) decodes network
traffic. Its `dumpcap` companion captures packets. ProtoPeek's built-in file
reader can inspect an existing capture without a capture driver.

## Start with a saved file

Open a small authorized PCAP or PCAPNG in the [packet reader](https://protopeek.shreyam1008.com.np/pcap-reader/).
Compare the time, endpoints, protocol and packet lengths for one known request.
A TLS exchange can expose timing and record sizes while keeping application
content encrypted. Use the application workbench for request-level evidence.

## When live capture is unavailable

Open **Extensions → Wireshark capture** on the host that owns the interface.
Check the installed capture tool, driver and account permissions. Follow
[Wireshark's capture privileges guide](https://wiki.wireshark.org/CaptureSetup/CapturePrivileges)
for that OS. Keep the workbench itself unprivileged.

For an approved test on your own machine, select the interface and review
the capture limits. Loopback traffic can be absent from a Wi-Fi capture.
Keep files private: even metadata can include internal names and addresses.
