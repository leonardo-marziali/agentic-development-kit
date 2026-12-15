---
name: rest-api-design
description: 'Use when designing, implementing or reviewing an HTTP/REST API in any language or framework: adding or changing an endpoint, controller, route or handler; naming resource paths; choosing a method or status code; shaping error responses; paginating, filtering or sorting a collection; adding search or filter query parameters (and how many fit in a GET); validating request bodies and setting field limits; idempotency, ETags, Location headers; or deprecating and removing an endpoint. Language-neutral design rules R1–R8, not framework code. Not for how an OpenAPI document is written (openapi-documentation-standards).'
user-invocable: false
---

# REST API design (R1–R8)

These rules decide **what the API is**: its resources, methods, status
codes, errors, collections, limits and lifecycle. They apply the same way
whether you are designing a contract first, writing a controller, or
reviewing a pull request. Each rule has an id, so code reviews and commits
can name it.

**Scope.** This skill is about design, not implementation. How to express
these rules in a particular framework (annotations, middleware, validators,
error handlers) belongs to that framework's own conventions or skills. For
example, the Java plugin's `spring-rest-api-design` covers Spring. Where a
project already has a written standard for its stack, follow that standard,
and use these rules for anything it doesn't cover. Where the API is
documented in OpenAPI, `openapi-documentation-standards` is how these
decisions get written down.

**Existing APIs.** Consistency with the API's current conventions beats a
rule here. Mention the rule once, and change nothing that is breaking
unless asked (R8).

## R1: Resource paths

- Paths name **resources**, as plural nouns, in lowercase kebab-case:
  `/purchase-orders`, `/purchase-orders/{orderId}/lines`.
- No verbs in paths, no trailing slash, no file extensions
  (`/orders.json`).
- Nest at most two levels deep, and only for real containment. A line
  belongs to an order, but a customer is not inside an order: use
  `/customers/{customerId}`, and filter `/orders?customerId=…`.
- An action that isn't CRUD is modelled as a resource:
  - a **state change** on the resource: `PATCH /orders/{orderId}` with
    `{"status": "cancelled"}`, or a `PUT` on its state sub-resource;
  - or the **creation of a record** of the action, when it carries its own
    data or history: `POST /orders/{orderId}/refunds`.
- Ids in paths are opaque to clients. Prefer UUIDs, or other non-guessable,
  non-sequential ids, for anything external.
- Keep the major version in one place, either the base path (`/v1`) or a
  header, and use the same place across the whole API.

## R2: Status codes say what happened

| Situation                                               | Status      |
| ------------------------------------------------------- | ----------- |
| Read or update succeeded, with a body                   | `200`       |
| Created (R4: with `Location`)                           | `201`       |
| Accepted for asynchronous processing                    | `202`       |
| Succeeded, nothing to return                            | `204`       |
| Malformed request: unparsable body, wrong type          | `400`       |
| Not authenticated                                       | `401`       |
| Authenticated but not allowed                           | `403`       |
| The resource doesn't exist, or the caller mustn't know  | `404`       |
| Method not supported on this resource                   | `405`       |
| State conflict: duplicate, wrong state, concurrent edit | `409`       |
| `If-Match` precondition failed / missing                | `412`/`428` |
| Body or URL too large                                   | `413`/`414` |
| Unsupported `Content-Type`                              | `415`       |
| Well-formed but violates validation or a business rule  | `422`       |
| Rate limited (with `Retry-After`)                       | `429`       |
| Unexpected server failure / dependency down             | `500`/`503` |

- Pick one convention for validation failures, `400` for all of them or
  `400` vs `422`, and use it everywhere.
- Every business rule that can refuse a request maps to a specific status
  and error `type` (R3). Never use `200` with an error body, and never use
  `500` for a client mistake.
- Use `404` rather than `403` when revealing that the resource exists would
  itself leak information.

## R3: One error model, RFC 9457 problem details

