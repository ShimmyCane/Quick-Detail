# QD-STAB-F3: fixed waits removed from two browser tests

**Phase:** 1.1, predictable repeat runs
**Status:** done, pending review

## 1. Problem being addressed

Two browser tests waited for fixed numbers of milliseconds. On a busy machine the app could be slower than the wait, and the test then failed for timing, not for a real fault.

## 2. Expected outcome

Each fixed wait waits for the condition it is really waiting for, with the check's meaning, name and expected value unchanged. No check was weakened, removed or reworded.

## 3. Files changed

- `tests/browser-playback-export.js`: 8 fixed waits replaced.
- `tests/browser-tools-mouse.js`: 7 fixed waits replaced.
- `docs/tickets/QD-STAB-F3.md` (new): this ticket.

Not changed: `sketch/`, `index.html`, `tools/test-all.js`, `docs/test-report/`, `docs/code-map/`, `docs/conversation-v6.1.md`, `package.json`.

## 4. What replaced each wait

Each file has a small `settle` helper, the same one `tests/browser-smoke.js` uses: it checks a condition in the page every 50 ms for up to 2 seconds. On timeout it returns false rather than throwing, so the check after it still runs and reports the real result.

`tests/browser-playback-export.js` (8):
1. Opening the Info panel: waits until the panel is not hidden.
2. Empty detail, PNG click: waits until the toast is shown with text.
3. Pen drag, 12 moves: waits until the app has recorded each move's point in the stroke.
4. Replay sampling loop: waits until the replay clock moves on, or the replay stops.
5. Play after the end: waits until the replay is playing from a time above 0.
6. Pause: waits until the replay is not playing.
7. Pause holds still (200 ms observation): replaced by 12 animation frames. This is an observation window, not a state change, so it is counted in frames. It is the one wait that is still time-based in effect.
8. Play resumes: waits until the replay is playing and its time is past the paused time.

`tests/browser-tools-mouse.js` (7):
1. Pen drag, end: waits until `drawing` is cleared (the stroke is finished).
2. Tool button press: waits until the active tool equals the expected tool.
3. Dimension picker: waits until the active tool is `dim`.
4. Note tool, after the arrow point: waits until the text step is `1`.
5. Note tool, wait for the note to land: waits until the item count grows (replaces a 40 x 50 ms poll loop).
6. Undo: waits until the item count returns to the expected count.
7. Redo: waits until the item count is one more than before.

One wait was added during the work, not counted above: the note text is typed only once the editor has focus. The editor takes focus in a `setTimeout` after it shows, and keys typed earlier were lost (the note came out as "NOTE" instead of "TEST NOTE"). This was found on the first run after the edits, and fixed by waiting for `document.activeElement` to be the editor.

## 5. Results

Each file run 5 times in a row, alone (`node tests/<name>.js`):

| File | Runs | Exit 0 with no FAIL | Notes |
|---|---|---|---|
| tests/browser-playback-export.js | 5 of 5 | yes, all 5 | "All playback and export checks passed." |
| tests/browser-tools-mouse.js | 5 of 5 | yes, all 5 | "all passed" |

The mouse file's first run after the edits failed the note-text check (the editor-focus issue above). Its 5 runs were made after the fix.

Loaded runs: three `node tests/browser-smoke.js` loops were run in the background at the same time, and each file was run once while they were going.

| File | Result under load |
|---|---|
| tests/browser-playback-export.js | exit 0, no FAIL, no WAIT |
| tests/browser-tools-mouse.js | exit 0, no FAIL, no WAIT |

About 15 smoke runs finished during the loaded window and all exited 0. The loops were then stopped. Three smoke runs were cut short by that stop and exited 1 with "Target page, context or browser has been closed". That is from the stop, not from the smoke test itself.

## 6. Open points

- The 200 ms "pause holds still" check uses 12 animation frames. If a reviewer wants a condition rather than an observation window, this is the place to look.
- The pen drag used to pause 30 ms per move. It now waits for each point to be recorded instead. The replay-steps check still passes (stroke points seen: 1, 5, 8, 11, 13), so the stroke still spans several replay samples.
