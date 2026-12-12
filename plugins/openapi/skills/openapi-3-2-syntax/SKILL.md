---
name: openapi-3-2-syntax
description: 'Use when reading, writing or fixing an OpenAPI 3.2.x document (root `openapi: 3.2.0`/`3.2.1`), or when a task needs a 3.2 feature — the HTTP QUERY method, additionalOperations for custom methods, `in: querystring`, `$self`, hierarchical tags (summary/parent/kind), server `name`, streaming/sequential media types (itemSchema, JSON Lines, NDJSON, SSE), positional multipart encoding, components.mediaTypes, Example dataValue/serializedValue, discriminator defaultMapping, XML nodeType, OAuth2 device flow and oauth2MetadataUrl. Lists exactly what 3.2 adds on top of 3.1. Not for 3.0, 3.1 or Swagger 2.0 documents.'
user-invocable: false
---

# OpenAPI 3.2 syntax

OpenAPI 3.2's latest patch is **3.2.1** (2026-09-10); 3.2.0 was published
2025-09-19, and both have the same fields. 3.2 is a **superset of 3.1**: every
valid 3.1 document is valid 3.2 once its `openapi` field changes. So schemas
follow JSON Schema 2020-12 exactly as in 3.1 (`type: [x, 'null']`, numeric
`exclusiveMinimum`, `examples` arrays, `$ref` siblings). See
`openapi-3-1-syntax` for those. This skill covers only what 3.2 adds.

Spec: <https://spec.openapis.org/oas/v3.2.1.html>

Before reaching for a 3.2 feature, confirm the project's toolchain (generators,
gateways, docs renderers) reads 3.2. Redocly CLI 2.x and oasdiff do.

## Document identity: `$self`

```yaml
openapi: 3.2.1
# A URI reference: the document's own URI and the base for relative $refs.
$self: https://api.example.org/openapi/catalog.yaml
```

`$self` sets the base URI that relative `$ref`s resolve against. When a target
document declares `$self`, references to it must use that URI. It is mainly
useful for multi-document descriptions published at stable URLs. Leave it out
otherwise.

## Operations

### The QUERY method

The `query` field on a Path Item is a safe, idempotent request **with a body**.
Use it for complex searches that don't fit in a URL, instead of a POST or a GET
with a body.

```yaml
paths:
  /products/search:
    query:
      operationId: searchProducts
      summary: Search products
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/ProductQuery' }
      responses:
        '200':
          description: Matching products.
          content:
            application/json:
              schema:
                type: array
                items: { $ref: '#/components/schemas/Product' }
```

### Other methods: `additionalOperations`

The `additionalOperations` field on a Path Item maps a method name to an
Operation, for methods with no fixed field (for example `LINK`, `PROPFIND`,
`COPY`):

- Write the key in the capitalization that is sent on the wire.
- It must not repeat a fixed-field method (`GET`, `POST`, `QUERY` and so on).
  Redocly's `spec-no-invalid-additionalOperations` rule is an error.

```yaml
additionalOperations:
  COPY:
    operationId: copyProduct
    summary: Copy a product
    responses: { '201': { description: Copied. } }
```

## Parameters

- **`in: querystring`** describes the whole query string as one value. It
  **must** use `content`, typically `application/x-www-form-urlencoded` with an
  object schema.
  - Use at most one per operation.
  - Never combine it with `in: query` parameters in the same operation or path
    item. Redocly's `spec-querystring-parameters` rule is an error.
- **`style: cookie`** is new for `in: cookie`. It serializes as
  `name=value; name2=value2` with no percent-encoding, and `explode` defaults to
  true. The default cookie style is still `form`.
- `allowReserved` is now allowed on any parameter whose style percent-encodes.

```yaml
parameters:
  - name: filter
    in: querystring
    content:
      application/x-www-form-urlencoded:
        schema:
          type: object
          properties:
            q: { type: string }
            tags: { type: array, items: { type: string } }
```

## Tags: hierarchy and kinds

```yaml
tags:
  - name: catalog
    summary: Catalog # short display name; replaces the x-displayName extension
    description: Products and categories.
    kind: nav # free-form; registry values: nav, badge, audience
  - name: products
    summary: Products
    parent: catalog # must name an existing tag; no cycles
    kind: nav
```

`parent` plus `kind: nav` replaces Redoc's `x-tagGroups` extension. Redocly's
`spec-no-invalid-tag-parents` rule checks the parent exists.

## Servers

