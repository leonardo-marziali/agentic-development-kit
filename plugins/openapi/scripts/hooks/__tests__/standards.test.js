'use strict';

/*
The API design standard's Redocly ruleset (rulesets/openapi-standards.yaml)
and its custom rules (rulesets/openapi-standards.mjs).

The custom rules' visitors are unit-tested with a fake Redocly context, so
they are covered without Redocly. The ruleset as a whole is then run through
the real Redocly CLI: every template must lint clean under it, and each
mutation of a clean template must trip the rule it targets.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { SKIP_WITHOUT_REDOCLY, mkScratchDir, rmScratchDir } = require('./helpers');
const { resolveRedocly, runRedocly, parseLintJson } = require('../lib');

const PLUGIN_ROOT = path.join(__dirname, '..', '..', '..');
const RULESETS = path.join(PLUGIN_ROOT, 'rulesets');
const TEMPLATES = path.join(PLUGIN_ROOT, 'templates');

const loadRules = () => import(pathToFileURL(path.join(RULESETS, 'openapi-standards.mjs')).href);

/* ---------- a fake Redocly visitor context ---------- */

function fakeLocation(pointer, file = '/specs/openapi.yaml') {
  return {
    pointer,
    absolutePointer: `${file}${pointer}`,
    source: { absoluteRef: file },
    child(keys) {
      return fakeLocation(`${pointer === '#/' ? '#' : pointer}/${keys.join('/')}`, file);
    },
    key() {
      return { ...this, isKey: true };
    },
  };
}

function fakeContext(reports, { pointer = '#/', key, refs = {}, file } = {}) {
  return {
    key,
    location: fakeLocation(pointer, file),
    report: (problem) => reports.push(problem),
    resolve: (ref) => ({ node: refs[ref.$ref] }),
  };
}

function enter(visitor, type, node, options, reports) {
  visitor[type].enter(node, fakeContext(reports, options));
}

/* ---------- pure helpers ---------- */

test('canonical() ignores key order', async () => {
  const { canonical } = await loadRules();
  assert.equal(canonical({ b: 1, a: [{ d: 2, c: 3 }] }), canonical({ a: [{ c: 3, d: 2 }], b: 1 }));
  assert.notEqual(canonical({ a: 1 }), canonical({ a: '1' }));
});

test('isNamedLocation() recognises reusable definitions', async () => {
  const { isNamedLocation } = await loadRules();
  for (const pointer of [
    '#/',
    '#',
    '#/components/schemas/Item',
    '#/definitions/Item',
    '#/parameters/Limit',
  ]) {
    assert.equal(isNamedLocation(pointer), true, pointer);
  }
  for (const pointer of ['#/components/schemas/Item/properties/id', '#/paths/~1items/get']) {
    assert.equal(isNamedLocation(pointer), false, pointer);
  }
});

test('duplicateCandidate() skips nodes too small to be worth a $ref', async () => {
  const { duplicateCandidate } = await loadRules();
  assert.equal(duplicateCandidate('Schema', { type: 'string' }), false);
  assert.equal(duplicateCandidate('Schema', { properties: { a: {}, b: {} } }), true);
  assert.equal(duplicateCandidate('Schema', { enum: ['a', 'b'] }), true);
  assert.equal(duplicateCandidate('Schema', { oneOf: [] }), true);
  assert.equal(duplicateCandidate('Schema', { $ref: '#/x' }), false);
  assert.equal(duplicateCandidate('Response', { description: 'ok' }), false);
  assert.equal(duplicateCandidate('Response', { description: 'ok', content: {} }), true);
  assert.equal(duplicateCandidate('RequestBody', { content: {} }), true);
  assert.equal(duplicateCandidate('Example', { value: 'x' }), false);
  assert.equal(duplicateCandidate('Example', { value: { id: 1 } }), true);
  assert.equal(duplicateCandidate('InlineExample', [1]), true);
  assert.equal(duplicateCandidate('Parameter', { name: 'x', in: 'query' }), true);
  assert.equal(duplicateCandidate('Parameter', null), false);
});

