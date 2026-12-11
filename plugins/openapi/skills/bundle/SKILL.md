---
name: bundle
description: Use when the user runs /openapi:bundle or asks to "bundle the OpenAPI spec", "merge the split spec into one file", "resolve all $refs", "produce a single openapi.json for the gateway", or "dereference the spec". Bundles a multi-file OpenAPI/Swagger description into one file with Redocly CLI.
argument-hint: '[root spec path] [output path] [--dereferenced] [json|yaml]'
disable-model-invocation: true
allowed-tools: Bash(redocly bundle *) Bash(redocly lint *) Bash(npx -y @redocly/cli@2 *) Read Glob Grep
---

# Bundle an OpenAPI description

Bundle a multi-file API description into a single document. Arguments given:
`$ARGUMENTS`

Use `redocly` if it is on PATH; otherwise use `npx -y @redocly/cli@2`.

## 1. Resolve the inputs

- **Root**: the document with the top-level `openapi:`/`swagger:` key. If none
  is given and the project's `redocly.yaml` has an `apis:` map, pass the API
  alias (for example `core@v1`) instead of a path. Otherwise find the root
  yourself, and ask if there are several.
- **Output**: a path from the user, or `dist/<root name>.<ext>`. Bundles are
  build artifacts. Check whether the project already ignores or commits such an
  output before choosing where to write it, and **never overwrite the source
  root**.
- **Format**: taken from the output extension (`.json`, `.yaml` or `.yml`), or
  set explicitly with `--ext json|yaml|yml`.

## 2. Choose the mode

- **Bundled** (the default, no flag): for publishing and most tools. External
  `$ref`s are pulled into `components` (`definitions` in 2.0) and internal
  `$ref`s are kept.
- **Dereferenced** (`--dereferenced`): for consumers that can't follow `$ref` at
  all. Every `$ref` is inlined, so the output is larger, and recursive schemas
  can't be fully inlined. Warn the user about both.
- **Pruned** (`--remove-unused-components`, combinable with either): strips
  components nothing references.

Remote `$ref`s (`https://…`) are fetched and inlined by default.
`--keep-url-references` keeps them as URLs.

## 3. Run and verify

```sh
redocly bundle <root|alias> -o <output> [--dereferenced] [--ext json]
redocly lint <output>
```

Run both commands from the directory of the project's `redocly.yaml`, if it has
one, so `apis:` aliases and decorators apply. Bundling doesn't validate: lint
the result. If the source has errors, report them rather than shipping a bundle
built from a broken spec.

Report the output path, its size, and the mode used, plus any `$ref`s Redocly
couldn't resolve.
