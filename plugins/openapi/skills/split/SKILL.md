---
name: split
description: Use when the user runs /openapi:split or asks to "split the OpenAPI spec into files", "break up this huge openapi.yaml", "make the spec multi-file", or "join/merge two OpenAPI specs into one". Splits a single-file OpenAPI 3.x description into a multi-file layout (or joins several) with Redocly CLI.
argument-hint: '[spec path] [output dir] | join <spec> <spec>... [-o output]'
disable-model-invocation: true
allowed-tools: Bash(redocly split *) Bash(redocly join *) Bash(redocly lint *) Bash(npx -y @redocly/cli@2 *) Bash(git status *) Read Glob Grep
---

# Split (or join) an OpenAPI description

Arguments given: `$ARGUMENTS`

Use `redocly` if it is on PATH; otherwise use `npx -y @redocly/cli@2`.

## Split one file into many

`redocly split` turns a single-file OpenAPI 3.x description into a root file
plus one file per path item and per component. Large specs become reviewable,
and schemas become reusable through `$ref`.

1. **Check the input.** It must be an OpenAPI 3.x root. Redocly's `split`
   doesn't handle Swagger 2.0; offer to convert first (see the
   `openapi-version-migration` skill). If it is already multi-file, say so:
   splitting a bundle is the usual way to get a clean multi-file layout, but it
   rewrites the `$ref`s the user maintains by hand.
2. **Pick an empty output directory.** Use the user's choice, or
   `<spec dir>/<spec name>/`. Refuse a non-empty directory unless the user
   confirms it.
3. Run:

   ```sh
   redocly split <spec> --outDir <dir>
   ```

   By default, path files are named after the path with `/` replaced by `_`.
   `--separator <char>` changes that.

4. Verify by linting the new root (`<dir>/openapi.yaml`) and by bundling it back
   with `redocly bundle <dir>/openapi.yaml -o /tmp/check.yaml`. Its operations
   and components must match the original. Report any difference.
5. **Leave the original file in place.** Tell the user which file is now the
   source of truth. Offer to delete the original, or point `redocly.yaml`'s
   `apis.<name>.root` at the new root, but only do it once they agree.

## Join several files into one

`redocly join` merges several OpenAPI 3.x descriptions into one:

```sh
redocly join a.yaml b.yaml -o joined.yaml
```

- The inputs must be the same OpenAPI version.
- `info`, `servers` and the like come from the first file.
- Clashing paths or component names fail the join.

Use `--prefix-components-with-info-prop title` (or another `info` field) to make
component names unique, `--prefix-tags-with-info-prop title` to group tags by
source, and `--without-x-tag-groups` to skip the `x-tagGroups` Redocly adds.
Lint the result and report any conflicts it surfaced.
