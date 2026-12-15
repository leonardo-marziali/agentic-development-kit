---
name: redocly-configuration
description: Use when creating or editing a `redocly.yaml` (Redocly CLI v2 config) — choosing a ruleset (minimal, recommended, recommended-strict, spec), changing a rule's severity, per-version rule blocks (oas2Rules, oas3_1Rules…), per-API config under `apis:`, configurable `rule/…` assertions, custom plugin rules, the `.redocly.lint-ignore.yaml` ignore file — or when a Redocly lint finding should be configured rather than fixed. Also covers why a config "isn't being picked up".
user-invocable: false
---

# Redocly CLI configuration (`redocly.yaml`)

Everything here was checked against Redocly CLI 2.88. Redocly's own docs
(<https://redocly.com/docs/cli/configuration>) are the reference for anything
newer.

## Where Redocly looks

- Redocly reads **only `redocly.yaml` in the current working directory**.
  - `redocly.yml`, `.redocly.yaml` and `.redocly.yml` are ignored, and parent
    directories are not searched.
  - So run Redocly from the config's directory, or pass
    `--config path/to/redocly.yaml`.
  - "My config isn't applied" is almost always a working-directory or file-name
    problem.
- With **no config**, the built-in `recommended` ruleset applies.
- A config **without `extends` gets no built-in rules at all**. Only the rules
  you list run, and not even the `struct` (spec conformance) check. Start every
  config with an `extends`.
- Check the config itself with `redocly check-config`. It catches unknown keys,
  unknown rule ids and bad severities.

## Rulesets

```yaml
extends:
  # Later entries override earlier ones; paths or URLs to other configs work.
  - recommended
```

- **`minimal`**: Spec conformance plus a few warnings. Lenient; for legacy
  specs.
- **`recommended`**: The default. Errors for missing `servers`, operation
  `summary`, `security`, bad paths; warnings for license, `operationId`, 4xx
  responses, unused components, invalid examples.
- **`recommended-strict`**: `recommended` with every warning promoted to an
  error.
- **`spec`**: Only what the OpenAPI spec itself requires: `struct`,
  `no-unresolved-refs`, uniqueness rules and the `spec-*` rules.

Every ruleset has `struct` (the document matches its declared version) and
`no-unresolved-refs` at `error`. There is also an undocumented `all` ruleset,
with every rule at error; don't use it.

### The plugin's documentation-standard ruleset

`/openapi:setup` copies `openapi-standards.yaml` and its custom-rule plugin
`openapi-standards.mjs` into `.redocly/`, and adds
`./.redocly/openapi-standards.yaml` to the project's `extends`. It builds on
`recommended` and enforces rules O1–O10 (see
`openapi-documentation-standards`).

- Tune it in the project's own `redocly.yaml`: a rule set there, such as
  `openapi-standards/no-inline-body-schema: off`, wins over the extended
  file. Don't edit the copies in `.redocly/`, because re-running setup
  overwrites them.
- Rules that exist only in OpenAPI 3.x sit in its `oas3_*Rules` blocks.
  Override them in the same block.
- Plugins declared in an extended config load relative to that config, so
  the project needs no `plugins:` entry of its own.

## Rules and severities

```yaml
extends: [recommended]
rules:
  operation-4xx-response: error # severity only: error | warn | off
  info-license: off
  no-invalid-media-type-examples: # object form: severity + options
    severity: error
    allowAdditionalProperties: false
  tag-description: warn
oas2Rules: # rules for one version only
  operation-4xx-response: off
oas3_1Rules:
  no-unused-components: error # also: oas3_0Rules, oas3_2Rules
```

- Severity is `error`, `warn` or `off`. `warning` is invalid, and it crashes
  `lint`.
- An unknown or misspelled rule id produces an "Unused rules found" warning, as
  does a rule that doesn't apply to the document's version.
- Only `error` fails `redocly lint` (exit 1). Warnings print but exit 0. The
  plugin's Stop hook likewise blocks only on errors.
- Useful rules that are off in `recommended`:
  - `operation-description`, `parameter-description`, `info-contact`;
  - `operation-tag-defined`, `tags-alphabetical`, `paths-kebab-case`,
    `path-segment-plural`, `no-http-verbs-in-paths`;
  - `boolean-parameter-prefixes`, `component-name-unique`,
    `array-parameter-serialization`;
  - `required-string-property-missing-min-length`,
    `operation-4xx-problem-details-rfc7807`.
  - These take options: `request-mime-type`, `response-mime-type`,
    `response-contains-header`, `response-contains-property`,
    `path-http-verbs-order`.

When the user asks to silence a finding, prefer the narrowest tool:

1. Fix the spec.
2. Turn the rule off for one version (`oas2Rules`) or one API
   (`apis.<name>.rules`).
3. Add an ignore-file entry for one location.
4. Change the global severity.

## Per-API configuration

```yaml
apis:
  core@v1: # name[@version]; usable as an alias: `redocly lint core@v1`
    root: ./specs/core/openapi.yaml # required
    rules:
      operation-4xx-response: off
    decorators:
      remove-x-internal: on # decorators run on `bundle`, not on `lint`
  admin@v1:
    root: ./specs/admin.yaml
    extends: [minimal]
```

- `redocly lint` with no arguments lints every API listed here. Prefer this
  layout in repositories with several specs.
- `plugins` cannot be set per API, only at the top level.

## Configurable rules (assertions, no code)

```yaml
rules:
  rule/operation-description-on-writes:
    subject:
      type: Operation
      property: description
    where: # only for these operations
      - subject:
          type: Operation
          filterInParentKeys: [post, put, patch]
        assertions:
          defined: true
    assertions:
      defined: true
      nonEmpty: true # `defined` alone accepts ''
    message: Write operations need a description.
    severity: error
  rule/no-trailing-slash:
    subject: { type: Paths } # no property: asserts on the map keys
    assertions: { notPattern: /.+\/$/ }
    severity: error
```

- Assertions:
  - `defined`, `undefined`, `required`, `nonEmpty`;
  - `const`, `enum`, `pattern`, `notPattern`, `casing`;
  - `minLength`, `maxLength`, `sortOrder`;
  - `mutuallyExclusive`, `mutuallyRequired`, `requireAny`, `disallowed`, `ref`.
- **A misspelled `subject.type` matches nothing and prints no warning.** Confirm
  node type names with
  `redocly inspect-node-types <api> --pointer '#/paths/~1x/get'`, and test every
  new rule against a spec that should fail it.

## Custom plugin rules (JavaScript)

```js
// plugins/acme.js — ESM; listed in redocly.yaml as `plugins: [./plugins/acme.js]`
export default function acme() {
  return {
    id: 'acme',
    rules: {
      oas3: {
        'no-get-prefix': () => ({
          Operation: {
            enter(op, ctx) {
              if (op.operationId?.startsWith('get'))
                ctx.report({
                  message: 'operationId must not start with get',
                  location: ctx.location.child(['operationId']),
                });
            },
          },
        }),
      },
    },
  };
}
```

Enable it in `rules` as `acme/no-get-prefix: warn`. A plugin rule that isn't
listed never runs. Reach for a plugin only when an assertion rule can't express
the check.

## Ignore file (no inline suppression)

Redocly has **no inline disable comment** for API descriptions. To accept
specific existing problems, use `.redocly.lint-ignore.yaml`. It lives next to
the config in use (the working directory when there is no config), and is keyed
by file, then rule, then JSON pointer:

```yaml
openapi.yaml:
  operation-4xx-response:
    - '#/paths/~1health/get/responses'
```

- `redocly lint --generate-ignore-file` adds **every** current problem, errors
  included, to the file. It merges with existing entries and exits 0.
- Generating it is a baseline for legacy specs. It is not a way to make today's
  change pass. Generate it only when the user explicitly wants a baseline, and
  review the diff with them.

## Other useful keys

- `resolve.http.headers` holds auth headers for remote `$ref`s,
  for example:

  ```yaml
  resolve:
    http:
      headers:
        - matches: https://api.example.org/**
          name: Authorization
          envVariable: API_TOKEN
  ```

  Never write a literal secret there.

- `telemetry: off` disables telemetry, the same as setting
  `REDOCLY_TELEMETRY=off`.
- `decorators` and `preprocessors` (with per-version suffixes) transform
  bundles.

After editing, run `redocly check-config` then `redocly lint`. The exit codes
are:

- 0: no errors.
- 1: lint errors, or an unreadable spec.
- 2: a config error, such as an unknown ruleset, a config that won't parse, or a
  bad `--config` path.
