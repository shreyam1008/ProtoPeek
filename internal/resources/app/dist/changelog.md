## Unreleased

## v0.13.0 — 2027-01-01

- **Open a service:** Start a WebSocket, SSE or Cap’n Proto TCP/TLS draft from Home. Nothing connects until you ask. A successful gRPC connection now opens the request editor and clears the draft notice.
- **Nearby devices:** Filter addresses by IP, name, advertised service, device clue, MAC or observed TCP port. Possible phone and tablet labels show the advertised name behind the guess. TCP replies without interface evidence stay in a separate list.
- **Network path:** Select a hop in the round-trip chart or a location on the country map. Compare responders separately, see sub-millisecond replies and keep gaps where timings or locations are missing. Public IP lookup stays optional.
- **Extensions:** Open editable HTTP drafts for Prometheus readiness, Grafana health and OpenTelemetry Collector health. The library now has 40 entries, including 21 managed companions.
- **Tailscale:** Search for TailScout or MagicDNS. On eligible peers, use a MagicDNS name for a service draft and inspect the last protocol reported by the installed client.
- **Peer-to-peer transfer:** Copy a raw IPFS CIDv1 from a completed transfer up to 2 MiB. `pp share cid` checks a file offline without starting a sharing session or publishing the file.
- **CLI and MCP:** `pp extensions list` and the paired `extensions_list` tool share integration IDs, managed IDs and loopback request examples. Listing them needs no network or host lookup. Use `pp extensions status` for installed versions.