test('findPlaceholders() finds placeholder strings at any depth', async () => {
  const { findPlaceholders, isPlaceholder } = await loadRules();
  assert.equal(isPlaceholder('string'), true);
  assert.equal(isPlaceholder(' Lorem ipsum dolor'), true);
  assert.equal(isPlaceholder('00000000-0000-0000-0000-000000000000'), true);
  assert.equal(isPlaceholder('Espresso cup'), false);
  assert.equal(isPlaceholder(0), false);
  assert.deepEqual(findPlaceholders({ id: 'a1', tags: ['ok', 'foo'], owner: { name: 'TODO' } }), [
    ['tags', 1],
    ['owner', 'name'],
  ]);
});

test('requiredErrors() derives the baseline error codes', async () => {
  const { requiredErrors, isSecured, hasScopes } = await loadRules();
  const codes = (input) => requiredErrors(input).map((entry) => entry.codes.join('|'));

  assert.deepEqual(codes({ path: '/items', method: 'get', operation: {}, rootSecurity: [] }), []);
  assert.deepEqual(
    codes({ path: '/items', method: 'get', operation: {}, rootSecurity: [{ bearer: [] }] }),
    ['401'],
  );
  assert.deepEqual(
    codes({
      path: '/items',
      method: 'get',
      operation: { security: [{ oauth: ['read'] }] },
      rootSecurity: [],
    }),
    ['401', '403'],
  );
  assert.deepEqual(
    codes({
      path: '/items/{id}',
      method: 'get',
      operation: { security: [] },
      rootSecurity: [{ bearer: [] }],
    }),
    ['404'],
  );
  assert.deepEqual(codes({ path: '/items', method: 'post', operation: { requestBody: {} } }), [
    '400|422',
  ]);
  assert.deepEqual(
    codes({ path: '/items', method: 'post', operation: { parameters: [{ in: 'body' }] } }),
    ['400|422'],
  );
  assert.deepEqual(codes({ path: '/items', method: 'delete', operation: { requestBody: {} } }), []);

  // An empty requirement makes authentication optional.
  assert.equal(isSecured([{ bearer: [] }, {}]), false);
  assert.equal(isSecured(undefined), false);
  assert.equal(hasScopes([{ bearer: [] }]), false);
});

test('deprecationDocumented() wants a replacement or a sunset', async () => {
  const { deprecationDocumented } = await loadRules();
  assert.equal(deprecationDocumented({}), true);
  assert.equal(deprecationDocumented({ deprecated: true }), false);
  assert.equal(
    deprecationDocumented({ deprecated: true, description: 'Replace an order.' }),
    false,
  );
  assert.equal(
    deprecationDocumented({ deprecated: true, description: 'Use `listOrders` instead.' }),
    true,
  );
  assert.equal(
    deprecationDocumented({ deprecated: true, description: 'Removed on 2027-06-30.' }),
    true,
  );
  assert.equal(deprecationDocumented({ deprecated: true, 'x-sunset': '2027-06-30' }), true);
});

test('parameterNameOk() checks query, path and cookie names only', async () => {
  const { parameterNameOk } = await loadRules();
  assert.equal(parameterNameOk({ in: 'query', name: 'pageSize' }), true);
  assert.equal(parameterNameOk({ in: 'query', name: 'filter[createdAt]' }), true);
  assert.equal(parameterNameOk({ in: 'query', name: 'page_size' }), false);
  assert.equal(parameterNameOk({ in: 'path', name: 'OrderId' }), false);
  assert.equal(parameterNameOk({ in: 'header', name: 'X-Request-Id' }), true);
  assert.equal(parameterNameOk({ in: 'query' }), true);
});

/* ---------- visitors ---------- */

