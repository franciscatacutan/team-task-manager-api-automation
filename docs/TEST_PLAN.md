# Completed milestone: Core Tasks

Approved branch: feature/task-automation. Creation was committed as 297e5b8. Viewing was committed as 89764c7. Updates are committed as 7bff89c. Status is committed as e09775d. Archival is committed as a637ddb. Final Tasks review is complete; stop for the user's final commit/PR review before another feature milestone.

- [x] Create tasks - **53 API + 12 Chromium UI passed on 2026-11-29**; required fields, priorities, schedule, assignment/support, validation, membership permissions, numbering, persistence and browser form lifecycle. **Complete; stopped for the user's commit.**
- [x] View/find tasks - **42 API + 10 Chromium UI passed on 2026-11-29**; lists/details, search, populated filters, sorting, pagination and read permissions. **Complete; stopped for the user's commit.**
- [x] Update tasks - **52 API + 10 Chromium UI passed on 2026-11-29**; details, priority, planning dates, assignee/support, validation, rollback and permissions. **Complete; stopped for the user's commit.**
- [x] Change task status - **64 API + 11 Chromium UI passed on 2026-11-29**; complete transition matrix, lifecycle dates, permissions and board movement. **Complete; stopped for the user's commit.**
- [x] Archive tasks - **26 API + 9 Chromium UI passed on 2026-11-29**; archival, retained workflow/history, read-only writes, visibility and permissions. **Complete; stopped for the user's commit.**
- [x] Final Tasks review - **238 API + 52 Chromium UI passed on 2026-11-29**; full regression, USER-owner lifecycle, quality/privacy/cleanup and documentation. **Core milestone complete; stopped for the user's final commit/PR review.**

## Final Tasks review

All **290 unique scenarios passed: 238 API + 52 Chromium UI**, with zero retries/skips in the final saved runs. API ran as one batch. UI creation ran in its established form/workflow processes (4 + 8); viewing, updates, status and archival ran separately (10/10/11/9) with fresh disposable owners. This verifies core Tasks locally against API http://localhost:8080 and frontend http://localhost:5173. It does not establish remote CI or a fresh full Auth/Teams/Projects regression.

| Coverage                          | API | Chromium UI |
| --------------------------------- | --: | ----------: |
| Creation                          |  53 |          12 |
| Viewing/search                    |  42 |          10 |
| Details/assignments               |  52 |          10 |
| Workflow status/board movement    |  64 |          11 |
| Archival/read-only                |  26 |           9 |
| Regular USER team OWNER lifecycle |   1 |           — |
| Total                             | 238 |          52 |

The review adds tests/api/tasks/owner-lifecycle.spec.ts: a disposable global USER becomes team OWNER, remains unassigned, and creates, reads, edits, reassigns, starts, completes, reopens, filters and archives a task through the same session. Ownership cleanup authority is enrolled before assertions and existing TaskData still captures the task before scenario validation. This complements the per-endpoint role cases with a continuous lifecycle. Existing clients, fixtures, runtime parsers and application behavior are unchanged.

New command: npm run test:tasks:api. Manual CI input task_checkpoint=api-regression selects it. Workflow YAML, selection and command validation passed locally. TypeScript, ESLint, formatting and diff checks passed. Existing runtime-schema probes accepted two valid task examples and rejected nine malformed ones; they also accepted three valid collection examples and rejected seven malformed ones. No skipped/focused tests or fixed sleeps were found in Tasks specs/page objects.

Authentication budgets were retained. API, creation UI and viewing UI ran in the first window; update/status/archive UI ran after the five-minute window reset. A normal complete review provisions 27 disposable registrations and uses shared cleanup/observer logins beyond one window's budget, so fresh owners alone do not make immediate full reruns safe. The first window's saved report start anchors the external pause; no sleeps or automatic retries were added to tests.

