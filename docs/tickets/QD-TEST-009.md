# QD-TEST-009: Dimension calculations are tested

**Version:** 6.1 (work in PR #102)
**Phase:** 1, testing foundation (dimension maths)
**Status:** done, pending review

## 1. Problem being addressed

A dimension on a drawing shows a length, a label and a placement. Only part of that was tested. The existing checks in `tests/sketch.js` and `tests/author.js` cover a few values, but none covers the label rounding to each Settings choice, the exact placement of the lines and text, or a dimension whose two points are the same. A wrong number on a dimension is a direct error on a construction detail.

## 2. Expected outcome

A Node test, `tests/dimension-math.js`, with fixed inputs and exact expected outputs for:

- the measured length for each mode: ortho, aligned and angular;
- the label text, including rounding to the nearest 1/16 inch and to each Settings choice (1/16, 1/8, 1/4, 1/2);
- the placement of the line and the text for a simple horizontal case and a simple vertical case;
- a zero-length dimension, and a dimension whose two points are the same.

## 3. Files or components likely affected

- `tests/dimension-math.js` (new): the Node test.
- `sketch/annot.js`: one line changed in `angularArc`, to fix a wrong angle (see section 6 and the completion report).
- This ticket, `docs/tickets/QD-TEST-009.md` (new).

No other file changed.

## 4. Dependencies

None. The test uses only Node and the files it loads (`sketch/core.js`, `sketch/units.js`, `sketch/annot.js`), plus `sketch/app/base.js` read as text to get the Settings list.

## 5. Implementation instructions

1. Find the dimension functions in `sketch/annot.js` and `sketch/units.js`: `SK.orthoOrient`, `SK.dimMeasure`, `SK.dimText`, `SK.dimLayout`, the private `angularArc`, `SK.formatLength` and `SK.formatAngle`. There is no function named `roundTo`; rounding happens inside `SK.formatLength`, and `roundTo` is a field on the dimension and on the drawing context.
2. Name-match method (QD-P0-001): every one of these names already appears in some test file (`orthoOrient`, `dimMeasure`, `dimText`, `dimLayout`, `formatLength`, `formatAngle` in `tests/sketch.js`; `dimMeasure` and `dimText` also in `tests/author.js`). `angularArc` is private and is only reached through `dimMeasure`. So the name-match alone shows no gap. The gap is in the values: the existing checks do not pin the exact placement, the Settings roundings, the same-point cases, or the rounding edge cases. The new test covers those.
3. Load the files the way `tests/sketch.js` does: `require` each file, then read `SK` from `globalThis`. `sketch/annot.js` reads `SK.PAPER` when it loads, so `sketch/units.js` must load first.
4. Read the Settings rounding list from the `ROUNDINGS` line in `sketch/app/base.js`, so a change to the Settings choices is seen by this test.
5. Use a fixed drawing context: factor 4 (3" = 1'-0"), so the gap is 1/4 inch, the over-run is 1/2 inch and the text height is 3/8 inch.

## 6. Tests required

The test is the deliverable. It has 65 checks, in four groups:

- **Measured length:** ortho horizontal and vertical, ortho drawn right to left, aligned 3-4-5, aligned shifted, aligned diagonal (sqrt 2), angular 90, 45, 30, and the reflex 270 when the arc is dragged outside.
- **Label text:** feet and inches forms, the 1/16 rounding (including the halfway case and rounding up to a whole foot), each Settings choice, a dimension's own rounding against the Settings value, angular labels in degrees, and the `<>` override forms.
- **Placement:** for a horizontal dimension from (0,0) to (10,0) dragged to y = -2, and a vertical dimension from (0,0) to (0,10) dragged to x = -2: the dimension line, both extension lines, both ticks and the text position and turn.
- **Zero length and same points:** zero-length ortho and aligned (0 and `0"`, finite placement), a length under 1/32 inch, and angular dimensions with both points the same or on one ray.

Check that the test can fail: before the app fix, three checks failed (the angular same-point and same-ray cases). The test exited 1. After the one-line fix, all checks pass.

## 7. Acceptance criteria

- `node tests/dimension-math.js` exits 0 and prints a pass line for every check.
- The checks that caught the angular bug fail without the fix (shown in section 6).
- The existing Node tests that touch dimensions still pass: `tests/sketch.js`, `tests/author.js`, `tests/analyze.js`, `tests/blocks.js`, `tests/cloud.js`, `tests/image.js`, `tests/hatch.js`, `tests/parallel.js`, `tests/gif.js`.
- No checks were weakened or removed.

## 8. Risks and possible regressions

- **Angular fix.** The fix only changes the case where the two rays are the same (sweep less than 1e-9 radians). Every other angle is computed exactly as before.
- **Browser only.** Not run here, and listed in the test header so nothing is skipped silently:
  - The Settings rounding drop-down (`sketch/app/settings.js`, `renderSettings`). It needs the DOM. The test reads the four choices from `sketch/app/base.js` instead.
  - The page's drawing context (`acFor` in `sketch/app/base.js`). It needs the open detail and the screen. The test builds the same fields by hand.
  - No dimension function is browser only. `sketch/annot.js` dimension code is pure.
- **Floating-point values.** Some expected values are compared with a tolerance of 1e-9, because the angle and placement maths uses trigonometry.
- **Convention, not checked against drawings.** The test fixes the current placement rule (text lifted by the gap in the text's own reading frame). It does not judge whether that rule looks right on a printed sheet.

## Completion report

- **What changed:** added `tests/dimension-math.js`; fixed one line in `sketch/annot.js` (`angularArc`) so two points on the same ray measure 0 degrees, not 360; added this ticket.
- **Why:** the angular fix. Two points at the same place (or on one ray from the vertex) gave a full-turn angle of 360 degrees, which is a wrong number on a dimension. The fix sets the angle to 0 when the two rays coincide.
- **App code changed:** `sketch/annot.js`, `angularArc`, line 196 (was `var inside = mod(aa - a1, 2 * Math.PI) <= s12;`). It now reads `var inside = s12 < 1e-9 || mod(aa - a1, 2 * Math.PI) <= s12;`, with a short comment. The rest of the function is unchanged.
- **Files affected:** `tests/dimension-math.js` (new), `sketch/annot.js`, `docs/tickets/QD-TEST-009.md` (new).
- **Tests added:** 65 checks in `tests/dimension-math.js`, in the four groups in section 6.
- **Tests executed:** the new test before and after the fix; the existing Node tests listed in section 7.
- **Before the fix:** 62 pass, 3 fail (the angular same-point and same-ray cases read 360).
- **After the fix:** all 65 pass.
- **Known limitations:** the Settings drop-down and the page context are browser only and are not run here. The placement check covers only the simple horizontal and vertical case, as the ticket asks.
- **Recommended next ticket:** a browser check that the Settings rounding drop-down changes the label on screen.
