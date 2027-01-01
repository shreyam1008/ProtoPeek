# Import OpenAPI or Swagger JSON

> Try a working OpenAPI JSON example, load a Swagger or Scalar definition, and review path parameters, server URLs and example values before sending.

[Read the HTML guide](https://protopeek.shreyam1008.com.np/openapi-import/)

Overview: [HTTP workbench: REST requests and JSON](https://protopeek.shreyam1008.com.np/http-workbench/)

**Stable · v0.13.0.** A URL import fetches the document. Selecting an operation prepares a request without calling that operation.

An [OpenAPI document](https://spec.openapis.org/oas/latest.html) describes an
HTTP API's paths, methods, parameters, bodies and responses. A definition can
outlive a deployment. Check the server and example values before trying an
operation. The older [Swagger 2.0 format](https://swagger.io/specification/v2/)
describes its base URL with different fields.

Use **Inspect → HTTP → Request tools → Import OpenAPI** to turn an API definition into a
searchable list of operations. Importing lists the operations. Selecting one fills the
HTTP editor. Only **Send** calls the selected API operation.

## Try a local definition

Save this example as `jobs.json` and choose **Choose JSON file**. The file is read in your
browser. You can check the resulting draft without starting a service.

```json
{
  "openapi": "3.0.3",
  "info": { "title": "Local jobs", "version": "1.0" },
  "servers": [{ "url": "http://localhost:8080/v1" }],
  "paths": {
    "/jobs/{id}": {
      "get": {
        "summary": "Read a job",
        "parameters": [
          { "in": "path", "name": "id", "required": true,
            "schema": { "type": "integer", "example": 42 } },
          { "in": "query", "name": "detail",
            "schema": { "type": "boolean", "default": true } }
        ],
        "responses": { "200": { "description": "Job details" } }
      }
    }
  }
}
```

Search for `Read a job`. The operation list shows the template `/jobs/{id}`. Select it and
check for `GET http://localhost:8080/v1/jobs/42` and a separate `detail` query parameter set
to `true`. Removing the `id` example leaves a placeholder: replace it with a real fixture ID
before sending.

## Import from a running service

Choose **Import URL** with the direct JSON URL of your own service. Unlike a file import,
this makes a real GET through the local HTTP relay. It can follow redirects. A Swagger UI
or Scalar page can trigger a second fetch when its HTML exposes a recognized definition link.
If the link is built only by page scripts, supply the direct JSON URL instead.

The JSON document must be OpenAPI 3.x or Swagger 2.0, at most 2 MiB and 1,000 supported operations.
Export YAML as JSON first. Bundle external references into the document: the importer can resolve
local references such as `#/components/schemas/Job`, without fetching a tree of remote schemas.

## Review the generated request

Selecting an operation replaces the editor fields, cancels an active request and clears the old
response and auth settings. Check the server URL even if the documentation came from your own
machine. An operation can override the document's server, and a missing base URL can yield a
localhost draft. Examples and generated values are starting points, not validated test data.

After editing, use the [HTTP response inspector](https://protopeek.shreyam1008.com.np/http-workbench/#read-the-response-as-http).
For one real browser request, [import cURL](https://protopeek.shreyam1008.com.np/curl-import/) instead. The operation list is
temporary; save individual recipes explicitly if you need them later.
