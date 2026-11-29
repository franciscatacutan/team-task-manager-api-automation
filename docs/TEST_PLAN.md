# Current milestone: Tasks

Approved branch: feature/task-automation. Creation was committed as 297e5b8. The user approved **View Tasks API + UI together** next. Stop for their commit before updates.

- [x] Create tasks - **53 API + 12 Chromium UI passed on 2026-11-29**; required fields, priorities, schedule, assignment/support, validation, membership permissions, numbering, persistence and browser form lifecycle. **Complete; stopped for the user's commit.**
- [x] View/find tasks - **42 API + 10 Chromium UI passed on 2026-11-29**; lists/details, search, populated filters, sorting, pagination and read permissions. **Complete; stopped for the user's commit.**
- [ ] Update tasks - not started.
- [ ] Change task status - not started.
- [ ] Archive tasks - not started.
- [ ] Final Tasks review - not started.

## Task viewing checkpoint

Verification: all 52 new scenarios passed in the final saved runs: 42 API and 10 Chromium UI, with zero retries/skips. The existing 53 creation API cases also passed after the shared collection-parser/client changes. Reports: playwright-report/task-view-api, playwright-report/task-view-ui and playwright-report/task-view-creation-regression-api. Static checks, workflow YAML parsing and manual viewing selection validation passed. Three valid collection shapes were accepted and seven malformed page shapes rejected in a synthetic contract probe. All three embedded report datasets passed configured-secret, generated-password and JWT scans.

The catalog deliberately populates TODO/IN_PROGRESS/DONE/ON_HOLD and all four priorities. Date seeds use a fixed past and a future year relative to execution so overdue checks do not depend on a particular planning timezone or eventually become past-due themselves. API checks cover exact sets, escaped literal search characters, OR within filters/AND across dimensions, severity sorting, pagination/all=true, distinct assignee choices and current-membership visibility. UI checks cover list/board/modal/direct-page views, incremental column loading, filters/assignee persistence, unavailable/read-error recovery and archived read-only metadata.

Development checks corrected relative row-locator scope and limited editor-absence assertions to the task Details section. Missing-task investigation observed repeated 404 reads in the shared breadcrumb/detail query; terminal unavailable/error assertions now allow its bounded read-retry lifecycle (15 seconds). The scenario exercising three independent error cycles has a local 45-second limit. Expected states and privacy assertions remain strict; Playwright retries remain zero. Failure diagnostics retain only public request path/status pairs, excluding query values, headers and bodies. No new application defect was confirmed; no application fix was made.

Graphify refreshed successfully: 643 nodes, 1790 edges and 19 communities. The four new source/test files were marked intent-to-add for indexing only; no commit or push was performed.

Read-only cleanup audit: zero active generated users, recent automation teams, projects or tasks. Inspected 129 teams, 130 projects and 282 retained tasks created during this checkpoint's development/regression runs; audit session revoked. Read mutations only prepare catalog states/archived history or clean owned records. No standalone update, assignment, status-transition or archival workflow coverage was started. My Work, comments/activity, board movement, parent archival cascades, project-completion follow-ups, timing/profile variants, other engines and concurrency remain later scope. No agent commit, push or PR creation. Stop before Update Tasks.

## Task creation checkpoint (committed)

Creation uses GET/list as persistence oracles and DELETE solely for owned fixture teardown. Separate projects are created for each test; TaskData owns their entire task collection and archives children before ProjectData/TeamData tear down parents. UI execution is split into two fresh-worker processes because nine owner UI scenarios plus provisioning exceed the app's default eight-login identity budget. Each process saves its own report; registration limits are unchanged.

Creation verification: all 65 unique scenarios passed in the final saved runs, with zero retries or skips. API: 53 in one batch; UI: 4 form cases and 8 workflow/permission cases in two processes. Saved reports: playwright-report/task-creation-api, playwright-report/task-creation-ui/form and playwright-report/task-creation-ui/workflow. Static checks and workflow YAML parsing passed. A synthetic runtime-contract probe accepted two valid shapes and rejected nine malformed shapes, including array-valued status/priority. All three embedded HTML report datasets passed configured-secret, generated-password and JWT scans.

