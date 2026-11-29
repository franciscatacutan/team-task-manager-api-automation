# Application bug notes

Record observed application defects here, including reproduction steps, expected and actual behavior, and test evidence. Keep requirements questions separate from confirmed defects. Do not change the app, weaken failing assertions, skip tests, commit, or push without the user's explicit instruction.

## BUG-001 — Team archive does not return to the team list

- Status: Open; reproduced locally on 2026-11-28 and reconfirmed on 2026-11-29. Application fix not authorized; user requested bug notes only.
- Area: Team workspace / archive confirmation.
- Environment: API http://localhost:8080, frontend http://localhost:5173, Chromium.
- Reproduce: sign in as an ADMIN who owns a disposable team; open its workspace; choose Archive team; confirm Archive.
- Expected: archive succeeds and the browser returns to /teams. The frontend's DeleteTeam component explicitly requests this navigation in its success callback.
- Actual: the team is archived and becomes read-only, while the browser stays on /teams/{teamKey}.
- Impact: the intended navigation is lost; the user remains inside the archived workspace. API archival and owner access to archived history work.
- Evidence: tests/ui/teams/teams.spec.ts, scenario “archive confirmation can be canceled, then archives the team as read-only”. Its redirect assertion remains failing. Other checks continue using a soft assertion so active-list exclusion, archived read-only controls, and reload behavior are still verified.
- Final verification: 38 scenarios executed; 30 API and 7 UI passed, and only this UI redirect assertion failed. Zero retries or skips. Cleanup audit found zero active automation teams and generated accounts.
- Latest targeted verification: the archive redirect assertion failed again on 2026-11-29; its remaining archival checks ran. Report: playwright-report/teams-archive-check/index.html.
- Original milestone report: playwright-report/teams/index.html. Run npm run test:teams:ui -- --grep "archive confirmation".
- Investigation: DeleteTeamModal.tsx passes navigation through a per-call mutation callback; UseDeleteTeam.ts awaits cache invalidation in onSettled. The refreshed archived team removes the archive control. Component unmounting before the per-call callback is a plausible cause, not yet verified by an application fix.
- Application source: frontend/src/features/teams/components/DeleteTeamModal.tsx; frontend/src/features/teams/hooks/UseDeleteTeam.ts; frontend/src/common/query/queryCache.ts.

## NOTE-001 — Team name validation differs between API and UI

- Status: Requirements clarification; not classified as a confirmed defect.
- Observed contract: API CreateTeamRequest requires a nonblank name with maximum length 100. The UI createTeamSchema requires at least three characters and its input caps length at 100.
- Consequence: one- and two-character nonblank names meet the backend DTO constraints but fail the frontend schema. A three-space value passes the current frontend length check and receives a real 400 validation response from the API; the UI displays that error.
- Coverage: API required/blank/length scenarios and the UI validation scenario retain their respective current contracts. No minimum-length policy was added to the application.
- Decision needed before an app change: agree whether minimum length and trimming should be enforced consistently at both boundaries.

## FRAMEWORK-001 — Invitation credentials in navigation subtitles

- Status: Resolved locally on 2026-11-29; automation-framework issue, not an application change.
- Observed: the first invitation UI report retained two invitation URL credentials in Playwright step subtitles, which the existing reporter did not sanitize. These were generated local test links in an ignored report.
- Fix: sanitize public TestStep subtitles as well as titles, errors, output, and text attachments. Redact standalone 43-character invitation credentials after whole JWT redaction.
- Verification: a synthetic probe covers titles, subtitles, bare tokens, JWTs, output, and text attachments. All eight invitation UI tests passed again; their regenerated embedded HTML report data contains no configured secrets, generated passwords, JWTs, or unredacted opaque invite tokens. The prior report was replaced.
- Scope: only automation/reporting code changed. Nothing was committed, pushed, or published.

## NOTE-002 — Project name validation differs between API and UI

- Status: Requirements clarification; observed locally on 2026-11-29, not a confirmed defect.
- Observed contract: CreateProjectRequest accepts a nonblank name up to 100 characters. The UI createProjectSchema requires at least three characters and caps input length at 100.
- Consequence: one- and two-character names are accepted by the API and rejected by the UI. Three spaces pass the frontend length check but receive a real 400 response, displayed in the form.
- Coverage: tests/api/projects/create-project.spec.ts and tests/ui/projects/create-project.spec.ts retain their respective contracts. All 29 API and 9 UI creation scenarios passed; no application policy changed. Inline update coverage subsequently verified that editing accepts a trimmed one-character name; the three-character UI minimum applies to creation.
- Decision needed before an app change: agree whether minimum length and trimming should be consistent across both boundaries, as with NOTE-001.

## FRAMEWORK-002 — Renamed owned projects rejected during cleanup

- Status: Resolved locally on 2026-11-29; automation issue, not an application defect.
- Observed: a project renamed to X remained discoverable through its generated description, but teardown rejected its name even though the fixture had captured the exact creation key.
- Fix: accept already captured keys in the owning team's lookup results after renames. Unknown keys still require the fixture's name namespace; arbitrary records are not enrolled.
- Verification: all 95 project API scenarios and 9 update UI scenarios passed, including short-name editing and confirmed teardown. A read-only audit found no active generated users/teams or projects among 304 recent project records.

