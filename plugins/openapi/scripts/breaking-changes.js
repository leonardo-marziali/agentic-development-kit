#!/usr/bin/env node
'use strict';

/*
 * Breaking-change report for OpenAPI documents against a base git ref,
 * through oasdiff:
 *
 *   node scripts/breaking-changes.js [--base <ref>] [--fail-on ERR|WARN] [--format json|text] [-- <paths...>]
 *
 * Paths may be root documents or fragments; each is mapped to the roots
 * that contain it (hooks/lib.js findRoots). With no paths, the OpenAPI
 * files that differ from the base — committed, staged, unstaged or
 * untracked — are used.
 *
 * The base side is the whole base tree extracted with `git archive` into a
 * temporary directory, not a single `git show`: a multi-file description's
 * relative `$ref`s then resolve exactly as they did at that commit.
 *
 * --base defaults to the merge base of HEAD with origin's default branch
 * (or `main`). A root that doesn't exist at the base is a new API with
 * nothing to break and is skipped; so are Swagger 2.0 documents, which
 * oasdiff doesn't read.
 *
 * Exit codes: 0 nothing at or above --fail-on (default ERR), 1 something
 * is, 2 the comparison could not run (oasdiff missing, not a git
 * repository, an unknown ref, a bad argument).
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { findRoots, isCandidateFile } = require('./hooks/lib');

const USAGE =
  'usage: node scripts/breaking-changes.js [--base <ref>] [--fail-on ERR|WARN] ' +
  '[--format json|text] [-- <paths...>]';

// oasdiff's JSON `level`: 3 error (breaking), 2 warning, 1 info.
const LEVELS = { ERR: 3, WARN: 2 };
const LEVEL_NAMES = { 3: 'error', 2: 'warning', 1: 'info' };

class UsageError extends Error {}

function parseArgs(argv) {
  const options = { base: null, failOn: 'ERR', format: 'text', paths: [] };
  const valueOf = (flag, index) => {
    const value = argv[index + 1];
    if (value === undefined || value.startsWith('--'))
      throw new UsageError(`${flag} needs a value`);
    return value;
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--') {
      options.paths.push(...argv.slice(index + 1));
      break;
    }
    if (arg === '--base') options.base = valueOf(arg, index++);
    else if (arg === '--fail-on') options.failOn = valueOf(arg, index++).toUpperCase();
    else if (arg === '--format') options.format = valueOf(arg, index++);
    else if (arg.startsWith('--')) throw new UsageError(`unknown option ${arg}`);
    else options.paths.push(arg);
  }
  if (!LEVELS[options.failOn]) throw new UsageError('--fail-on must be ERR or WARN');
  if (!['json', 'text'].includes(options.format)) {
    throw new UsageError('--format must be json or text');
  }
  return options;
}

function git(args, cwd, options = {}) {
  return spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    ...options,
  });
}

function gitOut(args, cwd) {
  const result = git(args, cwd);
  return result.status === 0 ? result.stdout.trim() : null;
}

function defaultBase(root) {
  const remoteHead = gitOut(
    ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD'],
    root,
  );
  for (const candidate of [remoteHead, 'origin/main', 'main'].filter(Boolean)) {
    const mergeBase = gitOut(['merge-base', 'HEAD', candidate], root);
    if (mergeBase) return mergeBase;
  }
  return 'HEAD';
}

// Files that differ from `base` in the working tree, plus untracked ones.
function changedFiles(root, base) {
  const changed = gitOut(['diff', '--name-only', '-z', base, '--'], root) ?? '';
  const untracked = gitOut(['ls-files', '-z', '--others', '--exclude-standard'], root) ?? '';
  return [...new Set([...changed.split('\0'), ...untracked.split('\0')].filter(Boolean))]
    .map((name) => path.join(root, name))
    .filter((file) => isCandidateFile(file) && fs.existsSync(file));
}

function extractTree(root, base) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'openapi-base-'));
  const archive = git(['archive', '--format=tar', base], root, { encoding: 'buffer' });
  if (archive.status !== 0) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw new Error(`git archive ${base} failed: ${archive.stderr.toString().trim()}`);
  }
  const tar = spawnSync('tar', ['-x', '-C', dir], { input: archive.stdout });
  if (tar.status !== 0) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw new Error(`extracting ${base} failed: ${(tar.stderr || '').toString().trim()}`);
  }
  return dir;
}

function isSwagger2(file) {
  const head = fs.readFileSync(file, 'utf8').slice(0, 4096);
  return /^["']?swagger["']?[ \t]*:/m.test(head) || /"swagger"\s*:/.test(head);
}

function locationOf(source) {
  if (!source?.file) return null;
  return source.line ? `${source.file}:${source.line}` : source.file;
}

function runOasdiff(baseFile, revisionFile) {
  const result = spawnSync('oasdiff', ['breaking', baseFile, revisionFile, '--format', 'json'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.error) {
    if (result.error.code === 'ENOENT') {
      throw new Error(
        'oasdiff is not installed (https://github.com/oasdiff/oasdiff#installation); ' +
          'the DevContainer image ships it',
      );
    }
    throw result.error;
  }
  let changes;
  try {
    changes = JSON.parse(result.stdout || '[]');
  } catch {
    changes = null;
  }
  if (result.status !== 0 || !Array.isArray(changes)) {
    throw new Error(
      `oasdiff failed on ${revisionFile}:\n${(result.stdout + result.stderr).trim()}`,
    );
  }
  return changes.map((change) => ({
    id: change.id,
    level: LEVEL_NAMES[change.level] ?? String(change.level),
    rank: change.level,
    text: change.text,
    operation: change.operation ?? null,
    path: change.path ?? null,
    // Where the change is: the revision for additions and edits, the base for removals.
    source: locationOf(change.revisionSource ?? change.baseSource),
  }));
}

function compareRoot(repo, baseDir, root) {
  const rel = path.relative(repo, root);
  const spec = { spec: root };
  if (isSwagger2(root)) {
    return { ...spec, status: 'skipped', reason: 'Swagger 2.0 is not supported by oasdiff' };
  }
  const baseFile = path.join(baseDir, rel);
  if (!fs.existsSync(baseFile)) {
    return { ...spec, status: 'new', reason: 'not present at the base; nothing to break' };
  }
  return { ...spec, status: 'compared', changes: runOasdiff(baseFile, root) };
}

function formatChange(change, threshold) {
  const marker = change.rank >= threshold ? '✖' : '⚠';
  const where = change.operation ? ` ${change.operation} ${change.path}` : '';
  const at = change.source ? ` (${change.source})` : '';
  return `  ${marker} ${change.level} [${change.id}]${where}: ${change.text}${at}`;
}

function formatSpec(result, threshold) {
  if (result.status !== 'compared')
    return [`\n${result.spec}: ${result.status} (${result.reason})`];
  const shown = result.changes.filter((change) => change.rank >= LEVELS.WARN);
  if (shown.length === 0) return [`\n${result.spec}: no breaking changes`];
  return [`\n${result.spec}:`, ...shown.map((change) => formatChange(change, threshold))];
}

function formatText(report, threshold) {
  const specs = report.specs.flatMap((result) => formatSpec(result, threshold));
  return [`Base: ${report.base}`, ...specs].join('\n');
}

class CannotRun extends Error {}

// The repository root and the base commit to compare against.
function resolveBase(options, cwd) {
  const repo = gitOut(['rev-parse', '--show-toplevel'], cwd);
  if (!repo) throw new CannotRun('not inside a git repository');
  const base = options.base ?? defaultBase(repo);
  const commit = gitOut(['rev-parse', '--verify', '--quiet', `${base}^{commit}`], repo);
  if (!commit) throw new CannotRun(`unknown base ref ${base}`);
  return { repo, base, commit };
}

// Compares every root against the base tree, extracted once and removed after.
function compareRoots(repo, commit, roots) {
  if (roots.length === 0) return [];
  const baseDir = extractTree(repo, commit);
  try {
    return roots
      .toSorted((a, b) => a.localeCompare(b))
      .map((root) => compareRoot(repo, baseDir, root));
  } finally {
    fs.rmSync(baseDir, { recursive: true, force: true });
  }
}

function render(report, format, threshold) {
  if (format === 'json') return JSON.stringify(report, null, 2);
  if (report.specs.length === 0) return `Base: ${report.base}\nNo OpenAPI documents to compare.`;
  return formatText(report, threshold);
}

function main(argv, io = {}) {
  const { stdout = process.stdout, stderr = process.stderr, cwd = process.cwd() } = io;
  let options;
  try {
    options = parseArgs(argv);
  } catch (error) {
    stderr.write(`openapi plugin: ${error.message}\n${USAGE}\n`);
    return 2;
  }

  let report;
  try {
    const { repo, base, commit } = resolveBase(options, cwd);
    const files = options.paths.length
      ? options.paths.map((file) => path.resolve(cwd, file))
      : changedFiles(repo, commit);
    const specs = compareRoots(repo, commit, findRoots(files).roots);
    report = { base, commit, failOn: options.failOn, specs };
  } catch (error) {
    stderr.write(`openapi plugin: ${error.message}\n`);
    return 2;
  }

  const threshold = LEVELS[options.failOn];
  stdout.write(`${render(report, options.format, threshold)}\n`);
  const failing = report.specs.some((result) =>
    (result.changes || []).some((change) => change.rank >= threshold),
  );
  return failing ? 1 : 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = { main, parseArgs };
