# QD-STAB-A: Browser tests stop using fixed waits (selection files)

**Version:** 6.1 (work on this branch, not yet merged)
**Phase:** 1.1, predictable repeat runs
**Status:** done, pending review. No check was removed, weakened or changed. No check fails. No app file changed.

## 1. Problem being addressed

Some browser tests wait a set number of milliseconds (`page.waitForTimeout`) after a mouse or keyboard step. On a busy machine the app can take longer than that, and the next check reads the page too early and fails, even though the app is correct. The fix is to wait for the condition the step is really waiting for, not for a fixed time.

## 2. Expected outcome

Each fixed wait in the selection tests is replaced by a wait on app state or the page:

1. A wait for the gesture to finish (no pointer stroke, box, drag or pan in progress).
2. A wait for the effect of a chip click (grouped, ungrouped, six items).
3. A wait for the undo panel to open after the hold.
4. A wait for the group row, or the help pop-up, to show.

Every check keeps its name, its expected value and its condition. A wait that times out does not throw; the check after it still runs and reports FAIL.

## 3. Files or components likely affected

- `tests/group-select.js`: 9 fixed waits replaced.
- `tests/box-select.js`: 1 fixed wait replaced.
- `tests/browser-view-select.js`: not in this repository (no file of that name in the tree or its history). Nothing was replaced. It needs a ticket or a decision before this can be done.
- `docs/tickets/QD-STAB-A.md` (this ticket, new). The `docs/tickets/` folder is not on this branch, so the folder is created here.
- No app file changed. `sketch/`, `index.html`, `tools/test-all.js`, `docs/test-report/`, `docs/code-map/` and `docs/conversation-v6.1.md` are untouched.

## 4. Dependencies

- None. Playwright is already installed and no package file changed.
- The waits use `page.waitForFunction` with `polling: 50` and `timeout: 2000`.
- The conditions read app globals that are declared with `var` at the top of `sketch/app/base.js` (`active`, `drawing`, `marquee`, `drag`, `gesture`, `group`), and the state from `window.__sketch.state()`, which `sketch/app/start.js` already exposes.

## 5. Implementation instructions

1. Add `waitFor(fn, arg)` to each file. It calls `page.waitForFunction` with a 2000 ms timeout and a 50 ms poll, and swallows a timeout.
2. Add `gestureIdle()`: true when `active`, `drawing`, `marquee`, `drag` and `gesture` are all empty. The stroke and drag helpers wait for this after the mouse goes up.
3. In `group-select.js`, add page conditions for each chip effect and each pop-up: `allGrouped`, `allUngrouped`, `groupOfThreePicked`, `sixItems`, `groupRowShown`, `helpOpen`, `undoPanelOpen`. `clickChip` takes an optional condition and waits for it.
4. Replace each `page.waitForTimeout` with the matching wait. The list is in section 6.
5. Run each file five times alone, then again with three `browser-smoke.js` runs in parallel.

## 6. Tests required

Fixed waits replaced, with the line they were on in the original file:

| File | Line | Was | Now waits for |
|---|---|---|---|
| `group-select.js` | stroke helper | 20 ms | gesture idle |
| `group-select.js` | `clickChip` | 40 ms | the chip's effect (passed in per call) |
| `group-select.js` | tap A (group pick) | 40 ms | group of three picked |
| `group-select.js` | hold Undo | 600 ms | undo panel open |
| `group-select.js` | Ctrl+z | 40 ms | group restored |
| `group-select.js` | release on Redo | 40 ms | group taken apart |
| `group-select.js` | tap member (group row) | 40 ms | group row shown |
| `group-select.js` | hover eye | 40 ms | help pop-up open |
| `group-select.js` | tap eye | 40 ms | help pop-up open |
| `box-select.js` | drag helper | 30 ms | gesture idle |

Total: 10 fixed waits replaced (9 in `group-select.js`, 1 in `box-select.js`). Each file was run five times in a row alone, and then again while three `browser-smoke.js` runs were going at the same time. Results are in section 7.

## 7. Acceptance criteria

- Each file passes five runs in a row, alone, exit 0, no FAIL line. Met (see below).
- Each file passes while three `browser-smoke.js` runs are going at the same time. Met (see below).
- No check was removed or changed. Met: the diff only adds waits and helper functions.

Results:

- `tests/group-select.js` alone: 5 of 5 runs exit 0, no FAIL line, 20 checks each.
- `tests/box-select.js` alone: 5 of 5 runs exit 0, no FAIL line, 10 checks each.
- Both files, loaded (three `browser-smoke.js` runs in parallel): 5 of 5 runs each exit 0, no FAIL line. The three smoke runs each printed "all passed".

## 8. Risks and possible regressions

- **Reads app globals.** `gestureIdle` reads top-level `var`s (`active`, `drawing`, and the rest). If the app later moves these into a module or wraps them in a closure, the wait would time out, which adds 2 seconds per gesture and then the checks still run. The checks would still report the true result.
- **A wait that times out** does not throw. The check after it runs and reports the failure, so a real failure is not hidden.
- **Browser only.** These files are browser tests and are not run in Node. They need Playwright. Without it, the files print a skip line and exit 0, as before.
- **`browser-view-select.js` missing.** This was one of the three files assigned. It is not in the repository, so its waits could not be checked.
- **Not in any sector.** `tools/test-all.js` was not run or edited, per the ticket rules.

## 9. Browser only (not run in Node, with the reason)

All three files need a real browser through Playwright: they draw strokes, press keys and read the page. They are run by hand with `node tests/<name>.js` from the project folder.
