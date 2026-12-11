'use strict';

/*
A two-file OpenAPI 3.1 description that is clean under Redocly's built-in
`recommended` ruleset (no errors; example.com servers only warn), and the
edits the suites make to it.
*/

const ROOT = `openapi: 3.1.0
info:
  title: Users API
  version: 1.0.0
  description: Manages users.
  license:
    name: Apache 2.0
    identifier: Apache-2.0
servers:
  - url: https://api.example.org/v1
security:
  - bearerAuth: []
paths:
  /users/{userId}:
    get:
      operationId: getUser
      summary: Get a user
      parameters:
        - name: userId
          in: path
          required: true
          schema:
            type: string
      responses:
        '200':
          description: The user.
          content:
            application/json:
              schema:
                $ref: ./schemas/User.yaml
        '404':
          description: No such user.
components:
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
`;

const USER = `type: object
properties:
  id:
    type: string
  name:
    type: string
`;

// An invalid schema type: Redocly's \`struct\` rule reports it as an error.
const USER_BROKEN = USER.replace('  name:\n    type: string', '  name:\n    type: strin');

// The summary removed: \`operation-summary\` is an error under recommended.
const ROOT_NO_SUMMARY = ROOT.replace('      summary: Get a user\n', '');

module.exports = { ROOT, USER, USER_BROKEN, ROOT_NO_SUMMARY };
