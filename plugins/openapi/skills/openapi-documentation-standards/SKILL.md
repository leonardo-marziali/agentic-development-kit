---
name: openapi-documentation-standards
description: 'Use when writing or reviewing an OpenAPI or Swagger document and the question is whether it documents the API well, not just validly: avoiding repeated parameters, schemas, responses and examples in favour of $ref, realistic examples, operation summaries and Markdown descriptions, operationIds, documenting every functional (business) error response, schema descriptions and documented limits, names of fields and components, tags, marking deprecations, and info/contact. Also use to explain or fix a finding from the openapi-standards Redocly ruleset (rule/… or openapi-standards/… rule ids). Not for REST design decisions such as paths, status codes or pagination (rest-api-design), nor for version-specific syntax (the *-syntax skills).'
user-invocable: false
---

# OpenAPI documentation standard (O1–O10)

These rules make an API description good to build against, not just valid.
Each rule has an id, so findings, reviews and commits can name it.

They cover **how the API is documented**. **How it is designed** is a
separate question: resource paths, status codes, the error model, HTTP
semantics, pagination, request-size limits, input validation and the
deprecation policy. Those are the `rest-api-design` plugin's rules (R1–R8),
when it is installed. Its decisions are what this document records. For
example, R7 decides the limits, and O6 documents them.

## When the standard applies

- **The project opted in.** Its `redocly.yaml` extends
  `.redocly/openapi-standards.yaml` (`/openapi:setup` sets that up). Every
  rule applies, and the Stop hook blocks on the ones marked **error**.
- **The user asks** for a review, or for "best practices": apply the rules
  and cite their ids.
- **Otherwise**, follow the conventions the existing spec already uses. If
  its conventions conflict with a rule, mention the rule once rather than
  rewriting the spec unasked.

The project's own `redocly.yaml` overrides any severity below. The ruleset
only checks what it can check objectively, and the rest is your judgement.
Rules marked _guidance_ are never linted, so they rely on you.

The plugin's templates (`${CLAUDE_PLUGIN_ROOT}/templates/`) comply with every
rule. Read `openapi-3.1.yaml` there for a complete worked example: a list,
a create with a functional `409`, a get, shared problem responses and a
named example.

## O1: Define once, `$ref` everywhere

Parameters, schemas, responses, request bodies, headers and examples used
more than once are defined under `components` (`definitions`/`parameters`/
`responses` in 2.0) and `$ref`'d. Object request and response bodies are
always `$ref`'d, even when they are used once. A copied definition drifts:
one copy gets a new field and the other doesn't.

- Parameters common to every operation on a path go in the path item's
  `parameters`, not in each operation.
- Shared error responses (`BadRequest`, `Unauthorized`, `NotFound`) live in
  `components/responses`.
- An example used twice goes in `components/examples` and is `$ref`'d from
  `examples:` (3.x).
- No orphans: an unused component is noise.

Lint: `openapi-standards/no-duplicate-inline` (error: identical inline
copies, or an inline copy of a component), `no-unused-components` and
`component-name-unique` (error), `openapi-standards/no-inline-body-schema`
(warn).

## O2: Examples with values that could really occur

Every request body, success response and documented error carries an
example. Treat it as a fixture: mock servers serve it, docs show it, and
client developers copy it.

- Values must validate against the schema: right `format`, an allowed
  `enum` value, within bounds.
- Use values the API could really return. For example, use
  `3f1c2a9e-8b7d-4e2f-9a61-0c5d7e8f9b10`, not `string` or the nil UUID, and
  `Espresso cup`, not `foo`.
- Keep related examples consistent: the id in the `POST` response is the id
  the `GET` example returns.
- When a value is domain knowledge you don't have (real product codes,
  real currencies), ask, or use an obviously-illustrative value and say so.
- One named example per distinct case (`examples:` map) is better than one
  `example` that shows only the happy path.

Lint: `rule/media-type-example` (error, 3.x),
`no-invalid-media-type-examples` and `no-invalid-schema-examples` (error),
`openapi-standards/no-placeholder-examples` (warn). Realism is guidance.

## O3: A short summary and a detailed Markdown description

- `summary`: under 80 characters, imperative, no trailing period:
  `Create an order`. It is the docs title and the SDK method's doc line.
- `description`: what the operation does and what a caller must know, in
  CommonMark, using `|` block scalars. Cover the behaviour, business rules,
  side effects (emails sent, stock reserved), idempotency, and the
  ordering/filtering semantics. Use lists, `**bold**` lead-ins and code
  spans for field names.

