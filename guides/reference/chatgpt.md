# ChatGPT web and local diagnostic summaries

[ChatGPT web](https://help.openai.com/en/articles/11487775-connected-apps-in-chatgpt)
is a hosted conversation interface. A local ProtoPeek workbench can contain
private request bodies, account names, device addresses and session tokens.
Choose exactly which observations to share.

## Prepare a minimal example

In **Extensions → ChatGPT web**, review the companion prompt. It contains
no service results. Open the web app separately. For example, describe an
HTTP issue as “A local GET returns 200 and HTML when I expect JSON. Which
response headers should I check?” This preserves the symptom without sending
the URL or body.

## Keep the browser and terminal workflows separate

The external link does not upload a capture, pair your account or make a
local server reachable from the web. Avoid pasting session exports, local
pairing files or unredacted request commands. Reproduce suggested checks in
[HTTP](../http-workbench.md) and review their destination before sending.

For a terminal client that can run `protopeek mcp`, use the separate
[Codex CLI setup](codex.md) and review local permissions.
