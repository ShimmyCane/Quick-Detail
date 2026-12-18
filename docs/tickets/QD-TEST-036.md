# QD-TEST-036: Visual regression of the sheet

**Phase:** 3, Level D
**Status:** done, pending review. No app file changed. No new dependency.

## 1. What was built

`tests/visual-regression.js` opens the real `index.html` in headless Chromium at 1280 x 800 with a device scale factor of 1, in a new temporary profile, with outside network requests blocked. It stores one fixed detail in `SK.DB` and opens it with `openDetail`. The detail has three straight strokes, one hatch (concrete, 6 x 10 in), one note ("WOOD SILL") and one dimension (1'-0"). The view is set to a fixed frame, so the picture is always the same.

The test screenshots the sheet canvas (`#sheet` in `index.html`) and compares it with `docs/visual/baseline.png` inside the page, pixel by pixel. A pixel counts as different when any channel (red, green, blue, alpha) differs by more than 16. The check passes when fewer than 0.5 percent of the 1,024,000 pixels differ.

If the baseline does not exist, the first run stores it and prints `WAIT baseline created: the owner should look at docs/visual/baseline.png and accept it`.

The sensitivity check opens a copy of the drawing (on the page only, nothing saved) with the hatch moved 20 screen pixels to the right. The view is kept the same, so only the hatch moves. That copy must fail the comparison (0.5 percent or more different).

## 2. What the baseline shows

I looked at `docs/visual/baseline.png` myself. It shows a 1'-0" dimension with its end ticks above a heavy horizontal stroke (the wall top). Below the stroke at the left, a thinner L-shaped stroke goes down and then right. To the right of the stroke sits a tall rectangle filled with stippled concrete dots (the hatch), with a thin outline. A note with a filled arrow points to the top right corner of the hatch and reads "WOOD SILL". Grid lines sit in the background, and the rail icons show in the lower right corner. Nothing is cut off and the text is legible.

## 3. Results

Five runs in a row, each run alone, all exit 0. The first run stored the baseline, so its own comparison is against the picture it just saved (0 pixels differ).

| Run | Baseline comparison: differing pixels | Percent | Sensitivity (hatch moved 20 px): differing pixels | Percent |
|---|---|---|---|---|
| 1 | 0 of 1,024,000 | 0.0000 | 10,309 of 1,024,000 | 1.0067 |
| 2 | 0 of 1,024,000 | 0.0000 | 10,309 of 1,024,000 | 1.0067 |
| 3 | 0 of 1,024,000 | 0.0000 | 10,309 of 1,024,000 | 1.0067 |
| 4 | 0 of 1,024,000 | 0.0000 | 10,309 of 1,024,000 | 1.0067 |
| 5 | 0 of 1,024,000 | 0.0000 | 10,309 of 1,024,000 | 1.0067 |

Both checks print `ok` in every run. The sheet is 1280 x 800, the hatch measured 20.00 px on screen, and there were no page errors.

Note on the threshold: an earlier draft used a smaller hatch (5 x 4 in). A 20 px move changed only 0.44 percent of the pixels there, below the 0.5 percent line, so that draft failed its own sensitivity check. The hatch was made taller (10 in) so the 20 px move is clearly above the line.

## 4. How to accept a new baseline

Use this when the sheet is meant to look different (a deliberate drawing or rendering change).

1. Delete `docs/visual/baseline.png`.
2. Run `node tests/visual-regression.js`. It prints the WAIT line and stores a new picture.
3. Open `docs/visual/baseline.png` and check it by eye.
4. Commit the new file with the change that caused it.

Do not replace the baseline just to make a failing run pass. A failing comparison means the sheet changed; find out why first.

## 5. How to run

From the project folder: `node tests/visual-regression.js`. It needs Playwright (the test prints a skip line and exits without failing when it is missing).

**Open item:** `tools/test-all.js` requires every file in `tests/` to belong to a sector in its `SECTORS` list, or the run fails. `tests/visual-regression.js` is not in any sector yet. This ticket does not edit `tools/test-all.js`, so the owner must add `visual-regression` to a sector there before the full run passes.
