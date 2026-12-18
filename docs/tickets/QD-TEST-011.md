# QD-TEST-011: Undo and redo are tested, including their limit

**Version:** 6.1 (work on branch `worktree-agent-afaf72cd6c2e746ce`, not pushed)
**Phase:** 0 baseline, undo (section 2 of the Phase 0 baseline)
**Status:** done, pending review

## 1. Problem being addressed

Undo is how people get back from a mistake. `sketch/history.js` keeps a stack of changes, each one storing the old value of every record it changed, up to 100 steps. Existing tests reached undo only through other features (a browser test of one undo, the group tests, and `lanes.js`). No test checked the stack rules directly, and no test checked redo.

## 2. Expected outcome

A Node test, `tests/undo-redo.js`, checks these rules:

- One action, then undo, restores the old values exactly.
- Undo, then redo, restores the new values exactly.
- A new action after an undo clears the redo steps.
- Undo does not rewind other work: an action restores only the records it changed.
- The stack never grows past the limit, and the oldest steps drop first.
- Undo on an empty stack does nothing and does not throw.
- An action that creates a record, then undo, removes it.
- A detail record and a session record changed in one action are both restored by one undo.

## 3. Files or components likely affected

- `tests/undo-redo.js` (new): the Node test.
- `docs/tickets/QD-TEST-011.md` (new): this ticket.
- No app file changed. (See section 9 of the completion report.)

## 4. Dependencies

None beyond Node. The test uses no package and no browser. It loads `sketch/history.js` directly, and runs the drawing undo and redo in `sketch/app/changes.js` inside a Node `vm` context with small page stand-ins.

## 5. Implementation instructions

1. Part 1 (`sketch/history.js`): a small in-memory database stands in for the real one. Each action is recorded the way `sketch/app/log.js` records it: `SK.befores` captures the old values of the ids it touches, then `SK.applyWrites` runs the writes. Undo uses `SK.undoWrites`, as `logUndo` does.
2. Part 2 (`sketch/app/changes.js`): the file is run in a `vm` context. Three helpers (`clone`, `indexOf`, `byId`) are taken line by line from `sketch/app/base.js`, so the real code runs. The test checks that all three are found.
3. Compare results with a deep equality check, so every key and every array item must match.
4. Browser-only parts are listed at the end of the test output as notes, not as checks.

## 6. Tests required

The test is the deliverable. It has 44 checks in two parts, plus notes for what is not checked here.

Coverage before this ticket, by the QD-P0-001 method (a text match of function names across `tests/*.js`):

| Name | Named by tests before | Named by tests after |
|---|---|---|
| `SK.History`, `befores`, `undoWrites`, `applyWrites`, `HISTORY_LIMIT` | `lanes.js` | `lanes.js`, `undo-redo.js` |
| `mergeRecords` | `lanes.js` | `lanes.js` |
| `commitPut`, `commitDel`, `commitReplace` (drawing) | none | `undo-redo.js` |
| `undo` | five test files, two of them in a browser | the same, plus `undo-redo.js` |
| `redo` | two browser test files | the same, plus `undo-redo.js` |

Rules already covered before this ticket, by `lanes.js` (Node): the old values are captured; merging writes replaces and adds records; one undo puts the old records back and removes added ones; the history drops its oldest entry past the limit (checked by counting, not by undo results).

Rules covered before by browser tests only: one undo of a drawing change; the redo button; holding Undo to open the Redo panel (`browser-smoke.js`, `group-select.js`); one undo of a group move (`box-select.js`).

Rules this ticket adds, all in Node:

- Exact restore after one action, and the undo step is used up.
- Undoing a later action keeps earlier work to the same and to other records; the entry stores only the ids it names.
- The 100-step boundary (100 kept, 101 keeps 100), the newest step comes back first, 105 real actions keep 100 steps, and undo works for exactly 100 steps. After that, the state is the one before action 6, the oldest 5 were dropped, and a further undo does nothing.
- Empty stacks: `pop` returns nothing; an undo on an empty lane does nothing.
- A created record: the stored "before" is null, and undo removes it.
- A detail and a session changed together: one undo restores both, and nothing else changes.
- Drawing undo: a new item goes away and comes back; an edited item returns to its old values, and redo restores the new ones; a deleted item returns to its old place; a replace restores and redoes every item; a new action after an undo clears the redo steps; an earlier action stays after a later one is undone; undo and redo on empty stacks say so and do not throw; undo does nothing while a stroke is in progress.

Check that the test can fail: in a scratch copy of `sketch/history.js`, the drop-oldest line was changed to drop the newest step instead (`undos.pop()` in place of `undos.shift()`). The test then failed three checks ("the newest step is the first one taken back", "the oldest 5 steps were dropped", "an undo past the limit does nothing") and exited 1. The scratch copy was deleted; no app file was changed.

## 7. Acceptance criteria

- All checks pass on the current code: 44 `ok` lines, no `FAIL` lines, exit 0.
- Browser-only parts are listed as notes with a reason.
- No app file is changed.
- No new dependency and no `package.json`.

## 8. Risks and possible regressions

- **Drawing undo is not limited.** The drawing undo stack (`ops` in `sketch/app/base.js`) has no size limit. The 100-step limit applies only to `sketch/history.js`, which backs the lane log and the viewer. This is not a rule the brief asked to check for the drawing, and it is not changed here.
- **The drawing harness copies three helpers by line.** If `clone`, `indexOf` or `byId` change shape, the test finds fewer than three lines and fails.
- **The drawing harness stubs the page.** `toast`, `redraw`, `saveSoon`, `scheduleLive`, `renderChips`, `activity` and `rel` are no-op stand-ins. Undo logic itself is the real code.
- **The lane and viewer have no redo.** `sketch/history.js` has undo only. Redo exists only for drawing changes (`sketch/app/changes.js`).

## Completion report

- **What changed:** added `tests/undo-redo.js` (44 checks) and this ticket. No app file changed.
- **Why:** undo had no direct test of its stack rules, and redo was not tested at all.
- **Files affected:** `tests/undo-redo.js` (new), `docs/tickets/QD-TEST-011.md` (new).
- **Tests added:** 44 checks in two parts (lane and viewer stack in `history.js`; drawing undo and redo in `changes.js`), and notes for browser-only items.
- **Tests executed:** `node tests/undo-redo.js`, run several times on the final file, with the same result each time; and the break test in section 6 (scratch copy). Not run: `tools/test-all.js` (not present in this worktree).
- **Results:** 44 `ok`, 0 `FAIL`, exit 0. Final line: `all undo and redo checks passed`.
- **Browser only, not run here (with reasons):**
  - Holding Undo to open the Undo and Redo panel, and dragging onto one and letting go. This needs pointer events and layout in `sketch/app/rail.js`; `browser-smoke.js` and `group-select.js` cover it in a browser.
  - Undo and Redo buttons greyed out when there is nothing to undo or redo. This is DOM state in `sketch/app/rail.js`.
  - Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y. These are key events in `sketch/app/rail.js`.
- **Known limitations:** the drawing stack has no limit (section 8). The lane and viewer undo has no redo, so their redo rules are not checked. The check that the test can fail was not run (section 6).
- **App code changed:** none.
- **Recommended next ticket:** decide whether the drawing undo stack should get the same 100-step limit, and add a redo for the lane log and viewer if they need one.
