---
name: diff
description: Use when the user runs /openapi:diff or asks "does this break the API?", "check for breaking changes against main", "is this spec change backward compatible?", "what changed in the API since v1.2", or wants an API changelog between two git refs. Reports breaking changes in OpenAPI 3.x documents against a base git ref with oasdiff.
argument-hint: '[--base <git ref>] [spec or fragment paths...] [--fail-on ERR|WARN]'
disable-model-invocation: true
allowed-tools: Bash(node *breaking-changes.js *) Bash(oasdiff *) Bash(git log *) Bash(git diff *) Bash(git merge-base *) Bash(git rev-parse *) Read Grep Glob
---

# OpenAPI breaking-change report

Compare API descriptions with a base git ref and report what would break
existing clients. Arguments given: `$ARGUMENTS`

## 1. Run the comparison

```sh
node "${CLAUDE_PLUGIN_ROOT}/scripts/breaking-changes.js" \
  [--base <ref>] [--fail-on ERR|WARN] [--format json|text] [-- <paths...>]
```

Run it from inside the repository.

- **`--base`**: a branch, tag or commit. Defaults to the merge base of `HEAD`
  with origin's default branch (or `main`), so it shows what this branch
  changes. For "since release v1.2", pass that tag.
- **Paths**: root specs or fragments. A fragment is compared through every root
  that `$ref`s it. With no paths, every OpenAPI document that differs from the
  base is compared, whether the change is committed, staged, unstaged or
  untracked.
- The script extracts the base commit's whole tree to a temporary directory, so
  multi-file `$ref`s resolve as they did at the base.

It exits with:

- 0: no change at or above `--fail-on` (default `ERR`).
- 1: there are breaking changes.
- 2: the comparison could not run. Report why; it is not a pass.

The usual causes of 2 are that oasdiff isn't installed (the DevContainer image
ships it), there is no git repository, or the ref is unknown.

These documents are skipped and listed rather than compared:

- **New APIs**, which are absent at the base and so have nothing to break.
- **Swagger 2.0 documents**, which oasdiff doesn't read. Offer to compare a
  temporary 3.0 conversion, or review the diff by hand.

## 2. Explain the result

oasdiff ranks each change:

- **error**: breaks clients. Examples: a removed operation, property or enum
  value; a new required request field; a narrowed type; a stricter constraint.
- **warning**: may break clients. Examples: a removal after deprecation, or a
  response property that became optional.
- **info**: compatible. Info changes are filtered out of the text output; use
  `--format json` to see them.

For each error, give:

- what changed (operation, path, and the `[id]` oasdiff reports);
- why an existing client would fail;
- the compatible alternative, if there is one. For example: add the new field as
  optional, deprecate the operation before removing it, or add an enum value
  rather than renaming one.

If the breaks are intended, say that the API needs a major version bump. The
`info.version` major and any `/v1` in the server URL are where that shows.

Don't "fix" an intended breaking change by reverting the user's work. Report it
and let them decide.

## Going further

`oasdiff changelog <base> <revision>` lists every change (`--format markdown`
gives release notes). `oasdiff breaking --fail-on WARN` is the stricter gate for
CI. Both commands take the base-tree paths the script uses, or
`git show <ref>:<path>` output for single-file specs.
