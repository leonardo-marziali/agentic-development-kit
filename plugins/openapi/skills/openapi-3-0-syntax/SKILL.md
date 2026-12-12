---
name: openapi-3-0-syntax
description: 'Use when reading, writing or fixing an OpenAPI 3.0.x document (root `openapi: 3.0.0`–`3.0.4`) — servers, requestBody, components, content/media types, parameter style/explode, `nullable`, schema keywords, file uploads, discriminator, callbacks, links, securitySchemes. Lists what 3.0 allows, especially the JSON Schema keywords it does NOT support (type arrays, const, examples in schemas, numeric exclusiveMinimum). Not for 3.1/3.2 or Swagger 2.0 documents.'
user-invocable: false
---

# OpenAPI 3.0 syntax

OpenAPI 3.0's latest patch is **3.0.4** (2024-10-24). Any `3.0.x` value means
the same feature set; use the patch the project already uses.

3.0's Schema Object is **not** full JSON Schema. Most of the mistakes in 3.0
documents are 3.1 syntax that looks right but is invalid or ignored here.

Spec: <https://spec.openapis.org/oas/v3.0.4.html>

## Root object

The root fields are `openapi`, `info`, `servers`, `paths`, `components`,
`security`, `tags`, `externalDocs`. `openapi`, `info` and `paths` are required.
There are no `webhooks`, no `jsonSchemaDialect`, no `info.summary` and no
`license.identifier` (a license has `name` and `url`).

```yaml
openapi: 3.0.4
info:
  {
    title: Pet Store API,
    version: 1.0.0,
    license: { name: MIT, url: https://opensource.org/license/mit },
  }
servers:
  - url: https://{region}.api.example.org/v1
    variables:
      region: { default: eu, enum: [eu, us] } # default is required
```

- `servers` can also be set on a Path Item or an Operation.
- `components` holds `schemas`, `responses`, `parameters`, `examples`,
  `requestBodies`, `headers`, `securitySchemes`, `links`, `callbacks`. Keys must
  match `^[a-zA-Z0-9.\-_]+$`.

## Paths and operations

- Path Item fields: `$ref`, `summary`, `description`, `get`, `put`, `post`,
  `delete`, `options`, `head`, `patch`, `trace`, `servers`, `parameters`.
- Operation fields: `tags`, `summary`, `description`, `externalDocs`,
  `operationId`, `parameters`, `requestBody`, `responses` (required),
  `callbacks`, `deprecated`, `security`, `servers`.
- A `requestBody` on GET, HEAD or DELETE is ignored by consumers. Don't model
  one there.

## Parameters

- `in` is one of `query`, `header`, `path`, `cookie`. Bodies and form fields go
  in `requestBody`.
- Each parameter uses `schema` **or** `content` (a map with exactly one entry).
- `example` and `examples` are mutually exclusive.
- `required: true` is mandatory for path parameters.
- Header parameters named `Accept`, `Content-Type` or `Authorization` are
  ignored: model those through `content` and `security`.