Final report folders: playwright-report/tasks-review-api, tasks-review-creation-ui/form, tasks-review-creation-ui/workflow, tasks-review-view-ui, tasks-review-update-ui, tasks-review-status-ui and tasks-review-archive-ui. All seven embedded datasets passed configured-secret, generated-password and JWT scans. API/UI discovery preserved all seven saved report files byte for byte. These review reports are the current Tasks evidence; prior checkpoint results below remain historical.

The earlier keyboard investigation NOTE-003 recurred during this review. Failure geometry showed native horizontal scrolling with an unchanged drag transform. TaskStatusPage.pickUp now waits for stable post-activation layout before the next key (FRAMEWORK-007). The targeted check and complete status suite passed after this automation-only change. The pre-change failure report is retained as playwright-report/tasks-review-keyboard-before; targeted verification is tasks-review-keyboard-check. Both diagnostic reports also passed privacy scans. No application fix or proven deeper root cause is claimed; monitoring remains appropriate. Teams BUG-001 and name-policy questions NOTE-001/NOTE-002 remain outside this Tasks review. No new application defect was confirmed. No application source or dependency changed.

Read-only cleanup audit: zero active generated users, recent automation teams, projects or tasks; inspected 301 teams, 303 projects and 389 retained tasks created during the review. Audit session revoked. No agent commit, push, merge or PR creation. Ready for the user's final commit/PR review. Suggested PR title: Add Tasks API and UI automation. Stop before another feature milestone.

Graphify refreshed successfully: 737 nodes, 2079 edges and 34 communities across 115 indexed code files. TaskStatusPage includes the new pickup action. The single new owner-lifecycle spec was marked intent-to-add for tracked-file discovery; no content was staged for a commit and no commit/push was performed.

Deferred follow-ups: parent team/project task cascades; task-dependent project-completion confirmation and changing counts; My Work; comments/activity feeds and attribution; concurrency/load, elapsed-session/environment variants and additional browser engines. The Task DTO does not expose completedBy or statusChangedAt; those fields are not claimed as verified. These are separate work, not implied coverage of the 290 scenarios.

## Task archival checkpoint

Verification: all 35 new scenarios passed in the final saved runs: 26 API + 9 Chromium UI, with zero retries/skips. Reports: playwright-report/task-archive-api and playwright-report/task-archive-ui. Both embedded HTML report datasets passed configured-secret, generated-password and JWT scans. Type checking, lint, formatting, workflow YAML and manual task_checkpoint=archival selection/commands passed locally. No remote CI execution is claimed. Earlier creation/view/update/status suites were not rerun here; the final Tasks review remains a separate checkpoint.

API coverage verifies empty HTTP 204, archival timestamp/actor, retention of every public identity/planning/assignment/workflow field across all six live states, active/archived/all filters, rejected edits/status/assignment/support writes, repeated archive rejection, name reuse with monotonic numbering, unchanged siblings and active parent project/team. USER team OWNER/ADMIN can archive; assignees, support, unassigned members, nonmembers and global observers cannot. Demotion immediately revokes archival and archived-history access through the same session. Regular assignee/support histories remain hidden even with ALL/DELETED filters; both global-role history checks use an actor observing another owner's team. Unknown/wrong scopes and unauthenticated attempts preserve the original task.

UI coverage verifies cancellation, task-page redirect, modal closure without leaving the board, active-list/card exclusion, archived list/board badges and disabled drag handles, reloadable read-only details, DONE/CANCELLED lifecycle retention, team-admin attribution, regular assignee/support history denial and global-observer read-only access. A simulated initial 503 leaves the confirmation open and data unchanged; its real DELETE retry is gated while controls reject dismissal and duplicate input. The gate is always released in finally. Bounded request-counter polling synchronizes the pending check; no fixed sleeps or Playwright retries were added.

TaskArchivePage composes TaskViewPage and owns confirmation locators/actions. taskArchiveFixtures reuses the persisted statusTask seed and disposable project/account lifecycle from taskStatusFixtures; initialTaskStatus and statusAsSupport remain reusable options. assertTaskArchived accepts only the response status/body methods needed to validate both API and browser responses. TasksClient already owned DELETE; only its archival documentation changed. No existing response parser, dependency, application behavior or cleanup policy changed. Child tasks are archived before projects and teams, including after ownership handoff.

