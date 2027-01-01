# Codex CLI with ProtoPeek MCP

> Connect Codex CLI to a local ProtoPeek MCP server, check discovery with codex mcp list and review a read-only extension lookup in the workbench.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/codex-cli/)

Overview: [Local AI agents](https://protopeek.shreyam1008.com.np/ai-agents/)

**Stable · v0.13.0.** The profile generates a TOML fragment. The client launches ProtoPeek over stdio.

[Codex CLI](https://developers.openai.com/codex/mcp/) can start a local tool
server as a subprocess. The client writes Model Context Protocol messages to
standard input and reads responses on standard output. ProtoPeek pairs that
process with a running workbench.

## Configure a read-only connection

Start ProtoPeek locally and enable pairing under **Settings → AI agents**.
Keep writes off. Choose **Codex CLI** under Extensions or agent setup. Merge
the generated TOML server section into the configuration indicated by the
client. Preserve existing servers. Avoid putting a machine-specific pairing
file in a shared project.

## Check discovery before trying a request

Use `codex mcp list` to check that the client sees `protopeek`. If the shell
finds it and the editor does not, compare their environments and use the
absolute executable path in the generated fragment. Restart the client after
changing its configuration.

Try `extensions_list` first: it reads the catalog without inspecting the host.
Check the activity entry in ProtoPeek and revoke pairing when finished.
[Pairing and permissions](https://protopeek.shreyam1008.com.np/ai-agents/) explains which tools can make requests.
