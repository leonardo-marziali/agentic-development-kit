# Claude Code dev container with every agentic-development-kit plugin, a set
# of third-party plugins, and the tooling all of them shell out to.
#
# Node 24 and the non-root `node` user come from the base image; the docker
# and gh CLIs are added afterwards as dev container features (see
# devcontainer.json), so nothing here may depend on them.
FROM mcr.microsoft.com/devcontainers/javascript-node:24-trixie

# Links the GHCR package to this repository (and its visibility/permissions).
LABEL org.opencontainers.image.source="https://github.com/leonardo-marziali/agentic-development-kit"
LABEL org.opencontainers.image.description="Dev container with Claude Code, every agentic-development-kit plugin, and the tooling they need."

ARG CLAUDE_VERSION=stable
ARG JDTLS_VERSION=latest
ARG MARKSMAN_VERSION=latest
ARG SONAR_CLI_VERSION=latest
ARG RUFF_VERSION=latest
ARG LLM_WIKI_VERSION=latest
ARG EDITORCONFIG_CHECKER_VERSION=latest
ARG OASDIFF_VERSION=latest
ARG MARKETPLACE_REF=
ARG USERNAME=node

# pipefail so a failure anywhere in a pipeline fails the build.
SHELL ["/bin/bash", "-o", "pipefail", "-c"]

# The install scripts are bind-mounted rather than copied, so nothing from
# the build context is left in the image for a non-root user to modify.
# Every download they make is HTTPS-only and checked (sha256 or OpenPGP
# signature) before it is installed or run.
#
# The default-jdk symlink gives an arch-independent JAVA_HOME (the JDK's own
# directory name embeds amd64/arm64).
RUN --mount=type=bind,target=/tmp/devcontainer \
    JDTLS_VERSION="${JDTLS_VERSION}" \
    MARKSMAN_VERSION="${MARKSMAN_VERSION}" \
    SONAR_CLI_VERSION="${SONAR_CLI_VERSION}" \
    RUFF_VERSION="${RUFF_VERSION}" \
    LLM_WIKI_VERSION="${LLM_WIKI_VERSION}" \
    EDITORCONFIG_CHECKER_VERSION="${EDITORCONFIG_CHECKER_VERSION}" \
    OASDIFF_VERSION="${OASDIFF_VERSION}" \
      bash /tmp/devcontainer/install-tools.sh \
    && ln -sfn "$(dirname "$(dirname "$(readlink -f "$(command -v javac)")")")" /usr/lib/jvm/default-jdk

ENV JAVA_HOME=/usr/lib/jvm/default-jdk

# mermaid-cli (`mmdc`, the diagrams plugin) drives Debian's Chromium through
# Puppeteer. Puppeteer's own browser download is never fetched (it runs from
# a lifecycle script, and Chrome for Testing has no linux-arm64 build), so
# point it at the system binary.
ENV PUPPETEER_SKIP_DOWNLOAD=true \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium

# Where optional host wikis are mounted (see the README): one wiki, or a
# folder of wikis. The `wiki` wrapper adds this directory and each direct
# subdirectory holding a wiki.toml to LLM_WIKI_PATH on every call, so
# `wiki status --all` (the wiki-lookup skill's first step) lists them all. An
# empty mount point is harmless. LLM_WIKI_PATH itself is left unset, for
# extra wikis mounted elsewhere (':'-separated).
ENV LLM_WIKI_SCAN_DIR=/home/node/llm-wiki

# Run on every start (see the postStartCommand in devcontainer.json):
# claude-attribution applies CLAUDE_ATTRIBUTION to ~/.claude/settings.json,
# and gh-login logs gh in from GITHUB_PERSONAL_ACCESS_TOKEN.
RUN --mount=type=bind,target=/tmp/devcontainer \
    install -m 0755 /tmp/devcontainer/claude-attribution.js /usr/local/bin/claude-attribution \
    && install -m 0755 /tmp/devcontainer/gh-login.sh /usr/local/bin/gh-login

USER ${USERNAME}
ENV PATH="/home/${USERNAME}/.local/bin:${PATH}"

RUN --mount=type=bind,target=/tmp/devcontainer \
    CLAUDE_VERSION="${CLAUDE_VERSION}" bash /tmp/devcontainer/install-claude.sh \
    && claude --version \
    && sonar --version \
    && MARKETPLACE_REF="${MARKETPLACE_REF}" bash /tmp/devcontainer/install-plugins.sh \
    && wiki skill install
