# Ollama model discovery over HTTP

> Check the /api/tags endpoint on a local Ollama server. Inspect the models array in ProtoPeek and distinguish an empty inventory from a connection error.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/ollama/)

Overview: [Local AI agents](https://protopeek.shreyam1008.com.np/ai-agents/)

**Stable · v0.13.0.** The prepared GET lists models. It does not pull weights or generate text.

[Ollama](https://docs.ollama.com/api/introduction) runs models behind a local
HTTP API. Listing installed models is a small way to test the API before
starting a generation request that can load model weights into memory.

## List local models

Start Ollama using its own controls. In **Extensions → Ollama**, review the
`GET http://127.0.0.1:11434/api/tags` draft. Check the port, especially if
ProtoPeek runs in another environment. Choose **Send**. In the response,
open the JSON graph and expand `models` to inspect names, sizes and details.

## Interpret an empty list

An empty array means this server reported no installed models. Check which
account and model directory the server uses. A refused connection points
instead to its listener or network boundary. The request neither pulls a
model nor verifies that a model fits in memory.

Use [HTTP response inspection](https://protopeek.shreyam1008.com.np/http-workbench/) to compare two local
servers. [LM Studio](https://protopeek.shreyam1008.com.np/lm-studio/) exposes a different model-list format.
