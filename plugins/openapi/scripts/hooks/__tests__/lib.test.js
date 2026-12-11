'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  isCandidateFile,
  isRootDocument,
  extractRefs,
  configApiRoots,
  resolveConfigDir,
  groupByConfigDir,
  findRoots,
  isOpenApiFile,
  parseLintJson,
  toProblem,
  formatProblem,
  wholeFilesEnabled,
  resolveRedocly,
} = require('../lib');
const { mkScratchDir, mkScratchRepo, rmScratchDir } = require('./helpers');

function write(dir, name, contents) {
  const file = path.join(dir, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
  return file;
}

const ROOT_31 = [
  'openapi: 3.1.0',
  'info:',
  '  title: T',
  '  version: 1.0.0',
  'paths:',
  '  /users:',
  '    $ref: ./paths/users.yaml',
  '',
].join('\n');
const USERS_PATH = [
  'get:',
  '  responses:',
  "    '200':",
  '      description: ok',
  '      content:',
  '        application/json:',
  '          schema:',
  '            $ref: "../schemas/User.yaml#/components/x"',
  '',
].join('\n');
const USER_SCHEMA = 'type: object\nproperties:\n  id:\n    type: string\n';

test('isCandidateFile: YAML and JSON only, minus well-known non-OpenAPI files', () => {
  assert.equal(isCandidateFile('/a/api.yaml'), true);
  assert.equal(isCandidateFile('/a/api.YML'), true);
  assert.equal(isCandidateFile('/a/api.json'), true);
  assert.equal(isCandidateFile('/a/README.md'), false);
  assert.equal(isCandidateFile('/a/package.json'), false);
  assert.equal(isCandidateFile('/a/package-lock.json'), false);
  assert.equal(isCandidateFile('/a/pnpm-lock.yaml'), false);
  assert.equal(isCandidateFile('/a/redocly.yaml'), false);
  assert.equal(isCandidateFile('/a/.redocly.lint-ignore.yaml'), false);
  assert.equal(isCandidateFile('/a/tsconfig.base.json'), false);
  assert.equal(isCandidateFile('/a/.github/workflows/ci.yml'), false);
});

test('isRootDocument: top-level openapi/swagger key in YAML or JSON', (t) => {
  const dir = mkScratchDir();
  t.after(() => rmScratchDir(dir));
  assert.equal(isRootDocument(write(dir, 'a.yaml', ROOT_31)), true);
  assert.equal(isRootDocument(write(dir, 'b.yaml', "swagger: '2.0'\ninfo: {}\n")), true);
  assert.equal(isRootDocument(write(dir, 'c.yaml', '# comment\n---\nopenapi: "3.2.0"\n')), true);
  assert.equal(isRootDocument(write(dir, 'd.json', '\ufeff{\n  "openapi": "3.0.3"\n}')), true);
  assert.equal(isRootDocument(write(dir, 'e.json', '{"info":{},"swagger":"2.0"}')), true);
  // Nested or unrelated keys don't count.
  assert.equal(isRootDocument(write(dir, 'f.yaml', 'x:\n  openapi: 3.1.0\n')), false);
  assert.equal(isRootDocument(write(dir, 'g.yaml', USER_SCHEMA)), false);
  assert.equal(isRootDocument(write(dir, 'h.json', '{"name":"pkg"}')), false);
  assert.equal(isRootDocument(path.join(dir, 'missing.yaml')), false);
});

test('extractRefs: relative file targets, resolved against the file, fragments stripped', () => {
  const from = '/repo/api/paths/users.yaml';
  const text = [
    '$ref: ../schemas/User.yaml#/x',
    "a: { $ref: './b.yaml' }",
    '"$ref": "c.json"',
    '$ref: "#/components/schemas/Local"',
    '$ref: https://example.com/remote.yaml',
    '$ref: ../schemas/User.yaml',
  ].join('\n');
  assert.deepEqual(extractRefs(from, text).sort(), [
    '/repo/api/paths/b.yaml',
    '/repo/api/paths/c.json',
    '/repo/api/schemas/User.yaml',
  ]);
});

test('configApiRoots: root paths from a redocly.yaml apis map', (t) => {
  const dir = mkScratchDir();
  t.after(() => rmScratchDir(dir));
  write(
    dir,
    'redocly.yaml',
    [
      'extends:',
      '  - recommended',
      'apis:',
      '  core@v1:',
      '    root: ./specs/core.yaml',
      "  'admin@v2':",
      '    root: "specs/admin.yaml" # trailing comment',
      '',
    ].join('\n'),
  );
  assert.deepEqual(configApiRoots(dir), [
    path.join(dir, 'specs/core.yaml'),
    path.join(dir, 'specs/admin.yaml'),
  ]);
  assert.deepEqual(configApiRoots(path.join(dir, 'nowhere')), []);
});

test('resolveConfigDir / groupByConfigDir: nearest redocly.yaml, else the file directory', (t) => {
  const dir = mkScratchDir();
  t.after(() => rmScratchDir(dir));
  write(dir, 'svc/redocly.yaml', 'extends: [minimal]\n');
  const inSvc = write(dir, 'svc/api/a.yaml', ROOT_31);
  const loose = write(dir, 'other/b.yaml', ROOT_31);
  assert.equal(resolveConfigDir(inSvc), path.join(dir, 'svc'));
  assert.equal(resolveConfigDir(loose), path.join(dir, 'other'));
  const groups = groupByConfigDir([inSvc, loose]);
  assert.deepEqual([...groups.keys()], [path.join(dir, 'svc'), path.join(dir, 'other')]);
});

test('findRoots: a root, a transitively referenced fragment, an orphan, and non-OpenAPI YAML', (t) => {
  const repo = mkScratchRepo({
    'api/openapi.yaml': ROOT_31,
    'api/paths/users.yaml': USERS_PATH,
    'api/schemas/User.yaml': USER_SCHEMA,
    'api/schemas/Orphan.yaml': USER_SCHEMA,
    'deploy/values.yaml': 'replicas: 2\n',
    'other/swagger.json': '{"swagger":"2.0","info":{"title":"x","version":"1"},"paths":{}}',
  });
  t.after(() => rmScratchDir(repo));
  const p = (name) => path.join(repo, name);

  const result = findRoots([
    p('api/schemas/User.yaml'),
    p('api/schemas/Orphan.yaml'),
    p('deploy/values.yaml'),
    p('other/swagger.json'),
  ]);

  assert.deepEqual(result.roots.sort(), [p('api/openapi.yaml'), p('other/swagger.json')].sort());
  assert.deepEqual(
    result.ignored.sort(),
    [p('api/schemas/Orphan.yaml'), p('deploy/values.yaml')].sort(),
  );
});

test('findRoots: untracked files count, and a redocly.yaml api root is found too', (t) => {
  const repo = mkScratchRepo({ 'README.md': '# r\n' });
  t.after(() => rmScratchDir(repo));
  write(repo, 'redocly.yaml', 'apis:\n  main:\n    root: ./spec/main.yaml\n');
  const root = write(repo, 'spec/main.yaml', ROOT_31.replace('./paths/users.yaml', './u.yaml'));
  const frag = write(repo, 'spec/u.yaml', USERS_PATH.replace('../schemas/User.yaml', './s.yaml'));

  assert.deepEqual(findRoots([frag]).roots, [root]);
});

test('findRoots: outside a git repository a fragment is only found from nearby roots', (t) => {
  const dir = mkScratchDir();
  t.after(() => rmScratchDir(dir));
  const root = write(dir, 'openapi.yaml', ROOT_31);
  write(dir, 'paths/users.yaml', USERS_PATH);
  const frag = write(dir, 'schemas/User.yaml', USER_SCHEMA);

  assert.deepEqual(findRoots([frag]).roots, [root]);
});

test('findRoots: reference cycles terminate', (t) => {
  const repo = mkScratchRepo({
    'a.yaml': '$ref: ./b.yaml\n',
    'b.yaml': '$ref: ./a.yaml\n',
  });
  t.after(() => rmScratchDir(repo));
  const result = findRoots([path.join(repo, 'a.yaml')]);
  assert.deepEqual(result.roots, []);
});

test('isOpenApiFile: roots and reachable fragments only', (t) => {
  const repo = mkScratchRepo({
    'openapi.yaml': ROOT_31.replace('./paths/users.yaml', './users.yaml'),
    'users.yaml': USERS_PATH,
    'values.yaml': 'a: 1\n',
  });
  t.after(() => rmScratchDir(repo));
  assert.equal(isOpenApiFile(path.join(repo, 'openapi.yaml')), true);
  assert.equal(isOpenApiFile(path.join(repo, 'users.yaml')), true);
  assert.equal(isOpenApiFile(path.join(repo, 'values.yaml')), false);
  assert.equal(isOpenApiFile(path.join(repo, 'README.md')), false);
});

test('parseLintJson: tolerates launcher noise around the payload', () => {
  const payload = { totals: { errors: 1 }, problems: [{ ruleId: 'struct' }] };
  assert.deepEqual(parseLintJson(JSON.stringify(payload)), payload);
  assert.deepEqual(parseLintJson(`npm warn exec something\n${JSON.stringify(payload)}\n`), payload);
  assert.equal(parseLintJson(''), null);
  assert.equal(parseLintJson('{"not":"lint"}'), null);
  assert.equal(parseLintJson('garbage'), null);
});

test('toProblem / formatProblem: one Redocly problem, resolved against the lint cwd', () => {
  const problem = toProblem(
    {
      ruleId: 'operation-summary',
      severity: 'error',
      message: 'Operation object should contain `summary` field.',
      location: [{ source: { ref: 'api.yaml' }, start: { line: 7, col: 5 } }],
    },
    '/repo/svc',
  );
  assert.deepEqual(problem, {
    file: '/repo/svc/api.yaml',
    line: 7,
    column: 5,
    rule: 'operation-summary',
    severity: 'error',
    message: 'Operation object should contain `summary` field.',
  });
  assert.equal(
    formatProblem(problem),
    '/repo/svc/api.yaml:7:5 error operation-summary Operation object should contain `summary` field.',
  );

  const unplaced = toProblem({ ruleId: 'x', severity: 'warn', message: 'm', location: [] }, '/r');
  assert.equal(unplaced.file, null);
  assert.equal(unplaced.line, null);
  assert.equal(formatProblem(unplaced), '(unknown file) warn x m');
});

test('wholeFilesEnabled reads CLAUDE_PLUGIN_OPTION_WHOLE_FILES', (t) => {
  const saved = process.env.CLAUDE_PLUGIN_OPTION_WHOLE_FILES;
  t.after(() => {
    if (saved === undefined) delete process.env.CLAUDE_PLUGIN_OPTION_WHOLE_FILES;
    else process.env.CLAUDE_PLUGIN_OPTION_WHOLE_FILES = saved;
  });
  delete process.env.CLAUDE_PLUGIN_OPTION_WHOLE_FILES;
  assert.equal(wholeFilesEnabled(), false);
  process.env.CLAUDE_PLUGIN_OPTION_WHOLE_FILES = 'true';
  assert.equal(wholeFilesEnabled(), true);
});

test('resolveRedocly: a project-local install wins, npx is the last resort', (t) => {
  const dir = mkScratchDir();
  t.after(() => rmScratchDir(dir));
  const bin = write(dir, 'node_modules/.bin/redocly', '#!/bin/sh\necho local\n');
  fs.chmodSync(bin, 0o755);
  const nested = path.join(dir, 'specs/v1');
  fs.mkdirSync(nested, { recursive: true });

  assert.deepEqual(resolveRedocly({ fromDir: nested }), {
    name: 'redocly',
    prefix: [],
    extraDirs: [],
    exe: bin,
  });

  const savedPath = process.env.PATH;
  t.after(() => {
    process.env.PATH = savedPath;
  });
  process.env.PATH = '';
  const bare = mkScratchDir();
  t.after(() => rmScratchDir(bare));
  assert.deepEqual(resolveRedocly({ fromDir: bare }), {
    name: 'npx',
    prefix: ['-y', '@redocly/cli@2'],
    extraDirs: [],
  });
});
