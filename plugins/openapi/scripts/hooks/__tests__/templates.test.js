'use strict';

/*
The scaffolds the `new` skill copies must be clean under Redocly's built-in
`recommended` ruleset — errors and warnings both — and each must declare
the version its file name promises.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { SKIP_WITHOUT_REDOCLY, mkScratchDir, rmScratchDir } = require('./helpers');
const { isRootDocument, resolveRedocly, runRedocly, parseLintJson } = require('../lib');

const TEMPLATES = path.join(__dirname, '..', '..', '..', 'templates');
const EXPECTED = {
  'swagger-2.0.yaml': /^swagger: '2\.0'$/m,
  'openapi-3.0.yaml': /^openapi: 3\.0\.\d+$/m,
  'openapi-3.1.yaml': /^openapi: 3\.1\.\d+$/m,
  'openapi-3.2.yaml': /^openapi: 3\.2\.\d+$/m,
};

test('one template per supported version, each a root document of that version', () => {
  assert.deepEqual(fs.readdirSync(TEMPLATES).sort(), Object.keys(EXPECTED).sort());
  for (const [name, version] of Object.entries(EXPECTED)) {
    const file = path.join(TEMPLATES, name);
    assert.match(fs.readFileSync(file, 'utf8'), version, name);
    assert.equal(isRootDocument(file), true, name);
  }
});

for (const name of Object.keys(EXPECTED)) {
  test(`${name} has no Redocly problems under recommended`, { skip: SKIP_WITHOUT_REDOCLY }, (t) => {
    // Copied out so no redocly.yaml above the plugin can change the ruleset.
    const dir = mkScratchDir();
    t.after(() => rmScratchDir(dir));
    const file = path.join(dir, name);
    fs.copyFileSync(path.join(TEMPLATES, name), file);

    const result = runRedocly(resolveRedocly({ fromDir: dir }), ['lint', '--format=json', file], {
      cwd: dir,
    });
    const parsed = parseLintJson(result.stdout);

    assert.ok(parsed, result.stdout + result.stderr);
    assert.deepEqual(parsed.problems, []);
  });
}
