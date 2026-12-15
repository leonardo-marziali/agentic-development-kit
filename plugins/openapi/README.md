# OpenAPI

[![openapi plugin coverage](https://codecov.io/gh/leonardo-marziali/agentic-development-kit/branch/main/graph/badge.svg?flag=openapi-plugin)](https://codecov.io/gh/leonardo-marziali/agentic-development-kit)

Plugin for writing and maintaining OpenAPI descriptions across Swagger 2.0
and OpenAPI 3.0, 3.1 and 3.2. It provides:

- version-accurate syntax skills;
- starter templates;
- bundle, split and breaking-change commands;
- a documentation standard (rules O1–O10), with a Redocly ruleset that
  projects opt into;
- a session-scoped [Redocly CLI](https://redocly.com/docs/cli/) lint loop
  that keeps Claude fixing the specs it touched until they are valid.

## What This Plugin Provides

### Validation Hooks

- **Session-scoped validation.** Only API descriptions the current session
  created or edited are linted automatically. Pre-existing specs are left
  alone unless you ask (see [`/openapi:lint`](#commands)).
- **Tracking.** A tracking hook records every YAML and JSON file the session
  touches, through `Edit`/`Write` or through `Bash`, `PowerShell` and MCP
  tools. When the session stops, each file is classified:
  - A **root document**, with a top-level `openapi:` or `swagger:` key, is
    linted directly.
  - A **fragment** (a schema, path item or parameter file) is linted
    through every root that reaches it through `$ref`. The reference graph
    is built from the repository's YAML/JSON files, tracked and untracked,
    plus any `apis:` roots in `redocly.yaml`.
  - Anything else (Helm values, CI configs, `package.json`) is ignored
    without running Redocly.
- **Your ruleset.** Roots are linted with `redocly lint` from the directory
  of their nearest `redocly.yaml`, so the project's ruleset applies. With
  no config, Redocly's built-in `recommended` ruleset applies.
- **Only the lines you changed, inside a git repository.** Only `error`
  problems on lines that differ from the commit the session started from,
  plus 2 lines of context, block the stop.
  - Older problems in the same file, and problems in files the session
    didn't touch (for example in a root reached through a touched
    fragment), are listed on stderr and left alone.
  - `warn` problems on changed lines ride along in the message but never
    block on their own.
  - Outside a repository, and for files git doesn't track yet, whole files
    are checked. [`whole_files`](#options) switches to whole files
    everywhere.
- **Fix loop.** While errors remain, the `Stop` hook blocks the session from
  ending and hands Claude the findings. Claude is told to keep to the
  document's own OpenAPI version, and to ask rather than invent facts such
  as server URLs or security schemes. Redocly has no autofix, so after 3
  attempts the loop reports what is left and lets the session end.
- **No commits before the check.** While touched OpenAPI files are still
  waiting on the `Stop` hook, Claude's `git commit` is denied. Edits to
  non-OpenAPI YAML/JSON never hold up a commit.
- **Redocly is resolved in this order:**
  1. the nearest `node_modules/.bin/redocly`, which is the project's pinned
     version;
  2. `redocly` on PATH (the DevContainer image installs it);
  3. `npx -y @redocly/cli@2`.

  Telemetry and update notices are switched off for every run. If npx
  can't fetch Redocly, the check fails open with a note rather than
  blocking.

### Documentation Standard

Rules O1–O10 make a spec document the API well, not just validly. The
`openapi-documentation-standards` skill explains each rule.

| Rule | Asks for                                                              |
| ---- | --------------------------------------------------------------------- |
| O1   | DRY: repeated parameters, schemas, responses, examples are `$ref`'d   |
| O2   | Examples on every body, with values the API could really produce      |
| O3   | A short `summary` and a detailed Markdown `description`               |
| O4   | A unique camelCase, verb-first `operationId`                          |
| O5   | Every error response the operation returns, functional ones too       |
| O6   | Precise schemas: descriptions, formats, `required`, documented limits |
| O7   | camelCase fields and parameters, PascalCase component names           |
| O8   | Every operation tagged, every tag described                           |
| O9   | Deprecations marked, with the replacement and the sunset              |
| O10  | A complete `info`: description, contact, license, semver version      |

How the API itself is designed (paths, status codes, the error model, HTTP
semantics, pagination, request size, validation, deprecation policy) is the
[`rest-api-design`](../rest-api-design/README.md) plugin's guidance, and is
not linted here.

[`/openapi:setup`](#commands) opts a project in. It copies
[`rulesets/openapi-standards.yaml`](rulesets/openapi-standards.yaml) and its
custom rules ([`openapi-standards.mjs`](rulesets/openapi-standards.mjs)) into
`.redocly/`, and makes the project's `redocly.yaml` extend them. From then
on:

- `redocly lint` checks the standard, in CI too;
- the Stop hook blocks on its `error` rules on changed lines;
- heuristic checks are `warn` and never block;
- guidance-only parts (functional error completeness, realistic examples)
  rely on the skill.

Projects tune severities in their own `redocly.yaml`.

### Commands

These are invoked manually only; Claude won't trigger them on its own.

- **`/openapi:lint [paths | description]`**: lint whole documents, including
  pre-existing problems, and fix them.
- **`/openapi:new [2.0|3.0|3.1|3.2] [path] [title]`**: scaffold a spec from
  the plugin's [templates](templates/). There is one per version, each clean
  under Redocly's `recommended` ruleset and the documentation standard. The default
  version is 3.1.
- **`/openapi:setup [dir]`**: opt the project into the documentation standard, or
  refresh its copy of the ruleset after a plugin update.
- **`/openapi:bundle [root] [output] [--dereferenced]`**: bundle a multi-file
  description into one file (`redocly bundle`) and lint the result.
- **`/openapi:split [spec] [dir]`**: split a single-file 3.x description into
  a multi-file layout (`redocly split`), or join several with
  `redocly join`.
- **`/openapi:diff [--base ref] [paths]`**: report breaking changes against a
  base git ref with [oasdiff](https://github.com/oasdiff/oasdiff). The base
  side is the whole base tree, so multi-file `$ref`s resolve.

### Skills

- **openapi-documentation-standards**: rules O1–O10, why each exists, and which
  lint rule enforces it.
- **openapi-authoring**: structure shared across versions (operations,
  `operationId`, components and `$ref` reuse, security, examples, file
  layout), how to detect a document's version, and which version to pick.
- **swagger-2-0-syntax**, **openapi-3-0-syntax**, **openapi-3-1-syntax**,
  **openapi-3-2-syntax**: what is valid in each version, and what changed
  from the previous one.
- **openapi-version-migration**: upgrade checklists for 2.0 → 3.0 → 3.1 → 3.2,
  and the conversion tools worth using.
- **redocly-configuration**: `redocly.yaml` covering rulesets, rule
  severities, per-API config, configurable rules, and the ignore file.

Skill names follow the repository's
[naming convention](../../AGENT.md#plugin-skill-naming): the domain
(`openapi-`) for general skills, the tool (`redocly-`) for tool-specific
ones, and bare verbs for commands.

## Requirements

- **Node.js**, which every plugin with hooks needs.
- **Redocly CLI 2.x**: `npm i -g @redocly/cli`, a project-local
  `@redocly/cli`, or nothing, in which case the hooks use `npx`.
- **oasdiff**, for `/openapi:diff` only: `brew install oasdiff` or a
  [release binary](https://github.com/oasdiff/oasdiff/releases).

The [DevContainer image](../../images/claude-devcontainer/README.md) ships
both.

## Installation

```sh
claude plugin marketplace add leonardo-marziali/agentic-development-kit
claude plugin install openapi@agentic-development-kit
```

## Options

- **`whole_files`** (default `false`): block on Redocly errors anywhere in
  touched files, not only on changed lines, even inside a git repository.

## Checking changes without the hooks

Where the hooks can't run (a git pre-commit hook, CI, a managed-hooks-only
policy), the same check is available as a command:

```sh
node scripts/check-changes.js [--format json|text] [--ref <ref>] -- <paths...>
```

The exit code means:

- 0: no blocking error.
- 1: blocking errors on lines changed since `<ref>` (default `HEAD`).
- 2: the check could not run.

`--fix` is accepted for parity with the other plugins and changes nothing.

The breaking-change report runs on its own too:

```sh
node scripts/breaking-changes.js [--base <ref>] [--fail-on ERR|WARN] \
  [--format json|text] [-- <paths...>]
```

## Testing

```sh
cd plugins/openapi && npm ci && pnpm test
```

The suites cover:

- root and fragment detection, and the `$ref` graph;
- the Stop hook's blocking, scoping and attempt cap;
- the commit guard;
- the changed-lines CLI, checked against the hook's own verdict;
- the breaking-change script;
- the templates, which must have zero Redocly problems under both
  `recommended` and the documentation standard;
- the documentation-standard rules, unit-tested and through Redocly, with one
  failing fixture per rule.

Tests that need the real `redocly` or `oasdiff` skip locally when they are
not on PATH, and never under CI, which installs both.
