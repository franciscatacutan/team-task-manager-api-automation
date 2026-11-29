# Team Task Manager Automation

Playwright and TypeScript automation for the Team Task Manager application. API and browser tests share one runner, with separate projects and base URLs.

## Current state

The login milestone contains 21 API scenarios and 11 Chromium UI scenarios, with a LoginPage page object, reusable role-account fixtures, isolated sessions, and session teardown. The registration milestone adds 48 API scenarios and 12 Chromium UI scenarios with generated account data and scoped archival cleanup. The session/logout milestone adds 21 API and 6 Chromium UI scenarios with disposable identities, isolated session families, refresh replay detection, and browser recovery. The team lifecycle milestone adds 30 API and 8 Chromium UI scenarios; its open application defect is tracked in [bug notes](docs/BUGS.md). The member-management milestone adds 31 API and 9 Chromium UI scenarios for adding/removing team members and enforcing access boundaries. The member-role milestone adds 20 API and 8 Chromium UI scenarios for changing existing member roles.

Verified locally on 2026-11-28 against API http://localhost:8080 and frontend http://localhost:5173: all 32 login scenarios passed (21 API + 11 UI), with zero retries and skips. Static checks and credential-free discovery also pass. This does not establish a remote CI result.

Registration was also verified locally on 2026-11-28: 48 API scenarios and 12 UI scenarios passed, with no retries or skips. The 32 login scenarios were rerun and still pass after shared-helper changes. A read-only cleanup audit found zero active accounts in the generated registration namespace. The selected app reports openRegistration=true. Registration test accounts are archived in teardown and their sessions are revoked; archived rows intentionally remain. Valid invitation redemption is now covered by the Teams invitation milestone. Closed-registration backend enforcement, elapsed-token expiry and rate-limit scenarios remain planned work. Use an isolated test database for repeatable data retention.

The core Projects milestone on feature/project-automation is complete: 112 API + 35 Chromium UI scenarios passed on 2026-11-29. Final review closed a regular-user owner coverage gap and fixed assertion, report-retention and navigation-timing issues. Ready for the user's final commit/PR review; see [the milestone checklist](docs/TEST_PLAN.md).

Core Tasks review on feature/task-automation is also complete: **238 API + 52 Chromium UI scenarios passed on 2026-11-29**. The final review and current evidence are recorded at the end of this README and in [the milestone checklist](docs/TEST_PLAN.md).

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

| Variable                                 | Purpose                                               | Default / requirement            |
| ---------------------------------------- | ----------------------------------------------------- | -------------------------------- |
| API_BASE_URL                             | HTTP(S) API origin, without /api                      | http://localhost:8080            |
| APP_BASE_URL                             | Frontend origin and trusted Origin for refresh/logout | http://localhost:5173            |
| REFRESH_COOKIE_NAME                      | Refresh-cookie name configured by the app             | refresh_token                    |
| DEBUG_REQUESTS                           | Sanitized JSON request logging                        | false; accepts true/false or 1/0 |
| MIN_TOKEN_LENGTH                         | Minimum length available to token assertions          | 100; positive integer            |
| SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD | Dedicated super-admin credentials                     | Required by role login scenarios |
| ADMIN_EMAIL / ADMIN_PASSWORD             | Dedicated admin credentials                           | Required by role login scenarios |
| USER_EMAIL / USER_PASSWORD               | Dedicated regular-user credentials                    | Required by login scenarios      |

Use the actual ports for your test stack. The application's isolated Vite development stack may expose its backend on port 18080, while its HTTPS rehearsal can serve the app and API from https://localhost:8443. See the application repository's docs/local-testing.md. For a shared HTTPS origin, set both URL variables to that origin and configure trust for the local CA. Certificate verification remains enabled.

API clients own the /api prefix. BASE_URL, TEST_EMAIL, and TEST_PASSWORD from the old example are no longer supported. Legacy unused account-ID and OTHER_USER settings may remain in an existing local file but are not required by this framework.

Refresh uses the cookie stored by the API request context, plus the configured frontend Origin. Logout can use that cookie or a token-scoped client's bearer token. A client created with withToken shares its original request context and cookie jar; use separate request contexts for distinct identities in multi-user/session scenarios. Browser tests exercise actual browser cookie enforcement separately.

## Commands

| Command                           | Purpose                                                                      |
| --------------------------------- | ---------------------------------------------------------------------------- |
| npm run check                     | Type checking, linting, and formatting verification; no application requests |
| npm run typecheck                 | TypeScript validation without generated JavaScript                           |
| npm run lint                      | ESLint, including promise handling and type-only imports                     |
| npm run lint:fix                  | Apply supported lint fixes                                                   |
| npm run format                    | Format project files with Prettier                                           |
| npm run format:check              | Verify formatting without rewriting files                                    |
| npm run test:list                 | Discover configured tests without executing them                             |
| npm run test:login:api            | Execute only the 21 login API scenarios                                      |
| npm run test:login:ui             | Execute only the 11 login UI scenarios                                       |
| npm run test:login                | Execute the combined login milestone                                         |
| npm run test:registration:api     | Execute the 48 registration API scenarios                                    |
| npm run test:registration:ui      | Execute the 12 registration UI scenarios                                     |
| npm run test:registration         | Execute the combined registration milestone                                  |
| npm run test:sessions:api         | Execute the 21 session and access-validation API scenarios                   |
| npm run test:sessions:ui          | Execute the 6 session/logout UI scenarios                                    |
| npm run test:sessions             | Execute the combined session/logout milestone                                |
| npm run test:teams:api            | Execute the 30 team lifecycle API scenarios                                  |
| npm run test:teams:ui             | Execute the 8 team lifecycle UI scenarios                                    |
| npm run test:teams                | Execute the combined team lifecycle milestone                                |
| npm run test:membership:api       | Execute the 31 member-management API scenarios                               |
| npm run test:membership:ui        | Execute the 9 member-management UI scenarios                                 |
| npm run test:membership           | Execute the combined member-management milestone                             |
| npm run test:member-roles:api     | Execute the 20 member-role API scenarios                                     |
| npm run test:member-roles:ui      | Execute the 8 member-role UI scenarios                                       |
| npm run test:member-roles         | Execute the combined member-role milestone                                   |
| npm run test:invitations:api      | Execute the 21 invitation API scenarios                                      |
| npm run test:invitations:ui       | Execute the 8 invitation UI scenarios                                        |
| npm run test:invitations          | Execute invitation API and UI scenarios                                      |
| npm run test:ownership:api        | Execute the 10 ownership API scenarios                                       |
| npm run test:ownership:ui         | Execute the 6 ownership UI scenarios                                         |
| npm run test:ownership            | Execute ownership API and UI scenarios                                       |
| npm run test:project-creation:api | Execute the 29 project creation API scenarios                                |
| npm run test:project-creation:ui  | Execute the 9 project creation UI scenarios                                  |
| npm run test:project-creation     | Execute the combined project creation checkpoint                             |
| npm run test:project-view:api     | Execute the 22 project viewing API scenarios                                 |
| npm run test:project-view:ui      | Execute the 9 project viewing UI scenarios                                   |
| npm run test:project-view         | Execute only the combined project viewing checkpoint                         |
| npm run test:project-update:api   | Execute the 44 project update API scenarios                                  |
| npm run test:project-update:ui    | Execute the 9 project update UI scenarios                                    |
| npm run test:project-update       | Execute only the combined project update checkpoint                          |
| npm run test:project-archive:api  | Execute the 16 project archive API scenarios                                 |
| npm run test:project-archive:ui   | Execute the 8 project archive UI scenarios                                   |
| npm run test:project-archive      | Execute only the combined project archive checkpoint                         |
| npm run test:projects:api         | Execute all 112 Projects API scenarios, including owner lifecycle            |
| npm run test:api                  | Execute API specs                                                            |
| npm run test:ui                   | Execute Chromium browser specs                                               |
| npm run test:interactive          | Open Playwright's interactive runner for either project                      |
| npm run test:headed               | Execute tests with visible browser windows where applicable                  |
| npm test                          | Execute all configured projects                                              |
| npm run report                    | Open the latest HTML report                                                  |
| npm run graphify:index            | Refresh this checkout's shared Graphify index                                |