A Server gains a `name`, an optional unique label for the host:
`servers: [{ name: production, url: https://api.example.org/v1 }]`. A server URL
must not contain a query or a fragment.

## Streaming and sequential media types

On a Media Type Object, `itemSchema` describes **each item** of a sequential or
streamed body. `schema` still describes the whole content (seen as an array),
and both may be present.

```yaml
responses:
  '200':
    description: Product updates as JSON Lines.
    content:
      application/jsonl: # also application/x-ndjson, application/json-seq
        itemSchema: { $ref: '#/components/schemas/ProductEvent' }
      text/event-stream: # Server-Sent Events
        itemSchema:
          type: object
          properties:
            event: { type: string }
            data: { type: string }
            id: { type: string }
```

For multipart, `prefixEncoding` (by position) and `itemEncoding` (for every
item) describe the parts of `multipart/mixed` and similar bodies:

- They must not be combined with `encoding` on the same Media Type.
- Encoding Objects can nest them.

## Reuse: `components.mediaTypes`

Media Type Objects can now be defined once and referenced from any `content`
map:

```yaml
components:
  mediaTypes:
    ProblemJson:
      schema: { $ref: '#/components/schemas/Problem' }
# …
content:
  application/problem+json: { $ref: '#/components/mediaTypes/ProblemJson' }
```

## Responses

- A Response gains a `summary`.
- `description` is **no longer required**. Keep writing one anyway: docs and
  linters use it, and Redocly's ruleset may still expect it.

## Examples: `dataValue` and `serializedValue`

An Example Object can now separate the data from its wire form:

- `dataValue`: the value as data. It must validate against the schema, and
  `value` must be absent when it is set.
- `serializedValue`: the exact serialized string. `value` and `externalValue`
  must be absent when it is set.
- `value` is deprecated for non-JSON targets. `externalValue` is now defined as
  a serialized value.

```yaml
examples:
  csvRow:
    dataValue: { id: 7, name: Lamp }
    serializedValue: '7,Lamp'
```

## Discriminator: `defaultMapping`

`defaultMapping` names the schema to use when the discriminator property is
missing or its value isn't in `mapping`. With `defaultMapping` present, the
`propertyName` property may be optional in payloads; Redocly's
`spec-discriminator-defaultMapping` rule enforces this.

## XML: `nodeType`

`xml.nodeType` is one of `element`, `attribute`, `text`, `cdata`, `none`. It
replaces the now **deprecated** `attribute: true` (use `nodeType: attribute`)
and `wrapped: true` (use `nodeType: element`). Don't combine `nodeType` with
either; Redocly's `spec-no-invalid-xml-combinations` rule is an error. The `xml`
keyword can now appear in any Schema Object.

## Security

- **The OAuth2 device flow (RFC 8628)** is a new `deviceAuthorization` flow with
  `deviceAuthorizationUrl` and `tokenUrl`, both required, plus `scopes`.
- **`oauth2MetadataUrl`** on an oauth2 scheme is the RFC 8414 metadata URL. It
  must use TLS.
- **`deprecated: true`** on a Security Scheme marks a scheme being phased out.
- **Security Requirements** may reference a scheme by URI, not only by component
  name. Component names win on collision; use `./name` to force URI resolution.

```yaml
components:
  securitySchemes:
    oauth:
      type: oauth2
      oauth2MetadataUrl: https://auth.example.org/.well-known/oauth-authorization-server
      flows:
        deviceAuthorization:
          deviceAuthorizationUrl: https://auth.example.org/device
          tokenUrl: https://auth.example.org/token
          scopes: { catalog:read: Read the catalog }
    legacyKey: { type: apiKey, in: header, name: X-API-Key, deprecated: true }
```

The scheme types (`apiKey`, `http`, `mutualTLS`, `oauth2`, `openIdConnect`) and
the other flows are unchanged from 3.1.

## Checklist when editing a 3.2 document

- The `openapi` field must start with `3.2.`. Using any feature above in a 3.1
  document is invalid.
- Schemas follow 3.1 rules. Never `nullable`, never a boolean
  `exclusiveMinimum`.
- Prefer native fields to the extensions they replace: tag `summary` instead of
  `x-displayName`, `parent`/`kind` instead of `x-tagGroups`, `nodeType` instead
  of `attribute`/`wrapped`.
- Run `redocly lint <root>`. Redocly's 3.2-only `spec-*` rules catch invalid
  `additionalOperations`, `querystring`, tag-parent, encoding and XML
  combinations.
