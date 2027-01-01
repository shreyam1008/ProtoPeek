# OpenCode local MCP configuration

[OpenCode](https://opencode.ai/docs/mcp-servers/) supports local and remote MCP
servers. ProtoPeek supplies a local command. The server runs alongside your
client and reads the connection file for the intended workbench.

## Use the OpenCode profile

Enable read-only pairing in **Settings → AI agents**. Choose **OpenCode** and
merge the generated local entry into the `mcp` object in the indicated config.
Keep the command as an array and the pairing path in `environment`. A generic
`mcpServers` fragment has a different shape.

## Diagnose a missing tool

Run `opencode mcp list` from the workspace you intend to use. If `protopeek`
is disabled, review the effective configuration. If it cannot start, check
the executable path from the same terminal. If pairing fails after moving a
profile, generate a fresh fragment for that workbench.

Ask for the current workbench version using `workbench_info`. Check the
[activity log](../ai-agents.md#connect-and-watch) to confirm which instance
handled the call. Disable unused servers when you don't need their tools.