The old test:ui command opened the interactive runner; that behavior is now test:interactive. The UI project contains authentication, Teams, and project creation, viewing, update and archive scenarios.

Run an individual API file:

```powershell
npm run test:api -- tests/api/auth/login.spec.ts
```

Role credentials are resolved by fixtures at execution time; discovery does not require credentials. Static checks do not need credentials or a running application. Passing static checks or discovery does not establish that API or UI behavior passes.

## Login milestone

Run the API tests first, followed by UI, or run the combined milestone:

```powershell
npm run test:login:api
npm run test:login:ui
# Alternatively, execute both in one report:
npm run test:login
```

- API: valid login for all three roles, authorized current-user identity, email case normalization, generic credential failures, and required/null/format/length validation.
- UI: successful login and team-selection redirect, wrong password, unregistered email, required/format/whitespace feedback, password visibility, and protected-page redirection.
- Shared account configuration: src/config/testAccounts.ts. Page locators and actions: src/pages/LoginPage.ts. Setup and teardown: src/fixtures/loginFixtures.ts. Expected outcomes remain in the specs and focused response assertions.

Set APP_BASE_URL explicitly to the actual frontend origin; it is also required for trusted-origin session teardown. Set REFRESH_COOKIE_NAME to the selected environment's cookie name (default refresh_token); the app's isolated-stack launcher can customize it. API clients use the direct API origin, while UI teardown uses the frontend's own /api proxy to retain the browser cookie origin. Login fixtures revoke only sessions created within their isolated contexts; they do not create, edit, archive, or delete account records. During initial setup, the missing dedicated USER and ADMIN accounts were provisioned with user authorization using the private .env credentials; those reusable test accounts remain in the local database. Provisioning sessions were revoked.

The original combined login report path was playwright-report/login/index.html. Historical report paths in these checkpoint notes may no longer exist after the discovery overwrite documented in FRAMEWORK-004. Normal runs and discovery now write to playwright-report/latest; npm run report opens that folder. Use explicit checkpoint output folders to retain separate runs.

The backend defaults to eight login attempts per normalized account/client in five minutes. A single combined login run uses at most five regular-user attempts and one per other role; invalid-input cases fail before the credential limiter. Other manual activity and immediate reruns share that server budget. A 429 must be investigated or the server-provided window allowed to expire; do not bypass the limiter or add retries to hide it.

Refresh-cookie assertions inspect only metadata and derived booleans, keeping raw cookie/token values out of assertion diffs. Profiles may legitimately choose different SameSite modes; HTTPS or SameSite=None requires Secure. Dedicated refresh/rotation and logout/revocation coverage is described below. Rate-limit and additional registration-policy scenarios remain separate work.

## Registration milestone

```powershell
npm run test:registration:api
npm run test:registration:ui
# Alternatively, run both together:
npm run test:registration
```

- API: registration policy, successful USER account/session creation and subsequent login, normalized email/names, supported names and length boundaries, duplicate emails including case variants, password/confirmation rules, required/null/format validation, and malformed or unavailable invitations.
- UI: successful sign-up and normalized account display, duplicate-email feedback, required/invalid field feedback, length limits, independent password visibility controls, and returning to sign-in with secrets cleared.
- RegistrationPage owns the form interactions. RegistrationData generates a unique namespace for each test, and registrationFixtures manages the cleanup identity and lifecycle.

These scenarios require open registration in the selected local/test environment. They fail with a clear setup error when that prerequisite is absent. They do not toggle server settings or claim coverage of invitation-only backend enforcement or valid invitation redemption.

A dedicated super-admin session is created once per registration worker. Cleanup searches only the exact generated email addresses owned by each test, verifies matching accounts, and calls the supported archive endpoint. It never enrolls shared accounts in cleanup and attempts every owned cleanup even if another fails. Account archival revokes sessions, including browser sessions; the cleanup identity is logged out when its worker finishes. Failed cleanup is reported as a test failure. Archived rows and reserved email addresses remain in the database; there is no hard-delete API. Each rerun uses new emails.

REGISTRATION_TEST_PASSWORD is optional: when absent, a strong password is generated once per runner and inherited by workers so the reporter can redact it. No password is written to source, output, or the private .env by this process. If overriding it in the environment, supply a password satisfying the app's creation policy. A separate namespace is generated for each test; only immutable password data is shared for the run, while mutable sessions are isolated.

The backend permits 20 validated registration attempts per client in five minutes. A combined registration run uses 13 such requests, including duplicate and unavailable-invitation scenarios; DTO validation errors do not consume that registration budget. Immediate full reruns or unrelated manual registrations can hit the real limiter. Respect Retry-After and the server window; do not add retries or bypass protection. Separate API then UI runs fit within one window when other traffic is absent.

The verified reports are playwright-report/registration-api and playwright-report/registration-ui. Open either with npx playwright show-report followed by its directory. The combined run command produces the standard HTML report unless an output directory is selected.

## Session and logout milestone

```powershell
npm run test:sessions:api
npm run test:sessions:ui
# Alternatively, run both together:
npm run test:sessions
```

- API: refresh-cookie rotation, session identity, missing/unknown credentials, trusted-origin enforcement, replay and concurrent refresh revocation, independent login families, logout credential precedence, stale-cookie revocation, idempotent logout, and immediate access/refresh rejection after logout.
- Access validation: missing, empty, unsupported, malformed, unsigned, and tampered bearer credentials, with a real server-issued token as a positive control.
- UI: session restoration on reload, token-storage boundaries, logout and protected history/navigation, cross-tab sign-out, externally revoked sessions, refresh/retry after a simulated protected-request 401, and retry after a simulated logout failure.

The local verification on 2026-11-28 passed all 21 API and 6 UI scenarios with zero retries or skips. The final combined report is playwright-report/sessions; separate API and UI runs are also saved under playwright-report/sessions-api and playwright-report/sessions-ui. A read-only audit after the final run found zero active generated accounts. Configured secrets, generated passwords, and JWTs were checked in their embedded report data and were absent. This does not establish a remote CI result.

Session fixtures require open registration and the dedicated super-admin cleanup identity. API workers provision two disposable accounts, while UI workers provision one separate account. Each test creates its own session family and request/browser context; only account credentials are reused within that worker. Teardown revokes sessions and archives only the fixture-owned accounts, including after failures. WorkspacePage owns the workspace menu/logout actions, and login fixtures retain browser-session cleanup.

