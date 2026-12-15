---
name: setup
description: Use when the user runs /openapi:setup or asks to "enable the OpenAPI documentation standard", "add the OpenAPI best-practice rules to this project", "set up redocly.yaml with the plugin ruleset", or "update the openapi-standards ruleset". Copies the plugin's Redocly ruleset for rules O1–O10 into the project and makes the project's redocly.yaml extend it, so redocly lint and the Stop hook enforce it.
argument-hint: '[directory for redocly.yaml, default: the repository root]'
disable-model-invocation: true
allowed-tools: Read Write Edit Glob Grep Bash(mkdir -p *) Bash(cp *) Bash(diff *) Bash(git rev-parse *) Bash(git ls-files *) Bash(redocly check-config*) Bash(redocly lint *) Bash(redocly lint) Bash(npx -y @redocly/cli@2 *)
---

# Set up the OpenAPI documentation standard

Opt this project into the plugin's documentation standard. Arguments given:
`$ARGUMENTS`

The standard is rules O1–O10 in the `openapi-documentation-standards` skill. The
plugin ships it as two files in `${CLAUDE_PLUGIN_ROOT}/rulesets/`:

- `openapi-standards.yaml`: a Redocly config that extends `recommended`,
  sets severities and adds `rule/…` assertions;
- `openapi-standards.mjs`: the custom `openapi-standards/…` rules it loads.

They are **copied** into the project, not referenced from the plugin. The
plugin's cache path changes with every plugin version, and a copy keeps
`redocly lint` working the same in CI, for teammates without the plugin,
and in a git pre-commit hook.

## 1. Find the config directory

Redocly reads `redocly.yaml` only from its working directory, and the
plugin's hooks run Redocly from each spec's nearest `redocly.yaml`.

- If the arguments name a directory, use it.
- Otherwise, if the repository already has a `redocly.yaml`, use its
  directory. If it has several, list them and ask which to set up.
- Otherwise use the repository root (`git rev-parse --show-toplevel`), or the
  current directory outside git.

## 2. Copy the ruleset

1. `mkdir -p <dir>/.redocly`.
2. If `<dir>/.redocly/openapi-standards.yaml` or `.mjs` already exists, this
   is an update. `diff` each file against the plugin's copy, and summarize
   what changes: rules added, removed or re-severitied. Local edits to these
   files are overwritten, so if the diff shows edits that the plugin never
   shipped, stop and ask. Those settings belong in the project's own
   `redocly.yaml`.
3. Copy both files from `${CLAUDE_PLUGIN_ROOT}/rulesets/` into
   `<dir>/.redocly/`.

## 3. Extend it from `redocly.yaml`

- **No `redocly.yaml`**: write

  ```yaml
  extends:
    - ./.redocly/openapi-standards.yaml
  ```

- **An existing one**: add `./.redocly/openapi-standards.yaml` to its
  `extends` (create the list if there is none). Change nothing else. Its
  own `rules` keep overriding the standard, which is how a project tunes
  severities. Entries later in `extends` win:
  - after `minimal`, `recommended` or `spec`, which the standard already
    includes, so drop a now-redundant `recommended` only if the user agrees;
  - **before** `recommended-strict`, so that strict severities still win.
- **Per-API `extends`** under `apis:` replaces the top-level one for that
  API. Add the standard there too, or ask which APIs it should cover.

## 4. Check

1. Run `redocly check-config` from `<dir>`. It must report a valid config.
2. Lint the project's specs from `<dir>`. If `redocly.yaml` has an `apis:`
   map, run `redocly lint`. Otherwise run `redocly lint <roots…>`, where the
   roots are the tracked YAML/JSON files with a top-level `openapi:` or
   `swagger:` key. Use `npx -y @redocly/cli@2` if `redocly` isn't on PATH.

## 5. Report

- What was created or changed: the files, the `extends` entry, and for an
  update the summarized diff.
- The existing findings, counted by rule id, errors first. **Don't fix
  them** unless the user asks. The Stop hook blocks only on errors on lines
  a session changes, so a legacy spec doesn't block work. The user can clean
  it up with `/openapi:lint`.
- Offer, without running it, a baseline with
  `redocly lint --generate-ignore-file` for large legacy specs. It hides every
  current problem, so it is the user's call.
- Remind the user to commit `.redocly/` and `redocly.yaml`, and that
  re-running `/openapi:setup` after a plugin update refreshes the ruleset.
