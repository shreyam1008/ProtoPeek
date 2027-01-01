# ChatGPT web and local diagnostic summaries

> Describe a local API problem in ChatGPT web using a minimal example. Review what stays private and when a paired local CLI client is appropriate.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/chatgpt-web/)

Overview: [Local AI agents](https://protopeek.shreyam1008.com.np/ai-agents/)

**Stable · v0.13.0.** The external link and example prompt include no workbench results. You control anything pasted into a hosted conversation.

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
[HTTP](https://protopeek.shreyam1008.com.np/http-workbench/) and review their destination before sending.

For a terminal client that can run `protopeek mcp`, use the separate
[Codex CLI setup](https://protopeek.shreyam1008.com.np/codex-cli/) and review local permissions.
