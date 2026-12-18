# QD-TEST-034: browser refresh in the middle of editing

**Version:** 6.1 (no app change)
**Phase:** 3, Level F
**Status:** done, pending review. The test passes five runs in a row with no FAIL. Two WAIT lines: a loss inside the 400 ms save delay (owner decision), and the recording in progress is not saved by a refresh (owner decision). No app file changed.

## 1. Problem being addressed

A browser refresh in the middle of editing can lose work. The app saves 400 ms after each change (`saveSoon` in `sketch/app/details.js`), so a refresh inside that window can lose the last change. The roadmap requires the app to fail safely and keep recoverable work. This ticket measures what is kept and how much can be lost, on the real page.

## 2. Expected outcome

`tests/browser-refresh.js` (new, Playwright, headless Chromium, real `index.html`, temporary profile, outside network blocked). The checks:

- **A** a stroke is drawn and the save lands, then the page is reloaded: the stroke is kept (the normal case).
- **B** a stroke is drawn and the page is reloaded 0 ms, 200 ms and 600 ms after the change. The answer is printed as a line for each. A loss is a FAIL only when the save had already landed before the refresh. A loss inside the save delay is a WAIT.
- **C** a page reloaded in the middle of a recording keeps the drawing made so far.
- **D** no page error on any reload.
- **E** after a refresh where the save had landed, the detail opens with the same items as before the refresh.

## 3. Files or components affected

- `tests/browser-refresh.js` (new).
- `docs/tickets/QD-TEST-034.md` (new, this ticket).
- No file under `sketch/`. No `index.html`. `tools/test-all.js`, `docs/test-report/`, `docs/code-map/` and `docs/conversation-v6.1.md` are not edited. `tools/test-all.js` is not run.

## 4. Dependencies

- Playwright is already installed in the environment. No new dependency, no `package.json`. If Playwright is missing the test prints a `skip` line and exits 0.

## 5. Findings from the source

- `saveSoon` sets a 400 ms `setTimeout`. `saveDetail` writes the detail and its parallel in one transaction (`sketch/app/details.js`).
- A stroke enters `detail.items` on pen up, through `commitPut`, `changed` and `saveSoon` (`sketch/app/tools.js`, `sketch/app/changes.js`). So the "last change" is the pen up.
- The app has no `pagehide` or `beforeunload` listener. The `visibilitychange` handler in `sketch/app/rail.js` runs `saveUnlessDefaults` when the page is hidden, and stops any recording. The test shows that this did not save a stroke drawn 0 or 200 ms before the refresh. Whether that handler's save runs before the page goes away was not checked further.
- A recording in progress (`take`) lives in memory. It is saved as a session only when it stops (`sketch/app/recording.js`). The drawing itself is in `detail.items`, so it follows the normal save.
- On open, the app reads the list of details and the `currentDetail` id from storage, then opens the detail with its stored items (`openDetail`, `sketch/app/start.js`).

## 6. Refresh-timing table

Each row is one refresh, five runs of `node tests/browser-refresh.js`. "Measured" is the time in the page from the pen up to the reload.

| Refresh after the last change | Measured (5 runs) | Save landed before the refresh | Stroke kept after the refresh |
|---|---|---|---|
| 0 ms | 5 to 8 ms | no, in 5 of 5 | lost, 5 of 5 |
| 200 ms | 201 to 203 ms | no, in 5 of 5 | lost, 5 of 5 |
| 600 ms | 601 to 606 ms | yes, in 5 of 5 | kept, 5 of 5 |

The printed answer lines, as the test prints them:

- `refresh 0 ms after the last change: lost`
- `refresh 200 ms after the last change: lost`
- `refresh 600 ms after the last change: kept`

In short: a change is kept if the refresh comes more than about 400 ms after it. A change made less than 400 ms before a refresh is lost.

## 7. Owner decision

The 400 ms window is a product decision, so this ticket does not change it. Two options:

1. **Flush the save when the page is hidden or closing.** Clear the timer and save at once from the hide or `pagehide` event. This is a small change in `sketch/app/details.js` (and possibly `sketch/app/rail.js`). No saved-format change. The cost is one extra write on each hide. It does not remove the risk fully: the browser may end the page before the write finishes, so the test would need to be run again after any such change to see the 0 ms and 200 ms lines change.
2. **Accept the delay.** The last 400 ms of edits can be lost on a refresh. Say so to users, and keep the delay as it is.

Either way, the test stays as it is. A flush would change the 0 ms and 200 ms lines to `kept`. The owner should choose before any change is made.

## 8. Tests required and result

- **A** met: the stroke is kept after a refresh once the save has landed (5 of 5 runs).
- **B** met: the 600 ms refresh keeps the stroke (5 of 5). The 0 ms and 200 ms losses are WAIT, not FAIL, because the save had not landed.
- **C** met: two strokes drawn during a recording are kept after a refresh (5 of 5). The recording in progress is not saved (WAIT, section 9).
- **D** met: no page error on any reload (5 reloads per run, 5 runs).
- **E** met: the same items are shown after each refresh where the save had landed.

## 9. Risks and possible regressions

- **The recording in progress is not saved on a refresh.** In all five runs, the saved-takes count was 0 before and 0 after the reload. The count was read once, right after the reload. A late write from the old page could not be seen. The drawing is kept. The pen timing and voice of the take are lost. Whether a refresh should save the take is a product decision and is listed as WAIT.
- **Timing depends on the save delay.** The 600 ms check has a margin of about 200 ms over the 400 ms delay. On a slow machine a save could land later. The check then prints `save landed before the refresh: no` and does not fail. It fails only when a save had landed and the stroke is still lost.
- **Two fixed waits.** The 200 ms and 600 ms waits in B are fixed on purpose, because B is about timing. Every other wait is a condition wait (50 ms polls, up to 2 to 3 s).
- **Headless Chromium only.** iPad and Safari were not run. Their behaviour on hide and reload may differ.
- **Not in the sector runner.** `tools/test-all.js` is not edited, so the test is run by hand until it is added.

## Completion report

- **What changed:** added `tests/browser-refresh.js` and `docs/tickets/QD-TEST-034.md`. No app file changed, because no check failed for an app reason.
- **Why:** roadmap Phase 3, Level F: a refresh in the middle of editing must keep recoverable work, and the cost of a refresh must be known.
- **Files affected:** `tests/browser-refresh.js` (new), `docs/tickets/QD-TEST-034.md` (new).
- **Tests executed:**
  - `node tests/browser-refresh.js`, five runs in a row, each run alone. Exit code 0 on all five. Each run: no FAIL, 2 WAIT lines.
  - `tools/test-all.js` was not run.
- **Result:** A, B (at 600 ms), C, D and E pass. The timing answers are in section 6.
- **Known limitations:** headless Chromium only. The recording-save check is read once after the reload.
- **Recommended next:** the owner chooses option 1 or option 2 in section 7. If option 1 is chosen, a small ticket makes the change and re-runs this test.