## FRAMEWORK-003 — Project status response coercion

- Status: Resolved locally on 2026-11-29; automation assertion issue.
- Observed: String(value.status) allowed an array such as ["ACTIVE"] to pass the status guard despite the response type requiring a string.
- Fix: require an actual string before checking supported status values.
- Verification: a synthetic probe accepted current/legacy string values and rejected seven malformed detail/page examples. All 112 project API scenarios passed after the fix.

## FRAMEWORK-004 — Default discovery output replaced saved reports

- Status: Resolved locally on 2026-11-29; automation/report-retention issue.
- Observed: a final-review --list command used the default playwright-report root and replaced prior saved report folders. The earlier test runs had passed, but their reports had to be regenerated. Earlier historical Auth/Teams report paths may also be absent; those suites were not rerun as part of Projects review.
- Fix: default HTML output now uses playwright-report/latest. PLAYWRIGHT_HTML_OUTPUT_DIR continues to select separate checkpoint folders. npm run report opens the latest subfolder.
- Verification: discovery produced latest/index.html while saved API and archive UI reports retained identical SHA-256 hashes. Missing final-review UI reports were regenerated in their dedicated folders before final privacy verification.

## FRAMEWORK-005 — Navigation before reloaded authentication completed

- Status: Resolved locally on 2026-11-29; test synchronization issue.
- Observed: the update-status scenario intermittently reached /login after a full list reload was immediately followed by another page.goto. The app refreshes authentication during bootstrap; interrupting that initialization is a likely trigger, not a confirmed application defect.
- Fix: wait for the project card after reload and open it with normal client-side navigation. The persisted Completed assertion remains unchanged; no retries or sleeps were added.
- Verification: all nine update UI scenarios passed after the change; the regenerated report passed its privacy scan. Application code was not changed.

## FRAMEWORK-006 — Pending board feedback precedes request interception

- Status: Resolved in automation on 2026-11-29.
- Observed: the board displays pending feedback and disables handles before its deferred movement callback reaches the intercepted PATCH. A synchronous counter assertion saw zero requests while the UI was already pending.
- Fix: bounded polling waits for exactly one intercepted request before duplicate keyboard input is attempted. The controlled request gate is always released in finally; persisted TODO is checked before release and IN_PROGRESS after confirmation.
- Verification: all 11 Task Status UI scenarios passed without retries/skips, including one-request pending locking and real recovery after a simulated 503. Report: playwright-report/task-status-ui. No application source changed.

## NOTE-003 — Earlier intermittent keyboard board target selection

- Status: Mitigated in automation during final Tasks review on 2026-11-29; monitor subsequent runs. No application defect or deeper root cause is confirmed.
- Scenario: tests/ui/tasks/task-status.spec.ts, keyboard board movement can be cancelled then confirmed with persisted status. Pick up a TODO task with Space, then press ArrowRight; the expected target is In Progress.
- Earlier observation: the live region sometimes remained Current status To Do and the expected target announcement timed out. One earlier geometry diagnostic passed. Independently loaded columns and sensor/layout timing were investigated; loading-placeholder and pickup-state waits were added, but no root cause was established.
- Earlier status-checkpoint evidence: four post-resume executions passed (one targeted, one in the complete 11-case suite, and two fresh-worker repetitions), with unchanged target/persistence assertions, zero Playwright retries and no fixed sleeps. Reports: playwright-report/task-status-ui, task-status-ui-keyboard and task-status-ui-keyboard-repeat. Earlier failed keyboard report folders were replaced by later verification runs.
- Follow-up: monitor subsequent runs; if it recurs, use the geometry-only task-board-geometry attachment to distinguish browser sensor readiness from application collision/scroll behavior. The test remains active and failure assertions are unchanged. No application fix or resolved root cause is claimed.
- Final review evidence: the failure recurred and its geometry showed native horizontal scrolling with an unchanged drag transform. The test now waits for stable post-pickup layout (FRAMEWORK-007); targeted and full status UI verification passed. Original failure: playwright-report/tasks-review-keyboard-before. Verification: tasks-review-keyboard-check and tasks-review-status-ui. Assertions remain unchanged and no application source was edited.

## FRAMEWORK-007 — Keyboard input before stable drag activation

- Status: Mitigated in automation on 2026-11-29.
- Evidence: the first ArrowRight sometimes caused native horizontal scrolling while the drag overlay transform stayed at zero. The board pickup state rendered, but the sensor defers keyboard-listener registration. This supports an activation-timing explanation; it does not prove every underlying timing cause.
- Change: TaskStatusPage.pickUp waits for post-activation layout stability using Playwright scrollIntoViewIfNeeded before the next key. The initial cancellation sequence and confirmed movement use the same action. No fixed sleep, event injection, automatic retry or weaker assertion was introduced.
- Verification: the targeted keyboard scenario and all 11 status UI cases passed after the change; the full review has 238 API + 52 UI passes with zero retries/skips in its final saved runs. The prior failure report is retained separately. No application fix is claimed; keep monitoring NOTE-003.
