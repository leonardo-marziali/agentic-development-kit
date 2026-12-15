# agentic-development-kit

[![coverage](https://codecov.io/gh/leonardo-marziali/agentic-development-kit/branch/main/graph/badge.svg)](https://codecov.io/gh/leonardo-marziali/agentic-development-kit)

An opinionated hosted collection of skills, plugins, agent definitions, and configs
for agentic development with [Claude Code](https://claude.com/claude-code)

## Plugins

Add this repository as a [plugin marketplace](.claude-plugin/marketplace.json):
inside Claude Code, then install a plugin from it (for example `markdown`):

```text
/plugin marketplace add leonardo-marziali/agentic-development-kit
/plugin install markdown@agentic-development-kit
```

## Dev container image

[`images/claude-devcontainer`](images/claude-devcontainer/README.md) builds
a dev container image with Claude Code, every plugin in this marketplace,
a set of third-party plugins, and the tooling they all shell out to. It is
published to GitHub Container Registry as
`ghcr.io/leonardo-marziali/claude-devcontainer`; to use it in another
project:

```json
{ "image": "ghcr.io/leonardo-marziali/claude-devcontainer:latest" }
```

## Repository structure

```text
.claude-plugin/marketplace.json   Marketplace manifest listing available plugins
.claude/commands/                 Repo-local Claude Code slash commands
.claude/hooks/                    This repo's own development hooks (not shipped)
.devcontainer/                    Dev container for working on this repo
images/claude-devcontainer/       Dev container image published to GHCR
packages/                         Shared npm packages the plugins depend on
  ad-lfl-kit/                     Lint-fix-loop kit: file tracking + Stop-hook loop
plugins/                          Individual plugins hosted by this marketplace
  markdown/                       Authoring/linting skills, LSP config, and hooks
  prettier/                       Format-on-edit hook and a manual formatting skill
  editorconfig/                   .editorconfig enforcement hooks and skills
  python/                         ruff + pyright hooks and skills, pyright LSP
  sonarqube/                      Local SonarLint analysis hooks, `sonar api` skills
  git/                            Safety-checked branching and Conventional Commits
  github/                         Pull request lifecycle: open, watch checks, merge
  diagrams/                       Diagram and charting skills (Mermaid export)
  writing/                        Writing-style skills (Italian technical writing)
  java/                           JDT formatting, Java standard, NullAway, ArchUnit
  openapi/                        OpenAPI skills, Redocly lint hooks, oasdiff
  rest-api-design/                Language-neutral REST API design rules
```

Each plugin under `plugins/` is self-contained with its own `plugin.json`,
`skills/`, `hooks/`, and (where relevant) tests. See
[plugins/markdown/README.md](plugins/markdown/README.md) for an example of a
fully documented plugin.

`.claude/hooks/` is deliberately **not** part of any plugin: those hooks
enforce that a change to a plugin's hook source in this repo can't finish a
session without that plugin's test suite having been run against it. They
apply to anyone working in this repository, and ship to nobody who installs
a plugin from it.

Not yet present, but planned for this repo:

- **Agent definitions** — reusable Claude Code agent configurations for
  recurring roles/workflows.

## Development

### Dependencies

To work on this repository (root-level tooling: commit linting, Husky
hooks, markdown linting) you need:

- **[Node.js](https://nodejs.org/)** — v24.20.0 or later
- **[pnpm](https://pnpm.io/)** — the only supported package manager for this repo.
  Do not use `npm` or `yarn`.
- **Git** — with commit hooks enabled (installed automatically by `pnpm
install`, see below).

The exact Node.js and pnpm versions are pinned in [`mise.toml`](mise.toml)
and mirrored in `package.json`'s `engines`/`packageManager` fields. Install
[mise](https://mise.jdx.dev) and run `mise install` before working on this
repo — it activates the pinned Node/pnpm versions automatically so your
local toolchain matches CI.

Root `devDependencies` (installed via `pnpm install`):

- [`husky`](https://typicode.github.io/husky/) — manages the Git
  `commit-msg` hook.
- [`@commitlint/cli`](https://commitlint.js.org/) and
  [`@commitlint/config-conventional`](https://commitlint.js.org/) — enforce
  [Conventional Commits](https://www.conventionalcommits.org/) on every
  commit message.

Additional tooling used but not installed as an npm dependency:

- [`markdownlint-cli`](https://github.com/igorshubovych/markdownlint-cli) —
  invoked on demand via `npx` (see `.markdownlint.jsonc` for the root
  config); no separate install step is required, but it needs network
  access (or a warm `npx` cache) the first time it runs.
- [`marksman`](https://github.com/artempyanykh/marksman) — markdown
  language server used by the `markdown` plugin's editor integration.
  Install it separately, e.g. `brew install marksman`. Only needed if you
  use that plugin's LSP features.
- [`ruff`](https://docs.astral.sh/ruff/) — needed only to run the `python`
  plugin's test suite locally, e.g. `pipx install ruff` or
  `uv tool install ruff`. Without it, the suite's ruff-dependent tests skip
  (CI installs it and runs them).
- [`pyright`](https://microsoft.github.io/pyright/) — the type checker the
  `python` plugin's hooks run. Nothing to install: the hooks fall back to
  `npx -y pyright`, so (like `markdownlint-cli`) it needs network access
  or a warm `npx` cache the first time. Install it yourself, e.g.
  `npm i -g pyright` or `pipx install pyright`, to skip that.
- [Redocly CLI](https://redocly.com/docs/cli/) and
  [`oasdiff`](https://github.com/oasdiff/oasdiff) — run by the `openapi`
  plugin's hooks and its breaking-change command. Redocly needs no install
  (the hooks fall back to `npx -y @redocly/cli@2`); oasdiff has no npm
  package, e.g. `brew install oasdiff`. Without them, the `openapi` suite's
  tool-dependent tests skip locally (CI installs both and runs them).

### Shared packages and plugin dependencies

`packages/` holds code shared by more than one plugin, published to npm so
installed plugins can depend on it. Today that is
[`@leonardo-marziali/ad-lfl-kit`](packages/ad-lfl-kit) — the "track what this
session touched, then check it before the session ends" loop that the
`markdown`, `sonarqube`, `python` and `openapi` plugins build on.

`packages/*` is the only pnpm workspace. **`plugins/*` is deliberately not a
workspace member**, because a plugin has to resolve the same published
version that an installed user would get; linking it to local source would
let its tests pass against code nobody else has.

That means a plugin with runtime dependencies commits a **`package-lock.json`**,
not a `pnpm-lock.yaml`, which is the one place this repo departs from
pnpm-only. The reason is mechanical: when Claude Code copies a plugin into
its cache it runs `npm ci --ignore-scripts` if it finds
`package-lock.json`/`npm-shrinkwrap.json`, and **skips the install entirely**
for `pnpm-lock.yaml` or `yarn.lock` (both support resolution-time hooks that
can defeat `--ignore-scripts`). A plugin whose lockfile is skipped ships with
no `node_modules`, and its hooks fail on an unresolvable `require`.

Two rules follow for anything a plugin depends on:

- **No transitive dependencies and no build step** — the cached install is
  capped at 60 seconds and runs with `--ignore-scripts`.
- **Pin a version that is already on npm** — `npm ci` fails rather than
  re-resolving when `package.json` and the lockfile disagree, so a change to
  a shared package must be released before a plugin can pin it.

To regenerate a plugin's lockfile, run this inside that plugin's directory:

```bash
npm install --package-lock-only
```

### Setup

```bash
pnpm install
```

This installs the root `devDependencies` and runs the `prepare` script,
which sets up Husky's Git hooks (including `commit-msg` commit linting).

### Dev container

[`.devcontainer/devcontainer.json`](.devcontainer/devcontainer.json)
develops this repository inside its own
[`claude-devcontainer`](images/claude-devcontainer/README.md) image (_Dev
Containers: Reopen in Container_ in VS Code, or
`npx @devcontainers/cli up --workspace-folder .`). On top of the image it:

- runs `pnpm install` (pnpm via Corepack) when the container is created;
- mounts the `claude-config` volume on `/home/node/.claude`, so the Claude
  Code login survives rebuilds;
- on folder open, runs the `claude login` VS Code task
  ([`claude-login.sh`](.devcontainer/claude-login.sh)) in a terminal, which
  starts `claude auth login` if you aren't logged in yet.

Put `GITHUB_PERSONAL_ACCESS_TOKEN`, the SonarQube CLI's
`SONARQUBE_CLI_TOKEN` / `SONARQUBE_CLI_SERVER` / `SONARQUBE_CLI_ORG`, and
optionally `CLAUDE_CODE_OAUTH_TOKEN` in the gitignored `.env` (copy
`.env.example`) if you use them.

#### Claude Code login

Two ways to sign in; the second skips the interactive login:

- **Interactive** (default): the `claude login` task above, persisted in the
  `claude-config` volume.
- **Long-lived token**: run `claude setup-token` once on any machine, then
  set `CLAUDE_CODE_OAUTH_TOKEN` in `.env`. The container receives it as an
  environment variable and Claude Code authenticates from it, so you don't
  log in inside the container. The token is tied to your Claude
  subscription; keep it out of version control.

  Claude Code doesn't validate the token at startup: any non-empty value
  makes `claude auth status` report you as logged in, so the `claude login`
  task won't prompt. A mistyped, revoked or expired token only shows up as
  an authentication error on Claude's first request. If that happens,
  generate a new one with `claude setup-token`, or empty the variable and
  rebuild the container to fall back to the interactive login.

On every start the image logs the GitHub CLI in from
`GITHUB_PERSONAL_ACCESS_TOKEN` (its baked-in `gh-login`, from
[`gh-login.sh`](images/claude-devcontainer/.devcontainer/gh-login.sh)),
because `gh` itself only reads `GH_TOKEN` / `GITHUB_TOKEN`. It also runs
`gh auth setup-git`, so `git push` over HTTPS uses the same token. Check with
`gh auth status`. Every project built on the image gets this; see the
[image README](images/claude-devcontainer/README.md#github-cli-login).

#### GitHub token

Both the GitHub MCP server and `gh` use this one token. Either type works:

- **Classic personal access token** (simplest) with scopes `repo`,
  `read:org` (needed by `gh auth login`) and `workflow` (to read Actions runs
  and push workflow files). Add `gist` only if you use `gh gist`.
- **Fine-grained personal access token**, with the repository access set to
  this repository (and any others you work on) and these repository
  permissions: Contents (read/write), Pull requests (read/write), Issues
  (read/write), Actions (read), Metadata (read, always on), and Workflows
  (read/write) if you push workflow files. `gh auth login --with-token`
  accepts it, but `gh auth status` may warn that scopes can't be checked, and
  commands outside the granted permissions fail with 403.

### Commits

Commit messages must follow [Conventional Commits](https://www.conventionalcommits.org/),
enforced by `commitlint` via a Husky `commit-msg` hook — commits that don't
match the format are rejected locally.

### Testing

Each suite runs independently, with Node's built-in test runner:

```bash
pnpm test
cd packages/ad-lfl-kit && pnpm test
cd plugins/markdown && pnpm test
cd plugins/prettier && pnpm test
cd plugins/editorconfig && pnpm test
cd plugins/python && pnpm test
cd plugins/java && pnpm test
cd plugins/sonarqube && pnpm test
cd plugins/openapi && pnpm test
```

The root `pnpm test` covers this repo's own hooks in `.claude/hooks/`, the
scripts in `scripts/`, and the shared packages in `packages/`. See a plugin's
own README ([markdown](plugins/markdown/README.md),
[prettier](plugins/prettier/README.md),
[editorconfig](plugins/editorconfig/README.md),
[python](plugins/python/README.md),
[java](plugins/java/README.md),
[sonarqube](plugins/sonarqube/README.md),
[openapi](plugins/openapi/README.md))
for what its suite covers.

A plugin suite needs that plugin's dependencies present, so run `npm ci` in
the plugin directory first if it declares any.

### Coverage & CI

A single [`plugin-tests.yml`](.github/workflows/plugin-tests.yml) workflow
runs whichever suites are affected by a given pull request (via
`dorny/paths-filter`, so an unrelated plugin's suite doesn't run on every
change) and uploads each one's coverage to
[Codecov](https://codecov.io/gh/leonardo-marziali/agentic-development-kit)
under its own flag (`repo-root`, `ad-lfl-kit`, `markdown-plugin`,
`prettier-plugin`, `editorconfig-plugin`, `python-plugin`, `sonarqube-plugin`,
`openapi-plugin`).
[`codecov.yml`](codecov.yml) carries each flag's last-known coverage forward
on commits that don't re-upload it, so the badge above — the combined
coverage across every flag — stays accurate even though the suites upload
independently.

It only triggers on `pull_request`, not on `push` to `main`: see "Branch
protection" below for why a push to `main` never needs its own test run.
Because the `test` job runs as a dynamic matrix, its check name isn't
stable across PRs (it depends on which suites are affected) — the
`required` job exists solely to give the branch ruleset one constant
check name to require, regardless of which suites actually ran.

### Branch protection

`main` is a protected branch — it can only be updated by merging a pull
request (no direct pushes, enforced both by a repository ruleset on GitHub
and, locally, by the `pre-push` Husky hook). Every commit that ever reaches
`main` has therefore already been validated by `plugin-tests.yml` on its
pull request; re-running that workflow on the resulting push to `main`
would just repeat the same result against the same tree, so it's skipped.

Both of `main`'s branch-protection rulesets are managed via Terraform in
[`terraform/`](terraform/), backed by HCP Terraform (Terraform Cloud) for
state. [`terraform-plan.yml`](.github/workflows/terraform-plan.yml) plans
changes on pull requests touching `terraform/**`, and
[`terraform-apply.yml`](.github/workflows/terraform-apply.yml) applies them
automatically on merge to `main`. Ruleset changes should go through a pull
request touching [`terraform/rulesets.tf`](terraform/rulesets.tf), not the
GitHub UI.

Pull requests are merged with the **squash** strategy: a merged PR becomes
a single commit on `main`, titled from the PR title (see "Pull request
titles" below). See [CONTRIBUTING.md](CONTRIBUTING.md) for the full
git workflow — branching, commits, the PR description template, and
merging.

### Pull request titles

[`pr-title.yml`](.github/workflows/pr-title.yml) uses
[`amannn/action-semantic-pull-request`](https://github.com/amannn/action-semantic-pull-request)
to check that a PR's title follows [Conventional
Commits](https://www.conventionalcommits.org/), using the same type
vocabulary as `commitlint.config.js`. This matters because the `github`
plugin's `pr` skill and semantic-release's release notes are both driven
off of that title/history, so a PR titled e.g. `feat: add dark mode` (not
`Add dark mode`) is required before merging.

### Releases & versioning

Every push to `main` (i.e. every merged pull request) runs
[`release.yml`](.github/workflows/release.yml), which invokes
[semantic-release](https://semantic-release.org/) (config in
[`release.config.js`](release.config.js)). It inspects the Conventional
Commit messages introduced since the last release to decide whether the
next version is a major/minor/patch bump, then creates a git tag
(`vX.Y.Z`) and a GitHub Release with generated notes — no maintainer ever
picks a version number by hand.

It also generates a `CHANGELOG.md` at the repo root (via
`@semantic-release/changelog`) and commits it back to `main` (via
`@semantic-release/git`) as part of the same release — so release history
travels with the source, not just GitHub's Releases page.

Plugin versions are bumped automatically too. During the same release,
[`scripts/bump-plugin-versions.js`](scripts/bump-plugin-versions.js) bumps the
`version` in `plugins/<name>/.claude-plugin/plugin.json` for every plugin whose
files changed since the previous release tag (by the release's major/minor/patch
type), and those manifests are committed with `CHANGELOG.md`. Unchanged plugins
keep their version. Don't edit plugin versions by hand.

The marketplace itself isn't published to npm — the root `package.json`'s
`version` field stays `0.0.0` and the git tag is the source of truth for the
released version. The one thing that _is_ published is
[`packages/ad-lfl-kit`](packages/ad-lfl-kit), via an `@semantic-release/npm`
entry scoped to that directory with `pkgRoot`. It's published under the same
version as the git tag, and its `version` field likewise stays a placeholder
in git (`0.0.0-development`) — semantic-release stamps the real number in at
publish time.

Publishing uses npm's
[Trusted Publishing (OIDC)](https://docs.npmjs.com/trusted-publishers/)
instead of a stored `NPM_TOKEN` secret: the release job requests
`id-token: write`, npm's CLI exchanges that GitHub-issued identity token
for a one-time publish credential scoped to this exact repo and workflow
file, and the resulting package gets a provenance attestation
automatically. No npm secret lives in this repository's settings.

This has a one-time, human-only bootstrap, because npm won't let you
configure a trusted publisher for a package that doesn't exist yet:

1. Publish `packages/ad-lfl-kit` once by hand, signed in as an npm account
   named `leonardo-marziali` (the scope only resolves to that account
   automatically if the username matches):

   ```bash
   cd packages/ad-lfl-kit && npm login && npm publish --access public
   ```

2. On the package's npmjs.com page, go to **Settings → Publishing access →
   Trusted Publisher → Add GitHub Actions provider**, and set organization
   `leonardo-marziali`, repository `agentic-development-kit`, workflow
   filename `release.yml`, and no environment.

After that, every release publishes without anyone touching npm again.

Because plugins pin the published version in their own `package-lock.json`,
a change to the shared package has to be released before any plugin can pin
it — so a change to both lands as two pull requests, not one. Pushing
`CHANGELOG.md` back to `main` from CI needs a bypass entry, for the
release workflow's actor, on the branch-protection ruleset described in
"Branch protection" above — that ruleset otherwise blocks any push that
isn't a pull request merge, the same way it blocks a direct push from a
human. To pin to a specific release, reference its tag instead of a
branch when adding the marketplace, e.g.:

```text
/plugin marketplace add leonardo-marziali/agentic-development-kit@v1.4.0
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the git workflow — branching,
commits, opening a pull request, the description template, and merging.
Coding agents should read [AGENT.md](AGENT.md) instead, which covers the
same workflow with agent-specific detail.

## License

[MIT](LICENSE)
