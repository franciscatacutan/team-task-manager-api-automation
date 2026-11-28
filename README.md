# Team Task Manager Automation

Playwright and TypeScript automation for the Team Task Manager application. API and browser tests share one runner, with separate projects and base URLs.

## Current state

The repository contains API specs for login, registration, and access-token validation. The UI project is configured for Chromium; browser scenarios have not been implemented yet.

The framework cleanup establishes tooling and transport conventions. It does not certify that the existing API scenarios pass against the current application. Registration policy, invitation scenarios, refresh/logout coverage, rate limits, assertion precision, and test-data provisioning/cleanup still need the planned authentication review. Registration tests currently create accounts without teardown; use an isolated disposable test environment before executing them.

## Requirements and installation

Use Node.js 24 LTS (24.15 or later within major 24) and npm 11. The verified local version is recorded in .node-version; CI reads that file. Dependencies are pinned in package.json and package-lock.json.

```powershell
npm ci --ignore-scripts
Copy-Item .env.example .env
```

Copy the environment example only on initial setup; preserve an existing .env. Configure dedicated test accounts before executing API scenarios. Docker is required for Graphify, not for linting, formatting, type checking, or test discovery.

Before running browser tests for the first time, or after updating Playwright:

```powershell
npx playwright install chromium
```

Linux hosts may also need browser system dependencies; use npx playwright install --with-deps chromium there. API tests do not need a browser installation.

## Configuration

src/config/env.ts loads the repository's .env quietly. Existing process variables take precedence. Private local environment values are not changed by tooling updates.

| Variable                                 | Purpose                                                  | Default / requirement                  |
| ---------------------------------------- | -------------------------------------------------------- | -------------------------------------- |
| API_BASE_URL                             | HTTP(S) API origin, without /api                         | http://localhost:8080                  |
| APP_BASE_URL                             | Frontend origin and trusted Origin for refresh/logout    | http://localhost:5173                  |
| DEBUG_REQUESTS                           | Sanitized JSON request logging                           | false; accepts true/false or 1/0       |
| MIN_TOKEN_LENGTH                         | Minimum length available to token assertions             | 100; positive integer                  |
| SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD | Dedicated super-admin credentials                        | Required by role login scenarios       |
| ADMIN_EMAIL / ADMIN_PASSWORD             | Dedicated admin credentials                              | Required by role login scenarios       |
| USER_EMAIL / USER_PASSWORD               | Dedicated regular-user credentials                       | Required by login scenarios            |
| EXPIRED_TOKEN                            | Genuinely expired access token signed by the test server | Required by the expired-token scenario |

Use the actual ports for your test stack. The application's isolated Vite development stack may expose its backend on port 18080, while its HTTPS rehearsal can serve the app and API from https://localhost:8443. See the application repository's docs/local-testing.md. For a shared HTTPS origin, set both URL variables to that origin and configure trust for the local CA. Certificate verification remains enabled.

API clients own the /api prefix. BASE_URL, TEST_EMAIL, and TEST_PASSWORD from the old example are no longer supported. Legacy unused account-ID and OTHER_USER settings may remain in an existing local file but are not required by this framework.

Refresh uses the cookie stored by the API request context, plus the configured frontend Origin. Logout can use that cookie or a token-scoped client's bearer token. A client created with withToken shares its original request context and cookie jar; use separate request contexts for distinct identities in multi-user/session scenarios. Browser tests exercise actual browser cookie enforcement separately.

## Commands

| Command                  | Purpose                                                                      |
| ------------------------ | ---------------------------------------------------------------------------- |
| npm run check            | Type checking, linting, and formatting verification; no application requests |
| npm run typecheck        | TypeScript validation without generated JavaScript                           |
| npm run lint             | ESLint, including promise handling and type-only imports                     |
| npm run lint:fix         | Apply supported lint fixes                                                   |
| npm run format           | Format project files with Prettier                                           |
| npm run format:check     | Verify formatting without rewriting files                                    |
| npm run test:list        | Discover configured tests without executing them                             |
| npm run test:api         | Execute API specs                                                            |
| npm run test:ui          | Execute Chromium browser specs once they are added                           |
| npm run test:interactive | Open Playwright's interactive runner for either project                      |
| npm run test:headed      | Execute tests with visible browser windows where applicable                  |
| npm test                 | Execute all configured projects                                              |
| npm run report           | Open the latest HTML report                                                  |
| npm run graphify:index   | Refresh this checkout's shared Graphify index                                |