Every error, from every endpoint, is an RFC 9457 problem details object
served as `application/problem+json`:

```json
{
  "type": "https://api.example.org/problems/order-already-shipped",
  "title": "Order already shipped",
  "status": 409,
  "detail": "Order 3f1c2a9e… shipped on 2026-12-14 and can no longer be cancelled.",
  "instance": "/orders/3f1c2a9e-8b7d-4e2f-9a61-0c5d7e8f9b10"
}
```

- `type` is a stable URI per kind of problem. Clients branch on it, not on
  `title` or `detail`, which are for humans.
- Validation failures carry a field-level extension, for example
  `"errors": [{"pointer": "/items/0/quantity", "detail": "must be ≥ 1"}]`,
  so a client can show each message next to its field.
- Never leak internals: no stack traces, SQL, class names or upstream
  hostnames. Include a correlation id (a `traceId` extension or a response
  header) so a report can be matched to the logs.
- Errors produced outside the handlers (framework `404`/`405`/`415`, the
  gateway, auth filters) use the same model.

## R4: HTTP semantics

- **Methods mean what HTTP says.**
  - `GET` is safe: no body and no side effects.
  - `PUT` replaces the resource, and is idempotent.
  - `PATCH` updates part of it, with `application/merge-patch+json`
    (RFC 7396) or `application/json-patch+json` (RFC 6902).
  - `DELETE` is idempotent. Deleting twice gives `204` and then `404`, or
    `204` both times: choose one.
- **Create:** `POST` to the collection returns `201` with a `Location`
  header of the new resource and, usually, its representation.
- **Async:** `202` with a `Location` of a status resource the client polls,
  which ends with the result or an RFC 9457 problem.
- `204` has no body.
- **Retries:** make `POST`s that create or charge something safe to retry
  with an `Idempotency-Key` request header. The server stores the first
  outcome and replays it for a repeated key.
- **Concurrency:** return an `ETag`, and accept `If-Match` on
  `PUT`/`PATCH`/`DELETE`. Answer a stale tag with `412`, and a required but
  missing one with `428`. Lost updates are otherwise silent.
- **Caching:** set `Cache-Control` on cacheable `GET`s, and
  `Cache-Control: no-store` on responses with personal or sensitive data.
- **Rate limits:** `429` with `Retry-After`. Expose the remaining quota in
  `RateLimit` headers if the API has quotas.

## R5: Collections that grow are paginated from day one

- A collection that can **grow without bound through creation** (orders,
  events, users, audit entries) is **always** paginated, even if it is small
  today. Adding pagination later is a breaking change, and an unpaginated
  list eventually times out or runs the server out of memory.
- A **fixed or bounded** collection (countries, a user's roles, the steps of
  a workflow) may be returned whole. State the bound: it is part of the
  contract.
- **Cursor pagination** (`cursor` plus `limit`, with `nextCursor` in the
  response) suits large or frequently changing collections. **Offset
  pagination** (`page`/`pageSize` or `offset`/`limit`) suits small, stable
  ones where users jump to a page. Either way, use one style and the same
  names and envelope across the API.
- Every page size has a **default and a maximum**. A request over the
  maximum is rejected with `400`, or clamped and the clamping documented.
  Never return an unbounded page.
- Sorting is **stable**: add a unique tiebreaker (`id`) to every sort, or
  pages repeat or skip items. Use one sort syntax everywhere, such as
  `sort=-createdAt,name`.
- Filters use the field names of the resource (`status`, `customerId`,
  `createdFrom`/`createdTo` for ranges), with the same names and semantics
  on every collection. Multiple values of one filter are ORed; different
  filters are ANDed.
- Return totals only if they are cheap. A `count(*)` over a large table on
  every page is a performance trap, so make it opt-in or drop it.

## R6: Keep `GET` requests within the URL size budget

