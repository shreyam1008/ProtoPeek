# Import a cURL request

> Preview a browser’s Copy as cURL command in a local HTTP editor. Check cookies, quoting, body, timeout and compression before sending the request.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/curl-import/)

Overview: [HTTP workbench: REST requests and JSON](https://protopeek.shreyam1008.com.np/http-workbench/)

**Stable · v0.13.0.** The importer parses one bash/POSIX cURL command. Preview and Load do not send it.

[curl](https://curl.se/docs/manpage.html) is a command-line transfer client.
The importer reads a supported HTTP command into an editable request. It
doesn't run the shell. Review copied headers first: a browser can put a
session cookie or authorization value directly into the command.

To reproduce a request from your development browser, copy it as **cURL (bash)** and open
**Inspect → HTTP → Request tools → Import cURL**. Paste the text into the importer. You can
inspect the request before making a network call, without running a shell command.

## Preview a request without sending it

Try this example for a local service you control. The endpoint does not need to be running
to preview the request.

```sh
curl 'http://localhost:8080/jobs?state=ready&state=waiting' \
  -H 'Accept: application/json' \
  --max-time 5 \
  --compressed
```

1. Choose **Preview request**.
   Expect `GET`, one header, zero body bytes and a five-second timeout. The compression notice
   is intentional: the local relay negotiates and decodes gzip. It omits `--compressed` and
   `Accept-Encoding` and does not decode other content encodings.
2. Choose **Load into editor**.
   Check the complete URL, including both `state` values. Inspect the live headers and any auth
   fields. Loading replaces the current draft. It does not contact the service.
3. Choose **Send** only when the method and destination are right.
   Compare the returned status, protocol and body with your browser's result. The request runs
   from the ProtoPeek host, which may have different DNS, proxies or trust roots.

[Session activity](https://protopeek.shreyam1008.com.np/session-activity/) can help you distinguish
an HTTP error response from a failed connection. Return to the editor for the full response.

## Resolve common import errors

| Source text | What to change |
| --- | --- |
| PowerShell, cmd or a shell pipeline | Copy the bash/POSIX form of one command, without a prompt or shell expansion. |
| Unquoted `&` in a query | Quote the whole URL. Use `--globoff` for literal brackets in a query. |
| `--data @body.json` or several data flags | Supply one inline text body. For JSON, `--json` sets JSON defaults; plain `-d` defaults to form encoding. |
| `-L`, a proxy option or disabled TLS verification | Review the original transport requirements. These options are rejected; a different policy can produce a different result. |

Import accepts one absolute HTTP(S) URL and at most 512 KiB of command text. It reads no files
or stdin. Literal cookies are supported, but the importer does not read a browser cookie jar.

## Keep a reusable version

Browser copies can include live cookies, tokens and private body text. Remove anything unrelated
before pasting. The preview sanitizes the displayed URL; it does not sanitize your clipboard.
Credentials stay in the live editor. Bodies are not saved automatically, but an explicitly
included saved body or a copied command can contain the original text.

Use [Saved requests and environments](https://protopeek.shreyam1008.com.np/http-workbench/#reuse-without-hiding-secrets) for reuse.
If you have a list of operations rather than a recorded request, [import OpenAPI JSON](https://protopeek.shreyam1008.com.np/openapi-import/).
