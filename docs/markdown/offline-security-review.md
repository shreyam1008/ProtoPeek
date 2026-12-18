# Review your own website offline

> Read a copy of your own HTTP response headers or package.json in the browser. Compare enforced and report-only policies and interpret declared dependencies.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/offline-security-review/)

Overview: [Website security evidence](https://protopeek.shreyam1008.com.np/security/)

**Stable · v0.11.0.** Review pasted text in the browser without contacting your site or a package registry. The report describes only what you supplied.

Open **Inspect → Security → Offline review**. Choose **Response headers**
or **package.json**. You can start with a sanitized copy from your own project; no website URL
is required. To compare the pasted information with a live response, use the
[website observation tools](https://protopeek.shreyam1008.com.np/security/) separately.

ProtoPeek processes up to 32 KiB in the browser when you choose **Review**. It does not send,
save or export the paste, or put it in a website draft or HEAD report. Editing the text dismisses
the result. **Clear**, switching sources or leaving Offline review removes the text and result.

## Read one response

In your browser's Network panel, select the document response you want to understand. Copy only
the response headers. Remove cookies, credentials, tokens, private URLs and any body. Paste one
`Name: value` per line, up to 128 lines. An initial HTTP status line is optional.

```http
HTTP/2 200
Content-Type: text/html
Content-Security-Policy-Report-Only: default-src 'self'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
```

Choose **Review headers**. In this example, MIME sniffing protection and Referrer-Policy are
**Observed**. Enforced CSP is **Not observed**: the report-only header does not block resources.
**Attention** calls out values to interpret, such as conflicting `nosniff` values or an HSTS
`max-age=0` that requests removal of the policy.

| Browser policy | What to check on your site |
| --- | --- |
| Strict-Transport-Security (HSTS) | Once HTTPS is reliable, start with a short `max-age` on HTTPS responses. Increase it gradually. Check all subdomains before adding `includeSubDomains`. |
| Content-Security-Policy (CSP) | Decide which sources the page needs. Test changes in report-only mode before enforcing them on HTML responses. |
| Frame embedding | Use CSP `frame-ancestors 'none'` for pages that must never be embedded, or list trusted parents. `default-src` does not cover `frame-ancestors`. |
| X-Content-Type-Options | Check script and stylesheet MIME types before sending `nosniff`. |
| Referrer-Policy | To omit paths from cross-origin referrers, consider `strict-origin-when-cross-origin`. |
| Permissions-Policy | If unused, disable camera and microphone access with `camera=(), microphone=()`. |

The labels describe only the supplied fields. They do not validate complete policy syntax,
browser enforcement or TLS. A missing field can also mean it was left out of the copy. Compare
your app and reverse proxy settings with the final document response for the relevant route.
Redirects, error pages and API responses may have different needs.

If you already have a **Response & TLS** result, expand **Response policies** in its HEAD evidence
report. It uses the same six checks plus the retained TLS, server and redirect evidence. Reading
the report makes no additional request. A certificate rejected during the handshake is unverified
peer evidence; check the hostname, dates, issuer and intermediate chain on your server.

## Understand a project's declared stack

Choose **package.json**. Paste just the dependency sections of your project's JSON, omitting
scripts, private packages and credentials. Choose **Review package.json**.

```json
{
  "dependencies": { "react": "^19.0.0" },
  "devDependencies": { "vite": "^8.0.0" }
}
```

Here React is a declared UI library and Vite a development build tool. The review counts up to
512 direct entries across `dependencies`, `devDependencies`, `optionalDependencies` and
`peerDependencies`. It shows typical roles for a small set of exact package names. Unknown
names count toward the total but are omitted from the list. It shows simple version requests
and hides other specifiers, including paths, URLs and aliases.

No script runs and no registry or file is consulted. A declared range is not an installed
version. Compare the lockfile, build output and deployment records to see what actually ships.
Headers in a HEAD report may identify an intermediary rather than the application. Neither
view produces a vulnerability verdict or score.
