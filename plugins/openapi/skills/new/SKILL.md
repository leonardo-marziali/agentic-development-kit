---
name: new
description: Use when the user runs /openapi:new or asks to "scaffold an OpenAPI spec", "start a new openapi.yaml", "create a Swagger 2.0 file", "new OpenAPI 3.2 document". Creates a lint-clean starter OpenAPI document for a chosen version (2.0, 3.0, 3.1, 3.2) from the plugin's templates and fills it in.
argument-hint: '[2.0|3.0|3.1|3.2] [output path] [API title or short description]'
disable-model-invocation: true
allowed-tools: Read Write Edit Glob Bash(redocly lint *) Bash(npx -y @redocly/cli@2 lint *) Bash(ls *)
---

# New OpenAPI document

Scaffold a new API description. Arguments given: `$ARGUMENTS`

The plugin ships one minimal starter per version in
`${CLAUDE_PLUGIN_ROOT}/templates/`. Each one is clean under Redocly's
`recommended` ruleset:

- **3.1** (`openapi-3.1.yaml`, the default): new APIs. Full JSON Schema 2020-12,
  and the most widely supported version in tooling today.
- **3.2** (`openapi-3.2.yaml`): when the user asks for it, or needs a 3.2
  feature (the `query` method, `querystring` parameters, hierarchical tags,
  streaming media types, the OAuth2 device flow). Check that their generators
  and gateways read 3.2 yet.
- **3.0** (`openapi-3.0.yaml`): when a consumer only speaks 3.0, as many code
  generators and gateways still do.
- **2.0** (`swagger-2.0.yaml`): only for legacy toolchains that require Swagger
  2.0. Say that 2.0 is frozen and suggest 3.x.

Starting from the template, not from memory, is what keeps the result valid.
Each template is clean under both Redocly's `recommended` ruleset and the
plugin's documentation standard (`openapi-documentation-standards`, rules
O1–O10). Each one
shows the standard in practice:

- shared components and named examples;
- a paginated list operation;
- a create that returns `201` with a `Location` header and a functional `409`;
- problem-details error responses.

## 1. Settle the inputs

- **Version**: from the arguments. If none is given, use 3.1. If the project
  already has specs, match their version unless the user says otherwise, and
  mention it.
- **Path**: from the arguments. Otherwise use `openapi.yaml`, or `swagger.yaml`
  for 2.0, in the project root. If the project keeps specs elsewhere (`api/`,
  `docs/`, `spec/`), put it there. **Never overwrite an existing file.** If the
  target exists, stop and ask.
- **What the API is**: a title, plus any resources or operations the user
  described.

## 2. Create

1. Read the template and write it to the target path.
2. Replace the `TODO` placeholders with real values from the user's description.
   Rename the sample `items` resource, its operations, schemas, parameters and
   examples to fit the API, and keep its structure: shared components, named
   examples with realistic values, and the documented error responses. If the
   user described real operations, model them in the style the template
   already uses, which is correct for that version: `components` and
   `requestBody` in 3.x, `definitions` and `in: body` in 2.0.
3. Leave a `TODO` where you don't know a value (the real server URL, the
   license, the auth scheme) rather than inventing one, and list those TODOs for
   the user at the end.
4. Keep the version-specific idioms. The template shows how nullability is
   written in each version:

   | Version   | Nullable field                  |
   | --------- | ------------------------------- |
   | 2.0       | `x-nullable` (vendor extension) |
   | 3.0       | `nullable: true`                |
   | 3.1 / 3.2 | `type: [string, 'null']`        |

   Don't mix them across versions. For syntax beyond the template, follow the
   matching `*-syntax` skill.

## 3. Validate

Run `redocly lint <path>`, or `npx -y @redocly/cli@2 lint <path>` if `redocly`
isn't on PATH. Run it from the directory of any `redocly.yaml` the project has.
Fix every error. A warning about a TODO placeholder you left on purpose can
stay, but say so.

Finish with the file path, the version chosen and why, and the TODOs left for
the user. If the project has no `redocly.yaml`, suggest `/openapi:setup` so
that later edits are linted against the documentation standard too.
