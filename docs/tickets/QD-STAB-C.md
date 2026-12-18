# QD-STAB-C: Browser tests wait for conditions, not fixed times

**Phase:** 1.1, predictable repeat runs
**Status:** done, pending review. No check changed. No app file changed.

## 1. Problem being addressed

Three browser tests paused for a fixed number of milliseconds (`page.waitForTimeout`) before reading the page. Under load the app could still be busy after the pause, so a read happened too early and a check failed for no real reason. A fixed pause also wastes time when the app is quick.

## 2. Expected outcome

Each fixed pause is replaced by a wait for the condition it was really waiting for: the app state (`draft`, `tool`, `detail.items`, `window.__sketch.state()`), a page element, or the focus. Waits poll every 50 ms for up to 2 seconds. A wait that times out does not throw; the check after it runs and reports the real result. Every check keeps its name, its expected value and its meaning.

## 3. Files or components likely affected

| File | Fixed waits replaced | Notes |
|---|---|---|
| `tests/browser-smoke.js` | 3 call sites | The `tap` helper's wait is one call site used 5 times. The other two are the Library bin and the scene count. |
| `tests/line-readout.js` | 2 call sites | The readout shown while drawing, and hidden after the pen is lifted. |
| `tests/browser-text-dims.js` | 11 call sites | Tool button press, note placing, undo, redo, dimension steps, Settings and the rounding change. |

Total: 16 fixed waits replaced, 0 left in these three files.

`tests/browser-text-dims.js` is not on the main branch. It exists on `claude/epic-pascal-7dlk9m` (commit `ffb7a08`, QD-TEST-022). It was copied from that commit into this branch so that it could be converted.

Other files: none. `sketch/`, `index.html`, `tools/test-all.js`, `docs/test-report/`, `docs/code-map/` and `docs/conversation-v6.1.md` are untouched.

## 4. Dependencies

- Playwright, as before. No new dependency, no `package.json` change.
- The app's test hooks: `window.__sketch.state()`, and the globals `tool`, `draft`, `detail`, `settings`, `view` and `SK`.

## 5. Implementation instructions

1. Each file has a small `settle(fn, arg)` helper (`tap` in `browser-smoke.js` builds on it). It calls `page.waitForFunction` with `polling: 50` and `timeout: 2000`. On a timeout it returns false. Other errors are thrown.
2. Each wait asks for the state the next step needs, for example `draft.tool === 'text' && draft.step === 1` after the arrow-point tap, `draft.pts.length === 1` and `draft.placing === true` for the two dimension points, `tool === 'dim'` after the dimension picker, and the item count after a commit. The check after each wait is the same as before.
3. Two waits in `browser-text-dims.js` replace a fixed pause before typing. The editor is shown, but the app gives it focus a moment later (`setTimeout(0)` in `sketch/app/editor.js`). The test now waits for `document.activeElement` to be the editor, in `browser-text-dims.js` and in `browser-smoke.js`. These are extra condition waits, not replaced fixed waits.
4. The Settings "Round to" control is waited for with a locator `waitFor` (state `attached`, 2 seconds). Its count check is unchanged.

## 6. Tests required

- `node tests/browser-text-dims.js`, `node tests/line-readout.js`, `node tests/browser-smoke.js`: each run 5 times in a row alone, all exit 0 with no FAIL line.
- Each file run once more while three `node tests/browser-smoke.js` runs go in the background at the same time, all exit 0 with no FAIL line.

## 7. Acceptance criteria

- No `waitForTimeout` in the three files. Met (grep count 0 in each).
- Same checks, same expected values. Met (only the waits changed; check lines are untouched).
- Five runs of each file alone pass. Met (section 8).
- Each file passes under load. Met (section 8).

## 8. Results

Five runs alone, after the final change:

| File | Runs | Result |
|---|---|---|
| `tests/browser-text-dims.js` | 5 | 5 exit 0, no FAIL |
| `tests/line-readout.js` | 5 | 5 exit 0, no FAIL |
| `tests/browser-smoke.js` | 5 | 5 exit 0, no FAIL |

Under load (three background `browser-smoke.js` runs at the same time as each file):

| File | Foreground result | Background results |
|---|---|---|
| `tests/browser-text-dims.js` | exit 0, no FAIL | 3 of 3 exit 0 |
| `tests/line-readout.js` | exit 0, no FAIL | 3 of 3 exit 0 |
| `tests/browser-smoke.js` | exit 0, no FAIL | 3 of 3 exit 0 |

An earlier version of the text-dims conversion failed 2 of its first 5 runs with "typing a note adds a note with that text: no note added". The cause was the editor focus race in section 5.3. The focus wait fixed it, and the 5 runs above were made after that fix.

## 9. Risks and possible regressions

- **Timeouts.** A condition that never happens now fails after 2 seconds, not at once. A check that reads the wrong state still fails, as before.
- **Weak conditions.** The `bin` text wait in `browser-smoke.js` uses the same regex as its check, so the wait can end on text that was already present. The check still decides the result.
- **Browser only.** These tests need Playwright and are not part of the Node sector runner. Nothing here changes that.
- **Branch.** `tests/browser-text-dims.js` comes from `claude/epic-pascal-7dlk9m`. If that branch merges, the file may conflict with this copy.

## Completion report

- **What changed:** the fixed waits in three browser tests were replaced with condition waits. Added `docs/tickets/QD-STAB-C.md`.
- **Why:** fixed pauses let the tests read the page before the app was ready under load.
- **Files affected:** `tests/browser-smoke.js`, `tests/line-readout.js`, `tests/browser-text-dims.js` (copied from `ffb7a08` on `claude/epic-pascal-7dlk9m`), `docs/tickets/QD-STAB-C.md` (new).
- **Fixed waits replaced:** 16 call sites in total (3 + 2 + 11).
- **Tests executed:**
  - Each file, 5 runs alone: all exit 0, no FAIL.
  - Each file under load with 3 background `browser-smoke.js` runs: all exit 0, no FAIL.
- **App code changed:** none. No real app bug was found in these runs.
- **Known limitations:** `browser-text-dims.js` is not on the main branch. Its wait for the editor focus is a new wait, not a replaced fixed one.
