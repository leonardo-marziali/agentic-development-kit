---
name: lint
description: Use when the user asks to "lint the OpenAPI spec", "validate openapi.yaml", "run redocly lint", "check the Swagger file", or wants Redocly run over API descriptions this session never touched. Lints OpenAPI/Swagger documents with Redocly CLI, including pre-existing problems, and fixes them.
argument-hint: '[spec paths...] | [natural-language description of the specs to include]'
disable-model-invocation: true
allowed-tools: Bash(redocly lint *) Bash(npx -y @redocly/cli@2 lint *) Bash(node *check-changes.js *) Bash(git ls-files *) Bash(git status *) Read Edit Grep Glob
---

# OpenAPI Lint

Lint OpenAPI and Swagger documents with Redocly CLI. Arguments given:
`$ARGUMENTS`

This command is how the user opts in to linting **pre-existing** API
descriptions: whole documents, including problems this session didn't cause. The
plugin's Stop hook only blocks on errors on lines this session changed, so run
this command whenever the user wants an existing spec checked or cleaned up.

**Only the changed lines?** When the user wants just their changes checked (the
same verdict the Stop hook gives, on lines that differ from a commit, `HEAD` by
default, ±2 lines), run the plugin's changed-lines command with absolute paths
instead of the steps below:

```sh
node "${CLAUDE_PLUGIN_ROOT}/scripts/check-changes.js" \
  [--ref <ref>] -- <absolute paths...>
```

The exit code means:

- 0: nothing blocking.
- 1: blocking errors on changed lines.
- 2: the check could not run. Say so; never treat 2 as clean.

## 1. Resolve the target

Redocly lints **root documents**, the files with a top-level `openapi:` or
`swagger:` key. A fragment such as `schemas/User.yaml` is checked by linting the
root that `$ref`s it.

- **No arguments.** If the project has a `redocly.yaml` with an `apis:` map, run
  `redocly lint` with no paths: it lints every API listed there. If it has no
  `apis:` map, find the roots: search the tracked `*.yaml`, `*.yml` and `*.json`
  files for a top-level `openapi:`/`swagger:` key, skipping `node_modules`.
- **Paths.** Lint the roots among them. For any fragment, find the roots that
  reference it (grep for its file name in `$ref` values) and lint those. Check
  every path exists; if one matches nothing, say so rather than skipping it
  silently.
- **A description** ("the payments API", "the specs under services/"). Resolve
  it to concrete root files first. If it is ambiguous, list the candidates with
  a one-line reason each and ask before linting.

## 2. Lint

Use `redocly` if it is on PATH. The DevContainer image installs it, and a
project-local `node_modules/.bin/redocly` is better still, because it is the
version the project pins. Otherwise use `npx -y @redocly/cli@2`.

1. Run `redocly lint <roots...>` from the directory holding the project's
   `redocly.yaml`, if there is one; Redocly reads its config from the working
   directory. Don't pass `--extends` or `--config` unless the user asks: the
   project's ruleset is the standard to meet. With no config, Redocly applies
   its built-in `recommended` ruleset.
2. Fix what it reports by editing the spec. Keep to the document's own OpenAPI
   version, given by its `openapi`/`swagger` field: a fix that is valid in 3.1
   can be invalid in 3.0. The `openapi-authoring` skill and the per-version
   `*-syntax` skills have the details.
3. Re-run until it's clean, or until what remains needs a human decision.

Some findings can't be fixed honestly without facts only the user has:

- a real `servers` URL (`no-empty-servers`, `no-server-example.com`);
- the security scheme an operation actually uses (`security-defined`);
- the license (`info-license`).

Ask about these instead of inventing values. Don't silence a rule by editing
`redocly.yaml` or by running `--generate-ignore-file` unless the user agrees.
Both hide the problem for everyone who lints the spec after you.

## 3. Report

Summarize briefly:

- what was fixed, grouped by rule;
- what remains and why;
- any warnings left on purpose.