Read-only cleanup audit: zero active generated users, recent automation teams, projects or tasks; inspected 183 teams, 185 projects and 70 retained tasks from this checkpoint's development runs. The audit session was revoked. Earlier development runs exposed closing-popover synchronization and a cross-team cleanup actor error; tests now wait for the calendar/member picker to close and use a separately owned ProjectData for the other owner's project. Authentication/registration rate limits interrupted diagnostic reruns; limits were left intact and the final runs passed after their window reset. No new application defect was confirmed; BUG-001 remains outside this checkpoint.

Graphify refreshed successfully: 615 nodes, 1698 edges and 20 communities. New source/test files were marked intent-to-add only so the tracked-file index could include them; no commit or push was performed.

Creation is committed and viewing is now complete as recorded above. Details/assignment updates, status transitions, archival behavior, comments/activity, task-dependent Project follow-ups, elapsed/profile variants, additional engines and concurrency remain later scope. Read/list/archive used here are persistence or cleanup support. No application source, commit, push or PR was changed/created by the agent. Creation was subsequently committed as 297e5b8; the user then approved View Tasks.

## Completed Projects milestone

# Completed milestone: Projects

Approved local branch: feature/project-automation. The user committed creation as cb00a19, viewing as 571c5c1 and updates as 0f72285, and archival as be1fcd8, then approved final Projects review. Core Projects review is complete; stop at the final user commit/PR checkpoint before any new feature milestone. The user handles commits/pushes.

1. [x] Create projects — 29 API + 9 UI passed on 2026-11-29; success, validation, dates, duplicates, permissions, scoped cleanup. **Complete; stopped for review/commit/push.**
2. [x] View/find projects — 22 API + 9 UI passed on 2026-11-29; lists, details, search, filters, sorting, pagination, and read permissions. **Complete; stopped for the user's commit.**
3. [x] Update projects — 44 API + 9 UI passed on 2026-11-29; details, planning dates, status transitions, validation and permissions. **Complete; stopped for the user's commit.**
4. [x] Archive projects — 16 API + 8 UI passed on 2026-11-29; confirmation, redirect, retained history, read-only behavior, recovery and permissions. **Complete; stopped for the user's commit.**
5. [x] Projects review — 112 API + 35 UI scenarios passed on 2026-11-29, including a new regular-USER/team-OWNER lifecycle check. Static checks, privacy, cleanup, docs and Graphify completed. **Core milestone complete; ready for the user's final commit/PR review.**

Each checkpoint ends with verification, docs/Graphify, a commit message, and a stop for the user's commit/push before continuing. No Tasks work belongs in this branch. Creation uses read/list calls as persistence oracles. Viewing prepares archived records for visibility/read-policy checks. Archive confirmation and write restrictions are covered by checkpoint 4.

Creation verification: npm run check and focused API/UI execution passed with zero retries or skips. Report privacy checks passed. A read-only audit found zero active generated users/automation teams and zero active projects across 67 recent automation teams (20 project records inspected). Graphify refreshed. NOTE-002 records the name-validation difference; no new application defect confirmed. No application code changed in that checkpoint; the user subsequently committed it.

Viewing verification: 22 API + 9 UI passed, with the 29 creation API scenarios also passing again (51 API in that report). Zero test retries/skips. Static checks, workflow YAML validation, report privacy checks and Graphify refresh completed. Read-only audit: zero active generated users/teams and zero active projects among 163 records across 132 recent automation teams. No new application defect confirmed. No application code changed; no commit, push or publication performed by the agent. Populated ON_HOLD/COMPLETED filters were deferred from that checkpoint and are now covered by updates. Activity/Insights/operational logs and Tasks remain outside these checkpoints.