With one worker and zero retries, a full session API run uses eight login attempts per disposable API identity, and UI uses six attempts on its separate identity. The combined milestone creates three accounts; registration plus sessions creates 16 validated registration attempts per client, within the default 20-per-five-minute budget when no other activity occurs. These disposable identities keep session tests independent of the shared-account login budget. Immediate reruns and manual traffic still share the real server limits; respect Retry-After rather than adding retries or bypassing protection.

The controlled UI 401 and 503 responses test client recovery explicitly; subsequent refresh/logout requests reach the real server. They do not prove natural expiry. Actual elapsed access/refresh expiry requires a dedicated short-TTL test profile and remains outside this milestone. No backend signing secret or pre-signed EXPIRED_TOKEN fixture is used; an existing private value may remain unused. The default access-token lifetime is 15 minutes, so worker execution must finish before the cleanup administrator session expires.

## Team lifecycle milestone

```powershell
npm run test:teams:api
npm run test:teams:ui
# Alternatively, run both together:
npm run test:teams
```

- API: ADMIN/SUPER_ADMIN creation and ownership, names and descriptions, required/null/length validation, owner-scoped duplicates, partial updates, persistent metadata, search, owner/member filters, sorting/pagination, archive visibility, archived-name reuse, authentication, and nonmember/global-observer authorization.
- UI: create/open/reload, validation and duplicate feedback, canceled creation/editing, owner edits, archive confirmation and read-only history, nonmember access denial, and observer controls.
- Member addition/removal, existing-member role changes, invitations, and ownership transfer are covered below. Projects and archive cascading into projects/tasks remain separate milestones.

The API uses the dedicated role accounts with one isolated authenticated context per role/worker. It creates only test-owned teams; it does not change the shared account records. Each scenario has a unique namespace. TeamData records keys from its own successful create requests and discovers UI-created teams only within its unique namespace and expected owner. Teardown attempts every owned archival even after an assertion fails, and verifies the archived state. Archived rows and history remain in the database.

UI tests require open registration and the existing super-admin cleanup account. A worker creates one disposable user, promotes only that account to ADMIN, then creates its own API cleanup session. Browser tests use isolated login contexts. Owned teams are archived before the disposable administrator is archived, and sessions are revoked. The normal UI run uses seven logins on that disposable account (one API plus six owner browser scenarios); observer tests use the configured USER/SUPER_ADMIN accounts. Failed tests restart Playwright workers and consume additional setup requests, so immediate reruns can reach the real login or registration limits. Respect Retry-After; do not disable limits or add retries.

Team deletion is archival: DELETE returns 204, removes the team from active results, retains authorized read access, and rejects later writes. Global administrators may read unrelated teams but need actual owner membership to edit/archive. The app currently retries failed reads using its query-client defaults, so the access-denial UI test first verifies a real 404 and uses a bounded wait covering those retries. Test-runner retries remain zero.

Verified locally on 2026-11-28: 30 API and 7 UI scenarios passed; 1 UI scenario failed solely on BUG-001, with zero retries or skips. A read-only audit found zero active automation teams and zero active generated accounts. The embedded report was checked for configured secrets, generated passwords, and JWTs; none were found. The local team report is playwright-report/teams/index.html. The archive redirect regression remains visible as a failing assertion; the milestone is not fully green. See [BUG-001 and the name-validation policy note](docs/BUGS.md) for current findings. No application fix is included.

## Team member-management milestone

```powershell
npm run test:membership:api
npm run test:membership:ui
# Alternatively, run both together:
npm run test:membership
```

- API: single/batch additions and removals, default and explicitly assigned roles, exact success/failure entries, duplicate membership and request IDs, missing/null/UUID/role validation, owner protection, manager/member/nonmember authorization, available-user search, directory search/filter/sort/pagination, account-role privacy, archived accounts/teams, and immediate loss of membership access.
- UI: multi-user selection and role assignment, canceled/empty selection, canceled/confirmed single removal, bulk removal, real stale-selection partial results with successful retry, a simulated temporary request failure, manager controls, regular-member read access, and terminal access denial after removal.
- Partial success is part of the contract: add returns 201 and remove returns 200 with separate success and failed arrays. Those HTTP statuses alone do not establish that every requested change succeeded. Tests check the exact entries and persisted membership.

Local verification on 2026-11-28 passed all 31 API scenarios and 9 Chromium UI scenarios in separate runs, with zero test retries or skips. Reports are playwright-report/membership-api and playwright-report/membership-ui. A final focused rerun after strengthening the owner-email exclusion assertion also passed; its report is playwright-report/membership-available-check. A read-only cleanup audit found zero active automation teams and zero active generated accounts. Embedded report data contained no configured secret values, generated passwords, or JWTs. The existing BUG-001 archive redirect test is retained in the separate team lifecycle suite; these passing membership runs do not resolve it. No new application defect was confirmed by this milestone, and no application code was changed.

TeamMembersClient owns the endpoints, membershipAssertions validates batch and directory contracts at runtime, membershipFixtures provisions the actors, and TeamMembersPage owns browser interactions. The shared PageResponse type describes pagination without changing the team lifecycle response behavior. Every scenario creates a unique team through the established TeamData cleanup boundary. All membership changes affect those test-owned teams; the shared role accounts are not enrolled or modified.

Three disposable global USER accounts are provisioned per membership worker using real registration sessions. A manager receives team ADMIN membership only in its scenario; its global role stays USER. The archived-account boundary case creates one additional test-owned account. UI setup also provisions the established disposable ADMIN team owner. Teams are archived before account teardown; the accounts are then archived to revoke all their sessions, and request contexts are disposed. Account and membership history remain on archived teams. Cleanup failures remain test failures.

A successful standalone combined run creates eight accounts (four for API, four for UI). The owner UI account uses eight logins in its worker: one API cleanup session plus seven owner browser scenarios. The other two browser scenarios use distinct member/manager accounts. API role sessions are created once per worker; no password/token cache is persisted. Workers remain one and test retries remain zero. Failed tests can restart workers and consume extra provisioning requests.

Run this milestone within the real server budgets and allow the server window or Retry-After to elapse before immediate reruns. Running registration (13 validated attempts), sessions (3), team UI (1), and membership (8) back-to-back exceeds the default 20 registration attempts per client/five-minute window; use separate windows or an explicitly configured test profile with an agreed capacity. Do not bypass the limiter. In manual CI, select membership on its own for an independent result; the known team-lifecycle failure otherwise prevents later steps from running. The CI workflow does not provision a backend/database or claim a remote result.

The partial-batch UI scenarios use real competing API writes to make selections stale, then retry only failed selections after restoring the prerequisite. The 503 scenario is explicitly simulated and subsequently retries against the real app. No transport simulation is used as proof of server-side partial commits or permissions. Existing query-client read retries take up to seven seconds before access-denial feedback; the UI test verifies the real 404 and uses a bounded ten-second wait for that feedback.

Existing-member role changes, invitations, and ownership transfer are covered below. Assignment handoff, concurrency under ownership changes, and inactive-member directory filtering remain separate work.

## Team member-role milestone

```powershell
npm run test:member-roles:api
npm run test:member-roles:ui
# Alternatively, run both together:
npm run test:member-roles
```

- API: owner promotion/demotion, immediately changed permissions for an existing session, no-op updates, super-admin recovery, case-insensitive input, owner protection, required/null/invalid values, authentication and authorization, unknown/nonmember targets, archived accounts/teams, and authorized super-admin self-change rejection.
- UI: confirmed role changes across reload, protected owner rows, allowed choices and redundant-request prevention, a simulated 503 with real retry, pending-request control locking, archived read-only directories, manager/member control boundaries, and nonmember super-admin recovery.