```yaml
summary: Cancel an order
description: |
  Cancels an order that has not shipped yet.

  **Business rules**

  - Only orders in `pending` or `paid` can be cancelled; otherwise `409`.
  - A paid order is refunded to the original payment method.

  Cancelling an already-cancelled order is a no-op and returns `200`.
```

Lint: `operation-summary`, `operation-description` (error),
`rule/operation-summary-short` (warn).

## O4: Every operation has an `operationId`

The `operationId` is unique, URL-safe, camelCase, and starts with a verb:
`listOrders`, `getOrder`, `createOrder`, `cancelOrder`. Generators turn it
into method names, so renaming it is a breaking change.

Lint: `operation-operationId`, `operation-operationId-unique`,
`operation-operationId-url-safe`, `rule/operation-id-camel-case` (error).

## O5: Document every error the operation can return

Document the **functional** errors, the ones the operation's own logic
produces, not only the technical ones. Read the business rules in the
description and the implementation, and give every way the call can fail a
documented response. Which status each failure gets is a design decision
(`rest-api-design` R2). The spec records it.

- When one status covers several business cases, give each case its own
  named example (`orderAlreadyShipped`, `paymentDeclined`), and list the
  cases in the response `description`.
- Every error response uses the API's one error schema, `$ref`'d from
  `components/responses` (O1).
- `default` is a catch-all next to the explicit codes, never instead of
  them.

Lint: `operation-4xx-response` (error).
`openapi-standards/operation-required-errors` (error) checks a baseline
that any API has:

- `401` when the operation is secured;
- `403` when its security requires scopes;
- `404` when the path has a `{param}`;
- `400` or `422` on `post`/`put`/`patch` with a body.

Completeness beyond that baseline is guidance.

## O6: Precise schemas and documented limits

- Every parameter and property has a `description`.
- Declare everything you know: `type`, `format` (`uuid`, `date-time`,
  `email`, `uri`, `int64`), `enum`, and `required`.
- **Document the limits the API enforces**: `maxLength`/`minLength`,
  `minimum`/`maximum`, `maxItems`, `pattern`. Clients validate against
  them, and generators turn them into checks. The limits themselves are
  decided by `rest-api-design`:
  - R7 for request fields;
  - R6 for the query-string budget of a `GET`, which sets each filter's
    `maxItems` and `maxLength`.
- One schema serves the request and the response: mark server-assigned
  fields `readOnly` and secrets `writeOnly`, rather than keeping
  `OrderRequest` and `OrderResponse` copies.

Lint: `parameter-description` (error),
`openapi-standards/property-description` (warn), and
`openapi-standards/bounded-query-parameters` (warn). That last one flags
a query parameter that is an array without `maxItems`, or a free-text
string without `maxLength`. Request-body limits are guidance.

## O7: Names inside the document

- Schema properties and query, path and cookie parameters are camelCase.
  Headers keep HTTP's `Train-Case`.
- Component names are PascalCase: `Order`, `OrderLine`, `NotFound`.

If the API already uses another case style, keep it, and tune the rules in
the project's `redocly.yaml`. Path naming is a design rule
(`rest-api-design` R1).

Lint: `openapi-standards/component-name-casing`,
`openapi-standards/parameter-name-casing`, `rule/property-camel-case`
(warn).

## O8: Tags

Every operation has at least one tag, and each tag is declared once at the
root with a `description`. Tags are the docs' navigation and often the SDK's
client classes.

Lint: `rule/operation-tagged`, `operation-tag-defined`, `tag-description`
(error).

## O9: Document deprecations

When something is deprecated (the policy is `rest-api-design` R8), mark the
operation, parameter or schema `deprecated: true`. Say in its description
what replaces it and when it will be removed, or set
`x-sunset: 2027-06-30`. Document the `Deprecation` and `Sunset` response
headers if the API sends them.

Lint: `openapi-standards/deprecation-documented` (warn).

## O10: A complete `info`

`info` has a `description` of what the API is for, a `contact`, a
`license`, and a semantic `version` (`1.4.0`). `servers` holds real URLs.
**Never invent** server URLs, contacts, licenses or auth schemes: ask, or
leave a `TODO` and list it for the user.

Lint: `info-contact`, `info-license`, `rule/info-description`,
`rule/info-version-semver` (error), `no-server-example.com` (warn, 3.x).

## Working with findings

- Fix the spec. Don't change the ruleset to pass. Severities are tuned in
  the project's `redocly.yaml`, and only when the user agrees.
- A rule that doesn't fit one place is an entry in
  `.redocly.lint-ignore.yaml`, not a global `off` (see
  `redocly-configuration`).
- If fixing a finding would change the API itself, such as a status code or
  a path, that is a design change: say so, and don't change it silently to
  satisfy documentation.
- In a review, report findings grouped by rule id, most severe first.
