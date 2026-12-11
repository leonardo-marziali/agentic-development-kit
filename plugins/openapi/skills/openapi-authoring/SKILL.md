---
name: openapi-authoring
description: Use when writing, extending or reviewing an OpenAPI or Swagger document — adding endpoints/operations, request or response schemas, parameters, security, examples, or reorganizing a spec into components and $ref files — or when choosing which OpenAPI version to use. Covers version detection and the structure common to all versions, and routes to the per-version syntax skill (swagger-2-0-syntax, openapi-3-0-syntax, openapi-3-1-syntax, openapi-3-2-syntax).
user-invocable: false
---

# OpenAPI authoring

An OpenAPI document is a contract that other people generate code from, mock and
test against, and publish as docs. Write it so that a tool which knows nothing
but the spec produces something correct. That means it is precise about types
and required fields, it reuses definitions instead of copying them, and it uses
only the syntax its own version allows.

## 1. Know the version before writing anything

Read the root document's first key:

| Root field       | Version     | Syntax skill         |
| ---------------- | ----------- | -------------------- |
| `swagger: '2.0'` | Swagger 2.0 | `swagger-2-0-syntax` |
| `openapi: 3.0.x` | OpenAPI 3.0 | `openapi-3-0-syntax` |
| `openapi: 3.1.x` | OpenAPI 3.1 | `openapi-3-1-syntax` |
| `openapi: 3.2.x` | OpenAPI 3.2 | `openapi-3-2-syntax` |

A fragment file (a lone schema or path item) has no version of its own. It takes
the version of the root that `$ref`s it, so find that root: grep for the
fragment's file name in `$ref` values.

**Why this matters.** The versions differ in ways that fail validation or,
worse, validate but mean something else:

- 3.0 has `nullable: true`. In 3.1 that keyword does nothing; 3.1 writes
  `type: [string, 'null']`.
- 3.0's `exclusiveMinimum` is a boolean. In 3.1 it is a number.
- In 3.0, siblings of a `$ref` are ignored. In 3.1 they apply.
- 2.0 has no `requestBody`, `servers` or `components`.

Check the per-version skill before writing any keyword you aren't certain the
version supports.

**Never change a document's version as a side effect.** Upgrading is its own
task (`openapi-version-migration`), because every consumer of the spec must
support the new version.

### Choosing a version for a new API

- **3.1** is the default. It is aligned with JSON Schema 2020-12 and is well
  supported by Redocly, oasdiff, Swagger UI and most generators.
- **3.2** when the user wants it, or needs one of its features: the `query`
  method, `querystring` parameters, hierarchical tags, streaming media types, or
  the OAuth2 device flow. Confirm first that their toolchain reads it.
- **3.0** when a consumer is pinned to it, as many code generators and API
  gateways still are.
- **2.0** only to keep a legacy toolchain working.

The `/openapi:new` command scaffolds any of the four from a lint-clean template.

## 2. Structure that holds in every version

### Operations

- Give every operation a unique, stable **`operationId`** in camelCase verb form
  (`listOrders`, `getOrder`, `createOrder`). Generators turn it into method
  names, so renaming it is a breaking change for SDK users.
- Give every operation a short **`summary`** (it becomes the docs title) and,
  when the behaviour needs it, a longer `description` in CommonMark.
- Use **`tags`** to group operations, and declare each tag once at the root with
  a description.
- Document the error responses clients must handle, not only the happy path.
  Every operation needs at least one `4XX`. Add `401`/`403` when security
  applies, `404` for item lookups, and `409`/`422` for writes that can conflict
  or fail validation. Use one shared error schema for all of them.
- Use `default` only as a catch-all next to explicit codes, never instead of
  them.

### Paths and parameters

- Write paths as plural nouns with templated ids: `/orders/{orderId}`. Every
  `{param}` in a path needs a matching `in: path` parameter with
  `required: true`.
- Don't put a trailing slash on paths, and don't put the API version in paths
  when the server URL already has it.
- Name query parameters consistently in one case style, the API's own. Paginate
  with the same parameter names everywhere.

### Schemas

- Define each object once under the components section (`definitions` in 2.0)
  and `$ref` it everywhere it is used. A copied inline schema drifts.
- List `required` properties explicitly: absence of `required` means every
  property is optional.
- Constrain what you know: `format` (`date-time`, `uuid`, `email`, `int64`),
  `enum`, `minimum`/`maximum`, `maxLength`, `pattern`.
- Set `additionalProperties: false` only when the API really rejects unknown
  fields. Setting it on responses makes adding a field a breaking change for
  strict clients.
- Model polymorphism with `oneOf`/`anyOf` plus a `discriminator`, or `allOf` for
  composition. Each version has its own rules for these; see the syntax skill.
- Give `readOnly` to server-assigned fields such as `id` and `createdAt`, and
  `writeOnly` to secrets such as `password`. Then one schema can serve both the
  request and the response.

### Reuse with `$ref`

- A `$ref` is a JSON Reference: `#/components/schemas/Order` within the same
  file, or `./schemas/Order.yaml` (optionally
  `./common.yaml#/components/schemas/Order`) across files. Paths are relative to
  the file that contains the `$ref`.
- A file split usually looks like this:

  ```text
  openapi.yaml           # root: info, servers, security, tags, paths → $refs
  paths/orders.yaml      # one path item per file
  paths/orders_{orderId}.yaml
  components/schemas/Order.yaml
  components/responses/NotFound.yaml
  ```

  `redocly split` produces this layout from a single file, and `redocly bundle`
  reverses it (`/openapi:split`, `/openapi:bundle`).

- When renaming or moving a referenced file, update every `$ref` to it. Grep for
  the file name. A dangling `$ref` fails `redocly lint` with
  `no-unresolved-refs`.

### Security

- Declare each scheme once (`components.securitySchemes`, or
  `securityDefinitions` in 2.0). Apply one globally with root `security`, and
  override it per operation. `security: []` marks a public operation.
- Use only the scheme types the version supports (see the syntax skill). Don't
  invent a scheme the user hasn't described; ask how the API authenticates.

### Examples

- Examples drive mock servers and docs. Add one for each request body and each
  success response, using realistic values that validate against the schema.
- The keyword differs by version and location: `example` vs `examples`, and a
  map of Example Objects vs a plain array in 3.1 schemas. Check the syntax
  skill.

### Descriptions and facts

Don't invent facts about the API: server URLs, auth flows, rate limits,
licenses, contact details, real enum values. Ask, or leave a clear `TODO` and
list it for the user. A plausible fabricated value is worse than an obvious
placeholder, because it gets published.

## 3. Validate

Lint after every change:

```sh
redocly lint <root>
```

If `redocly` isn't on PATH, run `npx -y @redocly/cli@2 lint <root>`. Run it from
the directory holding the project's `redocly.yaml`. The plugin's Stop hook also
lints the roots behind every file you touched and blocks on errors on lines you
changed. Treat its findings as the spec telling you what is wrong, not as noise
to silence.

For changes to an API that clients already use, check compatibility with
`/openapi:diff` before calling the work done.