Local verification on 2026-11-29 passed all 20 API and 8 Chromium UI scenarios in separate runs, with zero test retries or skips. Reports are playwright-report/member-roles-api and playwright-report/member-roles-ui. Their embedded data contained no configured secrets, generated passwords, or JWTs. A read-only cleanup audit found zero active generated accounts and zero active automation teams after honoring the server-provided login Retry-After. No new application defect was confirmed, and no application code was changed. BUG-001 and its regression test remain unchanged in the separate team lifecycle suite; this milestone does not establish a new result for that test.

Owners and global SUPER_ADMIN accounts can grant/revoke team ADMIN roles. Global ADMIN accounts without owner membership, team ADMIN members, regular members, and nonmembers cannot use this endpoint. Even a super admin cannot change their own team role. OWNER roles cannot be assigned or modified here; ownership transfer remains a separate flow. TeamRole has an explicit case-insensitive JSON creator, so values such as admin and mEmBeR are accepted and normalized to ADMIN and MEMBER. Empty, missing, null, and unknown values retain their exact error contracts.

The API client, response assertion, and member page object extend the existing membership framework. memberRoleFixtures prepares one current MEMBER target and reuses the existing disposable-user/session and TeamData archival boundaries. Promotion/demotion checks preserve account global roles, team ownership, membership identity, join time, and added-by attribution. Normal targets are the fixture-owned USER accounts. The self-change boundary case alone promotes a newly registered, test-owned account to SUPER_ADMIN, refreshes that account through the real app, tests the protected operation, and archives the account in teardown. Shared configured accounts are never promoted, demoted, or enrolled as scenario members.

With one worker and zero retries, a successful standalone combined run creates nine disposable accounts: five for API (three worker actors, one archived-account boundary, one super-admin self-change boundary) and four for UI (three actors plus its disposable ADMIN owner). The UI owner uses six logins (one API cleanup session plus five owner browser scenarios); other viewers use distinct accounts. Failed tests can restart workers and consume extra provisioning/logins. Allow the real server window or Retry-After to expire before repeated runs. This milestone plus registration alone exceeds the default 20 validated registration attempts per client/five-minute window; run milestones in separate windows rather than bypassing the limiter.

The 503 is an explicitly simulated transport failure; its retry reaches the real server. The pending-request scenario holds and then releases a real PATCH without changing its response. API permission checks and persisted results use real server behavior. Tests do not claim coverage of ownership transfer, invitation redemption, concurrent role/ownership races, or expired cleanup sessions.

## Teams invitation and ownership completion

Core Teams coverage is complete on the explicitly approved feature/auth-client branch. See [the Teams checklist and stopping point](docs/TEST_PLAN.md). That checkpoint ended before Projects. The user has since approved feature/project-automation for the Projects checkpoints below.

```powershell
npm run test:invitations:api
npm run test:invitations:ui
npm run test:ownership:api
npm run test:ownership:ui
# Each milestone also has a combined command:
npm run test:invitations
npm run test:ownership
```

- Invitations: owner/manager creation, private link shape and lifetime metadata, normalized email, pending-list privacy/pagination, replacements, revocation and cross-team scoping, valid signup and single use, email mismatch, archived/demoted inviters, archived teams, required/format/length validation, and role boundaries.
- Invitation UI: creation, pending-list cancel/revoke and pagination, validation and existing-account feedback, a simulated temporary failure with real retry, real signup from a link in a fresh browser context, revoked-link rejection, and manager/member controls.
- Ownership: handoff to a current MEMBER or ADMIN, super-admin recovery, exactly one owner, former-owner demotion and loss of owner-only writes, new-owner permissions, current-owner/unknown/nonmember/archived targets, archived/unknown teams, and authentication/role boundaries.
- Ownership UI: exact TRANSFER confirmation, cancellation/reset, persistent handoff, temporary failure and retry, archived read-only state, manager/member restrictions, and super-admin recovery.

Verified locally on 2026-11-29 in separate runs: invitations 21 API + 8 UI passed; ownership 10 API + 6 UI passed. No test retries or skips. The invitation UI report was regenerated after repairing subtitle redaction. Reports: playwright-report/invitations-api, invitations-ui, ownership-api, and ownership-ui. Embedded report checks found no configured secrets, generated passwords, JWTs, or opaque invite credentials. A read-only audit found zero active generated users and zero active automation teams. No application code changed.

The existing archive redirect regression was rerun and still fails as BUG-001; see playwright-report/teams-archive-check and [bug notes](docs/BUGS.md). Earlier team lifecycle, membership, and role results remain their separately recorded runs; this is not a claim that one full Teams/all-project run is green. The Projects creation checkpoint below was subsequently approved; Tasks have not been started.

InvitationData revokes pending links on reachable test-owned teams before team archival. A scenario that already archived its team leaves unreachable invitation rows there: the API cannot list/revoke them, and their links are verified unusable. Consumed and archived history remains; no database deletion is performed. RegistrationData archives only its owned signup accounts. Ownership fixtures inspect the final owner and give TeamData that known test-owned actor for cleanup. Cleanup authority can change only for a team created by that fixture, so handoffs still end with an archived team and revoked account sessions.

The invitation milestone uses 19 validated registration attempts per normal combined run (13 API, 6 UI), including worker setup and rejected redemption attempts. Ownership uses eight (four API, four UI). These exceed the default per-client budget when run back-to-back in one five-minute window. Run independently and honor the real server window/Retry-After; do not disable protection or add hidden retries. Select only the intended standalone milestone in manual CI. No remote CI result is claimed.

Deferred outside this core Teams checkpoint: project/task-dependent cascades and handoff, Insights/operational logs, 24-hour elapsed invitation expiry, closed-registration enforcement profiles, and concurrency/load tests. BUG-001 remains an open application defect; FRAMEWORK-001 is resolved in automation. These limitations remain visible in the checklist and bug notes.

## Projects: creation checkpoint

```powershell
npm run test:project-creation:api
npm run test:project-creation:ui
# Alternatively, run both in one report:
npm run test:project-creation
```

- API: owner/team-admin creation, identity and lifecycle defaults, persistence, name/description boundaries, Unicode/trim handling, optional fields, calendar/ISO dates, date-order validation, per-team duplicate names, authentication and team permissions.
- UI: due-date creation and reload persistence, validation/server errors, duplicate feedback and retained drafts, cancellation/reset, date clearing, simulated 503 followed by a real retry, and owner/admin/member/global-observer controls.
- ProjectsClient owns HTTP calls, projectCreationFixtures reuses disposable membership setup, and ProjectCreationPage owns browser actions. Read/list calls verify creation; archive calls serve teardown. Viewing, updates and archive workflows are covered by their checkpoints below.

Verified locally on 2026-11-29: 29 API and 9 UI scenarios passed in separate focused runs with zero retries or skips. Reports: playwright-report/project-creation-api and playwright-report/project-creation-ui. Embedded report scans found no configured secrets, generated passwords, JWTs, or opaque invitation credentials. Static checks passed. A read-only audit found zero active generated users/automation teams and no active projects among 20 records across 67 recent automation teams. The audit session was revoked. This is not a full regression or remote CI result; BUG-001 remains open in the separate Teams suite.

