# QD-TEST-010: Snapshots and branches are created, restored and kept apart

**Version:** 6.1 (no app change)
**Phase:** 1, tests for snapshots and branches (roadmap acceptance tests 2 and 3)
**Status:** done, pending review. One check fails on purpose (section 8).

## 1. Problem being addressed

A snapshot is a saved restore point: a scene of a recording, whose state is the sheet at the scene's end. A branch (a "lane") is a line of work that starts from a scene in another lane. The roadmap asks for two things: restoring a snapshot must not lose the other snapshots (acceptance test 2), and two branches must each stay independent and revisitable (acceptance test 3).

The existing tests cover parts of this. `tests/lanes.js` checks the labels, the families, the order, the time axis, scene removal, fork updates on delete, promotion on delete, and undo. `tests/versions.js` checks the ZIP file, embedded sources, restore-point planning and the file names. Neither checks the rules the roadmap asks for as a whole: that a snapshot holds the sheet at its moment, that a restore brings back exactly that sheet, that the other snapshots still read the same after one, that two branches made from one point keep only their own change, and that deleting a branch leaves the others alone.

## 2. Expected outcome

`tests/snapshots-branches.js`, a plain Node test with fixed inputs, that checks:

1. Creating a snapshot records the sheet at that moment.
2. Restoring an earlier snapshot brings back exactly that sheet.
3. The other snapshots still read the same after a restore.
4. Two branches made from the same point, each with a different change, each keep only their own change.
5. A branch keeps its parent and its fork point.
6. Deleting a branch changes no other branch's labels or contents.

## 3. Files or components likely affected

- `tests/snapshots-branches.js` (new): the Node test.
- `docs/tickets/QD-TEST-010.md` (this ticket, new).
- No app file changed.
- Not touched, as asked: `tools/test-all.js`, `index.html`, `sketch/app/changelog.js`, `docs/conversation-v6.1.md`, `docs/test-report/`, `docs/code-map/`, and no `package.json`.

## 4. Dependencies

- QD-P0-001 (the name-match method, section 5) and QD-TEST-002 (the ticket format).
- The roadmap documents (`docs/roadmap/phase-0-baseline.md`, `docs/planning/master-roadmap.md`) and the earlier tickets are not on the branch this ticket was written on. They were read from `claude/epic-pascal-7dlk9m`.
- The test loads `sketch/core.js` and `sketch/lanes.js` with `require`. Both are plain modules that work in Node, as `tests/lanes.js` does.

## 5. Implementation instructions

### Name-match before the test (step 1)

Each pure function in `sketch/core.js`, `sketch/lanes.js` and `sketch/versions.js` was matched by name against the test files, as QD-P0-001 does. This is a text match, so it is an upper bound.

| Function | Name in how many test files | Note |
|---|---|---|
| `SK.apply` | 0 | Not named in any test. Used by the new test. |
| `SK.stateAt` | 1 (`tests/sketch.js`) | Checks basic replay only, not snapshots. |
| `SK.segment` | 2 | Scene splitting. Snapshots (scenes) are the gap, not the splitting. |
| `SK.laneLabels`, `familyOf`, `laneOrder`, `laneOffsets` | 1 each (`lanes.js`) | Covered. Sibling deletion is not. |
| `SK.stepDeleteUpdates`, `promoteUpdates`, `removeScene` | 1 each (`lanes.js`) | Covered for the functions themselves, not for the rules in section 6. |
| `SK.pointPlan`, `pointName`, `versionFiles` | 1 each (`versions.js`) | Covered. Restore points are not checked against the sheet they hold. |

So every function is named by a test, but the rules that join them (snapshot = state at scene end, restore = replace with that state, branch = copy of that state with a parent and fork) are not checked together.

### Browser-only parts (step 2)

These run only in the page, and are not run by this test:

- **Restore chip** (`sketch/app/log.js` line 163): asks for confirmation, then calls `commitReplace(clone(SK.stateAt(s, m.end)))`. `commitReplace` (`sketch/app/changes.js` line 58) changes the page and the undo stack. The test mirrors the replace with `restoreItems()`, which uses the pure `SK.apply`.
- **Branch chip** (`sketch/app/log.js` line 168): calls `branchFrom(SK.stateAt(s, m.end), ..., { step: num })` (`sketch/app/branches.js` line 37). `branchFrom` makes a new detail (`newDetail`), sets `parentId` and `fork`, writes to IndexedDB and opens it. The test mirrors the record with `branchRecord()`.
- **Save as** and **Merge into parent** (`branches.js` lines 13 and 53): copy and merge through IndexedDB. Not tested here.
- **Delete a detail** (`branches.js` line 231): a soft delete (`deletedAt`) into the recycle bin. Not tested here. See section 8.
- **Delete a branch in the viewer** (`sketch/viewer.js` line 329): removes the record and writes the promoted branches. The pure part, `SK.promoteUpdates`, is called directly by the test.
- **The Log drawing** (`sketch/app/log.js`): reads the tree from IndexedDB, draws the tracks. Not tested here.

### Tests (steps 2 and 3)

