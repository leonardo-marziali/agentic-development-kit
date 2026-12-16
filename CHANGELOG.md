## [5.7.1](https://github.com/leonardo-marziali/agentic-development-kit/compare/v5.7.0...v5.7.1) (2026-12-16)


### Bug Fixes

* **husky:** block only pushes that target main in pre-push ([#73](https://github.com/leonardo-marziali/agentic-development-kit/issues/73)) ([9560ee7](https://github.com/leonardo-marziali/agentic-development-kit/commit/9560ee7e9002e466d2a40f38827cad78fd8b15ad))

# [5.7.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v5.6.0...v5.7.0) (2026-12-15)


### Features

* add OpenAPI documentation standard and REST API design plugin ([#72](https://github.com/leonardo-marziali/agentic-development-kit/issues/72)) ([d280f00](https://github.com/leonardo-marziali/agentic-development-kit/commit/d280f000dd84548d8b0e3940283352340d87271b))

# [5.6.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v5.5.0...v5.6.0) (2026-12-13)


### Bug Fixes

* **devcontainer:** refresh SonarSource key for its rotated signing subkey ([#70](https://github.com/leonardo-marziali/agentic-development-kit/issues/70)) ([7d2d4e4](https://github.com/leonardo-marziali/agentic-development-kit/commit/7d2d4e43664056ff08fb671a3eca59d669e5b98e))
* **openapi:** sharpen the 3.1 syntax skill trigger and quote syntax skill descriptions ([#71](https://github.com/leonardo-marziali/agentic-development-kit/issues/71)) ([dff7058](https://github.com/leonardo-marziali/agentic-development-kit/commit/dff7058f565292be7c5f0f341a9d646c8ab8778a))


### Features

* add an OpenAPI plugin and ship Redocly CLI and oasdiff in the DevContainer image ([#68](https://github.com/leonardo-marziali/agentic-development-kit/issues/68)) ([1424cb3](https://github.com/leonardo-marziali/agentic-development-kit/commit/1424cb3b768f579fbdfbd10146177b8a0966db0f))

# [5.5.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v5.4.0...v5.5.0) (2026-11-26)


### Features

* **plugins:** add a standalone changed-lines check CLI ([#66](https://github.com/leonardo-marziali/agentic-development-kit/issues/66)) ([2bb16e0](https://github.com/leonardo-marziali/agentic-development-kit/commit/2bb16e0ffb3c24208a8f9d95249cdf0a80e719a2))

# [5.4.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v5.3.0...v5.4.0) (2026-11-26)


### Features

* **ad-lfl-kit:** add the shared check-changes command line ([#67](https://github.com/leonardo-marziali/agentic-development-kit/issues/67)) ([e9e19cf](https://github.com/leonardo-marziali/agentic-development-kit/commit/e9e19cfa1da217583b415dab937a1141ae6742d3))

# [5.3.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v5.2.0...v5.3.0) (2026-11-23)


### Features

* **plugins:** lint and format only the lines a session changed ([#64](https://github.com/leonardo-marziali/agentic-development-kit/issues/64)) ([3f1f34f](https://github.com/leonardo-marziali/agentic-development-kit/commit/3f1f34f7be0a6a19d850bc82a5d4afd757009ab1))

# [5.2.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v5.1.0...v5.2.0) (2026-11-23)


### Features

* **ad-lfl-kit:** format only the lines a session changed ([#63](https://github.com/leonardo-marziali/agentic-development-kit/issues/63)) ([a24d40a](https://github.com/leonardo-marziali/agentic-development-kit/commit/a24d40a3216048e84ed99d9c8a76e251e9bc3602))

# [5.1.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v5.0.0...v5.1.0) (2026-11-23)


### Features

* **devcontainer:** discover several llm wikis under the mount point ([#62](https://github.com/leonardo-marziali/agentic-development-kit/issues/62)) ([5577b9d](https://github.com/leonardo-marziali/agentic-development-kit/commit/5577b9d26bba3d2e2e896426ad97436efbde1961))

# [5.0.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v4.0.0...v5.0.0) (2026-11-20)


* feat(java)!: align the plugin with the updated standard ([#61](https://github.com/leonardo-marziali/agentic-development-kit/issues/61)) ([aa227ec](https://github.com/leonardo-marziali/agentic-development-kit/commit/aa227ecff524a97aa4146464eeedb1fdef429b96))


### BREAKING CHANGES

* S6, S11, S14 and S19 report code they used to accept;
re-run /java:setup to record a new ArchUnit baseline.

# [4.0.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v3.1.1...v4.0.0) (2026-11-17)


* feat(sonarqube)!: install the local engine automatically at session start ([#60](https://github.com/leonardo-marziali/agentic-development-kit/issues/60)) ([7496ded](https://github.com/leonardo-marziali/agentic-development-kit/commit/7496ded44d8ae7d9745c7f8ed4a273f80c30eae7))


### BREAKING CHANGES

* the /sonarqube:setup skill is removed. The engine
installs itself at the first session start; run
`node scripts/install-sloop.js` to install or repair it by hand.

## [3.1.1](https://github.com/leonardo-marziali/agentic-development-kit/compare/v3.1.0...v3.1.1) (2026-11-17)


### Bug Fixes

* install the dev container's missing plugins and tooling ([#59](https://github.com/leonardo-marziali/agentic-development-kit/issues/59)) ([bc22aeb](https://github.com/leonardo-marziali/agentic-development-kit/commit/bc22aeb11596b3f209ae5fd58ea9e3c38f2bb65c))

# [3.1.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v3.0.0...v3.1.0) (2026-11-17)


### Features

* **java:** add ubiquitous-language-discovery skill ([#58](https://github.com/leonardo-marziali/agentic-development-kit/issues/58)) ([1fe3bcf](https://github.com/leonardo-marziali/agentic-development-kit/commit/1fe3bcf1b0711cd7f1774da7a06886658c158cb3))

# [3.0.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.17.0...v3.0.0) (2026-11-17)


* feat(java)!: adopt the hexagonal java-standards and enforce it ([#57](https://github.com/leonardo-marziali/agentic-development-kit/issues/57)) ([9e13866](https://github.com/leonardo-marziali/agentic-development-kit/commit/9e13866ce8005558e3a5e714a7d6e0bcfc7de8cf))


### BREAKING CHANGES

* nullaway.annotations now defaults to jspecify (J20 requires
JSpecify on every framework version), so projects relying on the old auto default
get findings for Spring's nullness annotations; set "auto" or "spring" to keep
the old behavior. ArchUnit rules were renamed and redescribed, so existing freeze
baselines no longer match them: rerun /java:setup to record a new one.


Also excludes the java plugin test fixtures from Sonar analysis.

# [2.17.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.16.0...v2.17.0) (2026-11-16)


### Features

* **plugins:** enforce checks before commits via ad-lfl-kit 2.16.0 ([#55](https://github.com/leonardo-marziali/agentic-development-kit/issues/55)) ([155d375](https://github.com/leonardo-marziali/agentic-development-kit/commit/155d37515a0001fe0dc61ea5d5a36cd87414d4f5))

# [2.16.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.15.1...v2.16.0) (2026-11-14)


### Features

* **ad-lfl-kit:** guard commits and scope changes against the session base ([#54](https://github.com/leonardo-marziali/agentic-development-kit/issues/54)) ([a8651fd](https://github.com/leonardo-marziali/agentic-development-kit/commit/a8651fd8822a5887dbf3515139fbf65608a31f3f))

## [2.15.1](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.15.0...v2.15.1) (2026-11-14)


### Bug Fixes

* **sonarqube:** resolve SonarQube Cloud findings and PATH hotspots ([#52](https://github.com/leonardo-marziali/agentic-development-kit/issues/52)) ([5c32150](https://github.com/leonardo-marziali/agentic-development-kit/commit/5c3215043c5b9a18c5e5b3dd9de7077a0ffbd020))

# [2.15.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.14.1...v2.15.0) (2026-11-14)


### Features

* **writing:** add writing plugin with italian-technical-writing skill ([#51](https://github.com/leonardo-marziali/agentic-development-kit/issues/51)) ([2b01e82](https://github.com/leonardo-marziali/agentic-development-kit/commit/2b01e82f2be774b0fcaa526010a97171717c46cd))

## [2.14.1](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.14.0...v2.14.1) (2026-11-12)


### Bug Fixes

* **java:** put main compileOnly jars on the Gradle NullAway classpath ([#50](https://github.com/leonardo-marziali/agentic-development-kit/issues/50)) ([976f7b6](https://github.com/leonardo-marziali/agentic-development-kit/commit/976f7b6b07b51eeaca2708eb87ea2db3a47a1c28))

# [2.14.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.13.0...v2.14.0) (2026-11-12)


### Features

* **diagrams:** add diagrams plugin with mermaid-export skill ([#49](https://github.com/leonardo-marziali/agentic-development-kit/issues/49)) ([d2b9b3e](https://github.com/leonardo-marziali/agentic-development-kit/commit/d2b9b3e44e278dc5441d3cced92dd41fe0120e7f))

# [2.13.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.12.0...v2.13.0) (2026-11-12)


### Features

* **java:** add the java plugin for the Java/Spring Boot standard ([#48](https://github.com/leonardo-marziali/agentic-development-kit/issues/48)) ([b05a4ba](https://github.com/leonardo-marziali/agentic-development-kit/commit/b05a4bac0d05f1cc278ff4714f4712701fa04aa2))

# [2.12.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.11.0...v2.12.0) (2026-11-01)


### Features

* **editorconfig:** enforce .editorconfig on files Claude edits ([#47](https://github.com/leonardo-marziali/agentic-development-kit/issues/47)) ([7a90bd7](https://github.com/leonardo-marziali/agentic-development-kit/commit/7a90bd7b33ce62f9026b5097d72ee9626e2cef16))

# [2.11.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.10.3...v2.11.0) (2026-10-31)


### Features

* **devcontainer:** support CLAUDE_CODE_OAUTH_TOKEN login ([#43](https://github.com/leonardo-marziali/agentic-development-kit/issues/43)) ([8a386d6](https://github.com/leonardo-marziali/agentic-development-kit/commit/8a386d62c6286c181b9d060d7a13357f336305a8))

## [2.10.3](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.10.2...v2.10.3) (2026-10-31)


### Bug Fixes

* **ad-lfl-kit:** attribute only commits this checkout made to the session ([#44](https://github.com/leonardo-marziali/agentic-development-kit/issues/44)) ([dd86f30](https://github.com/leonardo-marziali/agentic-development-kit/commit/dd86f30800c76358470bfd2d096d2355290719eb))

## [2.10.2](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.10.1...v2.10.2) (2026-10-31)


### Reverts

* fix(markdown): track only files Claude writes with Edit/Write ([#42](https://github.com/leonardo-marziali/agentic-development-kit/issues/42)) ([fdf8289](https://github.com/leonardo-marziali/agentic-development-kit/commit/fdf82895a35c4a858f3ba8c58571e962f71a2f13)), closes [#41](https://github.com/leonardo-marziali/agentic-development-kit/issues/41) [#31](https://github.com/leonardo-marziali/agentic-development-kit/issues/31) [#41](https://github.com/leonardo-marziali/agentic-development-kit/issues/41)

## [2.10.1](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.10.0...v2.10.1) (2026-10-31)


### Bug Fixes

* **markdown:** track only files Claude writes with Edit/Write ([#41](https://github.com/leonardo-marziali/agentic-development-kit/issues/41)) ([2930494](https://github.com/leonardo-marziali/agentic-development-kit/commit/29304945a615472e764ee7d02b06c553d20f1f0b))

# [2.10.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.9.0...v2.10.0) (2026-10-31)


### Features

* **devcontainer:** install llm-wiki CLI and mount an optional host wiki ([#40](https://github.com/leonardo-marziali/agentic-development-kit/issues/40)) ([de4c483](https://github.com/leonardo-marziali/agentic-development-kit/commit/de4c483ecb8b4056e5c6b357443c5475392a9a53))

# [2.9.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.8.2...v2.9.0) (2026-10-31)


### Features

* **sonarqube:** merge SonarQube Server/Cloud findings into analysis ([#39](https://github.com/leonardo-marziali/agentic-development-kit/issues/39)) ([69ca62b](https://github.com/leonardo-marziali/agentic-development-kit/commit/69ca62b6ef67d575516092f04d3694165981be7d))

## [2.8.2](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.8.1...v2.8.2) (2026-10-30)


### Bug Fixes

* **devcontainer:** bake gh-login into the claude-devcontainer image ([#38](https://github.com/leonardo-marziali/agentic-development-kit/issues/38)) ([0cd6dd6](https://github.com/leonardo-marziali/agentic-development-kit/commit/0cd6dd60fe30c3551562f9331f801b29ff5efa51)), closes [#login](https://github.com/leonardo-marziali/agentic-development-kit/issues/login) [usr/local/bin/#login](https://github.com/usr/local/bin//issues/login)

## [2.8.1](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.8.0...v2.8.1) (2026-10-30)


### Bug Fixes

* **devcontainer:** log gh in from GITHUB_PERSONAL_ACCESS_TOKEN ([#37](https://github.com/leonardo-marziali/agentic-development-kit/issues/37)) ([09794fe](https://github.com/leonardo-marziali/agentic-development-kit/commit/09794fee499d6ace4f9471ffbfb14931fbe33220))

# [2.8.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.7.0...v2.8.0) (2026-10-29)


### Features

* **devcontainer:** add CLAUDE_ATTRIBUTION flag to toggle co-authoring ([#36](https://github.com/leonardo-marziali/agentic-development-kit/issues/36)) ([f228945](https://github.com/leonardo-marziali/agentic-development-kit/commit/f228945c0909dfd30508c4d3c4c8c350f250793a))

# [2.7.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.6.1...v2.7.0) (2026-10-28)


### Features

* **release:** bump changed plugins' versions on release ([#35](https://github.com/leonardo-marziali/agentic-development-kit/issues/35)) ([3c7018e](https://github.com/leonardo-marziali/agentic-development-kit/commit/3c7018e78603617026024d0971223423a0670ccb))

## [2.6.1](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.6.0...v2.6.1) (2026-10-28)


### Bug Fixes

* README, Codecov, and GHCR/GitHub Packages issues ([#34](https://github.com/leonardo-marziali/agentic-development-kit/issues/34)) ([d0fc857](https://github.com/leonardo-marziali/agentic-development-kit/commit/d0fc8577be37a5009b47326a6e343a5deb9db6a7))

# [2.6.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.5.0...v2.6.0) (2026-10-28)


### Features

* **plugins:** track background command writes by pinning ad-lfl-kit 2.5.0 ([#33](https://github.com/leonardo-marziali/agentic-development-kit/issues/33)) ([5531a2c](https://github.com/leonardo-marziali/agentic-development-kit/commit/5531a2cc0c7243ad3440e1abece37a8b3be36eff)), closes [#32](https://github.com/leonardo-marziali/agentic-development-kit/issues/32)

# [2.5.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.4.0...v2.5.0) (2026-10-27)


### Features

* **ad-lfl-kit:** track writes from background commands after they return ([#32](https://github.com/leonardo-marziali/agentic-development-kit/issues/32)) ([1c06da5](https://github.com/leonardo-marziali/agentic-development-kit/commit/1c06da55c1fc962e61bfdf6ed4da38f92d1abb1d))

# [2.4.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.3.0...v2.4.0) (2026-10-27)


### Features

* **plugins:** run hooks on Bash, PowerShell and MCP writes and in subagents ([#31](https://github.com/leonardo-marziali/agentic-development-kit/issues/31)) ([d49ba54](https://github.com/leonardo-marziali/agentic-development-kit/commit/d49ba54bea9ecbf3cac355e4810edf9aa3624668))

# [2.3.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.2.0...v2.3.0) (2026-10-27)


### Features

* **ad-lfl-kit:** track Bash/MCP writes and make Stop hooks actually block ([#30](https://github.com/leonardo-marziali/agentic-development-kit/issues/30)) ([e959dd2](https://github.com/leonardo-marziali/agentic-development-kit/commit/e959dd2fc816113b8e6b4a919b1834d274be46ca))

# [2.2.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.1.0...v2.2.0) (2026-10-25)


### Features

* **sonarqube:** cap the analysis daemon's memory ([#28](https://github.com/leonardo-marziali/agentic-development-kit/issues/28)) ([ac8774c](https://github.com/leonardo-marziali/agentic-development-kit/commit/ac8774c3cbfaf0b751b9fda8230f1bdb9b9afe10))

# [2.1.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v2.0.0...v2.1.0) (2026-10-23)


### Features

* **devcontainer:** install the SonarLint VS Code extension ([a7e1248](https://github.com/leonardo-marziali/agentic-development-kit/commit/a7e1248d467753d5d999095f54f22e5f5a058204))

# [2.0.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v1.9.1...v2.0.0) (2026-10-23)


* feat(sonarqube)!: replace MCP with sonar api and local SonarLint analysis ([#26](https://github.com/leonardo-marziali/agentic-development-kit/issues/26)) ([a70c05e](https://github.com/leonardo-marziali/agentic-development-kit/commit/a70c05ec8bee1842155160423567277dd1d7b02b))


### BREAKING CHANGES

* the plugin no longer registers the `sonarqube` MCP
server. Use `sonar api` (see the sonarqube-web-api skill) instead.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01TZq3ZGPfok41w4q4H9SC3R

* feat(sonarqube): add pinned SLOOP provisioning

Pin the SonarLint backend (sonarlint-backend-cli 12.1.1.87771, with a
bundled Temurin 21 JRE per platform) and the nine analyzers SonarLint for
VS Code ships, each with a SHA-256 computed from a download whose .sha1
matched Maven Central.

- install-sloop.js installs into the plugin data dir; downloads honour
  SONARLINT_ARTIFACT_BASE_URL for an internal mirror, and --from-dir
  installs offline
- every artifact is verified before use and the install fails closed:
  no manifest is written unless everything checked out
- check-updates.js diffs the pins against Maven metadata without ever
  rewriting them
- musl Linux and unsupported platforms fall back to the no-arch archive
  with a system Java 17+

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01TZq3ZGPfok41w4q4H9SC3R

* feat(sonarqube): add sonarlint CLI and per-project SLOOP daemon

A thin `sonarlint` CLI (files, stdin, rules, daemon, doctor) talks over
a private Unix socket / named pipe to a per-project daemon that keeps
SLOOP warm: ~20s cold, ~1s per analysis afterwards.

- JSON-RPC to SLOOP via vscode-jsonrpc (zero dependencies, pinned in
  the plugin's npm lockfile); standalone mode, no network, no telemetry
- every file the daemon reads is held to the project root, symlinks
  included; stdin analysis registers a virtual file and writes nothing
- compact output for an LLM reader: issues sorted worst-first, clean
  files as a count, exit 0/1/2 against --min-severity
- one analysis at a time with timeouts; SLOOP is restarted once, and a
  second crash leaves a marker so later calls fail fast with exit 2
- integration test against a real SLOOP (skipped when not installed)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01TZq3ZGPfok41w4q4H9SC3R

* feat(sonarqube)!: run SonarQube for IDE analysis in the hooks

The hooks now use the local SLOOP engine through the plugin's sonarlint
CLI instead of `sonar analyze`, which was Cloud-only and refused to run
even its local secrets stage without credentials. Analysis is offline
and identical for SonarQube Server, Cloud, or no server at all.

- SessionStart warms the project's daemon in the background
- PostToolUse reports MAJOR/MEDIUM+ issues and secrets on the edited
  file's changed lines as additionalContext; it never blocks and never
  pays a cold JVM start
- Stop/SubagentStop block on secrets anywhere in a touched file and on
  issues at/above min_blocking_severity on lines changed vs HEAD;
  pre-existing findings are reported once instead
- tool failures are reported and never block, and keep the session
  state so the next stop retries
- tests drive the hooks through a stand-in CLI via SONARLINT_CLI
* the `analysis_depth` and `block_on` options are
replaced by `min_blocking_severity`, `per_edit_feedback` and
`daemon_idle_minutes`, and the hooks no longer call the `sonar` CLI.
Run /sonarqube:setup once to install the local engine.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01TZq3ZGPfok41w4q4H9SC3R

* feat(sonarqube): add local analysis skills

- sonarlint-analysis: when and how Claude runs the local CLI, how to
  read its output and exit codes, the severity policy, and a two-round
  cap on fix-and-recheck
- fix (/sonarqube:fix): work through findings or one rule key, reading
  the rule first, fixing minimally, never adding NOSONAR unasked
- setup (/sonarqube:setup): doctor, pinned install, mirror and offline
  installs, troubleshooting, update checks
- analyze: now runs the local engine instead of `sonar analyze`
- connected-mode and triage skills describe the local engine

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01TZq3ZGPfok41w4q4H9SC3R

* docs(sonarqube): document local analysis, SLOOP protocol and connected mode

- rewrite the plugin README: requirements, setup, the hooks and their
  blocking policy, the sonarlint CLI, options, enterprise notes (no MCP,
  offline, mirrors), version pinning, known limitations, testing
- docs/SLOOP_PROTOCOL_NOTES.md: artifacts, transport, handshake,
  callbacks and result shapes, each marked as read from source or
  confirmed against a live backend
- docs/CONNECTED_MODE.md: phase-2 design for binding to SonarQube
  Server/Cloud, with the exact RPC methods and token handling
- point the root README, .env.example and devcontainer at the SonarQube
  CLI's SONARQUBE_CLI_* variables instead of the MCP server's

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01TZq3ZGPfok41w4q4H9SC3R

* ci(sonarqube): install the pinned SonarLint engine for the plugin suite

The sonarqube plugin's integration test drives a real SLOOP and skips
without one. Install it (cached on sloop.lock.json) before running the
suite, so CI exercises real analysis rather than only the stand-in.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01TZq3ZGPfok41w4q4H9SC3R

* fix(sonarqube): exit 2 when the daemon fails before it starts

main() only caught failures of run(); a throw from parsing argv became an
unhandled rejection. Catch it at the entry point and exit 2, like every
other daemon failure.

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01TZq3ZGPfok41w4q4H9SC3R

## [1.9.1](https://github.com/leonardo-marziali/agentic-development-kit/compare/v1.9.0...v1.9.1) (2026-10-22)


### Bug Fixes

* **devcontainer:** install plugin dependencies from their npm lockfiles ([#25](https://github.com/leonardo-marziali/agentic-development-kit/issues/25)) ([b328f15](https://github.com/leonardo-marziali/agentic-development-kit/commit/b328f15f83970de603a2c0956bfeaf7ded6f1530))

# [1.9.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v1.8.1...v1.9.0) (2026-10-22)


### Features

* **python:** add python plugin with ruff and pyright checks ([#23](https://github.com/leonardo-marziali/agentic-development-kit/issues/23)) ([7cae994](https://github.com/leonardo-marziali/agentic-development-kit/commit/7cae994bec8eb6cf7e5a9f9bb2ad53484844b95e))

## [1.8.1](https://github.com/leonardo-marziali/agentic-development-kit/compare/v1.8.0...v1.8.1) (2026-10-22)


### Bug Fixes

* **devcontainer:** log in via terminal task instead of remote-control session ([#22](https://github.com/leonardo-marziali/agentic-development-kit/issues/22)) ([dd86629](https://github.com/leonardo-marziali/agentic-development-kit/commit/dd8662983dad86cce6e92a450b248ec3018d3482))

# [1.8.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v1.7.0...v1.8.0) (2026-10-21)


### Features

* **devcontainer:** develop this repo in its own claude-devcontainer image ([#21](https://github.com/leonardo-marziali/agentic-development-kit/issues/21)) ([b99cf11](https://github.com/leonardo-marziali/agentic-development-kit/commit/b99cf11264f995861f2affe15c69aa24480c0399))

# [1.7.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v1.6.0...v1.7.0) (2026-10-21)


### Features

* **devcontainer:** add Claude Code dev container image published to GHCR ([#20](https://github.com/leonardo-marziali/agentic-development-kit/issues/20)) ([92dad32](https://github.com/leonardo-marziali/agentic-development-kit/commit/92dad32d3a8becac8a1bbfe3be4b5decff67a457))

# [1.6.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v1.5.1...v1.6.0) (2026-10-21)


### Features

* **ad-lfl-kit:** scope checks to changes against HEAD ([#19](https://github.com/leonardo-marziali/agentic-development-kit/issues/19)) ([a98a633](https://github.com/leonardo-marziali/agentic-development-kit/commit/a98a633f994a52ac2cae3852ab925b36c7a108b0))

## [1.5.1](https://github.com/leonardo-marziali/agentic-development-kit/compare/v1.5.0...v1.5.1) (2026-09-14)


### Bug Fixes

* resolve open SonarCloud findings ([#18](https://github.com/leonardo-marziali/agentic-development-kit/issues/18)) ([fe68633](https://github.com/leonardo-marziali/agentic-development-kit/commit/fe68633587265b8b33a597c93040ee2f19290519))

# [1.5.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v1.4.1...v1.5.0) (2026-09-14)


### Features

* **sonarqube:** enable plugin and load token from .env ([17088dc](https://github.com/leonardo-marziali/agentic-development-kit/commit/17088dc1117a3375f0e4ab6d4f6e0c04bbdfce8c))

## [1.4.1](https://github.com/leonardo-marziali/agentic-development-kit/compare/v1.4.0...v1.4.1) (2026-09-14)


### Bug Fixes

* **sonarqube:** remove unsupported enum keys from plugin manifest ([3aacf6b](https://github.com/leonardo-marziali/agentic-development-kit/commit/3aacf6b2f8451ca747c111bc572edff2f0776d3f))

# [1.4.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v1.3.0...v1.4.0) (2026-09-14)


### Features

* **sonarqube:** add plugin with analysis hooks and MCP server ([#15](https://github.com/leonardo-marziali/agentic-development-kit/issues/15)) ([a568025](https://github.com/leonardo-marziali/agentic-development-kit/commit/a56802532471d0af39191dd82ed6c8edb94aad8f))

# [1.3.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v1.2.0...v1.3.0) (2026-09-11)


### Features

* **ad-lfl-kit:** add shared lint-fix-loop package ([7df0601](https://github.com/leonardo-marziali/agentic-development-kit/commit/7df06011321b3f9970923e79338359b2cdb031b5))

# [1.2.0](https://github.com/leonardo-marziali/agentic-development-kit/compare/v1.1.0...v1.2.0) (2026-09-07)


### Bug Fixes

* **terraform:** use RepositoryRole bypass instead of Integration ([e30df29](https://github.com/leonardo-marziali/agentic-development-kit/commit/e30df29d777fe0dd3e0b8c0bba396b67bf367de8))


### Features

* **release:** generate CHANGELOG.md via semantic-release ([2f8d3cd](https://github.com/leonardo-marziali/agentic-development-kit/commit/2f8d3cd006748d2a488f01a03cba344a18901ef7))