Creation requires OWNER or ADMIN membership in an active team; global administration alone does not grant creation. The requester becomes project owner and creator, with initial status ACTIVE. Active names are unique within a team ignoring case and surrounding whitespace. The UI requires three characters while the API accepts nonblank one- and two-character names; NOTE-002 records this requirements question.

Calendar due dates use the server planning time zone. Tests assert the returned planning day without assuming the machine time zone; legacy ISO due timestamps and ISO start timestamps retain their instant values. UI creation currently offers only a due-date picker.

ProjectData captures returned keys before assertions and discovers UI-created records only within its unique name namespace. It archives owned projects and confirms archival before parent-team teardown. Teams and disposable accounts are then archived, with account sessions revoked. Archived rows remain; shared role accounts are not mutated.

A successful combined run creates seven disposable accounts (three API actors, plus three UI actors and a UI ADMIN owner). The UI owner uses seven logins including its cleanup session, within the default eight-per-account/five-minute budget. Worker restarts and immediate reruns consume extra attempts; registration also shares the default 20-per-client/five-minute budget with other milestones. Honor actual Retry-After windows and select only the intended checkpoint in CI.

The user committed creation as cb00a19 and subsequently approved viewing below. Update and archive checkpoints are covered below. No Tasks work is included.

## Projects: viewing checkpoint

```powershell
npm run test:project-view:api
npm run test:project-view:ui
# Or run only this checkpoint together:
npm run test:project-view
```

- API (22 scenarios): empty/default page metadata, persisted detail consistency, team scoping, name/description/creator searches, creator/status/visibility filters, sorting, pagination and all=true, unsupported sort rejection, owner/member/global-observer reads, unavailable resources, and authentication boundaries.
- UI (9 scenarios): board/list rendering, descending-first name sorting and toggling, detail navigation/reload, search and filter reset, active/archived visibility, pagination/page size/search reset, empty workspace, simulated list failure with real retry, unavailable/wrong-team URLs, and team-admin/member/global-observer access.

Verified locally on 2026-11-29: all 31 viewing scenarios passed. The 29 creation API scenarios were rerun after extending shared query serialization and also passed (51 API tests in that saved run). Zero test retries or skips. Reports: playwright-report/project-view-api (creation + viewing API) and playwright-report/project-view-ui (viewing UI). npm run check, embedded report privacy checks and workflow YAML validation passed. No remote CI or full-suite result is claimed. BUG-001 remains open in the separate Teams suite; no new application defect was confirmed.

projectViewFixtures seeds disposable catalogs and reuses existing membership/session cleanup. Its foreign-team fixture uses that team's actual owner for project teardown. ProjectViewPage keeps browser navigation and locators separate from spec expectations; card locators use resource keys because archived headings include a badge. No application code changed.

Read permissions follow current workspace policy: members can read active records; nonmembers get 404. Global ADMIN/SUPER_ADMIN observers can read without membership. Owners and team admins can read archived history; regular members cannot reveal it by direct URLs or visibility filters. For regular members, requesting DELETED/ALL still forces active-only list results. Parent-team archival is prepared only for read-policy checks, while archive confirmations and write restrictions remain the later archival checkpoint.

At the viewing checkpoint, status filters used matching ACTIVE and nonmatching ON_HOLD/COMPLETED values. The update checkpoint below now covers populated ON_HOLD/COMPLETED catalogs and their union; no update/status endpoint was part of the earlier viewing commit. Insights, activity feeds, operational logs and Tasks remain outside this viewing checkpoint. Only the list-error recovery test simulates a 503; its retry reads the real server. The app's own read retries are retained, with no Playwright retries or fixed sleeps.

A read-only audit found zero active generated users and automation teams, and no active projects among 163 records across 132 recently created automation teams. The audit session was revoked. Scenario teardown confirms project archival before parent-team cleanup; archived history remains.

A normal standalone combined viewing run uses seven disposable accounts (three API actors, four UI accounts). Six owner UI scenarios plus the owner's cleanup login use seven attempts, within the default eight-per-account/five-minute window. Shared super-admin setup, worker restarts, other milestones and immediate reruns share real server budgets. During development a rerun hit login 429; the subsequent check succeeded after the window cleared. No limits were changed or bypassed. Run checkpoints separately and honor Retry-After.

The user committed viewing as 571c5c1 and approved updates below. The archive checkpoint is now covered after updates.

## Projects: update checkpoint

```powershell
npm run test:project-update:api
npm run test:project-update:ui
# Or run only this checkpoint together:
npm run test:project-update
```

- API (44 scenarios): trimmed name/description edits, lengths and short names, partial/null updates, duplicate rollback, ISO/calendar planning dates, explicit due-date clearing, invalid/date-order rollback, all six ACTIVE/ON_HOLD/COMPLETED transitions, lifecycle/completion metadata, repeated/invalid status rejection, populated status filters, and authentication/team/archived-resource write boundaries.
- UI (9 scenarios): inline edits and reload/list persistence, validation/cancel/duplicate recovery, due-date set/edit/cancel/clear, all six status transitions and refreshed filters, simulated 503 recovery with real retries, blocked inline submission while pending, team-admin editing, and member/global-observer restrictions.

Verified locally on 2026-11-29: 44 update API + 9 update UI scenarios passed. Because scoped cleanup changed, all project API specs were rerun: 95 passed (29 creation + 22 viewing + 44 update). Zero test retries or skips. Reports: playwright-report/project-update-api (all project APIs) and playwright-report/project-update-ui (update UI). Static checks, workflow YAML validation and embedded report privacy checks passed; Graphify refreshed. No remote CI or complete application regression result is claimed. No new application defect was confirmed; the separate Teams BUG-001 remains open.

ProjectsClient exposes the detail and status PATCH endpoints. projectUpdateFixtures prepares one editable project, reuses existing actor/cleanup boundaries, and uses the foreign team's owner for foreign-record teardown. ProjectUpdatePage owns the inline editors, due-date dialog and status selector; the specs keep expected behavior visible.

PATCH semantics follow the current backend contract: omitted fields and null name/description/start retain their values; an empty/whitespace description clears it. Omitted due date keeps the current deadline, while explicit null clears it. Calendar dates use the server planning zone; ISO instants retain their instant values. Failed duplicate/date-order edits roll back all supplied fields. Changes preserve public project key, team, owner, creator and creation/start metadata.

Owners and team admins can write; global administration alone grants observation, not edits. A manager completing a project becomes completedBy without taking ownership. Completing an empty project sets completion metadata; reopening it clears that metadata. Completion warnings, confirmation/cancellation with open tasks, changing task counts and related race cases remain deferred to task-dependent work. No Tasks client or task scenarios were introduced. UI planning changes currently expose only due dates; start-date edits are covered through the API.

FRAMEWORK-002 records the cleanup fix discovered by renaming a project to X. Returned creation keys remain authoritative even after a name change. Search-discovered records without known keys still require the fixture's name namespace. Project archival is verified before parent-team/account teardown; shared role accounts are not mutated. A read-only audit found zero active generated users/automation teams and no active projects among 304 records across 245 recent automation teams. The audit session was revoked; archived history remains.

