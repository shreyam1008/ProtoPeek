# LM Studio model lists and MCP setup

> Check LM Studio’s OpenAI-compatible model list from ProtoPeek, then configure the reverse connection so LM Studio can use local MCP tools.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/lm-studio/)

Overview: [Local AI agents](https://protopeek.shreyam1008.com.np/ai-agents/)

**Stable · v0.13.0.** HTTP model discovery and stdio tool pairing have independent addresses, permissions and lifetimes.

[LM Studio](https://lmstudio.ai/docs/developer/openai-compat) can expose a local
HTTP API for applications that speak the OpenAI-compatible format. It can
also act as an MCP client. The two connections run in opposite directions.

## From ProtoPeek to LM Studio

Start the server in LM Studio. Open **Extensions → LM Studio** and check
`GET http://127.0.0.1:1234/v1/models` against the displayed address. Choose
**Send**. Look for the `data` array and model IDs. A successful list confirms
discovery; a generation request may still need memory or a compatible model.

## From LM Studio to ProtoPeek

Choose **Configure LM Studio** to open [AI agent setup](https://protopeek.shreyam1008.com.np/ai-agents/).
Enable local pairing, leave writes off and merge the generated configuration
into LM Studio's MCP settings. Check that the executable path is visible to
the desktop application. Try a read-only `extensions_list` call.

If HTTP works and tools are absent, check the client configuration and
pairing status. Changing the HTTP server port won't repair a stdio pairing.
