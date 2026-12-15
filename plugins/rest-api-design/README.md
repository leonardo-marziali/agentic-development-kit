# REST API Design

Plugin with language-neutral rules for designing HTTP/REST APIs. Claude
applies them whenever it designs, implements or reviews an endpoint:

- in a contract-first OpenAPI document;
- in a controller, route or handler in any language;
- in a code review.

## What This Plugin Provides

### Skills

- **rest-api-design**: rules R1–R8, with the reasoning behind each. Claude
  loads it on its own when the work involves HTTP endpoints.

| Rule | Decides                                                 |
| ---- | ------------------------------------------------------- |
| R1   | Resource paths: plural kebab-case nouns, no verbs       |
| R2   | Which status code each outcome gets                     |
| R3   | One error model: RFC 9457 problem details               |
| R4   | HTTP semantics: `201` + `Location`, idempotency, ETags  |
| R5   | Growing collections always paginated, stably sorted     |
| R6   | Filtered `GET`s within the 8 KB limit; no search `POST` |
| R7   | Every input field validated and bounded                 |
| R8   | Compatible evolution; deprecate before removing         |

R6 comes with a worked
[request-size calculation](skills/rest-api-design/references/get-request-budget.md)
for choosing each filter's `maxItems` and `maxLength`.

### What it is not

- **Not framework code.** The rules say what the API does, not how a
  framework implements it. Stack-specific conventions, such as the Java
  plugin's `spring-rest-api-design` skill for Spring, cover that, and a
  project's own written standard takes precedence.
- **Not OpenAPI documentation quality.** How a spec documents these
  decisions (examples, descriptions, `$ref` reuse, documented limits) is the
  [`openapi`](../openapi/README.md) plugin's documentation standard.
- **Not enforced by a hook.** These are design judgements, applied by
  Claude while it works and in reviews. Nothing blocks a session on them.

## Installation

```sh
claude plugin marketplace add leonardo-marziali/agentic-development-kit
claude plugin install rest-api-design@agentic-development-kit
```