A normal combined update run uses seven disposable accounts (three API actors and four UI accounts). Six owner UI scenarios plus its cleanup login use seven attempts, within the default eight-per-account/five-minute budget. Immediate reruns and other milestones share server budgets; honor Retry-After and run only the intended checkpoint. The 503 responses are explicitly simulated; subsequent retries reach the real server. The pending-save test releases a real PATCH through a controlled gate without fixed sleeps.

The user committed updates as 0f72285 and approved the archive checkpoint below. No application code changed in the update checkpoint.

## Projects: archive checkpoint

```powershell
npm run test:project-archive:api
npm run test:project-archive:ui
# Or run only this checkpoint together:
npm run test:project-archive
```

- API (16 scenarios): exact 204/empty-body success; retained identity, planning and completion metadata; ACTIVE/ON_HOLD/COMPLETED status preservation; active/archived visibility; blocked writes and repeated archival; name reuse; sibling/parent isolation; team-role permissions, demotion and history access; unknown/wrong-team keys; archived parents and authentication.
- UI (8 scenarios): confirmation/cancel, redirect to the project list, archived board/list history and reload, simulated 503 with a real retry, pending-request controls, retained ON_HOLD/COMPLETED status, archived parent read-only state, and team-admin/member/global-observer access.

Verified locally on 2026-11-29: 16 API + 8 UI passed, with zero test retries/skips. Reports: playwright-report/project-archive-api and playwright-report/project-archive-ui. Static checks, workflow YAML validation and embedded report privacy checks passed; Graphify refreshed. That was the focused archive run; the completed final review is recorded below. No new application defect was confirmed. The separate Teams BUG-001 remains open and was not rerun here.

ProjectArchivePage owns confirmation interactions; projectArchiveFixtures reuses the existing disposable project/actor setup. assertProjectArchived validates HTTP 204 and an empty body; GET/list assertions verify actual retained state. Archive records deletedAt/deletedBy and readOnly without changing business status, creator, owner, planning dates or completion metadata. Other projects and the parent team remain active. Repeated archives and writes to archived records fail without changing history.

Only team OWNER/ADMIN membership grants archival. Global administration alone permits history reads; project ownership alone does not permit archival after a manager is demoted. Regular members/nonmembers cannot read archived details, and demotion immediately revokes manager history access. The UI checks disabled name/description fields and absence of due-date, status, archive and task-creation controls after archival. Task-dependent cascade checks, completion warnings with open tasks, activity/Insights/operational logs and concurrency races remain deferred; these archive scenarios use empty projects.

A read-only audit found zero active generated users and automation teams, and no active projects among 143 records across 135 recent automation teams. The audit session was revoked. Teardown uses only owned keys/namespaces, verifies project archival, then archives parent teams/accounts and revokes sessions. Archived history remains; shared role accounts are not mutated.

A successful combined archive run creates seven disposable accounts (three API actors plus four UI accounts). Five owner UI scenarios plus its cleanup login use six attempts, within the default eight-per-account/five-minute budget. Other milestones and immediate reruns share server budgets; honor Retry-After. The recovery scenario simulates only its initial 503, then releases a real DELETE through a controlled gate without fixed sleeps.

The user committed archival as be1fcd8 and approved final review below. No application code changed in the archive checkpoint.

## Projects: final review

Core Projects coverage is complete on feature/project-automation, verified locally on 2026-11-29 against API http://localhost:8080 and frontend http://localhost:5173:

| Coverage                             | API | Chromium UI |
| ------------------------------------ | --: | ----------: |
| Creation                             |  29 |           9 |
| Viewing/search                       |  22 |           9 |
| Updates/status                       |  44 |           9 |
| Archival/read-only                   |  16 |           8 |
| Regular USER as team OWNER lifecycle |   1 |           — |
| Total                                | 112 |          35 |

All 147 scenarios passed with zero test retries/skips. API ran as one batch; UI ran in separate checkpoint processes with fresh disposable owners and staggered shared-account login windows. This establishes local Projects coverage. No remote CI or full authentication/Teams regression is claimed; Teams BUG-001 remains open without a new verification here, and the creation name-policy question remains NOTE-002.

```powershell
npm run test:projects:api
# Run UI checkpoints separately, honoring server windows between batches:
npm run test:project-creation:ui
npm run test:project-view:ui
npm run test:project-update:ui
npm run test:project-archive:ui
```

Do not combine all project UI files into one worker with the current owner-login strategy: that reuses one owner beyond the default eight-logins/five-minute budget. Separate UI commands create new disposable owners; the shared cleanup/observer account still needs staggering. A normal complete review uses 19 disposable registrations (three API, four per UI checkpoint) and ten shared super-admin logins, so schedule it across server windows. Limits were retained. Report regeneration during this review required extra, separately staged executions.

Final report folders: playwright-report/projects-review-api, projects-review-creation-ui, projects-review-view-ui, projects-review-update-ui and projects-review-archive-ui. Open one with npx playwright show-report followed by its full directory. Each embedded report was scanned for configured secrets, generated passwords, JWTs and invitation credentials. Static checks, workflow YAML validation, scoped cleanup audit and Graphify refresh passed. The final read-only audit found zero active generated users/teams and zero active projects among 384 records across 326 recent automation teams; the audit session was revoked.

Review closed an authorization coverage gap with a regular USER who becomes a team OWNER and performs project create/read/update/complete/archive operations. projectReviewFixtures reuses existing ownership handoff cleanup and tracks only disposable projects. A synthetic contract probe also verified strict status typing: two valid examples were accepted and seven malformed examples rejected (FRAMEWORK-003). Review also exposed an intermittent test that navigated immediately after reload, before authentication bootstrap completed. It now waits for the project card and uses normal client-side navigation; all nine update UI cases passed again without added retries (FRAMEWORK-005).

FRAMEWORK-004 records the report-retention fix. Default execution and discovery now write to playwright-report/latest; npm run report opens that folder. Explicit PLAYWRIGHT_HTML_OUTPUT_DIR checkpoint folders remain supported. Discovery was verified to preserve saved reports byte for byte. Initial discovery replaced older reports, so historical report paths in earlier checkpoint notes may no longer exist; the final Projects reports above were regenerated and are the authoritative evidence for this review. Older Auth/Teams reports require rerunning their respective checkpoints if needed.

Deferred from this core milestone: completion warning/confirmation with open tasks and changing task counts; task-dependent archival cascades; project activity feeds, Insights and operational logs; concurrency/load, elapsed-session and environment-profile variants; additional browser engines. These are follow-up scope, not covered by the 147 scenarios. No application change, agent commit/push, or PR creation was performed. The milestone is ready for the user's final commit and PR review before choosing another feature/branch.

## Task creation checkpoint

Current branch: feature/task-automation. Creation is complete: **53 API + 12 Chromium UI scenarios passed on 2026-11-29**. Viewing, editing, status changes and archival remain separate commit checkpoints.

- npm run test:task-creation:api runs the 53 task-creation API scenarios.
- npm run test:task-creation:ui runs the 12 browser scenarios in two fresh-worker batches.
- npm run test:task-creation runs API creation followed by both browser batches.

Task creation requires a priority, active team-member assignee and both planning dates; support is optional and must differ from the assignee. Team OWNER/ADMIN membership controls creation. Names trim to 1-100 characters; descriptions allow 2000. Task numbers are project-scoped and repeated names are allowed. Client, models, runtime assertions, fixtures, TaskData and TaskCreationPage follow the existing responsibility boundaries. Read/list/archive support persistence checks and scoped teardown here; they are not standalone viewing/archival coverage.

