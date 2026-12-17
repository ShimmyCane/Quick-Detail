# QD-TEST-022: Browser test: text annotation and dimensions on the real page

**Version:** 6.1
**Phase:** test coverage (browser)
**Status:** done, pending review

## 1. Problem being addressed

The browser tests check tool selection and pen strokes (QD-TEST-020), but nothing types a note on the real page and checks the text that comes out on the sheet. Nothing draws a dimension with the mouse and checks its number against the distance, and nothing checks that the Settings rounding changes that number.

## 2. Expected outcome

A Playwright test in headless Chromium, run on the real `index.html` with a temporary profile and outside network blocked. It checks:

- A: typing a note's text shows that text on the sheet, and it is kept after an undo and a redo.
- B: a dimension drawn between two clicked points shows a number on the sheet that matches the distance in inches at the current scale.
- C: changing the dimension rounding in Settings changes the number's text.
- D: no page errors.

## 3. Files or components likely affected

- `tests/browser-text-dims.js` (new): the browser test.
- `docs/tickets/QD-TEST-022.md` (new): this ticket.
- No app file changed.

## 4. Dependencies

Playwright, installed globally in this container (`/opt/node-tools`). The test skips with a `skip:` line when it is missing. No new package and no `package.json` change.

## 5. Implementation instructions

1. Controls and item shapes were read from the app source:
   - Note: the left-bar text button `.lrail [data-act="text"]`. The first click sets the arrow point, the second sets where the text starts, and typing goes into `#editor`. Ctrl+Enter saves (`sketch/app/draft.js`, `sketch/app/editor.js`).
   - Dimension: `#dimCur` opens the picker, and `#dimPicker [data-dimmode="aligned"]` picks it. Two clicks set the points and a third click places the dimension line (`sketch/app/rail.js`, `sketch/app/draft.js`).
   - Dimension text: `SK.dimMeasure` and `SK.dimText` (`sketch/annot.js`). Its inches are the distance between the two points in the sheet's own units.
   - Rounding: the "Round to" select in Settings, Dimensions, inside `#panelBody`. It opens from `.rail [data-act="settings"]` (`sketch/app/settings.js`).
   - Undo: a tap on `#undoCorner`. Redo: hold `#undoCorner`, drag onto `#redoItem` and let go (`sketch/app/rail.js`, `sketch/app/changes.js`).
2. The text on the sheet is read from `SK.itemPrims(item, ac())`, the same primitives the sheet paints (`sketch/paint.js`). Note text is upper-cased while Capitals is on, as the sheet shows it.
3. The dimension number is read back with `SK.parseLength` and must be within half a rounding step of the measured distance. The measured distance must match the clicked distance in inches within 1.5 px at the current zoom.
4. Run with `node tests/browser-text-dims.js`. A missing control prints a `WAIT` line with the reason, and is not counted as a failure.

## 6. Tests required

The test is the deliverable. Its checks are A to D, listed in the test header. The result was checked for the ability to fail: in a scratch copy of the app, the rounding handler in `sketch/app/settings.js` was disabled. The check "changing Round to 1/2" changes the number on the sheet" failed (`"3 5/16"" becomes "3 5/16""`), and the test exited 1. The scratch copy was deleted.

## 7. Acceptance criteria

- All checks pass on the current code.
- A deliberate break in the rounding setting makes the test fail.
- No file in the repository is written by the test. Its browser profile is temporary.
- No app file is changed.

## 8. Risks and possible regressions

- **Note text case.** The test expects upper case on the sheet while Capitals is on (the default). If the default changes, the check reads the setting and follows it.
- **Dimension picker.** The test opens the picker with a press on `#dimCur`. A change to the picker's press behaviour would make that step fail, or print a `WAIT` if the control moves.
- **Redo timing.** Redo waits up to 2 s for the undo menu to open after a press that lasts 450 ms in the app.
- **Placement of the dimension line.** The test places the line 50 px above the two points. A change to snapping near the first point could move the points by more than the 1.5 px tolerance.
- **Chromium only.** Touch and Apple Pencil input are not covered.

## Completion report

- **What changed:** added `tests/browser-text-dims.js` and this ticket. No app file was changed, and no check was weakened or deleted.
- **Why:** nothing in the browser tests typed a note and checked the text on the sheet, drew a dimension and checked its number, or checked that the rounding setting changes the number.
- **Files affected:** `tests/browser-text-dims.js`, `docs/tickets/QD-TEST-022.md`.
- **Tests added:** 13 checks in groups A to D, including "app starts" and "no page errors".
- **Tests executed:** the test on the current code (13 ok, 0 FAIL, 0 WAIT, exit 0). The test against a scratch copy with the rounding handler disabled (1 FAIL, exit 1). The scratch copy was deleted. The existing `tests/browser-smoke.js` was run once to confirm Chromium launches (all passed).
- **Results:**
  - `ok   typing a note adds a note with that text  stored text "Test note 22"`
  - `ok   the note text shows on the sheet  sheet reads "TEST NOTE 22"`
  - `ok   undo removes the note from the sheet`
  - `ok   redo brings the note back, and its text is on the sheet again  sheet reads "TEST NOTE 22"`
  - `ok   the dimension measures the clicked distance in inches  measured 3.3000 in, clicked 3.3000 in, scale "3"=1'-0"", zoom 106.67 px per inch`
  - `ok   the number on the sheet matches the distance to the rounding step  sheet reads "3 5/16"" (3.3125 in), rounded to 0.0625 in`
  - `ok   changing Round to 1/2" changes the number on the sheet  "3 5/16"" becomes "3 1/2""`
  - `ok   the new number matches the distance to 1/2"  reads 3.5000 in, measured 3.3000 in`
  - `ok   no page errors`
- **Known limitations:** Chromium only, mouse input only. The test checks the text the sheet paints, not the pixels on the canvas.
- **Recommended next ticket:** a pixel check of the painted sheet for the same note and dimension, and a touch and pen version for the device checklist.