Read-only cleanup audit: zero active generated users, recent automation teams, projects or tasks; inspected 64 teams, 66 projects and 69 retained task records created since the archival fixture was introduced. Audit session revoked. No new application defect was confirmed. Teams BUG-001 and the earlier keyboard investigation NOTE-003 were not retested here. No application source, agent commit, push or PR creation. Stop before the final Tasks review.

Graphify refreshed successfully: 734 nodes, 2062 edges and 33 communities. TaskArchivePage is present in the refreshed graph. Only the four new source/test files were marked intent-to-add for tracked-file indexing; no content was staged for a commit and no commit/push was performed.

Deferred: parent project/team archival cascades, task-dependent project completion/count changes, My Work, comments/activity attribution and feeds, concurrency/load, elapsed-session/environment variants and other browser engines. Archival retains business status; legacy DELETED is not a newly written workflow value. The public Task DTO still does not expose completedBy or statusChangedAt, so those fields are not claimed as verified.

## Task status checkpoint

Verification: all 75 new scenarios passed in the final saved runs: 64 API + 11 Chromium UI, with zero retries/skips. All 42 existing viewing API scenarios also passed after the shared status-client change. The keyboard scenario passed a targeted run, the full suite, and two additional fresh-worker repetitions. Reports: playwright-report/task-status-api, task-status-ui, task-status-view-regression-api, task-status-ui-keyboard and task-status-ui-keyboard-repeat. All five embedded report datasets passed configured-secret, generated-password and JWT scans. Workflow YAML, task_checkpoint=status selection and npm commands were validated locally; no remote CI execution is claimed.

The API suite covers all 36 ordered pairs across the six live statuses (19 allowed, six same-state conflicts and 11 forbidden), first-start preservation, completion/reopening, filters, malformed payloads, case folding, archived/unknown/wrong scopes and permissions. USER team OWNER/ADMIN, assignee and support may move status; unassigned members, nonmembers and global observers cannot. Same-session removal/reassignment/demotion checks distinguish management rights from assignment rights. Rejected requests must preserve a fresh persisted task snapshot.

Browser scenarios cover selector choices, terminal cancellation, lifecycle dates, keyboard cancellation/confirmation, pointer movement, filtered modal/list/board coherence, server-error recovery with a real retry, pending movement locking, archived read-only state and role-based editors/handles. Board columns load independently; actions wait for their loading skeletons to disappear before measuring destinations. No Playwright retries or fixed sleeps are added.

TaskStatusPage composes TaskViewPage. taskStatusFixtures extends the existing disposable update fixture with initialTaskStatus, statusTask and a support viewer option. TasksClient preserves the typed status helper and delegates to a raw payload method for invalid-wire tests. All 42 existing viewing API scenarios passed again because their catalog uses that helper. TaskData still archives child tasks before projects/teams and cleans all owned project tasks after renames.

The public task DTO exposes actualStartDate, actualCompletionDate and lastActivityAt, which are checked. completedBy and statusChangedAt are not exposed by this DTO; attribution/history verification is deferred. Legacy DELETED cannot be seeded as a source through the public workflow, but is covered as a rejected target. Standalone archival, parent cascades, My Work, comments/activity feeds, task-dependent project completion, concurrency, other engines and environment/timing variants remain later work. Application code is unchanged.

Development checks corrected a pending-save assertion race: the board sets pending feedback before its deferred PATCH callback reaches the intercepting route. The test now polls for request arrival before attempting duplicate keyboard input, while retaining strict one-request and persisted-state assertions (FRAMEWORK-006). A missing diagnostic fixture parameter was also corrected and type checking rerun. Earlier keyboard target failures remain an unconfirmed timing investigation (NOTE-003), not a claimed application fix. Four post-resume keyboard executions passed without retries or fixed sleeps; geometry-only failure diagnostics remain available. Earlier diagnostic restarts hit authentication/registration limits; server protections were retained and verification resumed after their window reset.