Serialization uses `style` and `explode` (not 2.0's `collectionFormat`):

- **`form` (default for query/cookie)** (query, cookie): `csv` with
  `explode: false`; `multi` with `explode: true` (the default)
- **`simple` (default for path/header)** (path, header): `csv`
- **`spaceDelimited` / `pipeDelimited`** (query): `ssv` / `pipes`
- **`deepObject`** (query, objects): none
- **`matrix` / `label`** (path): none

## Request bodies and responses

```yaml
requestBody:
  required: true # default false
  content:
    application/json:
      schema: { $ref: '#/components/schemas/NewPet' }
      examples:
        cat: { summary: A cat, value: { name: Tom, kind: cat } }
responses:
  '201':
    description: Created. # required on every response
    headers:
      Location: { schema: { type: string, format: uri } }
    content:
      application/json:
        schema: { $ref: '#/components/schemas/Pet' }
  4XX: { $ref: '#/components/responses/Error' } # ranges allowed
```

- A Media Type Object has `schema`, `example` or `examples` (a map of Example
  Objects: `summary`, `description`, `value` or `externalValue`), and `encoding`
  (multipart and form bodies only).
- `responses` is required on an operation, and every response needs a
  `description`.

## Schema Object: the 3.0 subset

The 3.0 Schema Object is an extended subset of JSON Schema Draft Wright-00
(draft 5). Any JSON Schema keyword the spec doesn't list is **unsupported**.

**Supported:**

- `title`, `type`, `format`, `description` (CommonMark), `default`, `enum`;
- `multipleOf`, `maximum`, `exclusiveMaximum`, `minimum`, `exclusiveMinimum`;
- `maxLength`, `minLength`, `pattern`;
- `items`, `maxItems`, `minItems`, `uniqueItems`;
- `properties`, `additionalProperties`, `required`, `maxProperties`,
  `minProperties`;
- `allOf`, `oneOf`, `anyOf`, `not`.

**3.0-specific keywords:** `nullable`, `discriminator`, `readOnly`, `writeOnly`,
`xml`, `externalDocs`, `example`, `deprecated`.

- `type: string` + `nullable: true` → `type: [string, 'null']`. In 3.0 `type`
  must be a single string, and `'null'` is not a type.
- `minimum: 0` + `exclusiveMinimum: true` (a boolean modifier) →
  `exclusiveMinimum: 0`. A number is invalid in 3.0.
- `example: {...}` (singular, in a schema) → `examples: [...]` in a schema,
  which is unsupported.
- `enum: [ok]` → `const: ok`, which is unsupported.
- `items: { type: string }` (an object; required when `type: array`) → tuple
  `items: [...]` or `prefixItems`, which are unsupported.
- `allOf: [{ $ref: ... }]` + siblings in a wrapper → siblings next to `$ref`: in
  3.0 they are **ignored**.

These are also unsupported: `if`/`then`/`else`, `$id`, `$schema`, `$defs`,
`patternProperties`, `dependencies`, `contains`, `propertyNames`,
`contentEncoding`, `contentMediaType`.

**Notes on the 3.0-specific keywords:**

- `nullable: true` only takes effect when `type` is set in the same schema.
  Redocly's `nullable-type-sibling` rule is an error under `recommended`. With
  `enum`, add `null` to the enum too, or validators reject null.
- `readOnly` properties are sent only in responses, and `writeOnly` only in
  requests. A `required` readOnly property is required in responses only.
- `discriminator` is an object, `{ propertyName, mapping }`. It is legal only
  alongside `oneOf`, `anyOf` or `allOf`, and the property must be `required`.

## File uploads and binary content

```yaml
requestBody:
  content:
    application/octet-stream: # raw body
      schema: { type: string, format: binary }
    multipart/form-data:
      schema:
        type: object
        properties:
          file: { type: string, format: binary } # a file part
          files: { type: array, items: { type: string, format: binary } }
          meta: { $ref: '#/components/schemas/Meta' }
      encoding:
        file: { contentType: 'image/png, image/jpeg' } # a comma-separated list
```

`format: binary` means raw bytes. `format: byte` means base64 inside JSON or
form text. Multipart bodies **require** a schema.

## Security

`type` is one of `apiKey`, `http`, `oauth2`, `openIdConnect`. There is no
`mutualTLS`; that is 3.1.

```yaml
components:
  securitySchemes:
    bearer: { type: http, scheme: bearer, bearerFormat: JWT }
    basic: { type: http, scheme: basic }
    key: { type: apiKey, in: cookie, name: session } # in: query | header | cookie
    oidc:
      {
        type: openIdConnect,
        openIdConnectUrl: https://auth.example.org/.well-known/openid-configuration,
      }
    oauth:
      type: oauth2
      flows: # several flows in one scheme
        authorizationCode: # 2.0's accessCode
          authorizationUrl: https://auth.example.org/authorize
          tokenUrl: https://auth.example.org/token
          scopes: { pets:read: Read pets }
        clientCredentials: # 2.0's application
          tokenUrl: https://auth.example.org/token
          scopes: {}
```

`security: [{}]` in the list, or `security: []` on an operation, marks anonymous
access.

## Callbacks and links

- `callbacks`: `{ eventName: { '{$request.body#/callbackUrl}': <Path Item> } }`
  describes requests the API makes back to the client.
- `links`: on a response,
  for example:

  ```yaml
  links:
    GetPet:
      operationId: getPet
      parameters: { petId: '$response.body#/id' }
  ```

## `$ref`

`$ref` is a JSON Reference (`#/components/schemas/Pet`, `./pet.yaml`,
`common.yaml#/components/responses/Error`). In 3.0 every sibling of a `$ref` is
ignored, including `description`. To add a description to a referenced schema,
wrap it: `allOf: [{ $ref: ... }]` plus `description:`.

Validate with `redocly lint <root>` after every edit.
