# Project instructions

## Purpose and scope

This repository contains the Playwright and TypeScript API automation framework for Team Task Manager. Build reliable, maintainable tests that verify the application's agreed behavior.

Work in this checkout. Read related backend and shared infrastructure code when needed to understand contracts and tooling. Keep changes in other repositories within the user's requested scope.

## Git and publishing

- Do not commit, push, merge, or publish releases unless the user explicitly instructs you to do so.
- Permission to edit, test, or refresh Graphify does not imply permission to commit or push.
- Preserve existing user changes. Do not reset, discard, or overwrite unrelated work.

## Engineering standards

- Use clear organization, consistent naming, cohesive components, explicit interfaces, and appropriate separation of responsibilities.
- Prefer stable, maintained tools and language features supported by the project's runtime. Verify compatibility before introducing a dependency or changing its version.
- Design for reliability, security, useful diagnostics, and future maintenance. Keep complexity proportional to actual requirements; avoid speculative abstractions and unnecessary framework layers.
- Reuse established conventions when they serve the requirements. Existing code is context, not proof that a design is correct. Improve a boundary when there is a concrete need and explain material tradeoffs.
- Keep TypeScript types meaningful. Validate external responses at runtime where needed; a type annotation alone does not validate an API response.

## Clarification and recommendations

- Ask when uncertainty could materially affect architecture, requirements, expected API behavior, scope, or data. Inspect available source and documentation first when they can resolve the question.
- Resolve routine implementation choices using project conventions and engineering judgment. Explain meaningful assumptions without requiring approval for every small edit.
- For material recommendations, explain the problem, the recommended option, relevant alternatives, and their pros and cons. Distinguish required fixes from optional improvements.

## Planning and delivery

- Keep plans concise and organized by feature and reviewable milestone. For example: authentication, then login scenarios, registration scenarios, and session/logout scenarios.
- Under each milestone, give a short checklist of outcomes or scenarios. Avoid detailed implementation steps, file-by-file plans, and assertion mechanics unless the user asks for them.
- Complete and verify the agreed milestone, update relevant documentation and Graphify when needed, then summarize its status before moving to the next milestone.
- Treat a completed milestone as a commit/push review point. A plan that mentions committing or pushing is not authorization to perform either; wait for an explicit instruction.

- Before entering a different feature area, announce the boundary and confirm the branch with the user. Core Teams coverage is complete. The completed Projects branch was feature/project-automation. Creation, viewing, updates and archival are committed. Core Projects review is complete: 112 API + 35 UI scenarios passed with deferred cases documented. The user committed Tasks creation as 297e5b8 and approved View Tasks API/UI on feature/task-automation. Viewing is committed as 89764c7. The user approved Update Tasks API/UI (details, planning, priority and assignments) on feature/task-automation. Updates are committed as 7bff89c: 52 API + 10 UI passed. The user approved Task Status API/UI on feature/task-automation. Task Status is verified: 64 API + 11 UI passed, plus 42 viewing API regressions. Stop for the user's commit before archival. Track status and deferred cases in docs/TEST_PLAN.md.

## Architecture and organization

- Use responsibility-based boundaries: API clients encapsulate endpoints and HTTP request details; fixtures manage test dependencies, authentication context, setup, and teardown; specs describe scenarios and expected outcomes.
- Keep shared transport concerns in the base client and resource-specific behavior in resource clients. Avoid duplicating URLs, header construction, authentication handling, or request mechanics across specs.
- Keep assertions visible in specs when they explain the scenario. Extract reusable response checks when they improve consistency and readability.
- Use focused factories or builders for test data when variation and reuse justify them. Avoid generic helpers that hide important behavior or introduce indirection without benefit.
- Treat the current client-fixture-test structure as a starting point. Evolve it when requirements justify a clearer design, explaining the benefit and migration impact. Do not preserve a flawed design merely for consistency.

## API contracts and test quality

