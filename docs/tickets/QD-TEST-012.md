# QD-TEST-012: Geometry is tested: hit testing and bounds of drawn items

**Version:** 6.1 (work in PR #102)
**Phase:** 1, unit tests (Level A) for hit testing, item bounds and the box-select rule
**Status:** done, pending review. All 76 checks pass. No WAIT line. No app file changed.

## 1. Problem being addressed

Clicking an item must select the right item, and an item's bounds decide what a box-select picks. No test checked these rules directly. `tests/sketch.js` and `tests/image.js` check a few hits, and `tests/box-select.js` checks the box in a real browser (it skips when Playwright is not installed). Nothing checked the tolerance rule, the hit test for each item kind, or the bounds of each kind.

## 2. Expected outcome

`tests/geometry.js` (new) runs with fixed inputs and exact expected results, and checks:

1. Strokes: a point near a stroke is a hit, a point far away is not, and the tolerance rule (tol plus half the stroke width) holds.
2. Notes: the box, with its tolerance, and the leader tip.
3. Dimensions: the dimension line, the extension lines, the text box, and a point far away.
4. Hatches: inside a closed shape (a square and an L-shape), and within tolerance of its outline.
5. Images: the rectangle, and a quarter-turned image.
6. Blocks: a placeholder box when the source is missing, and the source moved and scaled when it is here.
7. Bounds of each item kind, and of a group of items.
8. A bounds box that contains a point, and one that does not.
9. The box-select rule: a box dragged left to right picks only items wholly inside; a box dragged right to left picks every item it touches. Edges count as inside and as touching.

## 3. Files or components likely affected

- `tests/geometry.js` (new): the Node test.
- `docs/tickets/QD-TEST-012.md` (this ticket, new).
- No app file changed. `tools/test-all.js` is not on this branch and was not touched. `index.html`, `sketch/app/changelog.js`, `docs/conversation-v6.1.md`, `docs/test-report/` and `docs/code-map/` are untouched.

## 4. Dependencies

- None. It is a plain Node script. No package is added and there is no `package.json` change.
- The name-match method comes from `docs/tickets/QD-P0-001.md` (section 10 below).
- The real files `sketch/core.js`, `sketch/units.js`, `sketch/hatch.js`, `sketch/annot.js` and `sketch/blocks.js` are read and run in one `vm` context, as in `tests/sketchy-line.js`.
- Two functions from `sketch/app/selection.js` (`boundsOf` and `finishMarquee`) are read from that file's source and run in the same context, with stubs for the page.

## 5. Implementation instructions

1. Searched `sketch/` for `hit`, `bounds`, `inside`, `near`, `tolerance`, `touch` and `box`. The rules found:

| Item | Hit rule (`SK.hitItem`, `sketch/annot.js`) | Bounds rule (`SK.itemBounds`, `sketch/annot.js`) |
|---|---|---|
| Stroke | Distance to the polyline is at most `tol + w / 2`. | Its points. The width is not added. |
| Note | Inside the box grown by `tol`, or on a line or text within `tol`. | Its text corners, its leaders, and its box. |
| Dimension | On its line, extension lines or text box, within `tol`. | Its lines and text corners. |
| Hatch | Inside its outline (`pointInPoly`), or within `tol` of it. | Its outline points. |
| Image | Inside its box grown by `tol`. A turned image is checked in its own frame. | Its box (or the turned box). |
| Block | Its placeholder box grown by `tol` when the source is missing; otherwise its flattened items (`SK.blockHit`). | Its placeholder box, or its flattened items (`SK.blockBounds`). |

Group bounds (`SK.itemsBounds`) is the union of the item boxes. An empty list gives `null`.

Box select (`finishMarquee`, `sketch/app/selection.js`): a box dragged left to right (`a[0] <= b[0]`) picks the items whose box lies wholly inside it. A box dragged right to left picks any item whose box overlaps it. Both tests are inclusive at the edges.

2. Loaded the files as in section 4.
3. Replaced the browser parts. The text width is a stub: each character is half the text height wide. `SK.measure` (the page's canvas) is not loaded. The page's `$`, `select`, `redraw`, `renderChips`, `settings` and `detail` are stubs for the box-select function.
4. Wrote every expected value by hand, from the formulas in the source, before running the test. Examples: a stroke of width 0.02 and tolerance 0.1 has a limit of 0.11, so a point 0.105 off is a hit and one 0.115 off is not. The dimension from (0, 0) to (4, 0) dragged to y = -1 has its text box at y -1.15625 to -1.03906, so its bounds are `0, -1.15625, 4, -0.0625`.
5. Ran `node tests/geometry.js` from the project folder. Nothing is written to disk and no browser is started.

## 6. Tests required

The test is the deliverable. It has 76 checks, in these groups:

- Strokes: 13.
- Notes, with a leader: 8.
- Dimensions: 6.
- Hatches, a square and an L-shape: 9.
- Images, plain and turned: 9.
- Blocks, missing and present source: 5.
- Bounds of each kind: 11.
- Bounds of a group, and a point inside a box: 6.
- Box select: 9.

Check that the test can fail: two scratch copies were made (not in the repository), each with one rule broken.

- Break 1: the stroke hit test ignores the width (`tol + w / 2` becomes `tol`). Result: 1 check fails (the 0.105 point), exit 1.
- Break 2: the touch rule uses a strict `>` on the right-to-left minimum edge. Result: 1 check fails (the box touching a stroke at its right edge), exit 1.

Both scratch copies were deleted.

## 7. Acceptance criteria

- All checks pass on the current code. Met: 76 of 76 pass, exit 0.
- A deliberate break in a hit rule and a deliberate break in the box rule each make the test fail. Met.
- No file in the repository is written by the test. Met.
- Name-match coverage is measured with the same method as QD-P0-001. Met (section 10).

## 8. Risks and possible regressions

- **Text stub.** A note's box and a dimension's text box depend on the text width. The test uses a stub (half the text height per character), so the numbers are exact here but would differ on the page, where the canvas measures real text. The hit rules do not depend on the width.
- **Stroke width is not in the bounds.** The hit test adds half the stroke width to the tolerance, but the bounds are only the centre line. So a box dragged to enclose a thick stroke can pick it when the stroke's edge sticks out by half its width. This is the current behaviour and the test checks it. It is a product question, not a fault: the owner may decide that the width should count. No app change was made.
- **Box select uses the bounding box, not the shape.** A box dragged right to left picks a diagonal line when the box only covers the line's bounding box and not the line itself. The test records this current behaviour (the last box select check).
- **Source reading.** `finishMarquee` and `boundsOf` are run from their source text. If either is renamed, the test stops with an error (it does not pass silently).
- **Stubs and comments count in the name match.** The coverage numbers are an upper bound (see section 10).
- **Not in a sector.** `tools/test-all.js` is not on this branch and was not edited, so this file is run only by hand for now.

## 9. Browser only (not run in Node, with the reason)

These functions are in the files the test loads or reads, but the test does not run them.

| Function | File | Reason |
|---|---|---|
| `SK.measure` | `sketch/paint.js` | Measures text with a 2D canvas. Replaced by a fixed stub in the test. |
| `SK.paint`, `SK.paintGrid`, `SK.picture` | `sketch/paint.js` | Draw on a canvas. Not compared here. |
| The pointer handlers that start and move the box, and call `finishMarquee` | `sketch/app/input.js` and `sketch/app/selection.js` | They read browser events. The rule they call (`finishMarquee`) is run by the test. |
| `tests/box-select.js` (a browser run of the same behaviour) | `tests/box-select.js` | Needs Playwright. Not part of this ticket. |

Not covered by this ticket, and not browser only: `SK.snap` and `SK.snapPoints` (snapping, not hit testing), and `SK.hatchPrims` (hatch patterns, already in `tests/hatch.js`).

## 10. Coverage numbers (name-match method)

Method, as in QD-P0-001: for each file, count the names it defines (`function NAME`, `SK.NAME =`, top-level `var NAME =`) that appear as a whole word in any file in `tests/`. The counts are an upper bound: a name in a comment or a stub counts too. "Before" is `tests/` without `geometry.js`. "After" is with it.

| File | Before | After |
|---|---|---|
| `sketch/annot.js` | 19 of 37 | 20 of 37 |
| `sketch/hatch.js` | 6 of 22 | 6 of 22 |
| `sketch/blocks.js` | 14 of 21 | 14 of 21 |
| `sketch/app/selection.js` | 4 of 40 | 7 of 40 |
| `sketch/units.js` (loaded, not changed) | 17 of 22 | 17 of 22 |
| `sketch/core.js` (loaded, not changed) | 6 of 9 | 6 of 9 |

The new names counted are `boundsOf` (`annot.js`), and `boundsOf`, `finishMarquee` and `renderChips` (`selection.js`). `renderChips` is counted because the test stubs it, not because it is tested. `sketch/hatch.js` names are not covered by this test: hatch patterns are tested by `tests/hatch.js`.

## Completion report

- **What changed:** added `tests/geometry.js` and this ticket. No app file changed.
- **Why:** the hit and bounds rules, and the box-select rule, had no direct test.
- **Files affected:** `tests/geometry.js` (new), `docs/tickets/QD-TEST-012.md` (new).
- **Tests added:** 76 checks in 9 groups (section 6). Browser-only functions are listed in section 9.
- **Tests executed:**
  - `node tests/geometry.js` on the unchanged app code: all pass, exit 0.
  - Two deliberate breaks in scratch copies (stroke width ignored; strict touch edge in box select): one check fails each, exit 1. Scratch copies deleted.
  - `node tests/<file>.js` for each file in `tests/` (other tests, unchanged): all exit 0. Browser tests skip when Playwright is not installed.
  - The name-match count before and after (section 10).
  - `tools/test-all.js` was not run (not on this branch).
- **Result:**
  - Pass lines: 76 `ok` lines.
  - Fail lines: none on the current code.
  - WAIT lines: none.
  - Summary line: `all 76 geometry checks passed`.
- **App code changed:** none. No check failed, so no fix was needed in `sketch/`.
- **Known limitations:**
  - Node only. The text width is a stub, so note and dimension boxes are exact here but not the same as on the page.
  - Stroke width is not part of the bounds (section 8). This is recorded as current behaviour for the owner to decide.
  - Box select is checked by its source text, with page stubs. The pointer code that calls it is not run.
  - The test is not in a sector yet (`tools/test-all.js` is not on this branch).
- **Recommended next:** decide whether a stroke's width should count in box select (section 8); add `tests/geometry.js` to the sector runner once it is on the branch; test the snap functions (`SK.snap`, `SK.snapPoints`).
