/*
 * openapi-standards: the custom Redocly rules behind the openapi plugin's
 * documentation standard (rules O1–O10, see the
 * openapi-documentation-standards skill).
 * Built-in Redocly rules and `rule/…` assertions in openapi-standards.yaml
 * cover everything else; these are the checks an assertion can't express.
 *
 * Plain ESM with no dependencies: Redocly loads it from the path in
 * `plugins:`, and `/openapi:setup` copies it into a project next to the
 * ruleset. Each rule factory returns visitors that work on Swagger 2.0 and
 * OpenAPI 3.x node shapes alike.
 */

const HTTP_METHODS = new Set([
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace',
  'query',
]);
const WRITE_METHODS = new Set(['post', 'put', 'patch']);

/* ---------- helpers ---------- */

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isRef(value) {
  return isObject(value) && typeof value.$ref === 'string';
}

// JSON with object keys sorted, so key order never hides a duplicate.
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (isObject(value)) {
    return `{${Object.keys(value)
      .sort((a, b) => a.localeCompare(b))
      .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

// True for a location that is itself a reusable definition: a named entry
// under components (3.x) or the 2.0 top-level maps, or a whole fragment file.
const NAMED =
  /^#\/(components\/(schemas|parameters|responses|examples|headers|requestBodies)|definitions|parameters|responses)\/[^/]+$/;
export function isNamedLocation(pointer) {
  return pointer === '#/' || pointer === '#' || NAMED.test(pointer);
}

function describe(location) {
  const file = location.source.absoluteRef.split(/[\\/]/).pop();
  return `${file}${location.pointer}`;
}

/* ---------- O1: no-duplicate-inline ---------- */

// Which nodes are big enough that a copy means a missing $ref.
export function duplicateCandidate(kind, node) {
  if (kind === 'InlineExample') return isObject(node) || Array.isArray(node);
  if (!isObject(node) || isRef(node)) return false;
  switch (kind) {
    case 'Schema':
      return (
        (isObject(node.properties) && Object.keys(node.properties).length >= 2) ||
        (Array.isArray(node.enum) && node.enum.length >= 2) ||
        ['allOf', 'oneOf', 'anyOf'].some((key) => Array.isArray(node[key]))
      );
    case 'Response':
      return node.content !== undefined || node.schema !== undefined || node.headers !== undefined;
    case 'RequestBody':
      return node.content !== undefined;
    case 'Example':
      return isObject(node.value) || Array.isArray(node.value);
    default:
      // Parameter, Header: a whole definition is always worth a $ref.
      return true;
  }
}

export function NoDuplicateInline() {
  const seen = new Map(); // `${kind}\0${hash}` -> Map(absolutePointer -> location)

  function record(kind, node, location) {
    if (!duplicateCandidate(kind, node)) return;
    const key = `${kind === 'InlineExample' ? 'Example' : kind}\u0000${canonical(node)}`;
    if (!seen.has(key)) seen.set(key, new Map());
    seen.get(key).set(location.absolutePointer, location);
  }

  const visit = (kind) => ({
    enter(node, ctx) {
      record(kind, node, ctx.location);
    },
  });

  return {
    Schema: visit('Schema'),
    Parameter: visit('Parameter'),
    Response: visit('Response'),
    RequestBody: visit('RequestBody'),
    Header: visit('Header'),
    Example: visit('Example'),
    MediaType: {
      enter(node, ctx) {
        if (node.example !== undefined)
          record('InlineExample', node.example, ctx.location.child(['example']));
      },
    },
    Root: {
      leave(_root, ctx) {
        const groups = [...seen.values()].filter((group) => group.size >= 2);
        const pointers = groups.flatMap((group) => [...group.keys()]);
        // A copy nested inside a larger copy is reported once, through its parent.
        const nested = (pointer) =>
          pointers.some((other) => other !== pointer && pointer.startsWith(`${other}/`));
        for (const group of groups) {
          const members = [...group.values()].filter(
            (location) => !nested(location.absolutePointer),
          );
          if (members.length < 2) continue;
          const named = members.find((location) => isNamedLocation(location.pointer));
          for (const location of members) {
            if (location === named) continue;
            const others = members.filter((other) => other !== location).map(describe);
            ctx.report({
              message: named
                ? `Identical to ${describe(named)}: replace this copy with a $ref to it.`
                : `Identical copy also at ${others.join(', ')}: define it once under components and $ref it.`,
              location,
            });
          }
        }
        seen.clear();
      },
    },
  };
}

/* ---------- O1: no-inline-body-schema ---------- */

function isInlineObjectSchema(schema) {
  return (
    isObject(schema) && !isRef(schema) && (schema.type === 'object' || isObject(schema.properties))
  );
}

export function NoInlineBodySchema() {
  const message =
    'Inline object schema in a request or response body: define it under components and $ref it.';
  return {
    MediaType: {
      enter(node, ctx) {
        if (isInlineObjectSchema(node.schema))
          ctx.report({ message, location: ctx.location.child(['schema']) });
      },
    },
    // Swagger 2.0 bodies.
    Parameter: {
      enter(node, ctx) {
        if (node.in === 'body' && isInlineObjectSchema(node.schema)) {
          ctx.report({ message, location: ctx.location.child(['schema']) });
        }
      },
    },
    Response: {
      enter(node, ctx) {
        if (isInlineObjectSchema(node.schema))
          ctx.report({ message, location: ctx.location.child(['schema']) });
      },
    },
  };
}

/* ---------- O2: no-placeholder-examples ---------- */

const PLACEHOLDER =
  /^(string|text|foo|bar|baz|qux|test|testing|example|sample|value|placeholder|todo|tbd|fixme|xxx+|abc|asdf|lorem ipsum.*|null|undefined|n\/a|changeme)$/i;
const NIL_UUID = /^0{8}-0{4}-0{4}-0{4}-0{12}$/;

export function isPlaceholder(value) {
  return typeof value === 'string' && (PLACEHOLDER.test(value.trim()) || NIL_UUID.test(value));
}

// Paths (key arrays) to every placeholder string inside an example value.
export function findPlaceholders(value, path = []) {
  if (isPlaceholder(value)) return [path];
  if (Array.isArray(value))
    return value.flatMap((item, index) => findPlaceholders(item, [...path, index]));
  if (isObject(value))
    return Object.entries(value).flatMap(([key, item]) => findPlaceholders(item, [...path, key]));
  return [];
}

export function NoPlaceholderExamples() {
  function check(value, ctx, base) {
    for (const path of findPlaceholders(value)) {
      const shown = JSON.stringify(path.reduce((node, key) => node[key], value));
      ctx.report({
        message: `Example value ${shown} is a placeholder: use a value the API could really return or accept.`,
        location: ctx.location.child([...base, ...path]),
      });
    }
  }
  const exampleKeys = {
    enter(node, ctx) {
      if (node.example !== undefined) check(node.example, ctx, ['example']);
    },
  };
  return {
    MediaType: exampleKeys,
    Parameter: exampleKeys,
    Header: exampleKeys,
    Example: {
      enter(node, ctx) {
        if (node.value !== undefined) check(node.value, ctx, ['value']);
      },
    },
    Schema: {
      enter(node, ctx) {
        if (node.example !== undefined) check(node.example, ctx, ['example']);
        if (Array.isArray(node.examples)) check(node.examples, ctx, ['examples']);
      },
    },
    // Swagger 2.0: response `examples` is a map of mime type to value.
    Response: {
      enter(node, ctx) {
        if (isObject(node.examples) && node.content === undefined)
          check(node.examples, ctx, ['examples']);
      },
    },
  };
}

/* ---------- O5: operation-required-errors ---------- */

export function isSecured(requirements) {
  return (
    Array.isArray(requirements) &&
    requirements.length > 0 &&
    requirements.every((req) => isObject(req) && Object.keys(req).length > 0)
  );
}

export function hasScopes(requirements) {
  return (
    Array.isArray(requirements) &&
    requirements.some(
      (req) =>
        isObject(req) &&
        Object.values(req).some((scopes) => Array.isArray(scopes) && scopes.length > 0),
    )
  );
}

// The status codes an operation must document, each with the reason.
export function requiredErrors({ path, method, operation, rootSecurity }) {
  const required = [];
  const security = operation.security === undefined ? rootSecurity : operation.security;
  if (isSecured(security)) {
    required.push({ codes: ['401'], why: 'the operation is secured' });
    if (hasScopes(security)) required.push({ codes: ['403'], why: 'its security requires scopes' });
  }
  if (/\{[^}]+\}/.test(path)) {
    required.push({ codes: ['404'], why: 'its path names a resource that may not exist' });
  }
  const hasBody =
    operation.requestBody !== undefined ||
    (Array.isArray(operation.parameters) &&
      operation.parameters.some((p) => isObject(p) && (p.in === 'body' || p.in === 'formData')));
  if (WRITE_METHODS.has(method) && hasBody) {
    required.push({
      codes: ['400', '422'],
      why: 'it accepts a request body that can fail validation',
    });
  }
  return required;
}

export function OperationRequiredErrors() {
  let rootSecurity;
  let currentPath;
  return {
    Root: {
      enter(root) {
        rootSecurity = root.security;
      },
    },
    PathItem: {
      enter(_node, ctx) {
        currentPath = typeof ctx.key === 'string' ? ctx.key : '';
      },
    },
    Operation: {
      enter(operation, ctx) {
        const method = String(ctx.key).toLowerCase();
        if (!HTTP_METHODS.has(method) || !isObject(operation.responses)) return;
        const documented = new Set(Object.keys(operation.responses).map(String));
        for (const { codes, why } of requiredErrors({
          path: currentPath || '',
          method,
          operation,
          rootSecurity,
        })) {
          if (codes.some((code) => documented.has(code))) continue;
          ctx.report({
            message: `Document a ${codes.join(' or ')} response: ${why}.`,
            location: ctx.location.child(['responses']).key(),
          });
        }
      },
    },
  };
}

/* ---------- O9: deprecation-documented ---------- */

const REPLACEMENT_OR_SUNSET =
  /\b(instead|replaced by|replacement|superseded by|sunset|will be removed|removal)\b|\d{4}-\d{2}-\d{2}/i;

export function deprecationDocumented(node) {
  if (!isObject(node) || node.deprecated !== true) return true;
  if (node['x-sunset'] !== undefined) return true;
  return typeof node.description === 'string' && REPLACEMENT_OR_SUNSET.test(node.description);
}

export function DeprecationDocumented() {
  const visit = (what) => ({
    enter(node, ctx) {
      if (deprecationDocumented(node)) return;
      ctx.report({
        message: `Deprecated ${what}: say in its description what replaces it and when it will be removed (or set x-sunset).`,
        location: ctx.location.child(['deprecated']).key(),
      });
    },
  });
  return { Operation: visit('operation'), Parameter: visit('parameter'), Schema: visit('schema') };
}

/* ---------- O7: component-name-casing, parameter-name-casing ---------- */

const PASCAL = /^[A-Z][A-Za-z0-9]*$/;
const CAMEL = /^[a-z][A-Za-z0-9]*$/;

export function ComponentNameCasing() {
  function check(map, ctx, base) {
    if (!isObject(map)) return;
    for (const name of Object.keys(map)) {
      if (!PASCAL.test(name)) {
        ctx.report({
          message: `Component name "${name}" should be PascalCase.`,
          location: ctx.location.child([...base, name]).key(),
        });
      }
    }
  }
  const SECTIONS = ['schemas', 'parameters', 'responses', 'examples', 'requestBodies', 'headers'];
  return {
    Components: {
      enter(node, ctx) {
        for (const section of SECTIONS) check(node[section], ctx, [section]);
      },
    },
    Root: {
      enter(root, ctx) {
        // Swagger 2.0 keeps its reusable maps at the root.
        if (root.swagger === undefined) return;
        for (const section of ['definitions', 'parameters', 'responses'])
          check(root[section], ctx, [section]);
      },
    },
  };
}

export function parameterNameOk(parameter) {
  if (!isObject(parameter) || !['query', 'path', 'cookie'].includes(parameter.in)) return true;
  if (typeof parameter.name !== 'string') return true;
  // `filter[status]` / `page.size` style names: check each part.
  return parameter.name
    .split(/[.[\]]+/)
    .filter(Boolean)
    .every((part) => CAMEL.test(part));
}

export function ParameterNameCasing() {
  return {
    Parameter: {
      enter(node, ctx) {
        if (parameterNameOk(node)) return;
        ctx.report({
          message: `${node.in} parameter "${node.name}" should be camelCase.`,
          location: ctx.location.child(['name']),
        });
      },
    },
  };
}

/* ---------- O6: property-description ---------- */

export function PropertyDescription() {
  return {
    SchemaProperties: {
      enter(properties, ctx) {
        for (const [name, raw] of Object.entries(properties)) {
          if (!isObject(raw)) continue;
          if (typeof raw.description === 'string' && raw.description.trim()) continue;
          const target = isRef(raw) ? ctx.resolve(raw).node : raw;
          if (
            isObject(target) &&
            typeof target.description === 'string' &&
            target.description.trim()
          )
            continue;
          ctx.report({
            message: `Property "${name}" has no description.`,
            location: ctx.location.child([name]).key(),
          });
        }
      },
    },
  };
}

/* ---------- O6: bounded-query-parameters ---------- */

// Formats whose values have a fixed, short length.
const BOUNDED_FORMATS = new Set([
  'uuid',
  'date',
  'date-time',
  'time',
  'ipv4',
  'ipv6',
  'int32',
  'int64',
]);

function typeOf(schema) {
  const type = Array.isArray(schema.type) ? schema.type.find((t) => t !== 'null') : schema.type;
  if (type) return type;
  if (schema.items !== undefined) return 'array';
  if (schema.properties !== undefined) return 'object';
  return undefined;
}

// What a query parameter's schema leaves unbounded, as a list of reasons.
export function unboundedParts(schema, resolve = (node) => node) {
  if (!isObject(schema)) return [];
  const target = isRef(schema) ? resolve(schema) : schema;
  if (!isObject(target)) return [];
  const reasons = [];
  let value = target;
  if (typeOf(target) === 'array') {
    if (target.maxItems === undefined) reasons.push('an array without maxItems');
    value = isRef(target.items) ? resolve(target.items) : target.items;
  }
  if (
    isObject(value) &&
    typeOf(value) === 'string' &&
    value.maxLength === undefined &&
    value.enum === undefined &&
    value.const === undefined &&
    !BOUNDED_FORMATS.has(value.format)
  ) {
    reasons.push('a string without maxLength, enum or a fixed-length format');
  }
  return reasons;
}

export function BoundedQueryParameters() {
  return {
    Parameter: {
      enter(node, ctx) {
        if (node.in !== 'query') return;
        // 3.x keeps the type under `schema`; Swagger 2.0 on the parameter itself.
        const schema = node.schema === undefined ? node : node.schema;
        const reasons = unboundedParts(schema, (ref) => ctx.resolve(ref).node);
        if (reasons.length === 0) return;
        ctx.report({
          message:
            `Query parameter "${node.name}" is ${reasons.join(' and ')}: document the limit the API ` +
            'enforces, so a GET request stays within the URL size budget.',
          location: ctx.location.child(['name']),
        });
      },
    },
  };
}

/* ---------- plugin ---------- */

const RULES = {
  'no-duplicate-inline': NoDuplicateInline,
  'no-inline-body-schema': NoInlineBodySchema,
  'no-placeholder-examples': NoPlaceholderExamples,
  'operation-required-errors': OperationRequiredErrors,
  'bounded-query-parameters': BoundedQueryParameters,
  'deprecation-documented': DeprecationDocumented,
  'component-name-casing': ComponentNameCasing,
  'parameter-name-casing': ParameterNameCasing,
  'property-description': PropertyDescription,
};

export default function openapiStandards() {
  return {
    id: 'openapi-standards',
    rules: { oas3: RULES, oas2: RULES },
  };
}
