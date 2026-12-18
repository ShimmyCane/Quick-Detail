# QD-TEST-007: Coordinate transforms are tested

**Version:** 6.1 (work in PR #102)
**Phase:** 1, unit tests (Level A) for the sheet-to-screen transforms, zoom, pan and item bounds
**Status:** done, pending review. No check fails. No app file changed.

## 1. Problem being addressed

The app works in two coordinate systems. The sheet is in real inches. The screen is in CSS pixels, and the view (`x`, `y`, `z`) links them: `z` is screen pixels per sheet inch. Zoom and pan change the view, and the item bounds, scale bar and fit-to-view all depend on the same conversions. No test checked that these conversions are correct, that they undo each other, or that zoom and pan keep the point under the pointer still.

## 2. Expected outcome

`tests/coordinates.js` (new) runs with fixed numbers and exact expected results, and checks:

1. Sheet to screen, and screen to sheet, with hand-worked answers at several zoom levels.
2. A round trip (sheet to screen and back, and screen to sheet and back) returns the same point within 1e-9, at every zoom level in the test.
3. Zoom keeps the sheet point under the cursor still, zooming out undoes zooming in, and the zoom clamp holds.
4. Pan moves the sheet with the pointer, and ignores other pointers.
5. A pinch scales about the midpoint of the two fingers.
6. Points on an image, turned or not, and the round trip through the turn.
7. The bounding boxes of strokes and images, the box of a set of items, the length of a line on screen, the fit-to-view box, the default zoom and the scale bar.

## 3. Files or components likely affected

- `tests/coordinates.js` (new): the Node test.
- `docs/tickets/QD-TEST-007.md` (this ticket, new).
- No app file changed. `sketch/`, `index.html`, `sketch/app/changelog.js`, `tools/test-all.js`, `docs/conversation-v6.1.md`, `docs/test-report/` and `docs/code-map/` are untouched.

## 4. Dependencies

- None needed to run the test. It is a plain Node script with no new package.
- The ticket text and the inventory method come from `docs/tickets/QD-P0-001.md` (name-match coverage, section 10 below).
- Functions in the test are loaded from the real files in the page's script order: `sketch/core.js`, `sketch/blocks.js`, `sketch/units.js`, `sketch/paint.js`, `sketch/annot.js`, `sketch/app/base.js`, `sketch/app/details.js`, `sketch/app/input.js`. The file is read and run in one `vm` context, with the browser replaced by stubs (the window, a canvas that only has `measureText`, and `localStorage`). This is the same approach as `tests/sketchy-line.js` and `tests/export-files.js`.

## 5. Implementation instructions

1. Find the transform functions. Searching the sketch files for `toScreen`, `toWorld`, `fitView`, `zoom`, `pan`, `factor` and `view` gave these:
   - `sketch/paint.js`: `SK.toScreen`, `SK.toWorld`, `SK.fitView`.
   - `sketch/units.js`: `SK.scaleOf`, `SK.scaleBarChoice`, `SK.formatScaleLabel`, the scale table `SK.SCALES`.
   - `sketch/annot.js`: `SK.boundsOf`, `SK.itemBounds`, `SK.itemsBounds`, `SK.imageCentre`, `SK.imageToWorld`, `SK.worldToImage`.
   - `sketch/app/base.js`: `factorOf`, `defaultZ`, `clampZ`.
   - `sketch/app/input.js`: `zoomAt`, `startPan`, `moveGesture` (pan and pinch), `startPinch`.
   - `sketch/app/details.js`: `homeView`.
2. Load the files as in section 4.
3. Replace the browser boundary: `redraw` is a counter, and the window size is fixed at 1200 by 800.
4. Write the checks with hand-worked numbers. Each expected value is worked out on paper from the formula (for example, `toScreen` of (3, 4) with view (2, -1) and 35 px per inch is ((3 - 2) x 35, (4 + 1) x 35) = (35, 175)). The tolerance for numbers is 1e-9.
5. Run `node tests/coordinates.js` from the project folder. Nothing is written to disk and no browser is started.

## 6. Tests required

The test is the deliverable. It has 99 checks, in these groups:

- Sheet to screen, fixed numbers: 6.
- Screen to sheet, fixed numbers: 5.
- Round trips at seven zoom levels (0.729, 0.5, 1, 4, 35, 140, 288), each in both directions: 14.
- Scale factors, default zoom, one printed inch at 140 px for every scale, a 4-inch line at the default zoom, and the clamp: 12.
- Zoom (at a point, undo, clamp, and at each zoom level): 11.
- Pan (start, move, other pointer, each zoom level): 11.
- Pinch (start, move, at two zoom levels): 5.
- Home view (centres the drawing): 1.
- Image points, unturned and turned, and the round trip at five turns: 15.
- Bounding boxes, lengths, fit-to-view, scale bar and labels: 19.

Checks for the test itself: a deliberate break was made in a scratch copy (not in the repository). `toWorld` was changed to drop the `y` offset. The test then failed 41 checks and exited 1. The copy was deleted.

## 7. Acceptance criteria

- All checks pass on the current code, with no app change. Met: 99 of 99 pass, exit 0.
- A deliberate break in a transform makes the test fail. Met: `toWorld` broken, 41 checks fail, exit 1.
- No file in the repository is written by the test. Met.
- The coverage numbers in section 10 are measured with the same method as QD-P0-001. Met.

## 8. Risks and possible regressions

- **Stubs for the browser.** The window size is fixed at 1200 by 800, and the canvas is a stub. A change in how the page reads its size (for example, a different default for `innerWidth`) would not show in this test. The formulas do not depend on the size, except `homeView` and the scale bar band.
- **Clamped zoom levels.** At the 3" = 1'-0" scale the zoom is clamped to 5.83 px per inch at the low end and 420 at the high end. Some zoom-in and zoom-out checks start at a level that the clamp then moves. The point-under-cursor check still holds at the clamped level, but the start level in the check name can differ from the level tested. The check output shows the level reached.
- **Text match only.** The coverage counts are an upper bound (see section 10).
- **Not in any sector.** The sector runner `tools/test-all.js` is not on this branch and was not edited (per the ticket rules), so this file is run only by hand for now. It should be added to the sector list when the runner is on the branch.

## 9. Browser only (not run in Node, with the reason)

These functions are in the files the test loads. They are not run by `tests/coordinates.js`.

| Function | File | Reason |
|---|---|---|
| `redraw` | `sketch/app/canvas.js` | Paints the sheet onto a canvas. Replaced by a counter in the test. |
| The `pointerdown`, `pointermove`, `pointerup` and `wheel` listeners | `sketch/app/input.js` | They read a browser event and then call the maths the test runs (`zoomAt`, `startPan`, `moveGesture`, `startPinch`). The wheel pan (`view.x += deltaX / view.z`) is in its listener and is not run on its own. |
| `SK.paint`, `SK.paintGrid`, `SK.picture` | `sketch/paint.js` | Draw on a 2D canvas context. Checking them needs a canvas and a picture to compare; not done here. |
| `penXY` | `sketch/app/pen-cal.js` | Reads the device's pen calibration profile, which needs a real pen to be meaningful. |
| `SK.measure` | `sketch/paint.js` | Measures text width with a canvas. Stubbed (returns zero) because the notes and dimensions it sizes are not tested here. |

## 10. Coverage numbers (name-match method)

Method, as in QD-P0-001: for each file, count the names it defines (`function NAME`, `SK.NAME =`, top-level `var NAME =`) that appear as a whole word in any file in `tests/`. The counts are an upper bound. "Before" is the `tests/` folder without `coordinates.js`. "After" is with it.

| File | Before | After |
|---|---|---|
| `sketch/paint.js` | 10 of 22 | 14 of 22 |
| `sketch/units.js` | 17 of 22 | 18 of 22 |
| `sketch/annot.js` | 19 of 37 | 21 of 37 |
| `sketch/app/base.js` | 24 of 69 | 30 of 69 |
| `sketch/app/input.js` | 0 of 6 | 4 of 6 |
| `sketch/app/details.js` | 1 of 12 | 2 of 12 |
| `sketch/blocks.js` | 14 of 21 | 14 of 21 (loaded, not changed) |
| `sketch/core.js` | 6 of 9 | 6 of 9 (loaded, not changed) |
| All files in `sketch/` and `sketch/app/` | 212 of 739 | 234 of 739 |

Not named by any test after this ticket, from the transform code: `pointerEnd` and `fitAll` (`sketch/app/input.js`); `SK.paintGrid`, `SK.picture`, and `SK.paint` (drawing, section 9); `SK.itemBounds` is named, but its note and dimension branches (which need text measurement) are not exercised.

## Completion report

- **What changed:** added `tests/coordinates.js` and this ticket. No app file changed.
- **Why:** the sheet-to-screen conversions, zoom and pan had no test. A wrong conversion would show up only as a misplaced line on screen.
- **Files affected:** `tests/coordinates.js` (new), `docs/tickets/QD-TEST-007.md` (new).
- **Tests added:** 99 checks in 10 groups (section 6). Browser-only functions are listed in section 9, with the reason for each.
- **Tests executed:**
  - `node tests/coordinates.js` on the unchanged app code: all pass, exit 0.
  - A deliberate break of `SK.toWorld` in a scratch copy of `sketch/` and `tests/`: 41 checks fail, exit 1. The scratch copy was deleted.
  - The name-match count before and after (section 10).
  - `tools/test-all.js` is not on this branch, so no sector run was done.
- **Result:**
  - Pass lines: 99 `ok` lines.
  - Fail lines: none on the current code.
  - Summary line: `all 99 coordinate checks passed`.
- **App code changed:** none. No check failed, so no fix was needed in `sketch/`.
- **Known limitations:**
  - Node only. The canvas is stubbed; no picture is drawn or compared.
  - The window size is fixed at 1200 by 800 for the tests.
  - Pointer and wheel listeners are not run; the maths they call is.
  - The test is not in a sector yet (the sector runner is not on this branch).
  - Zoom clamp at the 3" scale moves some start levels (section 8).
  - `pointerEnd` and `fitAll` are not named by any test.
- **Recommended next:** add `tests/coordinates.js` to the sector runner once it is on the branch; test `fitAll` and the note and dimension bounds, which need the text measure stubbed.