Update verification: 44 API + 9 UI passed. All project API specs passed after the cleanup change: 95 (29 creation + 22 viewing + 44 update), with zero test retries/skips. Static/workflow/report privacy checks passed and Graphify refreshed. Read-only cleanup audit: zero active generated users/teams and zero active projects among 304 records across 245 recent automation teams. FRAMEWORK-002 is resolved; no new application defect confirmed. No application code changed, and the agent did not commit/push. Completion warning/confirmation flows with open tasks and changing task counts remain deferred; current completion scenarios use empty projects.

Archive verification: 16 API + 8 UI passed, with zero test retries/skips. Static/workflow/report privacy checks passed and Graphify refreshed. Read-only audit: zero active generated users/teams and zero active projects among 143 records across 135 recent automation teams. No new application defect confirmed; no application code changed and no agent commit/push. The final Projects regression review is completed below. Task-dependent cascade checks, open-task completion confirmation, activity/Insights/operational logs and concurrency remain deferred.

Final review: 147 unique scenarios passed (112 API in one final batch; UI creation/view/update/archive in separate batches: 9/9/9/8). Zero test retries/skips in the final saved runs. The original 111 API cases also passed before the owner-role gap was closed. Strict status-type validation was fixed and verified with two valid/seven malformed synthetic examples (FRAMEWORK-003). Discovery report retention was fixed with byte-for-byte preservation checks and all final Projects reports regenerated (FRAMEWORK-004). A reload/navigation timing issue was corrected using a visible project card and normal UI navigation; all nine update UI cases passed again (FRAMEWORK-005). Final reports: playwright-report/projects-review-api, projects-review-creation-ui, projects-review-view-ui, projects-review-update-ui, projects-review-archive-ui. Privacy scans passed across all five reports. Read-only audit: zero active generated users/teams and zero active projects among 384 records across 326 recent automation teams; audit session revoked. Static/workflow checks and Graphify refresh passed. No application code, agent commit/push or PR creation. Earlier historical Auth/Teams reports overwritten by discovery were not regenerated; those suites were not rerun here.

Core coverage totals:

| Scope                             | API | Chromium UI |
| --------------------------------- | --: | ----------: |
| Creation                          |  29 |           9 |
| Viewing                           |  22 |           9 |
| Updates/status                    |  44 |           9 |
| Archival                          |  16 |           8 |
| Regular-user team owner lifecycle |   1 |           — |
| Total                             | 112 |          35 |

Deferred follow-ups: task-dependent completion confirmation/count changes and archival cascades; project activity/Insights/operational logs; concurrency/load, elapsed sessions and environment-profile variants; additional browser engines. NOTE-002 remains a name-policy question; Teams BUG-001 remains open without a new verification here. Do not start these follow-ups or Tasks without the next approved milestone/branch. Suggested PR title: Add Projects API and UI automation. Intended base: develop. The user performs the final commit and PR.

## Previous milestone

# Completed milestone: Core Teams

Previous approved branch: feature/auth-client. Core Teams coverage was completed on 2026-11-29. Its stopping point was honored before the user approved the Projects branch above.

- [x] Team creation, viewing, editing, and archival — 30 API + 8 UI scenarios; BUG-001 remains open.
- [x] Adding/removing members — 31 API + 9 UI scenarios.
- [x] Changing existing member roles — 20 API + 8 UI scenarios.
- [x] Invitations — 21 API + 8 UI passed. Creation, pending lists, revocation, redemption, validation, and permissions.
- [x] Ownership transfer — 10 API + 6 UI passed; handoff, recovery, permissions, protected targets, and UI confirmation.
- [x] Final Teams checkpoint — all 45 new invitation/ownership scenarios passed; quality and report privacy checks passed, cleanup audit found zero active generated users/teams, docs and Graphify refreshed. BUG-001 was reconfirmed and stays failing. FRAMEWORK-001 was fixed in automation. Stopped before Projects/Tasks.

The user subsequently approved Projects on feature/project-automation. Tasks still require a separate feature/branch checkpoint.

This core Teams milestone does not include project/task-dependent archival cascades, Insights/operational logs, 24-hour elapsed invitation expiry, or concurrency/load testing. These remain explicit follow-up work rather than implied coverage. Application defects stay in docs/BUGS.md; do not fix them without authorization.
