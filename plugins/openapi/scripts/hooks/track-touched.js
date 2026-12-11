#!/usr/bin/env node
'use strict';

/*
 * PreToolUse / PostToolUse / PostToolUseFailure hook: records every YAML and
 * JSON file this session creates or edits, so the Stop/SubagentStop hooks
 * only ever lint OpenAPI documents this session actually touched. Whether a
 * recorded file belongs to an OpenAPI description is decided later (lib.js
 * findRoots), when the Stop hook runs — tracking stays a cheap extension
 * check.
 */

const path = require('node:path');
const {
  readHookInput,
  stateDir,
  guardCommit,
  trackSessionChanges,
} = require('@leonardo-marziali/ad-lfl-kit');
const { STATE_NAMESPACE, TOUCHED_FILES, isCandidateFile, isOpenApiFile } = require('./lib');

function main() {
  const input = readHookInput();
  if (!input) return;

  const dir = stateDir({ sessionId: input.session_id, namespace: STATE_NAMESPACE });
  const listFile = path.join(dir, TOUCHED_FILES);
  /*
   * A commit while touched OpenAPI files are still waiting on the Stop hook
   * would put unchecked work into history, so it is denied until that hook
   * has run. The guard uses the full OpenAPI test, not the extension check,
   * so editing a package.json-like file never holds up a commit. A denied
   * call never runs, so there is nothing to track for it either.
   */
  if (guardCommit({ input, listFile, matches: isOpenApiFile, label: 'openapi plugin' }).denied)
    return;
  trackSessionChanges({ input, listFile, matches: isCandidateFile });
}

main();
