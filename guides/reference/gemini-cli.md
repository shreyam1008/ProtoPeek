# Gemini CLI MCP servers and folder trust

[Gemini CLI](https://geminicli.com/docs/tools/mcp-server/) discovers tools
from configured MCP servers. With folder trust enabled, project configuration
can remain inactive until the user reviews the workspace.

## Merge one server

In the local workbench choose **Settings → AI agents**, enable pairing and
leave writes disabled. Open the Gemini CLI profile. Copy only the generated
`protopeek` entry into the appropriate `mcpServers` object. A second top-level
object with the same key can hide existing servers.

## Verify the connection

Run `gemini mcp list` in the intended folder. If the server is missing, check
the configuration scope and trust decision. If it is present but disconnected,
check the executable and pairing-file paths under the same operating-system
account as Gemini CLI.

Request `extensions_list` and confirm a new call in the
[ProtoPeek workbench](../ai-agents.md). The example URLs in the response
are data. Calling `http_request` is a separate, network-capable operation.
