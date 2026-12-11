---
name: openapi-version-migration
description: Use when upgrading (or downgrading) an OpenAPI document between versions — Swagger 2.0 → OpenAPI 3.0, 3.0 → 3.1, 3.1 → 3.2 — or when the user asks to "convert swagger to openapi 3", "migrate the spec to 3.1", "move to OpenAPI 3.2", or whether a tool/generator can handle a newer version. Gives step-by-step checklists per hop, the converters worth using (and the stale ones), and how to verify nothing changed meaning.
user-invocable: false
---

# OpenAPI version migration

Upgrading a spec changes what every consumer has to support: code generators,
gateways, mock servers, docs. So before converting anything:

1. **Confirm the target version** and check that the project's toolchain reads
   it. Many generators and gateways still only speak 3.0.
2. **Go one hop at a time**: 2.0 → 3.0 → 3.1 → 3.2. Each hop has its own rules,
   and a single jump hides which step introduced a problem.
3. **Keep behaviour identical.** A migration changes syntax, not the API. Don't
   add, rename or "fix" operations along the way. List anything that looks wrong
   and raise it separately.
4. **Verify** after each hop, as described in the last section.

The latest patches are 3.0.4, 3.1.2 and 3.2.1. Use the latest patch of the
target line unless a tool in the chain rejects it.

## Swagger 2.0 → OpenAPI 3.0

There is no official OAI guide for this hop. This checklist follows the two
specs.

1. `swagger: '2.0'` → `openapi: 3.0.4`.
2. `host` + `basePath` + `schemes` →
   `servers: [{ url: https://host/basePath }]`. Use one entry per scheme, or a
   server variable for the scheme.
3. Reusable definitions move under `components`, and **every `$ref` must be
   rewritten**:

   | 2.0 location          | 3.0 location                 |
   | --------------------- | ---------------------------- |
   | `definitions`         | `components/schemas`         |
   | `parameters`          | `components/parameters`      |
   | `responses`           | `components/responses`       |
   | `securityDefinitions` | `components/securitySchemes` |

   For example, `#/definitions/Pet` → `#/components/schemas/Pet`.

4. An `in: body` parameter becomes the operation's `requestBody`, with
   `content: { <each consumes type>: { schema } }`. Carry over `required` and
   the description.
5. `in: formData` parameters become a `requestBody` with an
   `application/x-www-form-urlencoded` and/or `multipart/form-data` object
   schema. Each parameter becomes a property, and required parameters go into
   `required: []`. `type: file` → `type: string, format: binary`.
6. Other parameters: move `type`, `format`, `items`, `enum`, `default` and the
   limits under `schema:`.
7. `collectionFormat` → `style`/`explode`:
   - `csv` → `form` with `explode: false` (query), or `simple` (path, header);
   - `multi` → `form` with `explode: true`;
   - `ssv` → `spaceDelimited`;
   - `pipes` → `pipeDelimited`;
   - `tsv` has no equivalent. Flag it to the user.
8. Root and operation `consumes`/`produces` disappear: expand them into
   `content` maps on each request body and on each response.
9. A response `schema` → `content.<type>.schema`. Response `examples` (keyed by
   MIME type) → `content.<type>.example`. Header `type` → `schema`.
10. Security:
    - `type: basic` → `type: http, scheme: basic`;
    - oauth2 `flow: application` → `flows.clientCredentials`;
    - `accessCode` → `flows.authorizationCode`;
    - `implicit` and `password` keep their names under `flows`.
11. `discriminator: petType` → `discriminator: { propertyName: petType }`.
12. `x-nullable: true` → `nullable: true` (with a `type` in the same schema).
    Other vendor extensions stay as they are; mention any that 3.0 now covers
    natively.

**Tools:**

- `npx -y swagger2openapi in.yaml -o out.yaml` is the de-facto converter. It is
  unmaintained (last release 2021) but still works, and it outputs 3.0.0. Bump
  that to 3.0.4 by hand.
- `@scalar/openapi-upgrader` is maintained and goes from 2.0 to 3.0 or 3.1.
- Always review converted output against the checklist: converters miss `tsv`,
  vendor extensions, and descriptions that mention 2.0 concepts.

## OpenAPI 3.0 → 3.1

