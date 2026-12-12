---
name: openapi-3-1-syntax
description: 'Use this skill for ANY question or edit touching a document whose root says `openapi: 3.1.x`, even a quick one-line schema question you think you already know. Many 3.0 habits are wrong in 3.1 and break validation or lint, so check here before answering. Typical cases: how to make a field nullable (`nullable: true` no longer works), exclusiveMinimum/exclusiveMaximum that must now be numbers, `example` vs an `examples` array, `const`, `$ref` with sibling keywords, and binary or file bodies and uploads (`format: binary`/`byte` replaced by contentMediaType/contentEncoding). Also covers JSON Schema 2020-12 keywords, webhooks, components.pathItems, jsonSchemaDialect, license.identifier and mutualTLS. Do not use for 3.0, 3.2 or Swagger 2.0 documents, or for migrating between versions.'
user-invocable: false
---

# OpenAPI 3.1 syntax

OpenAPI 3.1's latest patch is **3.1.2** (2025-09-19); 3.1.1 and 3.1.2 only fixed
wording. 3.1 aligned the Schema Object with **JSON Schema 2020-12**. That
alignment is a breaking change from 3.0, but it is confined to schemas.
Everything outside schemas works as in 3.0 (see `openapi-3-0-syntax` for
parameters, style/explode, request bodies, callbacks and links). This skill
covers what differs.

Spec: <https://spec.openapis.org/oas/v3.1.2.html>

## Root object

- Fields: `openapi`, `info`, `jsonSchemaDialect`, `servers`, `paths`,
  `webhooks`, `components`, `security`, `tags`, `externalDocs`.
- **`paths` is optional**, but at least one of `paths`, `components` or
  `webhooks` must be present.
- `info.summary` is new.
- `license.identifier` (an SPDX expression, such as `Apache-2.0`) is new. It is
  mutually exclusive with `license.url`.
- `components.pathItems` is new: reusable Path Items, `$ref`-able from `paths`
  and `webhooks`.
- A server variable's `enum` **must not** be empty.
- An operation's `responses` is no longer required. List responses anyway:
  Redocly's `operation-2xx-response` and `operation-4xx-response` rules still
  expect them.

```yaml
openapi: 3.1.2
info:
  title: Orders API
  summary: Create and track orders.
  version: 1.0.0
  license: { name: Apache 2.0, identifier: Apache-2.0 }
webhooks:
  orderShipped: # requests the API sends to subscribers
    post:
      operationId: onOrderShipped
      summary: Order shipped
      requestBody:
        content:
          application/json:
            schema: { $ref: '#/components/schemas/Order' }
      responses:
        '200': { description: Acknowledged. }
```

`webhooks` replaces most uses of `callbacks` for out-of-band events. Keep
`callbacks` for URLs the client supplies in a request.

## Schemas are JSON Schema 2020-12

- `type: [string, 'null']`, or `oneOf: [{ $ref: ... }, { type: 'null' }]` →
  `nullable: true`. In 3.1 it is an unknown keyword that does nothing, so nulls
  get **rejected**. With `enum`, add `null` to the enum as well.
- `exclusiveMinimum: 0` (a number; drop `minimum`) → `minimum: 0` +
  `exclusiveMinimum: true`
- `examples: [{...}, {...}]` (an array) → `example:` in a schema, which is
  deprecated but still accepted
- `const: shipped` → a single-value `enum` (still valid, just less precise)
- `prefixItems: [...]` for tuples → an `items` array
- `$ref` with sibling keywords, which **apply** → an `allOf` wrapper to add a
  description

Now available:

- `const`, `if`/`then`/`else`;
- `$defs`, `$id`, `$anchor`, `$dynamicRef`/`$dynamicAnchor`, `$schema`;
- `dependentRequired`, `dependentSchemas`, `patternProperties`, `propertyNames`,
  `unevaluatedProperties`, `unevaluatedItems`,
  `contains`/`minContains`/`maxContains`;
- `contentEncoding`, `contentMediaType`, `contentSchema`;
- boolean schemas (`true`/`false`).

Also note:

- `readOnly`, `writeOnly` and `deprecated` are now JSON Schema annotations. The
  spec warns that `readOnly` behaves differently from 3.0, so don't rely on
  3.0's "required only in responses" rule; use separate request and response
  schemas where it matters.
- `format` is an annotation by default. Constrain with `pattern` or `enum` when
  validation matters.
- Inside schemas, unknown keywords are allowed as annotations. `x-` stays the
  convention for extensions everywhere else.
- `discriminator`, `xml`, `externalDocs` and `example` (deprecated) remain OAS
  keywords.
- The default dialect is `https://spec.openapis.org/oas/3.1/dialect/base`.
  Override it document-wide with `jsonSchemaDialect`, or per schema with
  `$schema`. Leave both alone unless the user needs another dialect.

### `$ref`

- **Schema Objects.** `$ref` is the JSON Schema keyword, and its siblings are
  evaluated: `{ $ref: '#/components/schemas/Money', description: Order total }`
  works. This can change validation results when upgrading from 3.0, where
  siblings were ignored.
- **Every other `$ref`** (to a parameter, response, Path Item and so on) is a
  Reference Object. Its only allowed siblings are `summary` and `description`,
  which override the target's. Redocly's `spec-ref-siblings` rule flags anything
  else.

## Binary data and file uploads

`format: binary` and `format: byte` no longer describe encoding. Use the content
keywords instead:

```yaml
requestBody:
  content:
    application/octet-stream: {} # raw bytes: no schema needed
    image/png: {} # the media type key already says what it is
    multipart/form-data:
      schema:
        type: object
        properties:
          file:
            contentMediaType: image/png # raw part: no `type`
          thumbnail:
            type: string
            contentEncoding: base64 # encoded part
            contentMediaType: image/png
      encoding:
        file: { contentType: image/png }
```

The spec's own migration mapping:

- `type: string, format: binary` → `contentMediaType: <type>`, or an empty
  schema when the media type is already implied
- `type: string, format: byte` → `type: string, contentEncoding: base64` (plus
  `contentMediaType`)

## Other 3.1 changes

- A `requestBody` on GET, HEAD or DELETE is now permitted but has no defined
  semantics. Avoid it.
- The security scheme types are `apiKey`, `http`, `mutualTLS` (new), `oauth2`
  and `openIdConnect`. OAuth2 flows are as in 3.0.
- Security requirement objects may carry `x-` extensions.

## Don't use 3.2-only features here

These are **3.2 only**:

- the `query` method and `additionalOperations`;
- `in: querystring`;
- `$self`;
- tag `summary`, `parent` and `kind`;
- server `name`;
- `itemSchema`, `prefixEncoding` and `itemEncoding`;
- `components.mediaTypes`;
- Example `dataValue`/`serializedValue`;
- `discriminator.defaultMapping`;
- the OAuth2 `deviceAuthorization` flow and `oauth2MetadataUrl`.

If the user needs one of them, raise upgrading to 3.2 (a non-breaking change for
3.1 documents) rather than adding it to a 3.1 document.

Validate with `redocly lint <root>` after every edit.
