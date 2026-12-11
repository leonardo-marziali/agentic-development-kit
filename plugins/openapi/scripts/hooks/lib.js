'use strict';

/*
 * The OpenAPI-specific half of this plugin's hooks. The generic loop
 * machinery — hook input, session state, file tracking, the capped fix loop,
 * changed-line scoping, spawning CLI shims — comes from
 * @leonardo-marziali/ad-lfl-kit.
 *
 * OpenAPI has no file extension of its own: a spec is YAML or JSON, and a
 * multi-file spec is a root document (the one with a top-level `openapi` or
 * `swagger` key) plus fragments it pulls in through `$ref`. Redocly can only
 * lint a root — a bare fragment fails as "Unsupported specification" — so a
 * touched fragment is linted through every root that reaches it. That graph
 * is built here from the `$ref` strings themselves, with regexes rather than
 * a YAML parser: the plugin may not take dependencies with a build step or
 * transitive installs (see AGENT.md), and a missed edge only means a
 * fragment goes unchecked, never that the stop is wrongly blocked.
 */

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { runBin, repoRoot, PRUNED_DIR_NAMES } = require('@leonardo-marziali/ad-lfl-kit');

/*
 * track-touched.js writes the list and check-and-loop.js reads it, so both
 * hooks must agree on where this session's state lives.
 */
const STATE_NAMESPACE = 'openapi-session-scope';
const TOUCHED_FILES = 'touched-files.txt';

const CANDIDATE_EXTENSION = /\.(ya?ml|json)$/i;

/*
 * YAML and JSON files that are never part of an API description, skipped
 * before anything reads them: tool configs and lockfiles are the common
 * case in any repo, and a Redocly config is not a spec.
 */
const NEVER_OPENAPI = [
  /^package(-lock)?\.json$/i,
  /^(pnpm-lock|pnpm-workspace)\.yaml$/i,
  /^\.?redocly(\.lint-ignore)?\.ya?ml$/i,
  /^(ts|js)config(\..+)?\.json$/i,
  /^composer\.(json|lock)$/i,
  /^\.?(markdownlint|prettierrc|eslintrc|babelrc|swcrc)(\..+)?$/i,
  /^(docker-compose|compose)(\..+)?\.ya?ml$/i,
  /^(renovate|\.releaserc|lerna|nx|turbo|codecov|\.codecov)\.(json|ya?ml)$/i,
];
const NEVER_OPENAPI_DIRS = new Set(['.github', '.gitlab', '.circleci', '.vscode', '.idea']);

function isCandidateFile(filePath) {
  if (!CANDIDATE_EXTENSION.test(filePath)) return false;
  const base = path.basename(filePath);
  if (NEVER_OPENAPI.some((pattern) => pattern.test(base))) return false;
  const segments = path.dirname(path.resolve(filePath)).split(path.sep);
  return !segments.some((segment) => NEVER_OPENAPI_DIRS.has(segment));
}

// The root key appears near the top of every real spec.
const HEAD_BYTES = 4096;
// Fragments larger than this are not scanned for `$ref`s (generated bundles).
const MAX_SCAN_BYTES = 5 * 1024 * 1024;
// Upper bound on files read to build the reference graph of one repository.
const MAX_GRAPH_FILES = 5000;

