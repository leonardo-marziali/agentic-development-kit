---
name: swagger-2-0-syntax
description: "Use when reading, writing or fixing a Swagger 2.0 document (root `swagger: '2.0'`) — host/basePath/schemes, definitions, `in: body` and `in: formData` parameters, `type: file` uploads, collectionFormat, consumes/produces, securityDefinitions and oauth2 flows. Lists what 2.0 allows and the OpenAPI 3.x constructs that are invalid in it. Not for documents whose root says `openapi: 3.x`."
user-invocable: false
---

# Swagger 2.0 syntax

Swagger 2.0 (OpenAPI 2.0, published 2014-09-08) is frozen. Edit 2.0 documents in
2.0 syntax. Never "fix" one by adding 3.x constructs such as `components`,
`requestBody`, `servers`, `oneOf` or `nullable`: they are invalid here.
Upgrading is a separate task (see `openapi-version-migration`).

Spec: <https://spec.openapis.org/oas/v2.0.html>

## Root object

The root fields are `swagger`, `info`, `host`, `basePath`, `schemes`,
`consumes`, `produces`, `paths`, `definitions`, `parameters`, `responses`,
`securityDefinitions`, `security`, `tags`, `externalDocs`, and `x-*`. `swagger`,
`info` and `paths` are required.

```yaml
swagger: '2.0' # a string: quote it
info:
  title: Inventory API # required
  version: 1.0.0 # required; the API's version, not the spec's
  license:
    name: Apache 2.0
    url: https://www.apache.org/licenses/LICENSE-2.0
host: api.example.org # host[:port] only: no scheme, no path, no templating
basePath: /v1 # must start with /
schemes: [https] # http | https | ws | wss
consumes: [application/json] # global request MIME types
produces: [application/json] # global response MIME types
```

- There is no `servers` and no server templating; one host per document.
- Root `parameters` and `responses` hold **reusable definitions** to `$ref`.
  They are not applied globally.

## Paths and operations

- Path Item fields: `$ref`, `get`, `put`, `post`, `delete`, `options`, `head`,
  `patch`, `parameters`. There is no `trace`, and no path-level
  `summary`/`description`.
- Operation fields: `tags`, `summary`, `description`, `externalDocs`,
  `operationId`, `consumes`, `produces`, `parameters`, `responses` (required),
  `schemes`, `deprecated`, `security`. An operation's `consumes`/`produces`
  replace the global ones.

## Parameters

`in` is one of `query`, `header`, `path`, `formData`, `body`.

**Body.** At most one `in: body` parameter, and never alongside `formData`
parameters in the same operation. It takes a `schema`, and its `name` is
documentation only:

```yaml
parameters:
  - name: item
    in: body
    required: true
    schema:
      $ref: '#/definitions/Item'
```

**Everything else** (query, header, path, formData) takes inline `type` and
`format`, not `schema`:

- `type` is one of `string`, `number`, `integer`, `boolean`, `array`, `file`.
  Objects are not allowed.
- Validation keywords sit directly on the parameter: `enum`, `default`,
  `minimum`, `maximum`, `exclusiveMinimum`/`exclusiveMaximum` (booleans),
  `minLength`, `maxLength`, `pattern`, `minItems`, `maxItems`, `uniqueItems`,
  `multipleOf`.
- Arrays need `items` (an Items Object with no files or models) and optionally
  `collectionFormat`:
  - `csv` (default), `ssv`, `tsv`, `pipes`;
  - `multi` (repeated `?tag=a&tag=b`), for `query` and `formData` only.
- `required: true` is mandatory for `in: path`. `allowEmptyValue` applies only
  to `query` and `formData`.

```yaml
- name: status
  in: query
  type: array
  items: { type: string, enum: [available, sold] }
  collectionFormat: multi
```

### File uploads

```yaml
consumes: [multipart/form-data]
parameters:
  - name: file
    in: formData
    type: file # only valid in formData, with multipart/form-data
    required: true # or application/x-www-form-urlencoded consumes
  - name: note
    in: formData
    type: string
```

`type: file` is also allowed as the root of a response `schema` (a file
download). It is **not** valid inside `definitions`.

## Responses

- Response fields: `description` (required), `schema`, `headers`, `examples`.
- `examples` is a map keyed by MIME type:
  `examples: { application/json: {...} }`.
- Headers are simple-typed objects (`type`, `format`, `items`, validation
  keywords). They have no `schema`.
- There are no `content` maps: the media type comes from `produces`.

## Schemas (`definitions`)

The Schema Object is a subset of JSON Schema Draft 4.

- **Available:**
  - `$ref`, `type`, `format`, `title`, `description`, `default`, `enum`,
    `required`;
  - `properties`, `additionalProperties`, `items`, `allOf`;
  - numeric and length limits, `maxProperties`/`minProperties`;
  - `readOnly`, `xml`, `externalDocs`, `example`.
- **`discriminator`** is a plain string, the property name. That property must
  be listed in `required`. Polymorphism is `allOf` plus a discriminator.
- **Not available:** `oneOf`, `anyOf`, `not`, `nullable`, `writeOnly`,
  `deprecated` on schemas, `const`, and type arrays. Don't use them; Redocly
  reports them as `struct` errors.
- **Null:** 2.0 has no standard way to express it. `x-nullable: true` is a
  vendor extension that some tools (go-swagger, NSwag, Redoc) honour. Use it
  only if the project already does, and say that it is non-standard.
- **Formats:** `int32`, `int64`, `float`, `double`, `byte` (base64), `binary`,
  `date`, `date-time`, `password`, plus any custom string.
- `$ref` targets `#/definitions/Name`, `#/parameters/Name` and
  `#/responses/Name`. `#/components/...` doesn't exist in 2.0. Siblings next to
  a `$ref` are ignored.

## Security (`securityDefinitions`)

`type` is one of `basic`, `apiKey`, `oauth2`. There is no bearer, no OpenID
Connect, and no cookie API keys.

```yaml
securityDefinitions:
  basicAuth: { type: basic }
  apiKey: { type: apiKey, in: header, name: X-API-Key } # in: query | header
  oauth:
    type: oauth2
    flow: accessCode # implicit | password | application | accessCode
    authorizationUrl: https://auth.example.org/authorize # implicit, accessCode
    tokenUrl: https://auth.example.org/token # password, application, accessCode
    scopes: { read:items: Read items } # required, may be {}
security:
  - oauth: [read:items]
```

Each oauth2 scheme has exactly **one** `flow`; declare one scheme per flow. A
bearer token is usually modelled as `apiKey` / `in: header` /
`name: Authorization`, with a description saying `Bearer <token>`.

## Common mistakes in 2.0 documents

- `requestBody:` → an `in: body` parameter with `schema`
- `content: { application/json: { schema } }` → `schema:` on the response, plus
  `produces`
- `servers: [{ url }]` → `host` + `basePath` + `schemes`
- `components: { schemas }` / `#/components/schemas/X` → `definitions` /
  `#/definitions/X`
- `schema:` on a query parameter → inline `type`/`format`/`items`
- `nullable: true`, `oneOf` → not available (see above)
- `type: http, scheme: bearer` → `type: apiKey, in: header, name: Authorization`
- `flows: { clientCredentials }` → `flow: application`

After editing, run `redocly lint <file>` (Redocly fully supports 2.0). Note that
`redocly split` and `redocly join` do not accept 2.0, and oasdiff can't compare
it.
