'use strict';

/*
scripts/breaking-changes.js through the real oasdiff. Skipped locally when
oasdiff isn't on PATH, never under CI.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const { SKIP_WITHOUT_OASDIFF, mkScratchDir, mkScratchRepo, rmScratchDir } = require('./helpers');
const { parseArgs } = require('../../breaking-changes');
const { ROOT, USER } = require('./fixtures');

const SCRIPT = path.join(__dirname, '..', '..', 'breaking-changes.js');
const skip = SKIP_WITHOUT_OASDIFF;

function run(cwd, args, env = {}) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
  let json;
  try {
    json = JSON.parse(result.stdout);
  } catch {
    json = undefined;
  }
  return { ...result, json };
}

function setup(t, extra = {}) {
  const repo = mkScratchRepo({ 'openapi.yaml': ROOT, 'schemas/User.yaml': USER, ...extra });
  t.after(() => rmScratchDir(repo));
  return repo;
}

test('parseArgs: defaults, flags and validation', () => {
  assert.deepEqual(parseArgs([]), { base: null, failOn: 'ERR', format: 'text', paths: [] });
  assert.deepEqual(
    parseArgs(['--base', 'v1', '--fail-on', 'warn', '--format', 'json', '--', 'a']),
    {
      base: 'v1',
      failOn: 'WARN',
      format: 'json',
      paths: ['a'],
    },
  );
  assert.throws(() => parseArgs(['--fail-on', 'INFO']), /ERR or WARN/);
  assert.throws(() => parseArgs(['--base']), /needs a value/);
  assert.throws(() => parseArgs(['--nope']), /unknown option/);
  assert.throws(() => parseArgs(['--format', 'xml']), /json or text/);
});

test('a property type changed in a fragment is a breaking change', { skip }, (t) => {
  const repo = setup(t);
  fs.writeFileSync(
    path.join(repo, 'schemas/User.yaml'),
    USER.replace('  id:\n    type: string', '  id:\n    type: integer'),
  );

  const res = run(repo, ['--base', 'HEAD', '--format', 'json']);

  assert.equal(res.status, 1, res.stdout + res.stderr);
  assert.equal(res.json.specs.length, 1);
  assert.equal(res.json.specs[0].spec, path.join(repo, 'openapi.yaml'));
  assert.equal(res.json.specs[0].status, 'compared');
  assert.ok(
    res.json.specs[0].changes.some((change) => change.level === 'error'),
    JSON.stringify(res.json.specs[0].changes),
  );
});

test('an added optional property is not breaking; text output says so', { skip }, (t) => {
  const repo = setup(t);
  fs.writeFileSync(path.join(repo, 'schemas/User.yaml'), `${USER}  email:\n    type: string\n`);

  const res = run(repo, ['--base', 'HEAD', '--', 'schemas/User.yaml']);

  assert.equal(res.status, 0, res.stdout + res.stderr);
  assert.match(res.stdout, /openapi\.yaml: no breaking changes/);
});

test('a removed operation is breaking in text output', { skip }, (t) => {
  const repo = setup(t);
  fs.writeFileSync(
    path.join(repo, 'openapi.yaml'),
    ROOT.replace(/paths:\n[\s\S]*?components:/, 'paths: {}\ncomponents:'),
  );

  const res = run(repo, ['--base', 'HEAD']);

  assert.equal(res.status, 1, res.stdout + res.stderr);
  assert.match(res.stdout, /✖ error \[[a-z-]+\]/);
});

test('a new API and a Swagger 2.0 document are skipped, not compared', { skip }, (t) => {
  const repo = setup(t, {
    'legacy/swagger.yaml': "swagger: '2.0'\ninfo:\n  title: L\n  version: '1'\npaths: {}\n",
  });
  fs.writeFileSync(path.join(repo, 'new.yaml'), ROOT);
  fs.appendFileSync(path.join(repo, 'legacy/swagger.yaml'), '# touched\n');

  const res = run(repo, ['--base', 'HEAD', '--format', 'json']);

  assert.equal(res.status, 0, res.stdout + res.stderr);
  const byName = Object.fromEntries(
    res.json.specs.map((spec) => [path.relative(repo, spec.spec), spec.status]),
  );
  assert.deepEqual(byName, { 'legacy/swagger.yaml': 'skipped', 'new.yaml': 'new' });
});

test('no OpenAPI changes: exit 0 with nothing to compare', (t) => {
  const repo = setup(t);
  const res = run(repo, ['--base', 'HEAD']);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /No OpenAPI documents to compare/);
});

test('outside a repository, or with an unknown ref, exit 2', (t) => {
  const dir = mkScratchDir();
  t.after(() => rmScratchDir(dir));
  assert.equal(run(dir, []).status, 2);

  const repo = setup(t);
  const res = run(repo, ['--base', 'no-such-ref']);
  assert.equal(res.status, 2);
  assert.match(res.stderr, /unknown base ref/);
});

test('a bad argument exits 2 with the usage line', (t) => {
  const repo = setup(t);
  const res = run(repo, ['--format', 'xml']);
  assert.equal(res.status, 2);
  assert.match(res.stderr, /usage: node scripts\/breaking-changes\.js/);
});

test('without --base, the merge base with main is the base', { skip }, (t) => {
  const repo = setup(t);
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { stdio: 'pipe' });
  git('switch', '--quiet', '-c', 'feature');
  fs.writeFileSync(
    path.join(repo, 'schemas/User.yaml'),
    USER.replace('  id:\n    type: string', '  id:\n    type: integer'),
  );

  const res = run(repo, ['--format', 'json']);

  assert.equal(res.status, 1, res.stdout + res.stderr);
  assert.equal(res.json.commit, git('rev-parse', 'main').toString().trim());
});

test('with no main or origin branch to compare with, HEAD is the base', { skip }, (t) => {
  const repo = setup(t);
  execFileSync('git', ['-C', repo, 'branch', '-m', 'trunk'], { stdio: 'pipe' });

  const res = run(repo, ['--format', 'json']);

  assert.equal(res.status, 0, res.stderr);
  assert.equal(res.json.base, 'HEAD');
  assert.deepEqual(res.json.specs, []);
});

test('oasdiff not installed: exit 2 with an install hint', (t) => {
  const repo = setup(t);
  fs.appendFileSync(path.join(repo, 'openapi.yaml'), '# touched\n');
  // A PATH holding only git and tar, so the lookup of oasdiff fails.
  const bin = mkScratchDir();
  t.after(() => rmScratchDir(bin));
  for (const tool of ['git', 'tar']) {
    const found = execFileSync('sh', ['-c', `command -v ${tool}`], { encoding: 'utf8' }).trim();
    fs.symlinkSync(found, path.join(bin, tool));
  }

  const res = run(repo, ['--base', 'HEAD'], { PATH: bin });

  assert.equal(res.status, 2, res.stdout + res.stderr);
  assert.match(res.stderr, /oasdiff is not installed/);
});

test('oasdiff failing on an unreadable base spec: exit 2 with its output', { skip }, (t) => {
  const repo = setup(t, { 'broken.yaml': 'openapi: 3.1.0\npaths: [unclosed\n' });
  fs.writeFileSync(path.join(repo, 'broken.yaml'), ROOT);

  const res = run(repo, ['--base', 'HEAD', '--', 'broken.yaml']);

  assert.equal(res.status, 2, res.stdout + res.stderr);
  assert.match(res.stderr, /oasdiff failed on/);
});
