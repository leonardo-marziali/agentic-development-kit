'use strict';

/*
Integration suite: runs the real Redocly CLI from PATH, as the hooks do at
runtime. Skipped locally when redocly isn't installed, never under CI.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  SKIP_WITHOUT_REDOCLY,
  mkScratchDir,
  mkScratchRepo,
  rmScratchDir,
  uniqueSessionId,
  runHook,
} = require('./helpers');
const { ROOT, USER, USER_BROKEN, ROOT_NO_SUMMARY } = require('./fixtures');

const skip = SKIP_WITHOUT_REDOCLY;

function session(dir) {
  return {
    sessionId: uniqueSessionId(),
    dir,
    env: { CLAUDE_PLUGIN_DATA: path.join(dir, '.plugin-data') },
  };
}

function track(s, file, toolName = 'Write') {
  return runHook(
    'track-touched.js',
    {
      hook_event_name: 'PostToolUse',
      tool_name: toolName,
      tool_input: { file_path: file },
      session_id: s.sessionId,
      cwd: s.dir,
    },
    { env: s.env },
  );
}

function stop(s, env = {}) {
  return runHook(
    'check-and-loop.js',
    { hook_event_name: 'Stop', session_id: s.sessionId, cwd: s.dir },
    { env: { ...s.env, ...env } },
  );
}

function stateDirFor(s) {
  return path.join(s.env.CLAUDE_PLUGIN_DATA, 'openapi-session-scope', s.sessionId);
}

function writeSpec(dir, { root = ROOT, user = USER } = {}) {
  fs.mkdirSync(path.join(dir, 'schemas'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'openapi.yaml'), root);
  fs.writeFileSync(path.join(dir, 'schemas', 'User.yaml'), user);
  return { root: path.join(dir, 'openapi.yaml'), user: path.join(dir, 'schemas', 'User.yaml') };
}

test('no tracked files: no-op, empty stdout', () => {
  const dir = mkScratchDir();
  try {
    const res = stop(session(dir));
    assert.equal(res.status, 0);
    assert.equal(res.stdout.trim(), '');
  } finally {
    rmScratchDir(dir);
  }
});

test('a touched YAML file that is not OpenAPI: passes without running Redocly', (t) => {
  const dir = mkScratchDir();
  t.after(() => rmScratchDir(dir));
  const s = session(dir);
  const file = path.join(dir, 'values.yaml');
  fs.writeFileSync(file, 'replicas: 2\n');
  track(s, file);

  // Only node on PATH: a Redocly run would have to go through npx and fail.
  const res = stop(s, { PATH: path.dirname(process.execPath) });

  assert.equal(res.stdout.trim(), '');
  assert.equal(fs.existsSync(stateDirFor(s)), false);
});

test('a clean spec passes and clears session state', { skip }, (t) => {
  const dir = mkScratchDir();
  t.after(() => rmScratchDir(dir));
  const s = session(dir);
  const { root } = writeSpec(dir);
  track(s, root);

  const res = stop(s);

  assert.equal(res.stdout.trim(), '', res.stderr);
  assert.equal(fs.existsSync(stateDirFor(s)), false);
});

test('an error in a touched root blocks with the Redocly finding', { skip }, (t) => {
  const dir = mkScratchDir();
  t.after(() => rmScratchDir(dir));
  const s = session(dir);
  const { root } = writeSpec(dir, { root: ROOT_NO_SUMMARY });
  track(s, root);

  const res = stop(s);

  assert.equal(res.json?.decision, 'block', res.stdout + res.stderr);
  assert.match(res.json.reason, /operation-summary/);
  assert.match(res.json.reason, /openapi\.yaml:15/);
});

test('an error in a touched fragment blocks through the root that references it', { skip }, (t) => {
  const dir = mkScratchDir();
  t.after(() => rmScratchDir(dir));
  const s = session(dir);
  const { user } = writeSpec(dir, { user: USER_BROKEN });
  track(s, user, 'Edit');

  const res = stop(s);

  assert.equal(res.json?.decision, 'block', res.stdout + res.stderr);
  assert.match(res.json.reason, /User\.yaml:6:\d+ error struct/);
});

test('touching only the fragment does not block on errors in the untouched root', { skip }, (t) => {
  const dir = mkScratchDir();
  t.after(() => rmScratchDir(dir));
  const s = session(dir);
  const { user } = writeSpec(dir, { root: ROOT_NO_SUMMARY });
  track(s, user, 'Edit');

  const res = stop(s);

  assert.equal(res.stdout.trim(), '', res.stdout);
  assert.match(res.stderr, /did not touch were not blocked on/);
});

test('fixed on disk: the next Stop passes; the cap gives up after 3 blocks', { skip }, (t) => {
  const dir = mkScratchDir();
  t.after(() => rmScratchDir(dir));

  const fixedSession = session(dir);
  const { root } = writeSpec(dir, { root: ROOT_NO_SUMMARY });
  track(fixedSession, root);
  assert.equal(stop(fixedSession).json?.decision, 'block');
  fs.writeFileSync(root, ROOT);
  assert.equal(stop(fixedSession).stdout.trim(), '');

  fs.writeFileSync(root, ROOT_NO_SUMMARY);
  const stubborn = session(dir);
  track(stubborn, root);
  for (let attempt = 1; attempt <= 3; attempt++) {
    assert.equal(stop(stubborn).json?.decision, 'block', `attempt ${attempt} should block`);
  }
  const final = stop(stubborn);
  assert.equal(final.stdout.trim(), '');
  assert.match(final.stderr, /Redocly errors remain after 3 attempts/);
  assert.equal(fs.existsSync(stateDirFor(stubborn)), false);
});

test('in a git repo, a pre-existing error on an unchanged line does not block', { skip }, (t) => {
  const repo = mkScratchRepo({ 'openapi.yaml': ROOT_NO_SUMMARY, 'schemas/User.yaml': USER });
  t.after(() => rmScratchDir(repo));
  const s = session(repo);
  const root = path.join(repo, 'openapi.yaml');
  // Record the session base before the edit, as PreToolUse would.
  runHook(
    'track-touched.js',
    {
      hook_event_name: 'PreToolUse',
      tool_name: 'Bash',
      tool_input: { command: 'true' },
      session_id: s.sessionId,
      cwd: repo,
    },
    { env: s.env },
  );
  fs.writeFileSync(root, ROOT_NO_SUMMARY.replace('Manages users.', 'Manages the users.'));
  track(s, root, 'Edit');

  const res = stop(s);
  assert.equal(res.stdout.trim(), '', res.stdout);
  assert.match(res.stderr, /pre-existing Redocly problem/);

  // …unless whole_files is on.
  const whole = session(repo);
  track(whole, root, 'Edit');
  assert.equal(stop(whole, { CLAUDE_PLUGIN_OPTION_WHOLE_FILES: 'true' }).json?.decision, 'block');
});

test('a YAML syntax error in a touched root blocks with Redocly output', { skip }, (t) => {
  const dir = mkScratchDir();
  t.after(() => rmScratchDir(dir));
  const s = session(dir);
  const { root } = writeSpec(dir, { root: `${ROOT}paths: [unclosed\n` });
  track(s, root);

  const res = stop(s);

  assert.equal(res.json?.decision, 'block', res.stdout + res.stderr);
  assert.match(res.json.reason, /Redocly could not lint/);
});