- Establish expected behavior from agreed requirements, API documentation, and current backend implementation. Flag contradictions rather than silently treating existing behavior as the intended contract.
- Cover meaningful success, validation, authorization, ownership, and boundary cases according to the endpoint's behavior and risk. Avoid repetitive cases that prove the same thing without added value.
- Assert relevant status codes, response data, and side effects. Accept multiple outcomes only when the contract explicitly permits them.
- Do not weaken assertions, skip tests, increase retries, or change expected results solely to obtain a passing suite. Investigate whether a failure belongs to the application, framework, environment, or test.
- Avoid fixed sleeps. Where behavior is asynchronous, use bounded polling tied to the expected outcome.
- Keep tests independent of execution order and safe for the configured worker model. Do not rely on mutable shared state between scenarios.
- Use unique, disposable records for mutation tests. Clean up created data even after failures and surface unexpected cleanup failures without hiding the original test failure.
- Avoid mutating shared role accounts for scenario-specific tests. Make token caching and invalidation consistent with session expiry and revocation behavior.
- Report application defects clearly. Do not change application behavior merely to make an automation assertion pass.
- Record discovered application bugs in docs/BUGS.md with reproduction steps, expected/actual behavior, status, and test evidence. Separate confirmed defects from requirements questions.
- Keep application fixes outside automation work unless the user explicitly authorizes them. Preserve regression assertions for known bugs; do not skip or weaken them to obtain a green run.

## Configuration and sensitive data

- Keep real credentials, tokens, and private environment values out of tracked files, console output, traces, and reports. Redact sensitive request and response fields in diagnostic helpers.
- Keep environment variable names and URL conventions consistent across configuration, clients, examples, documentation, and CI.
- Validate required configuration with actionable errors. Parse boolean and numeric settings explicitly.
- Run state-changing tests against the intended development or test environment. If the target or impact is unclear, clarify it before execution.

## Graphify workflow

- Use the existing local-graphify connection to locate relevant symbols and relationships. Set project_path to /data/team-task-manager-api-automation for this repository.
- Confirm Graphify findings against current source before editing or making claims about runtime behavior. The graph is a snapshot and does not fully model every Playwright test or configuration construct.
- Refresh after meaningful changes to indexed source or tests with npm run graphify:index. Docker Desktop must be running, with shared-infrastructure available as a sibling checkout for this npm script.
- Only Git-tracked files enter the index. New files must be staged before they can be indexed; a commit is not required. Do not stage unrelated files to refresh the graph.
- Environment files, generated reports, dependencies, and test results must remain outside the index. Generated graph artifacts belong in the shared infrastructure repository's ignored data directory.
- If Graphify is unavailable or stale, explain the limitation and use direct source inspection to continue when possible.

## Verification and reporting

- Keep the README and relevant documentation aligned with changes to setup, commands, configuration, structure, and workflows.
- Use npm and the existing package scripts. Run npm run check for TypeScript, lint, and format verification. Relevant execution commands include npm run test:api, npm run test:ui, npm run test:interactive, npm run report, and npm run graphify:index.
- Run the smallest meaningful set of checks for the change, then broaden when cross-cutting changes or failures warrant it. Documentation-only changes do not require API execution.
- Do not treat Playwright execution as proof of TypeScript type correctness. Use an available type-checking tool when relevant, and report if the project lacks one.
- Report what changed, why, the checks actually run, their outcomes, and any unresolved limitations. Never describe an unexecuted check as passing.
- Keep changes focused. Avoid unrelated refactoring, dependency upgrades, or framework replacement.

## Current checkpoint status

Create Tasks API/UI is committed as 297e5b8: 53 API + 12 UI scenarios passed. View Tasks API/UI is complete on feature/task-automation: 42 API + 10 UI passed; all 53 creation API regression scenarios also passed. Viewing is committed as 89764c7. Update Tasks API/UI is complete: 52 API + 10 UI passed with no retries/skips. Cover details, priority, planning dates, assignee/support and permissions; status transitions, archival workflows and cross-feature follow-ups stay separate. The user committed updates as 7bff89c and approved Task Status API/UI. Task Status API/UI is complete: 64 API + 11 UI passed, plus 42 viewing API regressions; final runs have zero retries/skips. Static/workflow checks, report privacy and scoped cleanup passed. Stop for the user's commit before archival. Evidence, commands and deferred scope are in docs/TEST_PLAN.md and README.md.