Read-only cleanup audit: zero active generated users, recent automation teams, projects or tasks; inspected 139 teams, 139 projects and 229 retained tasks across these development and regression runs. Audit session revoked. Application source, dependencies and shared assertions are unchanged. No new application defect was confirmed; BUG-001 remains outside this checkpoint. No agent commit, push or PR creation. Stop before standalone Task Archival.

Graphify refreshed successfully: 711 nodes, 1994 edges and 21 communities. The four new source/test files were marked intent-to-add solely for tracked-file indexing; no content was staged for a commit and no commit/push was performed.

## Task update checkpoint

Verification: all 62 new scenarios passed in the final saved runs: 52 API and 10 Chromium UI, with zero retries or skips. Reports: playwright-report/task-update-api and playwright-report/task-update-ui. Type checking, lint and formatting checks passed. Workflow YAML parsing and the manual task_checkpoint=updating selection/commands were validated locally; no remote CI execution is claimed. Both embedded HTML report datasets passed configured-secret, generated-password and JWT scans. Existing creation/viewing suites were not rerun in this checkpoint; their earlier results below are historical evidence.

Details coverage includes trimmed names/descriptions, length boundaries, duplicate task names, priority enums, calendar/legacy timestamp planning, inclusive dates, omitted/null preservation, empty description clearing, no-op behavior, and full persisted rollback of rejected mixed-field patches. Assignment coverage includes replacing assignee/support, promoting support with automatic support clearing, optional support removal, idempotence and rejected nonmember/removed/archived targets. Permissions cover USER team OWNER/ADMIN, regular assignee/support, nonmembers, global observers, unauthenticated callers and immediate demotion through the same session. Unknown/wrong scopes and archived tasks retain unchanged history after rejected writes.

UI coverage includes inline editing/clearing, cancellation, required/length validation, priority/date pickers, inclusive scheduling, searched assignment choices, duplicate-person exclusion, support clearing, reload/list persistence, simulated failure with real retry, pending-save locking and permission-based editor visibility. No status transition is performed by these update scenarios; task status and lifecycle identity are checked as preserved. Archival is used only to prepare read-only data and for fixture cleanup; standalone archive workflows and parent cascades remain later scope.

taskUpdateFixtures obtains a fresh persisted editableTask before comparison, avoiding create-response/database timestamp precision differences. editSupportId supplies the second disposable member. TaskUpdatePage composes TaskViewPage for shared detail locators/navigation and adds focused editor actions. TasksClient adds details and assignment endpoints; UpdateTaskPayload models omitted/null wire values. Existing TaskData still owns all tasks within each disposable project, including records renamed to one character. No dependency, shared assertion or application behavior changed.

Graphify refreshed successfully: 679 nodes, 1894 edges and 29 communities. The four new source/test files were marked intent-to-add solely for indexing; no commit or push was performed.

Read-only cleanup audit: zero active generated users, recent automation teams, projects or tasks; inspected 63 teams, 63 projects and 64 retained tasks from these runs. Audit session revoked. No new application defect was confirmed, and no application source was changed. Status transitions/board movement, standalone archival and cascades, My Work, comments/activity, project-completion follow-ups, profile/timing variants, other browser engines and concurrency remain later work. No agent commit, push or PR creation. Stop before the Task Status checkpoint.

## Task viewing checkpoint

Verification: all 52 new scenarios passed in the final saved runs: 42 API and 10 Chromium UI, with zero retries/skips. The existing 53 creation API cases also passed after the shared collection-parser/client changes. Reports: playwright-report/task-view-api, playwright-report/task-view-ui and playwright-report/task-view-creation-regression-api. Static checks, workflow YAML parsing and manual viewing selection validation passed. Three valid collection shapes were accepted and seven malformed page shapes rejected in a synthetic contract probe. All three embedded report datasets passed configured-secret, generated-password and JWT scans.

