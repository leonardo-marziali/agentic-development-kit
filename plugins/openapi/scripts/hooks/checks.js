'use strict';

/*
 * The Redocly analysis behind the Stop hook (check-and-loop.js) and the
 * standalone changed-lines CLI (scripts/check-changes.js), kept here so both
 * reach the same verdict on the same lines. Nothing in this module reads
 * hook input or session state: callers pass the touched files and the
 * session bases (or a ref turned into bases) that decide which lines count
 * as changed.
 *
 * Redocly lints root documents, so the touched files are first mapped to
 * the roots that contain them (lib.js findRoots). Each root is linted on its
 * own — Redocly prints one JSON object per root, back to back, when given
 * several — with cwd at its nearest Redocly config. Problems are then kept
 * only when they sit in a file this session touched: a root reached through
 * a touched fragment has problems of its own that this session isn't
 * answerable for.
 *
 * Only `error` problems block. `warn` problems on the same lines are
 * reported alongside them, and the project's redocly.yaml decides which is
 * which. Redocly has no autofix, so there is no fix step.
 */

const path = require('node:path');
const { scopesFor, partitionByScope } = require('@leonardo-marziali/ad-lfl-kit');
const {
  findRoots,
  groupByConfigDir,
  resolveRedocly,
  runRedocly,
  parseLintJson,
  toProblem,
  formatProblem,
  wholeFilesEnabled,
} = require('./lib');

// npx itself failing (offline, registry down) is not a lint result.
const LAUNCHER_FAILURE = /npm (error|ERR!)|ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ETIMEDOUT/;

function problemKey(problem) {
  return [problem.file, problem.line, problem.column, problem.rule, problem.message].join('\u0000');
}

// One root's verdict: { problems } on a JSON payload, else { failure } or nothing.
function lintRoot(redocly, root, dir) {
  const result = runRedocly(redocly, ['lint', '--format=json', root], { cwd: dir });
  if (result.error) throw result.error;
  const parsed = parseLintJson(result.stdout);
  if (parsed) return { problems: parsed.problems.map((raw) => toProblem(raw, dir)) };
  if (result.status === 0) return {};
  const output = ((result.stdout || '') + (result.stderr || '')).trim();
  if (redocly.name === 'npx' && LAUNCHER_FAILURE.test(output)) {
    return { note: `could not run Redocly CLI through npx; ${root} was not checked:\n${output}` };
  }
  return { failure: `Redocly could not lint ${root}:\n${output}` };
}

/*
 * Lints every root and collects its problems. A root Redocly failed on
 * without a JSON payload (a YAML syntax error, a broken config) is kept as
 * raw text, which still blocks. A launcher that couldn't fetch Redocly is a
 * note, not a finding: the check fails open rather than block on the
 * network.
 */
function lintRoots(roots, { notes }) {
  const problems = new Map();
  const unparsed = [];
  for (const [dir, groupRoots] of groupByConfigDir(roots)) {
    const redocly = resolveRedocly({ fromDir: dir });
    for (const root of groupRoots) {
      const verdict = lintRoot(redocly, root, dir);
      for (const problem of verdict.problems || []) problems.set(problemKey(problem), problem);
      if (verdict.note) notes.add(verdict.note);
      if (verdict.failure) unparsed.push(verdict.failure);
    }
  }
  return { problems: [...problems.values()], unparsed };
}

const EMPTY = Object.freeze({
  errors: [],
  warnings: [],
  outOfScope: [],
  unparsed: [],
  roots: [],
});

/*
 * Lints the roots behind `files` and splits what Redocly reports into the
 * blocking errors and the non-blocking warnings this session is answerable
 * for, and the rest. With `whole_files` on, everything in a touched file is
 * in scope.
 */
function analyze(files, { bases, notes }) {
  const { roots } = findRoots(files);
  if (roots.length === 0) return EMPTY;

  const { problems, unparsed } = lintRoots(roots, { notes });
  const touched = new Set(files.map((file) => path.resolve(file)));
  const own = problems.filter((problem) => problem.file && touched.has(problem.file));
  const elsewhere = problems.length - own.length;
  if (elsewhere > 0) {
    notes.add(
      `${elsewhere} Redocly problem(s) in files this session did not touch were not blocked on ` +
        `(roots linted: ${roots.join(', ')}).`,
    );
  }

  let inScope = own;
  let outOfScope = [];
  if (!wholeFilesEnabled()) {
    const scoped = partitionByScope(own, {
      scopes: scopesFor([...touched], { bases }),
      getFile: (problem) => problem.file,
      getLine: (problem) => problem.line,
    });
    inScope = scoped.inScope;
    outOfScope = scoped.outOfScope;
  }
  if (outOfScope.length > 0) {
    notes.add(
      `${outOfScope.length} pre-existing Redocly problem(s) on lines this session did not ` +
        `change were not blocked on:\n${outOfScope.map(formatProblem).join('\n')}`,
    );
  }

  return {
    errors: inScope.filter((problem) => problem.severity === 'error'),
    warnings: inScope.filter((problem) => problem.severity !== 'error'),
    outOfScope,
    unparsed,
    roots,
  };
}

function toOutcome({ errors, warnings, unparsed }) {
  const blocking = [...errors.map(formatProblem), ...unparsed];
  if (blocking.length === 0) return { failed: false, report: '' };
  let report = blocking.join('\n');
  if (warnings.length > 0) {
    report += `\n\nWarnings on the same lines (not blocking):\n${warnings.map(formatProblem).join('\n')}`;
  }
  return { failed: true, report };
}

// One problem in the CLI's tool-neutral finding shape.
function toFinding(problem) {
  return {
    file: problem.file,
    line: problem.line,
    rule: problem.rule,
    message: problem.message,
    severity: problem.severity,
  };
}

module.exports = { lintRoots, analyze, toOutcome, toFinding };