The OAI guide is at <https://learn.openapis.org/upgrading/v3.0-to-v3.1.html>.
The breaking changes are almost all in schemas:

1. `openapi: 3.0.x` → `openapi: 3.1.2`.
2. `nullable: true` → add `'null'` to `type`: `type: [string, 'null']`. If the
   schema has an `enum`, add `null` to it too. For a `$ref`, use
   `oneOf: [{ $ref: ... }, { type: 'null' }]`. Remove every `nullable`: in 3.1
   it is silently ignored, so leaving it in rejects nulls.
3. Boolean `exclusiveMinimum`/`exclusiveMaximum` → numbers, and remove the
   paired `minimum`/`maximum`. For example, `minimum: 0` +
   `exclusiveMinimum: true` → `exclusiveMinimum: 0`.
4. Schema `example: x` → `examples: [x]`. Media-type and parameter
   `example`/`examples` stay as they are.
5. Binary data:
   - `type: string, format: binary` → `contentMediaType: <type>`, with no
     `type`, or an empty schema `{}` when the media type key already says it.
   - `format: byte` → `type: string, contentEncoding: base64`.
6. **Review `$ref`s that have siblings.** 3.0 ignored those siblings; 3.1
   applies them in schemas. Check that each sibling is really meant to
   constrain.
7. Optional improvements, made only if the user wants them:
   - `webhooks` for event callbacks;
   - `info.summary`;
   - `license.identifier` (an SPDX id, replacing `url`);
   - `components.pathItems`;
   - `summary`/`description` beside a `$ref`;
   - `const`.
8. Server variable `enum`s must be non-empty.

The OAI guide itself has two known slips. Follow the spec over it:

- Its 3.0 base64 example uses `format: base64`, but 3.0 uses `byte`.
- Its multipart file example keeps `type: string` beside `contentMediaType`, but
  the spec says raw binary should omit `type`.

**Tools:** `npx -y openapi-format in.yaml --convertTo 3.1 -o out.yaml`
(maintained), or `@scalar/openapi-upgrader`. `oasdiff upgrade` exists but jumps
straight to the latest 3.x, which is 3.2.1. To go **down** from 3.1 to 3.0 for a
3.0-only generator, `@apiture/openapi-down-convert` works, but it loses
fidelity. Tell the user what it drops.

## OpenAPI 3.1 → 3.2

The OAI guide is at <https://learn.openapis.org/upgrading/v3.1-to-v3.2.html>.
This hop has no breaking changes:

1. `openapi: 3.1.x` → `openapi: 3.2.1`.
2. Validate with 3.2-aware tools.

Optional improvements, each only if the user wants it:

- `x-displayName` → tag `summary`.
- `x-tagGroups` → tag `parent` plus `kind: nav`.
- XML `attribute: true` → `nodeType: attribute`, and `wrapped: true` →
  `nodeType: element`. The old forms are deprecated in 3.2.
- Example `value` for non-JSON content → `dataValue`/`serializedValue`.
- A POST or GET-with-body used for search → the `query` method. **This changes
  the HTTP method clients send**, so it is an API change, not a migration step.
  Only do it when asked.
- Server `name`, discriminator `defaultMapping`, `components.mediaTypes`,
  `itemSchema` for streaming responses, and the OAuth2 device flow.

Tools: `openapi-format --convertTo 3.2`, `oasdiff upgrade`, or
`@scalar/openapi-upgrader` (3.2 support is experimental). The change is small
enough that doing it by hand is usually clearer.

## Verify every hop

1. **Lint with the target version**: `redocly lint <root>`. Every `struct` error
   means a construct the new version doesn't allow.
2. **Check that the meaning is unchanged.** Run
   `oasdiff breaking <old> <new> --auto-upgrade` to compare across versions;
   oasdiff reads 3.x only. Any reported change is either an intended semantic
   fix to list for the user or a migration mistake. For 2.0 → 3.0 oasdiff can't
   read the old side. Compare by hand: the operations, parameters, required
   fields and response codes must all match.
3. **Re-run the project's consumers**, such as client generation, mock servers
   and contract tests, if the user can.
4. Update the references to the old version: `redocly.yaml`, CI, README badges
   and generator configs.
