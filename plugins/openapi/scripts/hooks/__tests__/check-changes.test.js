'use strict';

/*
scripts/check-changes.js: the Stop hook's check as a standalone command.
Each verdict is compared with what the hook decides on the same fixture,
through the real Redocly CLI, so the two can't drift.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync, execFileSync } = require('node:child_process');
const {
  SKIP_WITHOUT_REDOCLY,
  mkScratchRepo,
  rmScratchDir,
  uniqueSessionId,
  runHook,
} = require('./helpers');
const { ROOT, USER, ROOT_NO_SUMMARY } = require('./fixtures');

const CLI = path.join(__dirname, '..', '..', 'check-changes.js');
const skip = SKIP_WITHOUT_REDOCLY;

function cli(args, env = {}) {
  const result = spawnSync('node', [CLI, ...args], {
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

function setup(t, root = ROOT) {
  const repo = mkScratchRepo({ 'openapi.yaml': root, 'schemas/User.yaml': USER });
  t.after(() => rmScratchDir(repo));
  return {
    repo,
    root: path.join(repo, 'openapi.yaml'),
    user: path.join(repo, 'schemas/User.yaml'),
  };
}

function hookVerdict({ repo }, file) {
  const env = { CLAUDE_PLUGIN_DATA: path.join(repo, '.plugin-data') };
  const session = { session_id: uniqueSessionId(), cwd: repo };
  runHook(
    'track-touched.js',
    {
      ...session,
      hook_event_name: 'PostToolUse',
      tool_name: 'Write',
      tool_input: { file_path: file },
    },
    { env },
  );
  const res = runHook('check-and-loop.js', { ...session, hook_event_name: 'Stop' }, { env });
  return res.json?.decision === 'block' ? 'block' : 'pass';
}

test('a pre-existing error out of scope does not block', { skip }, (t) => {
  const ctx = setup(t, ROOT_NO_SUMMARY);
  fs.writeFileSync(ctx.root, ROOT_NO_SUMMARY.replace('Manages users.', 'Manages the users.'));

  const res = cli(['--format', 'json', '--', ctx.root]);

  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual(res.json.findings, []);
  assert.deepEqual(res.json.outOfScope, [{ file: ctx.root, count: 1 }]);
  assert.equal(hookVerdict(ctx, ctx.root), 'pass');
});

test('a new error in scope blocks, as in the hook', { skip }, (t) => {
  const ctx = setup(t);
  fs.writeFileSync(ctx.root, ROOT_NO_SUMMARY);

  const res = cli(['--format', 'json', '--', ctx.root]);

  assert.equal(res.status, 1, res.stderr);
  assert.equal(res.json.findings.length, 1);
  assert.equal(res.json.findings[0].rule, 'operation-summary');
  assert.equal(res.json.findings[0].file, ctx.root);
  assert.equal(hookVerdict(ctx, ctx.root), 'block');
});

test(
  'a fragment edit is checked through its root; text format prints the report',
  { skip },
  (t) => {
    const ctx = setup(t);
    fs.writeFileSync(ctx.user, USER.replace('    type: string\n  name', '    type: strin\n  name'));

    const res = cli(['--', ctx.user]);

    assert.equal(res.status, 1, res.stderr);
    assert.match(res.stdout, /User\.yaml:4:\d+ error struct/);
    assert.equal(hookVerdict(ctx, ctx.user), 'block');
  },
);

test('--ref widens the changed lines to everything since that commit', { skip }, (t) => {
  const ctx = setup(t);
  fs.writeFileSync(ctx.root, ROOT_NO_SUMMARY);
  const git = (...args) => execFileSync('git', ['-C', ctx.repo, ...args], { stdio: 'pipe' });
  git('add', '--all');
  git(
    ...['-c', 'user.email=test@example.com', '-c', 'user.name=Test', '-c', 'commit.gpgsign=false'],
    ...['commit', '--quiet', '--no-verify', '-m', 'drop the summary'],
  );

  assert.equal(cli(['--', ctx.root]).status, 0);
  assert.equal(cli(['--ref', 'HEAD~1', '--', ctx.root]).status, 1);
});

test('non-OpenAPI paths are ignored and exit 0', (t) => {
  const ctx = setup(t);
  const values = path.join(ctx.repo, 'values.yaml');
  fs.writeFileSync(values, 'a: 1\n');

  const res = cli(['--format', 'json', '--', values, path.join(ctx.repo, 'README.md')]);

  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual(res.json.findings, []);
});
