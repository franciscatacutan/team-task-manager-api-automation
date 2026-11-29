# Current milestone: Projects

Approved local branch: feature/project-automation. The user created it and has not published it. Do not commit or push without explicit instruction.

1. [x] Create projects — 29 API + 9 UI passed on 2026-11-29; success, validation, dates, duplicates, permissions, scoped cleanup. **Complete; stopped for review/commit/push.**
2. [ ] View/find projects — lists, details, and search. **Next checkpoint; awaiting the user to continue.**
3. [ ] Update projects — edit details and validate changes.
4. [ ] Archive projects — archival and read-only behavior.
5. [ ] Projects review — regression checks, coverage gaps, documented bugs, and final PR checkpoint.

Each checkpoint ends with verification, docs/Graphify, a commit message, and a stop for the user's commit/push before continuing. No Tasks work belongs in this branch. Creation tests may use read/list calls as persistence oracles and the archive API for teardown; this does not complete the later browsing or archival checkpoints.

Verification: npm run check and focused API/UI execution passed with zero retries or skips. Report privacy checks passed. A read-only audit found zero active generated users/automation teams and zero active projects across 67 recent automation teams (20 project records inspected). Graphify refreshed. NOTE-002 records the name-validation difference; no new application defect confirmed. No application code changed, and no commit, push, or branch publication performed.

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
