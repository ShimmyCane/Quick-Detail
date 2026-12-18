# QD-TEST-029: copying and duplicating keep everything, and do not change the original

**Version:** 6.1 (work on this branch, not yet merged)
**Phase:** 2.3, copy and duplicate
**Status:** done. The browser test passes 5 runs in a row. One small app fix was needed (section 3).

## 1. Problem being addressed

Duplicating a detail (`duplicateDetail` in `sketch/app/library-info.js`) and duplicating a selection (`duplicateSelected` and `duplicateGroup` in `sketch/app/selection.js`) had no test that compared the content of the copy with the original.

## 2. Expected outcome

A browser test, `tests/browser-duplicate.js`, runs the real `index.html` in headless Chromium with a new profile and no outside network. It checks:

- A. Duplicating a detail from the library makes a new detail with the same number of items, the same kinds in the same order, the same geometry and text, and the same scale.
- B. Every item id in the copy is new. None is an id of the original.
- C. The copy has its own name (`<name> copy`). After a save and a reload, the original's name and items are unchanged and the copy keeps its items.
- D. Duplicating a selection of two strokes (a marquee, then the Duplicate chip) adds two strokes with new ids. The original items are unchanged.
- E. Duplicating one selected stroke (its Duplicate chip) adds one stroke with a new id. The original items are unchanged.
- F. No page errors.

The test reads the drawings from the app's data (`SK.DB`, `window.__sketch.state()`), not from pixels. Waits are waits on conditions, never fixed sleeps. The test prints a skip line when Playwright is missing.

## 3. Files or components changed

- `tests/browser-duplicate.js` (new). The test, 21 checks.
- `sketch/app/library-info.js`, `duplicateDetail` (lines 230 to 236). One app fix, described below.
- `docs/tickets/QD-TEST-029.md` (this ticket, new).

Not touched: `tools/test-all.js`, `index.html`, `docs/test-report/`, `docs/code-map/`, `docs/conversation-v6.1.md`, `package.json`.

### App fix: copied items kept the original's ids

Check B failed on the first run. `duplicateDetail` set `c.items = clone(d.items)`, so each copied item kept the id of the original (4 of 4 ids shared). `duplicateSelected` and `duplicateGroup` already give every copy a new id, so the detail copy was the odd one out.

The fix gives each copied item a new id, with the same `uid` prefix rule that `duplicateSelected` uses:

```js
c.items = clone(d.items).map(function (it) { it.id = uid(it.id.charAt(0)); return it; });
```

Why it is safe, and why it is small:

- The saved format does not change. An item id is still an id, only the value is new.
- Nothing refers to an item id across details. A block points to its source by detail id (`sourceId`), and a copy carries no recordings (their events hold item ids, but they stay with the original).
- A note's leader ids are copied unchanged. They are inside one item and are unique within that detail, so no clash is possible. This is not changed.

## 4. Dependencies

- Playwright, already used by the other browser tests. No new dependency and no package file.

## 5. Implementation notes

- Each wait is a poll on the app state or the database, using `waitForFunction` for page state and a short polling loop for database reads (see section 6).
- Each marquee and each stroke is placed from the strokes' screen boxes, after the app's Zoom to fit button. The view moves when things are selected or the page reloads, so fixed screen coordinates are not reliable.

## 6. Findings during the work (for the lead)

- `waitForFunction` awaits a predicate that returns a promise only once. It does not re-check the value. A wait on a database read (`SK.DB.get(...).then(...)`) can therefore return before the value is true. The first version of this test had that fault, and the copy was made from an empty sheet. The new test uses a polling loop (`untilDb`) for database reads.
- `tests/browser-snapshot-branch.js` has the same pattern in `saveLanded` (and in other waits that return a database promise). Those waits may return too early. I did not change that file: this ticket is about duplicating. It needs a separate ticket.
- Clicking the Select tool a second time switches it back to Draw (`setTool` treats a repeat as a toggle). The test does not do that.

## 7. Test results

Command: `node tests/browser-duplicate.js`, run five times in a row on its own. Each run exits 0 with 21 checks passing, no FAIL and no WAIT lines.

| Run | Exit code | Result |
|---|---|---|
| 1 | 0 | all passed |
| 2 | 0 | all passed |
| 3 | 0 | all passed |
| 4 | 0 | all passed |
| 5 | 0 | all passed |

Before the app fix, check B failed (4 shared ids). Earlier draft runs also failed for reasons in the test itself (a wait that returned early, a view that moved, a tool that toggled). Those were fixed in the test, not in the app, and no check was relaxed to get past them.

## 8. Completion

- Check A, B, C, D, E and F are all in the test, with their names and expected values as written in section 2. No check was removed or weakened.
- The only app change is the one in section 3.
- Not pushed.