The old test:ui command opened the interactive runner; that behavior is now test:interactive. There are no UI specs yet, so test:ui currently reports no tests found.

Run an individual API file:

```powershell
npm run test:api -- tests/api/auth/login.spec.ts
```

Discovery loads spec modules, so the existing login spec requires role credentials even for --list. Static checks do not need credentials or a running application. Passing static checks or discovery does not establish that API or UI behavior passes.

## Organization and conventions

```text
src/
  api/             Shared HTTP transport and resource clients
  assertions/      Reusable API response assertions
  config/          Environment loading and validation
  fixtures/        Playwright dependency setup and teardown
  models/          Request and response types, grouped by resource
  utils/           Shared HTTP diagnostic sanitization
tests/
  api/auth/        Existing authentication API scenarios
  ui/              Browser scenarios, added in the next testing phase
playwright.config.ts
eslint.config.mjs
tsconfig.json
AGENTS.md
```

Keep HTTP mechanics in clients, test dependencies in fixtures, and scenario outcomes in specs. Add factories, page objects, and other helpers when real scenarios justify them. Unused global token caches, duplicate login helpers, unsupported user-delete methods, and empty future-framework folders were removed.

The project remains CommonJS; TypeScript uses NodeNext resolution to match Node's module rules. Type-only imports are enforced. TypeScript 6 is used because the selected typescript-eslint release supports TypeScript below 6.1; do not upgrade to TypeScript 7 without checking tooling compatibility. ESLint and Prettier have separate responsibilities. Playwright does not type-check tests during execution, so keep the separate [TypeScript check](https://playwright.dev/docs/test-typescript).

The runner currently uses one worker and zero retries while the data/session strategy is established. API and UI discovery are explicitly separated. Adjust workers and retry policy only after confirming isolation and diagnosing failures.

## Diagnostics

Request logging is disabled by default. When enabled, the HTTP helper recursively redacts password, token, authorization, cookie, secret, credential, and API-key fields in headers, query parameters, and JSON bodies. Raw string bodies are omitted. Avoid including private data in test names, URLs, attachments, or custom console output.

Automatic traces, screenshots, and videos are disabled because authentication artifacts can contain secrets. If deliberately enabling them for local debugging, treat the resulting files as private; the custom HTTP logger does not sanitize Playwright's own trace capture. Reports and authentication storage are ignored by Git.

## CI

.github/workflows/api-test.yml runs npm ci and npm run check on main/master pushes and pull requests. API execution is a separate, manually selected workflow-dispatch job until the test environment and data lifecycle are established. This replaces the old unconditional live-test job, which had no environment provisioning or credentials.

To run API tests in GitHub Actions, configure reachable test origins as repository variables API_BASE_URL and APP_BASE_URL. Configure the six role credential values and EXPIRED_TOKEN as repository secrets, then select Run workflow with run_api_tests enabled. A GitHub-hosted runner cannot access this PC's localhost. The workflow does not start an application or database. It uploads API HTML reports for seven days and does not install browsers for API-only execution. No CI execution is claimed until a remote run has been observed.

## Graphify

This checkout uses the sibling shared-infrastructure repository's existing local-graphify connection. With Docker Desktop running, refresh from this project:

```powershell
npm run graphify:index
```

If shared infrastructure is elsewhere:

```powershell
node "C:/path/to/shared-infrastructure/graphify/run.mjs" index team-task-manager-api-automation --repo .
```

Query project_path /data/team-task-manager-api-automation. The HTML map is ../shared-infrastructure/graphify/data/team-task-manager-api-automation/graphify-out/graph.html.

The allowlist covers tracked source, fixtures, test code, and selected configuration from the working tree. New indexed files must be staged (intent-to-add is sufficient); no commit is required. The shared data directory is ignored by Git. Environment files, dependencies, generated reports, and test results are excluded. Refresh after meaningful indexed code changes and confirm graph findings against current source. Graphify does not fully model every Playwright test or configuration construct.

## Working agreements

Read AGENTS.md before making changes. Update documentation when commands, configuration, structure, or workflows change, and refresh Graphify when indexed code changes. Do not commit or push without explicit user instructions.
