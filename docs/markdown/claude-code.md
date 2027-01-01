# Claude Code MCP setup and project approval

> Review a local ProtoPeek server definition in Claude Code, resolve pending project approval and confirm which workbench handled a read-only call.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/claude-code/)

Overview: [Local AI agents](https://protopeek.shreyam1008.com.np/ai-agents/)

**Stable · v0.13.0.** Claude Code handles project trust. The workbench controls pairing and permission to write.

[Claude Code](https://code.claude.com/docs/en/mcp) can start local MCP servers.
Project trust, permission to launch a server and ProtoPeek's own write
permission are separate decisions. A server can be configured while its tools
are still waiting for approval.

## Add the server in a trusted project

Open **Settings → AI agents** in the local workbench and enable a read-only
pairing. Select **Claude Code**. Review the executable path, `mcp` argument
and environment in the generated fragment. Merge the `protopeek` entry with
any existing `mcpServers` entries. Keep personal paths out of shared commits.

## Resolve a pending server

From the intended project, run `claude mcp get protopeek`. If the result
says **Pending approval**, inspect the server definition and approve it in
Claude Code only if you recognize the project and command. On Windows, check
whether the client runs natively or in WSL: paths and process environments differ.

Try a read-only `workbench_info` call and find it in
[agent activity](https://protopeek.shreyam1008.com.np/ai-agents/#connect-and-watch). A successful connection
does not require enabling writes.
