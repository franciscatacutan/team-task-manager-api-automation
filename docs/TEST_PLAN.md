# Current milestone: Projects

Approved local branch: feature/project-automation. The user committed creation as cb00a19, viewing as 571c5c1 and updates as 0f72285, then approved archival. Archive API/UI coverage is now complete; stop before final Projects review. The user handles commits/pushes.

1. [x] Create projects — 29 API + 9 UI passed on 2026-11-29; success, validation, dates, duplicates, permissions, scoped cleanup. **Complete; stopped for review/commit/push.**
2. [x] View/find projects — 22 API + 9 UI passed on 2026-11-29; lists, details, search, filters, sorting, pagination, and read permissions. **Complete; stopped for the user's commit.**
3. [x] Update projects — 44 API + 9 UI passed on 2026-11-29; details, planning dates, status transitions, validation and permissions. **Complete; stopped for the user's commit.**
4. [x] Archive projects — 16 API + 8 UI passed on 2026-11-29; confirmation, redirect, retained history, read-only behavior, recovery and permissions. **Complete; stopped for the user's commit.**
5. [ ] Projects review — regression checks, coverage gaps, documented bugs, and final PR checkpoint. **Next; awaiting the user to continue after the archive commit.**

Each checkpoint ends with verification, docs/Graphify, a commit message, and a stop for the user's commit/push before continuing. No Tasks work belongs in this branch. Creation uses read/list calls as persistence oracles. Viewing prepares archived records for visibility/read-policy checks. Archive confirmation and write restrictions are covered by checkpoint 4.

Creation verification: npm run check and focused API/UI execution passed with zero retries or skips. Report privacy checks passed. A read-only audit found zero active generated users/automation teams and zero active projects across 67 recent automation teams (20 project records inspected). Graphify refreshed. NOTE-002 records the name-validation difference; no new application defect confirmed. No application code changed in that checkpoint; the user subsequently committed it.

Viewing verification: 22 API + 9 UI passed, with the 29 creation API scenarios also passing again (51 API in that report). Zero test retries/skips. Static checks, workflow YAML validation, report privacy checks and Graphify refresh completed. Read-only audit: zero active generated users/teams and zero active projects among 163 records across 132 recent automation teams. No new application defect confirmed. No application code changed; no commit, push or publication performed by the agent. Populated ON_HOLD/COMPLETED filters were deferred from that checkpoint and are now covered by updates. Activity/Insights/operational logs and Tasks remain outside these checkpoints.

Update verification: 44 API + 9 UI passed. All project API specs passed after the cleanup change: 95 (29 creation + 22 viewing + 44 update), with zero test retries/skips. Static/workflow/report privacy checks passed and Graphify refreshed. Read-only cleanup audit: zero active generated users/teams and zero active projects among 304 records across 245 recent automation teams. FRAMEWORK-002 is resolved; no new application defect confirmed. No application code changed, and the agent did not commit/push. Completion warning/confirmation flows with open tasks and changing task counts remain deferred; current completion scenarios use empty projects.

Archive verification: 16 API + 8 UI passed, with zero test retries/skips. Static/workflow/report privacy checks passed and Graphify refreshed. Read-only audit: zero active generated users/teams and zero active projects among 143 records across 135 recent automation teams. No new application defect confirmed; no application code changed and no agent commit/push. The final Projects regression review remains pending. Task-dependent cascade checks, open-task completion confirmation, activity/Insights/operational logs and concurrency remain deferred.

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