Filtered, paginated searches tend to grow many query parameters, some of
them arrays (`status=…&status=…`, `customerId=…`). Many servers, proxies,
gateways and CDNs reject request lines or header sections over about
**8 KB (8192 bytes)**, often with an unhelpful `414` or `400`. Some count
the request line and all headers together.

- **Design every filtered `GET` to fit the budget in the worst case.** From
  each filter's maximum value length and maximum number of values, compute
  the largest query string the API accepts. Then set each array filter's
  `maxItems` and each string filter's `maxLength` so the whole request
  stays under 8192 bytes, with a reserve for headers.
  `references/get-request-budget.md` has the formula and a worked example.
- **Document and enforce** those limits (R7). A request over them gets a
  `400` that names the parameter, rather than an opaque `414` from a proxy.
- If the budget can't hold what callers really need, **redesign the
  filter**. For example, filter by a parent or group instead of listing 500
  ids, or add a saved-filter resource that the `GET` references by id.
- **Avoid search `POST`s** (`POST /orders/search` with a filter body). They
  lose what makes a read a `GET`: safety and idempotency (clients and
  proxies won't retry them), cacheability, and bookmarkable, loggable URLs.
  They also blur the difference between reading and writing.
- The HTTP `QUERY` method (a safe, idempotent request with a body) is the
  long-term answer. Adopt it only when every client, server, proxy and
  gateway on the path supports it.

## R7: Every input is validated and bounded

Every field a client can send is validated by the server, and has limits.
This covers request bodies of `POST`, `PUT` and `PATCH`, and query, path
and header parameters too.

- **Strings:** `maxLength` always, `minLength` where empty is invalid, and
  a `pattern` or `format` (`email`, `uuid`, `date`, `uri`) where one
  applies.
- **Numbers:** `minimum`/`maximum`. Money and quantities have domain
  ranges, and ids are positive.
- **Enums:** a closed set of values. Decide how unknown values are treated,
  and document it.
- **Arrays:** `maxItems` always, `minItems` where empty is invalid, and
  `uniqueItems` where duplicates make no sense. Validate each item, too.
- **Objects and maps:** `required` fields, a `maxProperties` for free-form
  maps, and a bounded nesting depth.
- **The whole request:** a maximum body size, answered with `413`.
- Limits come from the domain and from storage. A `name` stored in a
  `varchar(120)` column has `maxLength: 120`. Never let the database be the
  validator: a truncation or constraint error is a `500`, not a `422`.
- Unknown fields are either rejected (`400`/`422`) or ignored. Choose one
  for the whole API, and document it.
- `PATCH` validates the **result** of applying the patch with the same rules
  as `PUT`, not just the fields that were sent.
- Validation failures report **every** invalid field at once, in the R3
  format, not just the first.
- Validate on the server whatever the client does. Client-side validation
  is a convenience, not a control.

## R8: Evolve compatibly; deprecate before removing

- **Compatible** changes need no new version: adding an optional field, an
  operation, an optional parameter, or a new enum value when clients were
  told to expect unknown values.
- **Breaking** changes include:
  - removing or renaming a field, path or parameter;
  - making something required;
  - tightening a limit;
  - changing a type or a status code.

  Avoid them. When one is unavoidable, ship it as a new major version, run
  it side by side with the old one, and deprecate the old one.

- **Deprecate before removing:**
  - Announce the replacement and a removal date.
  - On every response of the deprecated endpoint, send a `Deprecation`
    header (RFC 9745), a `Sunset` header with the date (RFC 8594), and a
    `Link` to the migration guide.
  - Remove the endpoint only after the sunset date, and after usage has
    dropped (monitor it).
- Treat documented limits (R5–R7) as part of the contract. Loosening one is
  compatible; tightening one is breaking.

## Reviewing an API or a change

Go through R1–R8 in order. Report findings with their rule id and the
smallest fix, and separate breaking fixes (R8) from compatible ones.
