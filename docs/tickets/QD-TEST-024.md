# QD-TEST-024: Browser test: snapshot and branch workflow on the real page

**Version:** 6.1
**Phase:** test coverage (browser)
**Status:** done, pending review

## 1. Problem being addressed

QD-TEST-010 checks the snapshot and branch rules with pure functions in Node. The page itself is not checked: nothing presses the scene button, opens the Log, restores or branches from a card, switches between lines, or reads the lane view. The owner has also decided that no branch is ever deleted, so the delete-branch action is out of scope for these checks.

## 2. Expected outcome

A Playwright test in headless Chromium, run on the real `index.html` (and `viewer.html` for the lane view), with a new browser profile and outside network blocked. It checks, through the app's own controls and data:

- A: each press of the scene button (a snapshot) adds a scene; the Log shows one card per scene, and each scene's sheet is the sheet at that moment.
- B: restoring snapshot 1 brings back its drawing; the other snapshots and the saved recording read the same as before.
- C: a branch made from step 2 is a new line that starts with step 2's drawing.
- D: drawing on the branch adds to the branch only; the main line's drawing and recordings are unchanged.
- E: switching to the main line and to the branch in the Log shows each one's own drawing.
- F: the branch keeps its parent (main line) and its fork step (2), in the data and in the Log's address (0.2).
- G: the lane view in `viewer.html` shows the main line as 0 and the branch under it as 0.2.
- H: no page errors.

A WAIT line is printed, with the reason, where a control or view is not reachable. A WAIT is not a failure.

## 3. Files or components likely affected

- `tests/browser-snapshot-branch.js` (new): the browser test.
- `docs/tickets/QD-TEST-024.md` (new): this ticket.
- No app file changed.
- Not touched, as asked: `tools/test-all.js`, `index.html`, `sketch/app/changelog.js`, `docs/conversation-v6.1.md`, `docs/test-report/`, `docs/code-map/`. No `package.json`.

## 4. Dependencies

- Playwright, installed globally in this container. The test skips with a `skip:` line when it is missing.
- The ticket format and the Playwright pattern follow QD-TEST-020 and `tests/browser-tools-mouse.js`. Both are on `claude/epic-pascal-7dlk9m`, not on this worktree's base, so they were read from that ref.

## 5. Implementation instructions

1. Snapshot: the scene button `#sceneBtn` (`sketch/app/rail.js`, `newScene` in `sketch/app/recording.js`). A snapshot is a scene (`SK.segment`, `sketch/core.js`). Its sheet is `SK.stateAt(recording, scene.end)`.
2. Recording: a pen drag starts a take (`ensureTake`). Holding `#sceneBtn` for about 650 ms stops it (`rail.js`), and the take is saved to `sessions`.
3. Log: `[data-act="log"]` opens it (`openPanel`, `sketch/app/panels.js`). Scene cards are `#logStrip .track.current .card[data-step]`. A click on a card opens it; its chips are Restore, Branch, GIF and Delete (`sceneCard` in `sketch/app/log.js`). Only Restore and Branch are used. Restore calls `commitReplace` (`sketch/app/changes.js`). Branch calls `branchFrom` (`sketch/app/branches.js`), which closes the Log.
4. Lines: a track's header opens another line (`trackFor` in `sketch/app/log.js`). Tracks carry `data-lane`, `data-parent` and `data-fork`.
5. Data: `window.__sketch.state()` gives the open detail and its recordings. Saved records are read with `SK.DB.get` and `SK.DB.sessionsOf`. The test waits 700 ms after a change, for the 400 ms save.
6. Lane view: `viewer.html#<main id>` lists its lanes as `section.track` in `#vMain`, with `.addr` labels from `SK.laneLabels` (`sketch/lanes.js`).
7. The delete-branch action (the Delete chip in `sketch/viewer.js`) is not pressed.
8. Run with `node tests/browser-snapshot-branch.js`. No file is written by the test, and its browser profile is new.

## 6. Tests required

The test is the deliverable. It has 25 checks, in the groups A to H above. One app check did not need a fix: every check passed on the current code.

Check that the test can fail: a scratch copy of the app had two changes. In `sketch/app/branches.js` the branch's parent was set to nothing (`d.parentId = null`). In `sketch/app/log.js` Restore used the sheet at the scene's start instead of its end. The test printed 5 FAIL lines (the restore drawing, the two-track check, the parent, the Log address and the lane view) and exited 1. The scratch copy was deleted.

## 7. Acceptance criteria

- All checks pass on the current code, with no WAIT line.
- A deliberate break in parent or restore makes the test fail, with exit code 1.
- No file in the repository is written by the test. Its browser profile is temporary.
- No app file is changed.
- The delete-branch action is not pressed.

## 8. Risks and possible regressions

- **Delete-branch action still in the code.** The owner decision (17 Dec) says the delete-branch action has been removed. In this worktree it is still there: the Delete chip on branch lanes in `sketch/viewer.js` (line 199) and `deleteLane` (line 329). The test does not use it. Removing it is a product change, so it was not made here. The owner should confirm which branch carries the removal.
- **Timing.** The test waits for fixed short delays (30 to 900 ms) after drags, the scene button and saves. A slow machine could make a step fail; the failure would show as a FAIL on the step that timed out, not as a WAIT.
- **Scene button flash.** The test waits 450 ms after each scene press, so the flash overlay does not catch the next drag.
- **Chromium only.** Touch and Apple Pencil input are not covered.
- **Viewer in the same profile.** The viewer check depends on `viewer.html` reading the same database as the app page in the same browser profile. If it lists no lanes, the check is a WAIT with that reason.
- **Mirrors.** The checks read the app's own functions (`SK.segment`, `SK.stateAt`, `SK.DB`), so they follow the app's rules rather than copies of them.

## Completion report

- **What changed:** added `tests/browser-snapshot-branch.js` and this ticket. No app file was changed.
- **Why:** QD-TEST-010 checks the snapshot and branch rules only in Node. Nothing checked them through the page.
- **Files affected:** `tests/browser-snapshot-branch.js` (new), `docs/tickets/QD-TEST-024.md` (new).
- **Tests added:** 25 checks in groups A to H.
- **Tests executed:** `node tests/browser-snapshot-branch.js` on the current code: 25 ok, 0 WAIT, 0 FAIL, exit 0. The same test against a scratch copy with a broken branch parent and a broken restore: 5 FAIL, exit 1. The scratch copy was deleted. `tools/test-all.js` was not run.
- **Results:** every check passed. The restore, the two lines, the branch's parent and fork, and the lane view read the app's saved data, not pixels.
- **App change:** none. No check failed because of the app.
- **Known limitations:** Chromium only; mouse input only; the delete-branch action is not covered (see section 8).
- **Recommended next ticket:** decide the delete-branch action (remove the Delete chip and `deleteLane` in `sketch/viewer.js`, or keep it), then add a check that it is absent or still works, as the owner decides.