The browser runner uses two processes to stay within the default login limit per disposable owner. Its HTML reports default to playwright-report/task-creation-ui/form and playwright-report/task-creation-ui/workflow. If PLAYWRIGHT_HTML_OUTPUT_DIR is set, form/workflow are subfolders of that directory. Reports from a direct focused Playwright command use the configured output directory normally. A broad direct run of every browser creation case may hit the login budget; use the npm checkpoint command for full execution. Failed worker restarts can also exhaust registration limits: investigate the first failure before rerunning, without disabling server protection. For diagnosis, pass --max-failures=1.

The final 65 scenarios passed with zero retries/skips; static checks, workflow parsing, runtime-contract probes and final report privacy checks passed. A read-only cleanup audit found no active generated users/teams/projects/tasks among 183 recent teams, 185 projects and 70 retained tasks. Final reports: playwright-report/task-creation-api and the form/workflow folders above. Full evidence and deferred scope are in docs/TEST_PLAN.md. No application code is changed. The manual CI input task_checkpoint=creation selects this checkpoint; remote CI results are not implied by local runs.

## Task viewing checkpoint

View Tasks API/UI is complete on feature/task-automation after creation commit 297e5b8: **42 API + 10 Chromium UI scenarios passed on 2026-11-29**, with zero retries/skips. All 53 existing creation API scenarios also passed. Commands: npm run test:task-view:api, npm run test:task-view:ui and npm run test:task-view. The manual CI selection task_checkpoint=viewing runs this checkpoint. It covers scoped task lists and details, search, populated status/priority/assignment filters, overdue behavior, sorting, pagination and history visibility. Status changes and archival only prepare read fixtures; their workflows remain later milestones. Standalone My Work, comments/activity and board movement are deferred.

taskViewFixtures owns a populated catalog through the existing TaskData/ProjectData lifecycle. taskSeedCount changes its size (15 in pagination; zero for empty states); the default four tasks exercise different priorities, assignments and statuses. TaskViewPage owns browser locators/actions, and TasksClient serializes status/priority arrays and the assignee lookup endpoint. Runtime collection checks validate task pages and assignee pages. Terminal browser error states allow bounded application read retries; this does not enable Playwright retries or replace the expected unavailable/error state. On failure, viewing fixtures attach only request paths/statuses, excluding headers, bodies and query values.

Final reports: playwright-report/task-view-api, playwright-report/task-view-ui and playwright-report/task-view-creation-regression-api. Static/workflow checks, collection-contract probes and report privacy scans passed. A read-only audit found no active generated users/teams/projects/tasks across 129 recent teams, 130 projects and 282 retained tasks; its session was revoked. Full evidence is in docs/TEST_PLAN.md. No application code changed; remote CI execution is not claimed. Viewing was subsequently committed as 89764c7; update verification is recorded below.

## Task update checkpoint

Update Tasks API/UI is complete on feature/task-automation after viewing commit 89764c7: **52 API + 10 Chromium UI scenarios passed on 2026-11-29**, with zero retries/skips. Commands: npm run test:task-update:api, npm run test:task-update:ui and npm run test:task-update. The manual CI selection task_checkpoint=updating runs the same checkpoint. Details, priority, planning dates, assignee/support and their permissions belong here. Status transitions and archival workflows remain separate checkpoints. New scenarios reuse disposable team/project/task ownership and existing runtime response checks; application fixes remain outside this work.

taskUpdateFixtures provides a fresh persisted editableTask and editSupportId; customize their seed when a scenario needs a different starting state. TaskUpdatePage composes TaskViewPage and adds focused text, priority, date and assignment actions. TasksClient owns PATCH details/assignee/support and DELETE support calls; UpdateTaskPayload distinguishes omitted/null preservation from clearing a description. Tests verify persisted side effects and rollback, including regular-user team management and current-session demotion. Status transitions and archival workflows remain the next separate checkpoints.

Final reports: playwright-report/task-update-api and playwright-report/task-update-ui. Static/workflow checks and both report privacy scans passed. A read-only audit found zero active generated users/teams/projects/tasks among 63 recent teams, 63 projects and 64 retained tasks; its session was revoked. No new application defect was confirmed. Creation/viewing results in earlier sections were not rerun here. Full evidence and deferred scope are in docs/TEST_PLAN.md. Updates were subsequently committed as 7bff89c; Task Status is the next approved checkpoint below.

## Organization and conventions

