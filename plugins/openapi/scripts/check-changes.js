#!/usr/bin/env node
'use strict';

/*
 * The Stop hook's Redocly check as a standalone command, for places the
 * plugin's hooks can't run (a git pre-commit hook, CI, an account whose
 * policy allows managed hooks only):
 *
 *   node scripts/check-changes.js [--format json|text] [--ref <ref>] -- <paths...>
 *
 * It maps the given YAML/JSON files to the OpenAPI root documents that
 * contain them, lints those roots with Redocly CLI, and blocks only on
 * `error` problems on lines of the given files that differ from <ref>
 * (default HEAD), ±2 lines — the same analysis the hook runs
 * (hooks/checks.js), minus the session: no tracking, no session bases, no
 * attempt loop. An untracked file, or a file outside any repository, is
 * checked whole. CLAUDE_PLUGIN_OPTION_WHOLE_FILES is honoured as in the
 * hook. Warnings on changed lines are printed but don't fail the run.
 *
 * Redocly has no autofix, so --fix is accepted and changes nothing.
 *
 * Exit codes: 0 no blocking error left, 1 blocking errors remain, 2 the
 * check could not run (Redocly missing or crashed, a bad argument).
 * --format json prints one object:
 * { plugin, checked, fixed, findings, outOfScope, warnings }.
 */

const { runCheckChanges } = require('@leonardo-marziali/ad-lfl-kit');

const { isCandidateFile, formatProblem } = require('./hooks/lib');
const { analyze, toOutcome, toFinding } = require('./hooks/checks');

function check(files, { bases }) {
  const ctx = { bases, notes: new Set() };
  const scoped = analyze(files, ctx);
  const warnings = scoped.warnings.map(
    (problem) => `warning on a changed line: ${formatProblem(problem)}`,
  );
  return {
    findings: scoped.errors.map(toFinding),
    outOfScope: scoped.outOfScope.map(toFinding),
    notes: [...warnings, ...ctx.notes],
    // A root Redocly failed on without a readable result was not checked.
    failures: scoped.unparsed,
    report: toOutcome({ errors: scoped.errors, warnings: [], unparsed: [] }).report,
  };
}

const COMMAND = { plugin: 'openapi', matches: isCandidateFile, check };

if (require.main === module) process.exitCode = runCheckChanges(COMMAND, process.argv.slice(2));

module.exports = { COMMAND };
