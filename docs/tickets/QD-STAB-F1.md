# QD-STAB-F1: Browser tests stop using fixed waits (view, touch and save files)

**Version:** 6.1 (work on this branch, not yet merged)
**Phase:** 1.1, predictable repeat runs
**Status:** done, pending review. No check was removed, renamed, reworded or weakened. No check fails. No app file changed.

## 1. Problem being addressed

Some browser tests wait a fixed number of milliseconds after a mouse, touch, keyboard or save step. On a busy machine the app can take longer than that, and the next check reads the page too early and fails, even though the app is correct. The fix is to wait for the condition the step is really waiting for.

## 2. Files changed

| File | Fixed waits before | Fixed waits after | What replaced them |
|---|---|---|---|
| `tests/browser-view-select.js` | 14 (`page.waitForTimeout(30)`) | 0 | 9 waits on app state (zoom, tool, item count), 5 waits for the pointer to be idle |
| `tests/browser-touch.js` | 3 (`page.waitForTimeout(30)`) | 0 | 3 waits for the pointer to be idle |
| `tests/save-recovery.js` | 4: 2 `page.waitForTimeout(300)` and 2 in-page `setTimeout(200)` | 0 | 2 removed (see note below), 2 replaced by `await openDetail(d)` |

The brief gave 14, 3 and 2 for the three files. The save file has 4 fixed waits in total: the brief's 2 are the `waitForTimeout(300)` calls, and the 2 in-page 200 ms sleeps are also fixed waits under the brief's own definition, so they were replaced too.

## 3. How each wait works

Two helpers were added to the two browser files (`browser-view-select.js` and `browser-touch.js`):

- `until(fn, arg)`: calls `page.waitForFunction` with `polling: 50` and `timeout: 2000`. A timeout does not throw. The check after the wait still runs and reports what the app did.
- `gestureIdle()`: true when `active`, `drawing`, `marquee`, `drag` and `gesture` are all empty. These are the app's own pointer state variables (sketch/app/base.js). A pointer-up clears them (sketch/app/input.js, sketch/app/tools.js).

Waits in `browser-view-select.js`:

- After each Ctrl+wheel: waits until the zoom has moved in the expected direction (wheel up) or returned to the start zoom (wheel down, within 1e-6 relative).
- After the `=` and `-` keys: waits until the zoom has moved in the expected direction.
- After the select button click: waits until the active tool is `select`.
- After each drag, pan, click and zoom extents: waits for `gestureIdle()`. Zoom extents is synchronous in sketch/app/input.js (`fitAll`), so the wait is already satisfied when the click returns.
- After each Delete key and each undo click: waits until the item count changes from its value before the step. The check then compares the exact result, as before.

Waits in `browser-touch.js`:

- After each finger drag, pinch and pen drag: waits for `gestureIdle()`.

Changes in `save-recovery.js`:

- `failingSave` and `reopen` now `await openDetail(d)`. `openDetail` returns the promise of its own open work (sessions loaded, parallel written), so the 200 ms sleep is replaced by the real condition.
- The two `page.waitForTimeout(300)` calls after the failing save were removed. `failingSave` already awaits `saveNow()`, which resolves only when the save transaction has committed or aborted (sketch/store.js `putMany`). The reads that follow are queued behind it in IndexedDB, so there is nothing left to wait for. This is a removal rather than a new wait; a reviewer may prefer a visible wait, and it can be added if wanted.

## 4. Tests run

Each file was run 5 times in a row alone (`node tests/<name>.js`).

| File | Runs | Exit code | FAIL lines | WAIT lines | ok lines per run |
|---|---|---|---|---|---|
| `tests/browser-view-select.js` | 5 | 0 in all 5 | 0 | 0 | 27, all passed |
| `tests/browser-touch.js` | 5 | 0 in all 5 | 0 | 0 | 6, all passed |
| `tests/save-recovery.js` | 5 | 0 in all 5 | 0 | 0 | 12, all passed |

The touch file reported `pointer types seen: touch, pen`, so touch reached the page. No WAIT line was printed, so the touch checks ran in full.

## 5. Tests run on a busy machine

Three loops of `node tests/browser-smoke.js` ran in the background at the same time (24 runs in total, all exit 0). While they ran, each file was run 5 times.

| File | Runs | Exit code | FAIL lines | WAIT lines | ok lines per run |
|---|---|---|---|---|---|
| `tests/browser-view-select.js` | 5 | 0 in all 5 | 0 | 0 | 27, all passed |
| `tests/browser-touch.js` | 5 | 0 in all 5 | 0 | 0 | 6, all passed |
| `tests/save-recovery.js` | 5 | 0 in all 5 | 0 | 0 | 12, all passed |

The smoke loops and the file runs overlapped in time. The loops finished in about the same time as the file runs.

## 6. Not done

- `tools/test-all.js`, `docs/test-report/`, `docs/code-map/` and `docs/conversation-v6.1.md` are untouched. `tools/test-all.js` was not run.
- No app file (`sketch/`, `index.html`) was changed.
- No push was made.