1. Build one recording, `main`, with three scenes. Its events: put A, put B, mark, put C, delete A, mark, put D. Scene ends are 1000, 4000 and 6000 ms. The snapshots are the states at those ends: (A, B), (B, C), (B, C, D).
2. Restore by replacing the current sheet with a copy of a snapshot, as the app does. Check the result.
3. Branch two records, A and B, from snapshot 2 (fork step 2). Add a dimension to A and a note to B. Check each.
4. Delete branches from a small family and compare labels and contents before and after.
5. No file is written and nothing is downloaded. The output is deterministic: no clock, no random ids.

## 6. Tests required

The test is the deliverable. It has 34 checks:

- **Snapshots (6):** a mark starts a new snapshot; a snapshot records the sheet at its mark; snapshots 1, 2 and 3 hold the expected sheets; reading snapshots leaves the recording unchanged.
- **Restore (6):** snapshot 1 and snapshot 2 come back exactly; a restore replaces the sheet and does not add to it; the last snapshot comes back; a restore does not change the snapshot it came from; editing a restored sheet does not change snapshot 1.
- **Other snapshots after a restore (3):** every snapshot reads the same state; the recording has the same events; the scenes are the same three.
- **Branches (9):** two branches start with the same items; each keeps only its own change; the main line is unchanged; both read back after a save; each keeps its parent and fork step; labels are 0.2 and 0.2B; the family holds all three; a branch of a branch keeps its own fork (0.2.1).
- **Deleting a branch (7):** a leaf branch promotes nothing; deleting it changes no other label; it changes no other contents, parent or fork; its label is gone; deleting a branch with a branch under it promotes that branch to the fork point; an unrelated branch keeps its label; the promoted branch keeps its contents.
- **Deleting a sibling and the main line (3):** deleting the middle of three siblings. The first sibling keeps its label (passes). The last sibling is checked for 0.2C (fails, section 8). The main line record is unchanged after deleting a branch (passes).

Result on the current code: 33 checks pass, 1 fails on purpose.

## 7. Acceptance criteria

- The test runs with `node tests/snapshots-branches.js` and needs no package.
- Every check that does not depend on the known sibling problem passes on the current code.
- The known problem is kept as a failing check, with the actual value reported.
- The browser-only steps are listed, with the reason, in section 5.

## 8. Risks and possible regressions

- **A real difference found (kept as a failing check).** When one of several sibling branches is deleted, the labels after it move up. Three branches from step 2 are labelled 0.2, 0.2B and 0.2C. Deleting the middle one makes the last one 0.2B. The cause is in `sketch/lanes.js`: `SK.laneLabels` sets the letter from the branch's position among its siblings, in creation order (`letter(i)` at line 23, used at line 48). Labels are computed, never stored, so a deletion renumbers the rest. The ticket rule says a deletion must not change other labels. A small fix is not clear: it would mean storing a letter on each branch record when it is made, and falling back to the computed letter for older records. That changes the data and touches the code that creates branches (`branches.js` and `viewer.js`). It is not made here; the check stays failing.
- **Branches with branches under them are relabelled on purpose.** `SK.promoteUpdates` moves the branches under a deleted branch up to its fork point, so their labels change. The test checks this as the intended behaviour. This is a reading of "changes no other branch's labels": the moved branches are the one exception, by design.
- **Soft-deleted branches may still show in the Log.** In the page, deleting a detail from the File panel sets `deletedAt` (`branches.js` line 235). `SK.familyOf` and the Log's read (`sketch/app/log.js` line 38) do not filter on `deletedAt`, so a branch in the bin may still be drawn in its family's tree. This was found by reading the code, not in a browser run. Not tested here.
- **The restore while recording is not checked.** The Log's Restore calls `commitReplace`, which writes a replace event only while a recording is active (`logEvent` in `changes.js` returns early when there is no recording). A replace event written during a recording would extend the last scene, and so would change that scene's end state. The test does not record during a restore, so this case is not covered.
- **The mirrors can drift.** The restore and branch steps (section 5) are copied into the test by hand. If the app's lines change, this test does not notice.
- **Stand-in for IndexedDB.** No database is used. Writes and their order are covered by `tests/lanes.js` (`applyWrites`).

## Completion report

- **What changed:** added `tests/snapshots-branches.js` and this ticket. No app file changed.
- **Why:** roadmap acceptance tests 2 and 3 (snapshot preservation, branch preservation) had no test that checked them as rules.
- **Files affected:** `tests/snapshots-branches.js` (new), `docs/tickets/QD-TEST-010.md` (new).
- **Tests added:** 34 checks in six groups (section 6).
- **Tests executed:** `node tests/snapshots-branches.js`; `node tests/lanes.js` and `node tests/versions.js` (both pass, unchanged). `tools/test-all.js` was not run.
- **Results:** 33 checks pass. 1 check fails on purpose: `deleting a middle sibling leaves the last sibling label unchanged (0.2C)`, actual `0.2B` (section 8).
- **App code changed:** none.
- **Known limitations:** browser-only restore, branch and delete paths are mirrored or left out (section 5); the restore-during-recording case and the soft-delete display issue are noted, not tested.
- **Recommended next ticket:** a fix for sibling letters in `sketch/lanes.js` (store a letter on each branch when it is made), with the failing check then passing.

## Decision (owner, 17 Dec): branches are never deleted

The one failing check (relettering after a delete) is retired. Branches are never deleted, so the situation cannot happen by design. The check is printed as a retired note in `tests/snapshots-branches.js`, not counted. The app still has a "delete branch" action (`deleteLane` in `sketch/viewer.js`); whether to remove it is an open question for the owner.
