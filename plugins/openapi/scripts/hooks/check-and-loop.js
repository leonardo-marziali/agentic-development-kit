#!/usr/bin/env node
'use strict';

/*
 * Stop / SubagentStop hook: lints the OpenAPI documents behind the YAML and
 * JSON files this session touched (per track-touched.js) with Redocly CLI,
 * and while errors remain on the lines this session changed, blocks the
 * stop with `decision: "block"` so Claude keeps fixing them.
 *
 * Inside a git repository only problems on lines that differ from the
 * session base (ad-lfl-kit's scope.js, ±2 lines) block; the rest are
 * reported once on stderr and left alone. Outside a repository, for an
 * untracked file, or with the plugin's `whole_files` option on, whole files
 * are checked. Only `error` severity blocks; warnings on the same lines ride
 * along in the message.
 *
 * The loop itself — attempt counting, the cap, the blocking payload, and
 * removing only this hook's own state files — is ad-lfl-kit's runFixLoop.
 * Redocly has no autofix, so there is no fix step, and at the cap whatever
 * is left is reported and the stop goes through.
 *
 * The analysis lives in checks.js, shared with the standalone changed-lines
 * CLI (scripts/check-changes.js); this script adds tracking, session bases
 * and the loop around it.
 */

const fs = require('node:fs');
const path = require('node:path');
const {
  readHookInput,
  stateDir,
  loopStateDir,
  readTrackedFiles,
  trackSessionChanges,
  runFixLoop,
  readSessionBases,
  SESSION_BASE_FILE,
} = require('@leonardo-marziali/ad-lfl-kit');
const { STATE_NAMESPACE, TOUCHED_FILES, isCandidateFile, wholeFilesEnabled } = require('./lib');
const { analyze, toOutcome } = require('./checks');

/*
 * The state directory is keyed by session id and may be shared with other
 * hooks, so cleanup removes only these files. SESSION_BASE_FILE is written
 * by tracking (ad-lfl-kit's base.js); clearing it once the loop passes
 * starts the next turn from a fresh base.
 */
const OWN_STATE_FILES = [TOUCHED_FILES, 'attempts.json', SESSION_BASE_FILE];

function giveUp({ outcome, maxAttempts }) {
  process.stderr.write(
    `openapi plugin: Redocly errors remain after ${maxAttempts} attempts; leaving them in ` +
      `place.\n${outcome.report}\n`,
  );
}

function buildMessage({ attempt, maxAttempts, outcome }) {
  const scope = wholeFilesEnabled()
    ? ''
    : 'Only problems on lines this session changed are listed; fix just those. ';
  return {
    stopReason: 'OpenAPI documents touched in this session still have Redocly errors.',
    systemMessage:
      'Redocly CLI found errors in OpenAPI files edited this session ' +
      `(attempt ${attempt}/${maxAttempts}):\n\n${outcome.report}\n\n` +
      scope +
      "Fix them in the spec itself, keeping to the syntax of the document's own OpenAPI " +
      'version (its `openapi`/`swagger` field) and respecting any redocly.yaml in the ' +
      "project. Do not weaken the project's redocly.yaml or add entries to " +
      '.redocly.lint-ignore.yaml to get past a rule unless the user asks for that. If an ' +
      'error cannot be fixed without inventing facts about the API (a real server URL, ' +
      'a security scheme, a license), ask the user instead of making them up. ' +
      `After attempt ${maxAttempts} the loop stops and reports whatever is left.`,
  };
}

function main() {
  const input = readHookInput();
  if (!input) return;

  /*
   * A background command can still have written files after the last tool
   * call; collect them first.
   */
  const sessionDir = stateDir({ sessionId: input.session_id, namespace: STATE_NAMESPACE });
  trackSessionChanges({
    input,
    listFile: path.join(sessionDir, TOUCHED_FILES),
    matches: isCandidateFile,
  });

  // A SubagentStop checks only what that subagent touched.
  const dir = loopStateDir({ dir: sessionDir, input });
  const listFile = path.join(dir, TOUCHED_FILES);
  if (!fs.existsSync(listFile)) return;

  const files = readTrackedFiles(listFile).filter(isCandidateFile);
  // Diff against the session base, so lines already committed stay in scope.
  const ctx = { bases: readSessionBases(sessionDir), notes: new Set() };

  const result = runFixLoop({
    input,
    dir,
    stateFiles: OWN_STATE_FILES,
    files,
    check: () => toOutcome(analyze(files, ctx)),
    onCap: giveUp,
    buildMessage,
  });

  for (const note of ctx.notes) process.stderr.write(`openapi plugin: ${note}\n`);
  if (result.reason === 'error') {
    process.stderr.write(`openapi plugin: Redocly invocation failed: ${result.error.message}\n`);
  }
}

main();