test('no-duplicate-inline reports copies, pointing at the named one when there is one', async () => {
  const { NoDuplicateInline } = await loadRules();
  const reports = [];
  const visitor = NoDuplicateInline();
  const schema = {
    type: 'object',
    properties: { id: { type: 'string' }, name: { type: 'string' } },
  };
  enter(visitor, 'Schema', schema, { pointer: '#/components/schemas/Item' }, reports);
  enter(
    visitor,
    'Schema',
    { ...schema },
    { pointer: '#/paths/~1a/get/responses/200/content/application~1json/schema' },
    reports,
  );
  // Nested inside the copy above, so reported through it, not twice.
  enter(
    visitor,
    'Schema',
    { enum: ['a', 'b'] },
    { pointer: '#/components/schemas/Item/properties/kind' },
    reports,
  );
  enter(
    visitor,
    'Schema',
    { enum: ['a', 'b'] },
    { pointer: '#/paths/~1a/get/responses/200/content/application~1json/schema/properties/kind' },
    reports,
  );
  visitor.Root.leave({}, fakeContext(reports));

  assert.equal(reports.length, 1);
  assert.match(reports[0].message, /Identical to openapi\.yaml#\/components\/schemas\/Item/);
  assert.match(reports[0].location.pointer, /^#\/paths/);
});

test('no-duplicate-inline reports every inline copy when none is named', async () => {
  const { NoDuplicateInline } = await loadRules();
  const reports = [];
  const visitor = NoDuplicateInline();
  const parameter = { name: 'limit', in: 'query', schema: { type: 'integer' } };
  enter(visitor, 'Parameter', parameter, { pointer: '#/paths/~1a/get/parameters/0' }, reports);
  enter(
    visitor,
    'Parameter',
    { ...parameter },
    { pointer: '#/paths/~1b/get/parameters/0' },
    reports,
  );
  enter(
    visitor,
    'MediaType',
    { example: { id: 1 } },
    { pointer: '#/paths/~1a/get/responses/200/content/x' },
    reports,
  );
  enter(
    visitor,
    'MediaType',
    { example: { id: 2 } },
    { pointer: '#/paths/~1b/get/responses/200/content/x' },
    reports,
  );
  enter(visitor, 'MediaType', {}, { pointer: '#/paths/~1c/get/responses/200/content/x' }, reports);
  for (const type of ['Response', 'RequestBody', 'Header', 'Example']) {
    enter(visitor, type, { description: 'ok' }, { pointer: `#/${type}` }, reports);
  }
  visitor.Root.leave({}, fakeContext(reports));

  assert.equal(reports.length, 2);
  for (const report of reports) assert.match(report.message, /define it once under components/);
});

test('no-inline-body-schema flags inline object bodies in 3.x and 2.0', async () => {
  const { NoInlineBodySchema } = await loadRules();
  const reports = [];
  const visitor = NoInlineBodySchema();
  const inline = { type: 'object', properties: { a: {} } };
  enter(visitor, 'MediaType', { schema: inline }, {}, reports);
  enter(visitor, 'MediaType', { schema: { $ref: '#/components/schemas/A' } }, {}, reports);
  enter(visitor, 'MediaType', { schema: { type: 'array', items: { $ref: '#/x' } } }, {}, reports);
  enter(visitor, 'Parameter', { in: 'body', schema: { properties: {} } }, {}, reports);
  enter(visitor, 'Parameter', { in: 'query', schema: inline }, {}, reports);
  enter(visitor, 'Response', { schema: inline }, {}, reports);
  assert.equal(reports.length, 3);
});

test('no-placeholder-examples checks every place an example can live', async () => {
  const { NoPlaceholderExamples } = await loadRules();
  const reports = [];
  const visitor = NoPlaceholderExamples();
  enter(visitor, 'MediaType', { example: { name: 'string' } }, {}, reports);
  enter(visitor, 'Parameter', { example: 'foo' }, {}, reports);
  enter(visitor, 'Header', { example: 'abc-123' }, {}, reports);
  enter(visitor, 'Example', { value: ['ok', 'test'] }, {}, reports);
  enter(visitor, 'Example', { externalValue: 'https://x' }, {}, reports);
  enter(visitor, 'Schema', { example: 'TODO', examples: ['bar'] }, {}, reports);
  enter(visitor, 'Response', { examples: { 'application/json': { id: 'xxx' } } }, {}, reports);
  enter(visitor, 'Response', { content: {}, examples: { a: 'string' } }, {}, reports);
  assert.deepEqual(
    reports.map((report) => report.location.pointer),
    [
      '#/example/name',
      '#/example',
      '#/value/1',
      '#/example',
      '#/examples/0',
      '#/examples/application/json/id',
    ],
  );
});

test('operation-required-errors reports each missing code once', async () => {
  const { OperationRequiredErrors } = await loadRules();
  const reports = [];
  const visitor = OperationRequiredErrors();
  enter(visitor, 'Root', { security: [{ bearer: [] }] }, {}, reports);
  enter(visitor, 'PathItem', {}, { key: '/orders/{orderId}' }, reports);
  const put = {
    requestBody: {},
    responses: { 200: { description: 'ok' }, 422: { description: 'bad' } },
  };
  enter(
    visitor,
    'Operation',
    put,
    { key: 'put', pointer: '#/paths/~1orders~1{orderId}/put' },
    reports,
  );
  enter(visitor, 'Operation', { responses: {} }, { key: 'parameters' }, reports);
  enter(visitor, 'Operation', {}, { key: 'get' }, reports);
  assert.deepEqual(
    reports.map((report) => report.message),
    [
      'Document a 401 response: the operation is secured.',
      'Document a 404 response: its path names a resource that may not exist.',
    ],
  );
  assert.equal(reports[0].location.isKey, true);
});

test('unboundedParts() wants limits on query arrays and free-text strings', async () => {
  const { unboundedParts } = await loadRules();
  assert.deepEqual(unboundedParts({ type: 'string', maxLength: 50 }), []);
  assert.deepEqual(unboundedParts({ type: 'string', format: 'uuid' }), []);
  assert.deepEqual(unboundedParts({ type: ['string', 'null'], enum: ['a', null] }), []);
  assert.deepEqual(unboundedParts({ type: 'integer' }), []);
  assert.deepEqual(unboundedParts({ type: 'string' }), [
    'a string without maxLength, enum or a fixed-length format',
  ]);
  assert.deepEqual(unboundedParts({ type: 'array', items: { type: 'string', format: 'uuid' } }), [
    'an array without maxItems',
  ]);
  assert.deepEqual(unboundedParts({ items: { type: 'string' }, maxItems: 5 }), [
    'a string without maxLength, enum or a fixed-length format',
  ]);
  const refs = {
    '#/S': { type: 'array', maxItems: 3, items: { $ref: '#/I' } },
    '#/I': { type: 'string' },
  };
  assert.equal(unboundedParts({ $ref: '#/S' }, (ref) => refs[ref.$ref]).length, 1);
  assert.deepEqual(unboundedParts({ properties: {} }), []);
  assert.deepEqual(unboundedParts(undefined), []);
  assert.deepEqual(unboundedParts({ description: 'untyped' }), []);
  assert.deepEqual(
    unboundedParts({ $ref: '#/missing' }, () => undefined),
    [],
  );
});

test('bounded-query-parameters reports query parameters only, in 3.x and 2.0 shapes', async () => {
  const { BoundedQueryParameters } = await loadRules();
  const reports = [];
  const visitor = BoundedQueryParameters();
  enter(visitor, 'Parameter', { name: 'q', in: 'query', schema: { type: 'string' } }, {}, reports);
  enter(
    visitor,
    'Parameter',
    { name: 'ids', in: 'query', type: 'array', items: { type: 'string', format: 'uuid' } },
    {},
    reports,
  );
  enter(visitor, 'Parameter', { name: 'id', in: 'path', schema: { type: 'string' } }, {}, reports);
  enter(
    visitor,
    'Parameter',
    { name: 'limit', in: 'query', schema: { type: 'integer', maximum: 100 } },
    {},
    reports,
  );
  assert.deepEqual(
    reports.map((report) => report.message.split(':')[0]),
    [
      'Query parameter "q" is a string without maxLength, enum or a fixed-length format',
      'Query parameter "ids" is an array without maxItems',
    ],
  );
});

test('deprecation-documented visits operations, parameters and schemas', async () => {
  const { DeprecationDocumented } = await loadRules();
  const reports = [];
  const visitor = DeprecationDocumented();
  enter(visitor, 'Operation', { deprecated: true }, {}, reports);
  enter(
    visitor,
    'Parameter',
    { deprecated: true, description: 'Use `size` instead.' },
    {},
    reports,
  );
  enter(visitor, 'Schema', { deprecated: true }, {}, reports);
  assert.deepEqual(
    reports.map((report) => report.message.split(':')[0]),
    ['Deprecated operation', 'Deprecated schema'],
  );
});

test('component-name-casing checks 3.x components and 2.0 root maps', async () => {
  const { ComponentNameCasing } = await loadRules();
  const reports = [];
  const visitor = ComponentNameCasing();
  enter(
    visitor,
    'Components',
    { schemas: { Order: {}, order_line: {} }, examples: { espressoCup: {} } },
    {},
    reports,
  );
  enter(visitor, 'Root', { openapi: '3.1.0', definitions: { bad_name: {} } }, {}, reports);
  enter(
    visitor,
    'Root',
    { swagger: '2.0', definitions: { line_item: {} }, parameters: { Limit: {} } },
    {},
    reports,
  );
  assert.deepEqual(
    reports.map((report) => report.message),
    [
      'Component name "order_line" should be PascalCase.',
      'Component name "espressoCup" should be PascalCase.',
      'Component name "line_item" should be PascalCase.',
    ],
  );
});

test('parameter-name-casing and property-description report through the context', async () => {
  const { ParameterNameCasing, PropertyDescription } = await loadRules();
  const reports = [];
  enter(ParameterNameCasing(), 'Parameter', { in: 'query', name: 'page_size' }, {}, reports);
  enter(ParameterNameCasing(), 'Parameter', { in: 'query', name: 'pageSize' }, {}, reports);
  const refs = {
    '#/components/schemas/Money': { description: 'An amount.' },
    '#/components/schemas/Bare': {},
  };
  enter(
    PropertyDescription(),
    'SchemaProperties',
    {
      described: { type: 'string', description: 'x' },
      total: { $ref: '#/components/schemas/Money' },
      siblingDescribed: { $ref: '#/components/schemas/Bare', description: 'y' },
      bare: { $ref: '#/components/schemas/Bare' },
      blank: { type: 'string', description: ' ' },
      odd: true,
    },
    { refs },
    reports,
  );
  assert.deepEqual(
    reports.map((report) => report.message),
    [
      'query parameter "page_size" should be camelCase.',
      'Property "bare" has no description.',
      'Property "blank" has no description.',
    ],
  );
});

test('the plugin registers every rule for OpenAPI 3.x and Swagger 2.0', async () => {
  const rules = await loadRules();
  const plugin = rules.default();
  assert.equal(plugin.id, 'openapi-standards');
  assert.deepEqual(Object.keys(plugin.rules.oas3), Object.keys(plugin.rules.oas2));
  const yaml = fs.readFileSync(path.join(RULESETS, 'openapi-standards.yaml'), 'utf8');
  for (const id of Object.keys(plugin.rules.oas3)) {
    assert.match(
      yaml,
      new RegExp(`openapi-standards/${id}:`),
      `${id} is configured in the ruleset`,
    );
  }
});

/* ---------- the ruleset through the real Redocly CLI ---------- */

// A scratch project that extends the ruleset the way /openapi:setup sets it up.
function scratchProject(t) {
  const dir = mkScratchDir();
  t.after(() => rmScratchDir(dir));
  fs.mkdirSync(path.join(dir, '.redocly'));
  for (const file of fs.readdirSync(RULESETS)) {
    fs.copyFileSync(path.join(RULESETS, file), path.join(dir, '.redocly', file));
  }
  fs.writeFileSync(
    path.join(dir, 'redocly.yaml'),
    'extends:\n  - ./.redocly/openapi-standards.yaml\n',
  );
  return dir;
}

function lint(dir, name, text) {
  const file = path.join(dir, name);
  fs.writeFileSync(file, text);
  const result = runRedocly(resolveRedocly({ fromDir: dir }), ['lint', '--format=json', file], {
    cwd: dir,
  });
  const parsed = parseLintJson(result.stdout);
  assert.ok(parsed, result.stdout + result.stderr);
  return { problems: parsed.problems, stderr: result.stderr || '' };
}

function mutate(text, from, to) {
  assert.ok(text.includes(from), `fixture text not found: ${from}`);
  return text.replace(from, to);
}

test('the ruleset is a valid Redocly config', { skip: SKIP_WITHOUT_REDOCLY }, (t) => {
  const dir = scratchProject(t);
  const result = runRedocly(resolveRedocly({ fromDir: dir }), ['check-config'], { cwd: dir });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

for (const name of fs.readdirSync(TEMPLATES)) {
  test(`${name} has no problems under the design standard`, { skip: SKIP_WITHOUT_REDOCLY }, (t) => {
    const dir = scratchProject(t);
    const { problems, stderr } = lint(
      dir,
      name,
      fs.readFileSync(path.join(TEMPLATES, name), 'utf8'),
    );
    assert.deepEqual(problems, []);
    assert.doesNotMatch(stderr, /Unused rules/);
  });
}

const T31 = 'openapi-3.1.yaml';
const T20 = 'swagger-2.0.yaml';
const GET_ITEM =
  '      operationId: getItem\n      summary: Get an item\n      description: Returns one item by its id.\n';

const CASES = [
  { rule: 'operation-operationId', template: T31, from: '      operationId: getItem\n', to: '' },
  {
    rule: 'rule/operation-id-camel-case',
    template: T31,
    from: 'operationId: getItem',
    to: 'operationId: GetItem',
  },
  {
    rule: 'operation-description',
    template: T31,
    from: '      description: Returns one item by its id.\n',
    to: '',
  },
  {
    rule: 'rule/operation-summary-short',
    template: T31,
    from: 'summary: Get an item\n',
    to: 'summary: Get an item.\n',
  },
  {
    rule: 'rule/operation-tagged',
    template: T31,
    from: `      tags:\n        - items\n${GET_ITEM}`,
    to: GET_ITEM,
  },
  {
    rule: 'openapi-standards/operation-required-errors',
    template: T31,
    from: "        '404':\n          $ref: '#/components/responses/NotFound'\n",
    to: '',
  },
  {
    rule: 'openapi-standards/no-duplicate-inline',
    template: T31,
    from: "    parameters:\n      - $ref: '#/components/parameters/ItemId'\n",
    to: "    parameters:\n      - $ref: '#/components/parameters/ItemId'\n      - name: itemId\n        in: path\n        required: true\n        description: The item's id.\n        schema:\n          type: string\n          format: uuid\n",
  },
  {
    rule: 'rule/media-type-example',
    template: T31,
    from: '            example:\n              name: Espresso cup\n',
    to: '',
  },
  {
    rule: 'openapi-standards/no-placeholder-examples',
    template: T31,
    from: '              name: Espresso cup\n',
    to: '              name: string\n',
  },
  {
    rule: 'openapi-standards/no-inline-body-schema',
    template: T31,
    from: "            schema:\n              $ref: '#/components/schemas/Item'\n            example:",
    to: '            schema:\n              type: object\n              properties:\n                name:\n                  type: string\n                  description: The name.\n            example:',
  },
  {
    rule: 'info-contact',
    template: T31,
    from: '  contact:\n    name: TODO team name\n    url: https://example.org/TODO-contact\n',
    to: '',
  },
  { rule: 'rule/info-version-semver', template: T31, from: 'version: 0.1.0', to: 'version: v1' },
  {
    rule: 'openapi-standards/deprecation-documented',
    template: T31,
    from: GET_ITEM,
    to: `${GET_ITEM}      deprecated: true\n`,
  },
  {
    rule: 'openapi-standards/parameter-name-casing',
    template: T31,
    from: 'name: cursor',
    to: 'name: page_cursor',
  },
  {
    rule: 'rule/property-camel-case',
    template: T31,
    from: '        nextCursor:\n',
    to: '        next_cursor:\n',
  },
  {
    rule: 'openapi-standards/property-description',
    template: T31,
    from: '          description: The server-assigned id.\n',
    to: '',
  },
  {
    rule: 'openapi-standards/bounded-query-parameters',
    template: T31,
    from: '        maxLength: 200\n',
    to: '',
  },
  {
    rule: 'openapi-standards/bounded-query-parameters',
    template: T20,
    from: '    maxLength: 200\n',
    to: '',
  },
  {
    rule: 'openapi-standards/operation-required-errors',
    template: T20,
    from: "        '404':\n          $ref: '#/responses/NotFound'\n",
    to: '',
  },
  {
    rule: 'openapi-standards/no-placeholder-examples',
    template: T20,
    from: '              code: duplicate-name\n',
    to: '              code: TODO\n',
  },
];

for (const { rule, template, from, to } of CASES) {
  test(`${template}: ${rule} fires`, { skip: SKIP_WITHOUT_REDOCLY }, (t) => {
    const dir = scratchProject(t);
    const text = mutate(fs.readFileSync(path.join(TEMPLATES, template), 'utf8'), from, to);
    const { problems } = lint(dir, template, text);
    const ids = problems.map((problem) => problem.ruleId);
    assert.ok(ids.includes(rule), `expected ${rule}, got ${JSON.stringify(ids)}`);
  });
}
