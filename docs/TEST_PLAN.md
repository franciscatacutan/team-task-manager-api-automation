# Current milestone: Projects

Approved local branch: feature/project-automation. The user committed project creation as cb00a19. The current approved checkpoint is viewing/finding with API and UI together, then a stop before updates. The user handles commits/pushes.

1. [x] Create projects — 29 API + 9 UI passed on 2026-11-29; success, validation, dates, duplicates, permissions, scoped cleanup. **Complete; stopped for review/commit/push.**
2. [x] View/find projects — 22 API + 9 UI passed on 2026-11-29; lists, details, search, filters, sorting, pagination, and read permissions. **Complete; stopped for the user's commit.**
3. [ ] Update projects — edit details, planning dates and status, with validation and permissions. **Next; awaiting the user to continue after the viewing commit.**
4. [ ] Archive projects — archival and read-only behavior.
5. [ ] Projects review — regression checks, coverage gaps, documented bugs, and final PR checkpoint.

Each checkpoint ends with verification, docs/Graphify, a commit message, and a stop for the user's commit/push before continuing. No Tasks work belongs in this branch. Creation uses read/list calls as persistence oracles. Viewing prepares archived records for visibility/read-policy checks. Neither completes the later archive confirmation/write-restriction workflow.

Creation verification: npm run check and focused API/UI execution passed with zero retries or skips. Report privacy checks passed. A read-only audit found zero active generated users/automation teams and zero active projects across 67 recent automation teams (20 project records inspected). Graphify refreshed. NOTE-002 records the name-validation difference; no new application defect confirmed. No application code changed in that checkpoint; the user subsequently committed it.

Viewing verification: 22 API + 9 UI passed, with the 29 creation API scenarios also passing again (51 API in that report). Zero test retries/skips. Static checks, workflow YAML validation, report privacy checks and Graphify refresh completed. Read-only audit: zero active generated users/teams and zero active projects among 163 records across 132 recent automation teams. No new application defect confirmed. No application code changed; no commit, push or publication performed by the agent. Populated ON_HOLD/COMPLETED filters, activity/Insights/operational logs, and Tasks remain outside this checkpoint.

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
