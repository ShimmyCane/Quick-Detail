# QD-STAB-B: replace fixed waits in three browser tests

**Status:** done, committed on this branch, not pushed
**Area:** tests (browser, Playwright)
**Phase:** 1.1, predictable repeat runs

## Problem

Three browser tests waited for a set number of milliseconds (`page.waitForTimeout`) before checking the app. Under load the app could be slower than the wait, and the test failed for timing reasons, not because of a real bug.

## Change

Each fixed wait now waits for the condition it was really waiting for. A small helper, `until(page, fn, arg)`, is in each file. It polls the page every 50 ms for up to 2 seconds and never throws. The check after it still decides ok or FAIL, so a condition that never holds still fails the check. No check was removed, weakened or changed in meaning.

Conditions used:
- the Cloud dot's class (`ok`, `off`, `warn`) on the library page,
- the library page visible, and a card's name shown in the cloud or local list,
- no card in the flipping state after a press is released, and no leftover `.pop-back` popup,
- an upload mark (`.up-dot`) present, then showing `changed`,
- the tool that a tap should leave selected (`tool`), and the underlay setting (`settings.underlay`),
- the Settings panel open with its Points kept slider rendered,
- the stored settings (`kv`/`settings`) holding the values the reload check expects (30% and polyline).

## Files

| File | Fixed waits before | Replaced | Kept | Notes |
|---|---|---|---|---|
| `tests/library-cloud.js` | 12 | 11 | 1 | The one kept wait is the press length (300 ms slow press, 700 ms long hold). It is the test input, not a wait, so it stays. |
| `tests/tablet-tools.js` | 2 | 2 | 0 | Both were in `tapTool`. Added an optional `want` argument (the tool the tap should leave selected). Also waits for the underlay toggle to change and to be put back. |
| `tests/drawing-settings.js` | 2 | 2 | 0 | Panel open wait, and the save wait before the reload check. |

Total: 16 fixed waits before, 15 replaced, 1 kept (a press length, not a wait).

## Verification

Solo, 5 runs in a row each (`node tests/<name>.js`). Every run exited 0 with no FAIL line. Each run took 1 to 2 seconds, so no wait reached its 2 second limit.

| File | Runs | Result |
|---|---|---|
| `tests/library-cloud.js` | 5 | 5 of 5 exit 0, no FAIL |
| `tests/tablet-tools.js` | 5 | 5 of 5 exit 0, no FAIL |
| `tests/drawing-settings.js` | 5 | 5 of 5 exit 0, no FAIL |

Under load: each file was run once while three `node tests/browser-smoke.js` runs were started in the background at the same time. The three smoke runs all exited 0. Each file exited 0 with no FAIL line.

- `tests/library-cloud.js`: pass under load
- `tests/tablet-tools.js`: pass under load
- `tests/drawing-settings.js`: pass under load

## Not in scope

- No app code was changed (`sketch/` and `index.html` untouched).
- `tools/test-all.js`, `docs/test-report/`, `docs/code-map/` and `docs/conversation-v6.1.md` untouched.
- No new dependency and no `package.json`.
- No real app bug was found in these three files.
