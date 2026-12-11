'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync, execFileSync } = require('node:child_process');

const HOOKS_DIR = path.join(__dirname, '..');

function onPath(name) {
  return (process.env.PATH || '')
    .split(path.delimiter)
    .filter(Boolean)
    .some((dir) => fs.existsSync(path.join(dir, name)));
}

/*
Suites that run the real Redocly CLI or oasdiff skip when it isn't on PATH
locally — but never under CI, where a missing tool must fail the job
rather than quietly pass it.
*/
const REDOCLY_AVAILABLE = onPath('redocly');
const OASDIFF_AVAILABLE = onPath('oasdiff');
const SKIP_WITHOUT_REDOCLY =
  !REDOCLY_AVAILABLE && !process.env.CI ? 'redocly is not on PATH (install @redocly/cli)' : false;
const SKIP_WITHOUT_OASDIFF =
  !OASDIFF_AVAILABLE && !process.env.CI ? 'oasdiff is not on PATH' : false;

function mkScratchDir(prefix = 'openapi-plugin-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function rmScratchDir(dir) {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // best effort
  }
}

function uniqueSessionId() {
  return `test-${crypto.randomUUID()}`;
}

/*
Runs one of the plugin's hook scripts the same way Claude Code does:
stdin gets the hook's JSON payload, stdout is parsed as JSON when present.
*/
function runHook(scriptName, stdinObj, { env = {} } = {}) {
  const scriptPath = path.join(HOOKS_DIR, scriptName);
  const result = spawnSync('node', [scriptPath], {
    input: JSON.stringify(stdinObj),
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });

  let json;
  const trimmed = (result.stdout || '').trim();
  if (trimmed) {
    try {
      json = JSON.parse(trimmed);
    } catch {
      json = undefined;
    }
  }

  return { ...result, json };
}

/*
A throwaway git repo with `files` committed, for the changed-lines tests.
Identity and signing are passed per invocation so the suite behaves the
same with no global git config, and hooks and templates can't interfere.
*/
function mkScratchRepo(files = {}) {
  const dir = fs.realpathSync(mkScratchDir('openapi-plugin-repo-'));
  const git = (...args) => execFileSync('git', ['-C', dir, ...args], { stdio: 'pipe' });
  git('init', '--quiet', '--initial-branch=main');
  for (const [name, contents] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), contents);
  }
  git('add', '--all');
  git(
    '-c',
    'user.email=test@example.com',
    '-c',
    'user.name=Test',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '--quiet',
    '--no-verify',
    '-m',
    'initial',
  );
  return dir;
}

module.exports = {
  SKIP_WITHOUT_REDOCLY,
  SKIP_WITHOUT_OASDIFF,
  mkScratchDir,
  mkScratchRepo,
  rmScratchDir,
  uniqueSessionId,
  runHook,
  HOOKS_DIR,
};
