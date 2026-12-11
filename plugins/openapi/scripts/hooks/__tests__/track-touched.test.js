'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { mkScratchDir, rmScratchDir, uniqueSessionId, runHook } = require('./helpers');
const { ROOT, USER } = require('./fixtures');

function setup(t) {
  const dir = mkScratchDir();
  t.after(() => rmScratchDir(dir));
  return {
    dir,
    sessionId: uniqueSessionId(),
    env: { CLAUDE_PLUGIN_DATA: path.join(dir, '.plugin-data') },
  };
}

function readTouched(s) {
  const listFile = path.join(
    s.env.CLAUDE_PLUGIN_DATA,
    'openapi-session-scope',
    s.sessionId,
    'touched-files.txt',
  );
  if (!fs.existsSync(listFile)) return [];
  return fs.readFileSync(listFile, 'utf8').split('\n').filter(Boolean);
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

function commit(s) {
  return runHook(
    'track-touched.js',
    {
      hook_event_name: 'PreToolUse',
      tool_name: 'Bash',
      tool_input: { command: 'git commit -m "feat: x"' },
      session_id: s.sessionId,
      cwd: s.dir,
    },
    { env: s.env },
  );
}

function write(dir, name, contents) {
  const file = path.join(dir, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
  return file;
}

test('tracks YAML and JSON files on Write and Edit', (t) => {
  const s = setup(t);
  const yaml = write(s.dir, 'openapi.yaml', ROOT);
  const json = write(s.dir, 'spec.json', '{"openapi":"3.1.0"}');

  assert.equal(track(s, yaml, 'Write').status, 0);
  assert.equal(track(s, json, 'Edit').status, 0);

  assert.deepEqual(readTouched(s), [yaml, json]);
});

test('ignores files that cannot be OpenAPI', (t) => {
  const s = setup(t);
  track(s, write(s.dir, 'README.md', '# r\n'));
  track(s, write(s.dir, 'package.json', '{}'));
  track(s, write(s.dir, '.github/workflows/ci.yml', 'on: push\n'));

  assert.deepEqual(readTouched(s), []);
});

test('the commit guard denies a commit while a touched OpenAPI file is unchecked', (t) => {
  const s = setup(t);
  write(s.dir, 'openapi.yaml', ROOT);
  track(s, write(s.dir, 'schemas/User.yaml', USER), 'Edit');

  const res = commit(s);

  assert.equal(res.json?.hookSpecificOutput?.permissionDecision, 'deny');
  assert.match(res.json.hookSpecificOutput.permissionDecisionReason, /openapi plugin/);
  assert.match(res.json.hookSpecificOutput.permissionDecisionReason, /User\.yaml/);
});

test('the commit guard lets a commit through when only non-OpenAPI YAML was touched', (t) => {
  const s = setup(t);
  track(s, write(s.dir, 'values.yaml', 'replicas: 2\n'));
  assert.deepEqual(readTouched(s), [path.join(s.dir, 'values.yaml')]);

  const res = commit(s);

  assert.equal(res.stdout.trim(), '');
});