function readText(file, limit) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const buffer = Buffer.alloc(limit);
    const read = fs.readSync(fd, buffer, 0, limit, 0);
    return buffer.subarray(0, read).toString('utf8').replace(/^﻿/, '');
  } catch {
    return null;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

const YAML_ROOT_KEY = /^["']?(openapi|swagger)["']?[ \t]*:[ \t]*["']?\d/m;
const JSON_ROOT_KEY = /"(openapi|swagger)"\s*:\s*"\d/;

/*
 * Whether a file is an OpenAPI/Swagger root document: a YAML mapping whose
 * `openapi:`/`swagger:` key starts at column 0, or a JSON object carrying
 * that key with a version string. Only the first few KB are read.
 */
function isRootDocument(filePath) {
  const head = readText(filePath, HEAD_BYTES);
  if (!head) return false;
  if (/^\s*\{/.test(head)) return JSON_ROOT_KEY.test(head);
  return YAML_ROOT_KEY.test(head);
}

/*
 * `$ref` targets in a document that point at another local file, resolved
 * to absolute paths: `$ref: ./x.yaml#/a`, `{ $ref: 'x.yaml' }` and the JSON
 * `"$ref": "x.json"` forms. Same-document (`#/…`) and remote (`http…`) refs
 * don't add a file edge.
 */
const REF_VALUE = /["']?\$ref["']?\s*:\s*["']?([^"'\s,}#]+)/g;

function extractRefs(fromFile, text) {
  const dir = path.dirname(fromFile);
  const targets = new Set();
  for (const match of text.matchAll(REF_VALUE)) {
    const target = match[1];
    if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
    targets.add(path.resolve(dir, decodeURIComponent(target)));
  }
  return [...targets];
}

/*
 * Redocly CLI 2 reads exactly one config file name, from its working
 * directory: `redocly.yaml`. `redocly.yml` and `.redocly.yaml` are ignored,
 * so grouping by them would lint with a config Redocly never loads.
 */
const CONFIG_NAMES = ['redocly.yaml'];

function findUp(fromDir, pick) {
  for (let dir = path.resolve(fromDir); ; dir = path.dirname(dir)) {
    const found = pick(dir);
    if (found !== null) return found;
    if (path.dirname(dir) === dir) return null;
  }
}

function configFileIn(dir) {
  for (const name of CONFIG_NAMES) {
    const file = path.join(dir, name);
    if (fs.existsSync(file)) return file;
  }
  return null;
}

/*
 * Root paths named by a Redocly config's `apis:` map
 * (`apis: { name@v1: { root: ./openapi.yaml } }`), resolved against the
 * config's directory. A `root:` line indented under `apis:` is enough;
 * nothing else in the config is interpreted.
 */
function configApiRoots(configDir) {
  const file = configFileIn(configDir);
  if (!file) return [];
  const text = readText(file, MAX_SCAN_BYTES) || '';
  const roots = [];
  let inApis = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\S/.test(line)) inApis = /^apis\s*:/.test(line);
    if (!inApis) continue;
    const match = /^\s+root\s*:\s*["']?([^"'#\s]+)/.exec(line);
    if (match) roots.push(path.resolve(configDir, match[1]));
  }
  return roots;
}

/*
 * Redocly reads exactly one config, from its working directory, so files
 * are linted per nearest-config group with cwd set there. No config above
 * the file: its own directory, where Redocly falls back to `recommended`.
 */
function resolveConfigDir(filePath) {
  const fileDir = path.dirname(path.resolve(filePath));
  return findUp(fileDir, (dir) => (configFileIn(dir) ? dir : null)) ?? fileDir;
}

function groupByConfigDir(files) {
  return Map.groupBy(files, resolveConfigDir);
}

// Candidate files of a git repository, tracked or untracked but not ignored.
function gitCandidates(root) {
  const result = spawnSync(
    'git',
    ['-C', root, 'ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (result.error || result.status !== 0) return [];
  return result.stdout
    .split('\0')
    .filter(Boolean)
    .map((name) => path.join(root, name))
    .filter(isCandidateFile);
}

/*
 * Outside a repository there is no file list to trust, so the search is a
 * bounded walk: from the nearest Redocly config if there is one, else from
 * the directory above the fragment's — where `openapi.yaml` usually sits
 * beside `schemas/`, `paths/` and the like.
 */
function readEntries(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
}

function walkCandidates(base) {
  const found = [];
  const stack = [base];
  while (stack.length > 0 && found.length < MAX_GRAPH_FILES) {
    const dir = stack.pop();
    for (const entry of readEntries(dir)) {
      const full = path.join(dir, entry.name);
      const descend =
        entry.isDirectory() && !PRUNED_DIR_NAMES.has(entry.name) && !entry.name.startsWith('.');
      if (descend) stack.push(full);
      else if (entry.isFile() && isCandidateFile(full)) found.push(full);
    }
  }
  return found;
}

function searchUniverse(fragment, cache) {
  const root = repoRoot(path.dirname(fragment));
  const configDir = findUp(path.dirname(fragment), (dir) => (configFileIn(dir) ? dir : null));
  let base = root;
  if (!base) {
    base = configDir ?? path.dirname(path.dirname(fragment));
    if (path.dirname(base) === base) return { key: base, files: [] };
  }
  if (!cache.has(base)) {
    const files = root ? gitCandidates(root) : walkCandidates(base);
    cache.set(base, files.slice(0, MAX_GRAPH_FILES));
  }
  const extra = configDir ? configApiRoots(configDir) : [];
  return { key: base, files: [...cache.get(base), ...extra] };
}

// target → the documents that `$ref` it, over one search universe.
function reverseGraph(files) {
  const referrers = new Map();
  for (const file of new Set(files)) {
    let size;
    try {
      size = fs.statSync(file).size;
    } catch {
      continue;
    }
    if (size > MAX_SCAN_BYTES) continue;
    const text = readText(file, size);
    if (!text?.includes('$ref')) continue;
    for (const target of extractRefs(file, text)) {
      if (!referrers.has(target)) referrers.set(target, new Set());
      referrers.get(target).add(file);
    }
  }
  return referrers;
}

// Every root document that reaches `fragment` through `$ref`s.
function rootsReaching(fragment, referrers) {
  const roots = new Set();
  const seen = new Set([fragment]);
  const queue = [fragment];
  while (queue.length > 0) {
    const current = queue.shift();
    for (const referrer of referrers.get(current) || []) {
      if (seen.has(referrer)) continue;
      seen.add(referrer);
      if (isRootDocument(referrer)) roots.add(referrer);
      queue.push(referrer);
    }
  }
  return roots;
}

/*
 * The root documents to lint for a set of touched files: each touched root
 * itself, plus every root that reaches a touched fragment. Touched files
 * that are neither (unreferenced fragments, non-OpenAPI YAML/JSON) come back
 * as `ignored`.
 */
function findRoots(files) {
  const roots = new Set();
  const ignored = [];
  const universes = new Map();
  const graphs = new Map();

  for (const raw of files) {
    const file = path.resolve(raw);
    if (!isCandidateFile(file) || !fs.existsSync(file)) {
      ignored.push(file);
      continue;
    }
    if (isRootDocument(file)) {
      roots.add(file);
      continue;
    }
    const universe = searchUniverse(file, universes);
    if (!graphs.has(universe.key)) graphs.set(universe.key, reverseGraph(universe.files));
    const reaching = rootsReaching(file, graphs.get(universe.key));
    if (reaching.size === 0) ignored.push(file);
    for (const root of reaching) roots.add(root);
  }

  return { roots: [...roots], ignored };
}

// Whether a file belongs to an OpenAPI description (for the commit guard).
function isOpenApiFile(filePath) {
  if (!isCandidateFile(filePath)) return false;
  return findRoots([filePath]).roots.length > 0;
}

function hasExecutable(file) {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

function executableNames(name) {
  return process.platform === 'win32' ? [`${name}.cmd`, `${name}.exe`, name] : [name];
}

function findExecutable(dir, name) {
  for (const candidate of executableNames(name)) {
    const full = path.join(dir, candidate);
    if (hasExecutable(full)) return full;
  }
  return null;
}

function onPath(name) {
  return (process.env.PATH || '')
    .split(path.delimiter)
    .filter(Boolean)
    .some((dir) => findExecutable(dir, name) !== null);
}

/*
 * Resolves Redocly CLI the way the project would expect: the nearest
 * `node_modules/.bin/redocly` at or above `fromDir` first (so a version the
 * project pins wins), then PATH (the DevContainer image installs it
 * globally), then `npx -y @redocly/cli@2`. npx always resolves — it ships
 * beside the node binary running the hook, where runBin looks first.
 *
 * Returns { name, prefix, extraDirs } for runBin, plus `exe` for a local
 * install, which is spawned by exact path.
 */
const NPX_FALLBACK = { name: 'npx', prefix: ['-y', '@redocly/cli@2'], extraDirs: [] };

function resolveRedocly({ fromDir } = {}) {
  if (fromDir) {
    const local = findUp(fromDir, (dir) =>
      findExecutable(path.join(dir, 'node_modules', '.bin'), 'redocly'),
    );
    if (local) return { name: 'redocly', prefix: [], extraDirs: [], exe: local };
  }
  if (onPath('redocly')) return { name: 'redocly', prefix: [], extraDirs: [] };
  return { ...NPX_FALLBACK };
}

// Redocly phones home and nags about updates unless told not to.
const QUIET_ENV = { REDOCLY_TELEMETRY: 'off', REDOCLY_SUPPRESS_UPDATE_NOTICE: 'true' };

function runRedocly(resolved, args, options = {}) {
  const env = { ...process.env, ...QUIET_ENV, ...options.env };
  const spawnOptions = { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...options, env };
  if (resolved.exe) return spawnSync(resolved.exe, args, spawnOptions);
  return runBin(resolved.name, [...resolved.prefix, ...args], {
    ...spawnOptions,
    extraDirs: resolved.extraDirs,
  });
}

/*
 * `redocly lint --format=json`'s payload from captured stdout, or null.
 * npx can print its own notices around it, so parse the whole text when it
 * is clean and otherwise the outermost `{…}` span.
 */
function parseLintJson(raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  const accept = (text) => {
    try {
      const parsed = JSON.parse(text);
      return parsed && Array.isArray(parsed.problems) ? parsed : null;
    } catch {
      return null;
    }
  };
  const whole = accept(trimmed);
  if (whole) return whole;
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  return accept(trimmed.slice(start, end + 1));
}

/*
 * One Redocly problem in the plugin's flat shape. Locations are relative to
 * the lint's working directory; the first location is where the problem is
 * reported. A problem Redocly couldn't place keeps a null file and line.
 */
function toProblem(problem, cwd) {
  const location = (problem.location || [])[0];
  const ref = location?.source?.ref;
  return {
    file: ref ? path.resolve(cwd, ref) : null,
    line: location?.start?.line ?? null,
    column: location?.start?.col ?? null,
    rule: problem.ruleId || 'unknown',
    severity: problem.severity === 'error' ? 'error' : 'warn',
    message: problem.message || '',
  };
}

function formatProblem(problem) {
  let where = '(unknown file)';
  if (problem.file) {
    where = problem.file;
    if (problem.line) where += `:${problem.line}`;
    if (problem.line && problem.column) where += `:${problem.column}`;
  }
  return `${where} ${problem.severity} ${problem.rule} ${problem.message}`;
}

/*
 * A boolean option from plugin.json's userConfig, surfaced to hook processes
 * as CLAUDE_PLUGIN_OPTION_<NAME>. Absent reads as off.
 */
function optionEnabled(name) {
  const raw = (process.env[`CLAUDE_PLUGIN_OPTION_${name}`] || '').trim().toLowerCase();
  return raw === 'true' || raw === '1' || raw === 'yes' || raw === 'on';
}

/*
 * `whole_files`: block on errors anywhere in touched files even inside a git
 * repository, rather than only on lines that differ from the session base.
 */
function wholeFilesEnabled() {
  return optionEnabled('WHOLE_FILES');
}

module.exports = {
  STATE_NAMESPACE,
  TOUCHED_FILES,
  isCandidateFile,
  isRootDocument,
  extractRefs,
  configApiRoots,
  resolveConfigDir,
  groupByConfigDir,
  findRoots,
  isOpenApiFile,
  resolveRedocly,
  runRedocly,
  parseLintJson,
  toProblem,
  formatProblem,
  wholeFilesEnabled,
};