The catalog deliberately populates TODO/IN_PROGRESS/DONE/ON_HOLD and all four priorities. Date seeds use a fixed past and a future year relative to execution so overdue checks do not depend on a particular planning timezone or eventually become past-due themselves. API checks cover exact sets, escaped literal search characters, OR within filters/AND across dimensions, severity sorting, pagination/all=true, distinct assignee choices and current-membership visibility. UI checks cover list/board/modal/direct-page views, incremental column loading, filters/assignee persistence, unavailable/read-error recovery and archived read-only metadata.

Development checks corrected relative row-locator scope and limited editor-absence assertions to the task Details section. Missing-task investigation observed repeated 404 reads in the shared breadcrumb/detail query; terminal unavailable/error assertions now allow its bounded read-retry lifecycle (15 seconds). The scenario exercising three independent error cycles has a local 45-second limit. Expected states and privacy assertions remain strict; Playwright retries remain zero. Failure diagnostics retain only public request path/status pairs, excluding query values, headers and bodies. No new application defect was confirmed; no application fix was made.

Graphify refreshed successfully: 643 nodes, 1790 edges and 19 communities. The four new source/test files were marked intent-to-add for indexing only; no commit or push was performed.

Read-only cleanup audit: zero active generated users, recent automation teams, projects or tasks. Inspected 129 teams, 130 projects and 282 retained tasks created during this checkpoint's development/regression runs; audit session revoked. Read mutations only prepare catalog states/archived history or clean owned records. No standalone update, assignment, status-transition or archival workflow coverage was started. My Work, comments/activity, board movement, parent archival cascades, project-completion follow-ups, timing/profile variants, other engines and concurrency remain later scope. No agent commit, push or PR creation occurred in viewing. The user subsequently committed viewing as 89764c7; update verification is recorded above.

## Task creation checkpoint (committed)

Creation uses GET/list as persistence oracles and DELETE solely for owned fixture teardown. Separate projects are created for each test; TaskData owns their entire task collection and archives children before ProjectData/TeamData tear down parents. UI execution is split into two fresh-worker processes because nine owner UI scenarios plus provisioning exceed the app's default eight-login identity budget. Each process saves its own report; registration limits are unchanged.

Creation verification: all 65 unique scenarios passed in the final saved runs, with zero retries or skips. API: 53 in one batch; UI: 4 form cases and 8 workflow/permission cases in two processes. Saved reports: playwright-report/task-creation-api, playwright-report/task-creation-ui/form and playwright-report/task-creation-ui/workflow. Static checks and workflow YAML parsing passed. A synthetic runtime-contract probe accepted two valid shapes and rejected nine malformed shapes, including array-valued status/priority. All three embedded HTML report datasets passed configured-secret, generated-password and JWT scans.

Read-only cleanup audit: zero active generated users, recent automation teams, projects or tasks; inspected 183 teams, 185 projects and 70 retained tasks from this checkpoint's development runs. The audit session was revoked. Earlier development runs exposed closing-popover synchronization and a cross-team cleanup actor error; tests now wait for the calendar/member picker to close and use a separately owned ProjectData for the other owner's project. Authentication/registration rate limits interrupted diagnostic reruns; limits were left intact and the final runs passed after their window reset. No new application defect was confirmed; BUG-001 remains outside this checkpoint.

Graphify refreshed successfully: 615 nodes, 1698 edges and 20 communities. New source/test files were marked intent-to-add only so the tracked-file index could include them; no commit or push was performed.

Creation and viewing are committed; details/assignment updates are now verified above. Status transitions, archival behavior, comments/activity, task-dependent Project follow-ups, elapsed/profile variants, additional engines and concurrency remain later scope. Read/list/archive used here are persistence or cleanup support. No application source, commit, push or PR was changed/created by the agent. Creation was subsequently committed as 297e5b8; the user then approved View Tasks.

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
