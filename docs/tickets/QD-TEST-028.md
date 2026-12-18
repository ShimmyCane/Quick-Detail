# QD-TEST-028: Regression index: every fixed bug links to its test

**Version:** 6.1 (no app change)
**Phase:** 1, roadmap item 1.5 (regression testing)
**Status:** done, pending review. The check prints no FAIL. Eighteen bugs are indexed (17 fixed, 1 retired). Ten open owner decisions are listed. No app file changed.

## 1. Problem being addressed

The roadmap rule (1.5) says that every confirmed bug gets a test that reproduces it, and that the test stays in the suite. Until now the bugs were spread across the tickets and the commit history. No single list said which test catches which bug, which file was fixed, or whether the test really fails on the old code. A bug could come back without any test noticing.

## 2. Expected outcome

1. `docs/regression-index.md` (new). One row per confirmed bug, with the bug in plain English, the ticket it came from, the test file and check name that reproduce it, the file it was fixed in, and the status. Open owner decisions are listed too, marked "waiting on the owner". The one retired check is marked "retired by owner decision".
2. `tests/regression-index.js` (new, Node, no dependency). It checks that every row names a test file that exists and a check name that appears in that file's source. It checks that every fixed row names fix files that exist, and that no row is missing its test. It prints FAIL for any broken link.
3. Each reproduction test is run against the old code for its bug, in a scratch copy. The index records which ones fail there. A test that does not fail on the old code is a FAIL in the check, and the test is not weakened.
4. `docs/tickets/QD-TEST-028.md` (this ticket).

## 3. Files or components likely affected

- `docs/regression-index.md` (new): the index.
- `tests/regression-index.js` (new): the link check.
- `docs/tickets/QD-TEST-028.md` (new): this ticket.
- No file under `sketch/` or `index.html` is changed. `tools/test-all.js` is not edited, and it is not run (it rewrites `docs/test-report`).

## 4. Dependencies

- None. The check is plain Node, with no new package and no `package.json`.
- The bugs, the tests and the fixes come from the tickets (`docs/tickets/`) and the commit history. The tests that reproduce them are on the branch `claude/epic-pascal-7dlk9m`, not on `main`. See section 8.

## 5. Implementation instructions

1. Find the bugs. Read the status and completion report of every ticket in `docs/tickets/`. Search the commit messages and diffs for changes to the app files (`sketch/`, `tools/`). A bug counts only when a fix commit changes an app file and a test was written for it, or when a ticket says a check failed on the code and was then fixed.
2. For each bug, find the fix commit (`git log -- <file>`), and check that its parent is a single commit. Then check that the reproducing test fails on the parent's version of the fixed file. The method:
   - `git archive HEAD` into a scratch folder.
   - `git show <commit>^:<file>` over the fixed file in that folder.
   - Run `node tests/<test>.js` there, and read the FAIL lines.
3. Write the index rows. Each check name is copied from the test's source text, so the check can find it.
4. Find the open decisions. Run each test that prints a WAIT line, and list each WAIT as a row with status "waiting on the owner".
5. Write `tests/regression-index.js`. It reads the table rows of the index, and checks each row as in section 2.
6. Test the check against a broken copy (scratch only): a missing fix file, a check name that is not in the test, and a fixed row that says "no" for old code. Each must print FAIL and exit 1.

## 6. Tests required

The check is the test. It prints one line per row:

- `ok` for a fixed row that passes every link check and records a failing old-code run.
- `WAIT` for a row waiting on the owner. A WAIT is not a failure.
- `retired` for the retired row.
- `FAIL` for any broken link, with the row and the reason.

Final output on this branch:

- 17 fixed rows: all `ok`.
- 10 waiting-on-the-owner rows: all `WAIT`.
- 1 retired row: `retired`.
- Summary: `28 rows: 17 fixed, 10 waiting on the owner, 1 retired. no broken links`. Exit code 0.

Negative tests (scratch copies only):

- A fix file that does not exist: FAIL, exit 1.
- A check name that is not in the test source: FAIL, exit 1.
- A fixed row that says the test did not fail on the old code: FAIL, exit 1.

## 7. Acceptance criteria

- Every confirmed bug found in the tickets and the history has one row. Met: 17 fixed bugs and 1 retired check.
- Every row names an existing test and a check name found in that test's source. Met.
- Every fixed row names fix files that exist. Met.
- Every reproduction test fails on the old code, or the index says it does not and the check prints FAIL. Met: all 17 fixed rows fail on the old code (section 8 has the details of two that fail for a different reason).
- No test is weakened, and no app file is changed. Met.
- The check prints FAIL for a broken link, and exits 1. Met (negative tests in section 6).