```text
src/
  api/             Shared HTTP transport and resource clients
  assertions/      Reusable API response assertions
  config/          Environment loading and validation
  data/            Scoped disposable account data and archival cleanup
  fixtures/        Playwright dependency setup, sessions, and data teardown
  models/          Request and response types, grouped by resource
  pages/           Focused browser page objects such as LoginPage
  reporters/       Secret redaction before terminal and HTML reporting
  utils/           Shared HTTP diagnostic sanitization
tests/
  api/auth/        Authentication API scenarios
  api/teams/       Team lifecycle API scenarios
  api/projects/    Project creation, viewing, update and archive API scenarios
  api/tasks/       Task creation API scenarios
  ui/auth/         Authentication browser scenarios
  ui/teams/        Team lifecycle browser scenarios
  ui/projects/     Project creation, viewing, update and archive browser scenarios
  ui/tasks/        Task creation browser scenarios
scripts/           Focused execution orchestration for server budgets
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

SecretRedactionReporter is configured before the terminal and HTML reporters. It omits fill-step values, sanitizes step titles and subtitles, and redacts standalone opaque invitation credentials, configured secret values, bearer/JWT tokens, and cookie headers from result diagnostics and text attachments before those reporters serialize them. Keep it first; overriding reporters on the command line bypasses this protection. Original local attachments and arbitrary binary artifacts are not sanitized; keep traces and private source artifacts out of uploads. The combined HTML report was inspected, including its embedded JSON data, and contained none of the configured password/token values.

Automatic traces, screenshots, and videos are disabled because authentication artifacts can contain secrets. If deliberately enabling them for local debugging, treat the resulting files as private; the custom HTTP logger does not sanitize Playwright's own trace capture. Reports and authentication storage are ignored by Git.

## CI

.github/workflows/api-test.yml runs npm ci and npm run check on develop/main/master pushes and pull requests. Live feature execution is a manually selected workflow-dispatch job. Select run_login_tests, run_registration_tests, run_session_tests, run_team_tests, run_membership_tests, run_member_role_tests, run_invitation_tests, run_ownership_tests, or a combination; project_checkpoint=creation selects project creation API/UI tests, project_checkpoint=viewing selects viewing API/UI tests, project_checkpoint=updating selects update API/UI tests, project_checkpoint=archival selects archive API/UI tests, and project_checkpoint=api-regression runs all 112 Projects API scenarios. Each selected milestone produces a separate HTML report. This replaces the old unconditional live-test job, which had no environment provisioning or credentials.

To run login tests in GitHub Actions, configure reachable test origins as repository variables API_BASE_URL and APP_BASE_URL. Configure the six role credential values as repository secrets, plus REFRESH_COOKIE_NAME as a repository variable if the environment uses a custom cookie name. Select Run workflow and enable the desired milestone inputs. Registration, sessions, membership, member-role tests, invitations, ownership, project checkpoints, and team UI setup require open registration and a dedicated super-admin cleanup account in that test environment. A GitHub-hosted runner cannot access this PC's localhost. The workflow does not start an application or database. It installs Chromium and uploads the selected milestone report directories for seven days. Selecting team tests currently reports BUG-001 as a failure; it is not skipped or allowed to fail silently. No CI execution is claimed until a remote run has been observed.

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

## Task status checkpoint

Task Status API/UI is the approved checkpoint on feature/task-automation after update commit 7bff89c. **64 API + 11 Chromium UI scenarios passed on 2026-11-29**, with zero retries/skips. All 42 existing viewing API scenarios also passed; the keyboard scenario passed a targeted run and two additional fresh-worker repetitions alongside the full suite. Stop for the user's commit before standalone archival.

```powershell
npm run test:task-status:api
npm run test:task-status:ui
npm run test:task-status
```

The manual CI input task_checkpoint=status selects the same tests. API checks cover the complete six-state transition matrix, lifecycle dates, persisted filters, invalid documents/scopes and current-session authorization. UI checks cover selectors and keyboard/pointer board movement, modal/filter refresh, real recovery after a simulated failure, pending locking and role-based visibility. TaskStatusPage composes TaskViewPage; taskStatusFixtures seeds a persisted initial state through the public API and reuses owned project/account teardown.

Only live states are seeded: TODO, IN_PROGRESS, IN_REVIEW, ON_HOLD, DONE and CANCELLED. CANCELLED is terminal; DONE can reopen only to IN_REVIEW or ON_HOLD. TODO and legacy DELETED are forbidden destinations; DELETED is retained for compatibility and archival is a separate operation. A first move to IN_PROGRESS records start time once; DONE records completion and reopening clears it. The public task DTO does not expose completedBy or statusChangedAt, so activity attribution remains follow-up scope.

A successful combined run creates seven disposable accounts. Seven owner UI scenarios plus provisioning use the default eight-login identity budget exactly; other roles use separate identities. Registration and shared cleanup/observer budgets also span nearby runs. Diagnose with --max-failures=1 and honor the server window before rerunning; do not relax limits or add automatic test retries. Board actions wait for independently loaded column skeletons to disappear before measuring drag targets.

Final reports: playwright-report/task-status-api, task-status-ui, task-status-view-regression-api, task-status-ui-keyboard and task-status-ui-keyboard-repeat. All five report privacy scans passed. A read-only cleanup audit found zero active generated users/teams/projects/tasks among 139 recent teams, 139 projects and 229 retained tasks; its session was revoked. Static/workflow checks passed. No application code changed. The pending-save request-arrival race is resolved in automation (FRAMEWORK-006); earlier keyboard intermittency remains an unconfirmed investigation (NOTE-003), with four post-resume passes and no claimed application fix. Full evidence and deferred scope are in docs/TEST_PLAN.md. Stop here for the user's status commit before archival.

## Task archival checkpoint

Task Archival API/UI is complete on feature/task-automation after status commit e09775d: **26 API + 9 Chromium UI scenarios passed on 2026-11-29**, with zero retries/skips. Stop for the user's archive commit before the final Tasks review.

```powershell
npm run test:task-archive:api
npm run test:task-archive:ui
npm run test:task-archive
```

The manual CI input task_checkpoint=archival selects the same checkpoint. TaskArchivePage composes TaskViewPage; taskArchiveFixtures reuses statusTask, initialTaskStatus and support-viewer options without creating a populated viewing catalog. assertTaskArchived validates an empty HTTP 204 using the status/body methods shared by API and browser responses. TasksClient already owns the scoped DELETE request. Existing response parsers and dependencies remain unchanged.

Archival records deletedAt/deletedBy and readOnly while preserving workflow status, public lifecycle dates, planning and assignments. Tests cover all six live states, repeat rejection, read-only writes, visibility filters, name reuse/numbering and unchanged siblings/active parents. Team OWNER/ADMIN membership is required; task assignment and global administration alone do not grant archival. Assignees/support cannot expose archived history, while global observers may read it. Demotion is checked through the same session. Parent cascades and cross-feature follow-ups remain deferred.

Browser scenarios cover page redirect, board-modal closure and refreshed filters, cancellation, reload/history, DONE/CANCELLED preservation, archived badges/disabled drag handles, role-based controls and simulated 503 recovery with a real gated retry. A normal combined run provisions seven disposable accounts. Five owner UI scenarios plus provisioning use six owner logins, within the default eight-per-identity window. Nearby runs share registration and cleanup/observer limits; honor server windows and use --max-failures=1 for diagnosis.

Final reports: playwright-report/task-archive-api and playwright-report/task-archive-ui. Static/workflow checks and both report privacy scans passed. A read-only audit found zero active generated users/teams/projects/tasks among 64 teams, 66 projects and 69 retained task records; its session was revoked. No new application defect was confirmed and no application code changed. Earlier suites were not rerun in this checkpoint; the final Tasks review remains next, after the user's commit. Full evidence and deferred scope are in docs/TEST_PLAN.md.

## Tasks: final review

Core Tasks coverage is complete on feature/task-automation, verified locally on 2026-11-29:

| Coverage                          | API | Chromium UI |
| --------------------------------- | --: | ----------: |
| Creation                          |  53 |          12 |
| Viewing/search                    |  42 |          10 |
| Details/assignments               |  52 |          10 |
| Workflow status/board movement    |  64 |          11 |
| Archival/read-only                |  26 |           9 |
| Regular USER team OWNER lifecycle |   1 |           — |
| Total                             | 238 |          52 |

All 290 scenarios passed with zero retries/skips in the final saved runs. The review adds one global USER/team OWNER lifecycle through a single session, keeping that owner unassigned so management rights cannot be confused with assignment rights. Existing per-endpoint coverage remains active. No application source or dependency changed. Ready for the user's final commit/PR review; stop before another feature milestone.

```powershell
npm run test:tasks:api
npm run test:task-creation:ui
npm run test:task-view:ui
# Honor the server authentication/registration window before continuing:
npm run test:task-update:ui
npm run test:task-status:ui
npm run test:task-archive:ui
```

Do not combine all Tasks UI files into one owner worker. Creation already uses two processes to stay within the default eight-login identity budget; separate commands give other checkpoints fresh owners. A complete review provisions 27 disposable registrations and uses shared cleanup/observer accounts across checkpoints, so stagger the groups above across server windows. No server limits or Playwright retries were relaxed. The new manual CI selection task_checkpoint=api-regression runs the complete Tasks API suite; a remote result is not implied by local verification.

Final report folders: playwright-report/tasks-review-api, tasks-review-creation-ui/form, tasks-review-creation-ui/workflow, tasks-review-view-ui, tasks-review-update-ui, tasks-review-status-ui and tasks-review-archive-ui. All seven privacy scans passed, and discovery preserved their files byte for byte. Static/workflow checks and existing task/page schema probes passed. A read-only audit found zero active generated users/teams/projects/tasks among 301 teams, 303 projects and 389 retained tasks; its session was revoked.

The keyboard target check passed after adding a post-pickup layout-stability wait in TaskStatusPage (FRAMEWORK-007). NOTE-003 retains its original failure evidence; no application fix is claimed. Teams BUG-001 and name-policy questions were not retested here. Deferred work includes parent cascades, task-dependent project completion, My Work, comments/activity, concurrency/load, elapsed/environment variants and other browser engines. No new feature, agent commit/push or PR creation was started. Full evidence is in docs/TEST_PLAN.md.
