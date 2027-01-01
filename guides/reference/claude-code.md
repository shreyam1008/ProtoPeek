# Claude Code MCP setup and project approval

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
[agent activity](../ai-agents.md#connect-and-watch). A successful connection
does not require enabling writes.