## 8. Risks and possible regressions

- **The reproducing tests are on another branch.** The tests and the fixes are on `claude/epic-pascal-7dlk9m`. `main` does not have them. The worktree branch for this ticket was fast-forwarded to that branch's tip (`1dbce65`, 54 commits ahead of the old base `822ec23`) so that the index can link them. Nothing was lost (the old tip was an ancestor). Once that branch is merged to `main`, the index works on `main` as it is. Until then, `main` alone would show FAIL on every row.
- **Two version-file rows fail on old code for a different reason.** R-15 and R-16 (a version with no `state.json`, and a `state.json` that is not JSON) fail on the old code because `SK.openVersionFiles` did not exist yet. The check stops at that call, so it does not reach the "accepted" step. The check is kept as written.
- **Printed names with a prefix.** The serialization checks for R-12 to R-14 are printed as `refused with a clear error: ` followed by the name. The index lists only the name part, which is the text in the test's source.
- **The old-code result is recorded, not re-run by the check.** The check reads the "fails on old code" column. It does not run git. The runs were done by hand (section 5) and their results are in the index notes.
- **Retired check.** The branch-letter check (QD-TEST-010) prints as a retired note, not a failure. The owner decided that branches are never deleted, so the check can no longer apply. The delete action was removed in commit af6cb4e.
- **Not in the sector runner.** `tests/regression-index.js` is not in `tools/test-all.js`, because that file is not to be edited here. It is run by hand for now.
- **Found but not indexed.** Three items were noticed but are not confirmed bugs with a test: an accented name loses its letters in the file name (QD-TEST-006, pinned by the test), a soft-deleted branch may still show in the Log (QD-TEST-010, found by reading), and the box select does not count stroke width (QD-TEST-012, pinned by the test). They are listed in the notes of the index.

## Completion report

- **What changed:** added `docs/regression-index.md`, `tests/regression-index.js` and this ticket. The branch was fast-forwarded to the epic branch tip (section 8). No app file changed.
- **Why:** roadmap 1.5 needs each confirmed bug to link to a test that reproduces it and stays in the suite.
- **Files affected:** `docs/regression-index.md` (new), `tests/regression-index.js` (new), `docs/tickets/QD-TEST-028.md` (new).
- **Bugs indexed:** 18. Of these, 17 are fixed and 1 is retired by the owner. Ten open owner decisions are also listed, marked "waiting on the owner". They are not bugs.
- **Reproduction tests that fail on the old code:** 17 of 17 fixed rows. The old-code run is the file from the commit before the fix, in a scratch copy. R-15 and R-16 fail there because a function did not exist yet (see section 8).
- **Tests executed:**
  - `node tests/regression-index.js`: 28 rows, no broken links, exit 0.
  - The three negative tests in section 6, in scratch copies: each printed FAIL and exited 1.
  - The old-code runs for the 17 fixed rows, each in a scratch copy: every reproducing check printed FAIL.
  - Each reproducing test on the current code: all pass (WAIT lines only where listed).
  - The browser tests that print WAIT lines (`tests/browser-touch.js`, `tests/browser-playback-export.js`) ran with Playwright and Chrome. Both exited 0, with no FAIL. Their WAIT lines are the ones listed as W-09 and W-10.
  - `tools/test-all.js` was not run.
- **Result:**
  - Pass lines: 17 `ok` lines, one per fixed row.
  - WAIT lines: 10, one per open decision (W-01 to W-10).
  - Retired lines: 1 (R-18).
  - Fail lines: none on this branch.
  - Summary line: `28 rows: 17 fixed, 10 waiting on the owner, 1 retired. no broken links`.
- **App code changed:** none.
- **Known limitations:**
  - The old-code results are recorded by hand, not re-run by the check.
  - The check does not look for bugs that no ticket mentions. Adding a bug means adding a row.
  - The index depends on the tests being on `main` (section 8).
- **Recommended next:**
  - Merge the epic branch to `main` (with the merge checklist), so the index works on `main`.
  - Add `tests/regression-index.js` to the sector runner when `tools/test-all.js` may be edited.
  - Owner decisions W-01 to W-10 are listed in the index.
