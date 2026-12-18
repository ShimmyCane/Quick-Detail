# QD-TEST-013: Drawing objects are created correctly: stroke, note, dimension, hatch and image

**Version:** 6.1 (no version bump; this ticket is not a merge)
**Phase:** 1, unit tests (Level A) for the creation of drawing objects
**Status:** done, pending review. 29 checks pass. 1 WAIT (the owner must decide). No app file changed.

## 1. Problem being addressed

When a person draws, the app builds an item: a stroke from the pen points, a note with its leader, a dimension between two points, a hatch inside a closed outline, or an image with a size. No test checked that each kind is built with the right fields and values. A wrong id, a lost point, a dropped hatch outline or a dimension with the wrong mode would only show up as a wrong drawing.

## 2. Expected outcome

`tests/object-creation.js` (new) is a Node test with exact expected fields and values for each kind. It checks:

1. Every item and every leader has its own id (11 ids in the fixed detail).
2. A stroke keeps its points (interior corners doubled for smoothing, as the pen does) and its weight (paper weight times the scale factor).
3. A note keeps its text, box position, width, size, and its leader (tip, arrow, no bends). A note can have two tips.
4. A dimension keeps its two points and its mode. An ortho dimension reads horizontal or vertical from where its line is placed. It measures 12 in and 5 in in the checks.
5. A hatch keeps its pattern, its polygon and its outline flag. A hatch with no outline flag gets outline true.
6. A weight of w1 to w4 becomes 0.04, 0.08, 0.14 and 0.24 at 3"=1'-0". A pen name, a hex colour and the default ink are each kept.
7. The spec refuses an angular dimension and an unknown hatch pattern.
8. A parallel (sketch/parallel.js) built from the detail gives a spec that builds the same items again.
9. The creation lines in the browser code (stroke, note, dimension, hatch, image) are still in the source text (section 9).

An image is not made in Node (see section 9).

## 3. Files or components likely affected

- `tests/object-creation.js` (new): the Node test.
- `docs/tickets/QD-TEST-013.md` (this ticket, new). The `docs/tickets/` folder is new on this branch; the other tickets are not on this branch.
- No app file changed. `tools/test-all.js`, `index.html`, `sketch/app/changelog.js`, `docs/conversation-v6.1.md`, `docs/test-report/` and `docs/code-map/` are untouched.

## 4. Dependencies

- None. The test is a plain Node script that loads the real files with `require`, as `tests/author.js` and `tests/parallel.js` do. No package is added.
- The ticket format comes from `QD-TEST-002` and `QD-TEST-007`. The coverage method comes from `QD-P0-001` (name match).

## 5. Implementation instructions

1. Read the creation code. Pure paths: `sketch/author.js` (`SK.authorDetail`, which builds items from a written spec) and `sketch/parallel.js` (`SK.parallelOf`, which turns items back into a spec). The shapes are also in comments in `sketch/core.js`, `sketch/annot.js` and `sketch/hatch.js`.
2. Browser paths: `sketch/app/draft.js` (`draftUp` for notes, `buildDim` for dimensions, `hatchUp` for hatches), `sketch/app/tools.js` (`startStroke` and `addPoint` for strokes) and `sketch/app/panels.js` (`addImage` for images). These need the page, so they are checked from their source text.
3. Load the pure files in the same order as `tests/parallel.js`: core, units, hatch, annot, author, parallel.
4. Write the checks with hand-worked numbers. Scale factor 4 comes from 3 paper inches to 12 real inches. Weight w3 is 0.035 times 4, which is 0.14. The dimension and note fields are written out in full, so a missing or extra field fails the check (`eq` compares the set of keys as well as the values).
5. Run `node tests/object-creation.js` from the project folder. Nothing is written to disk and no browser is started.

## 6. Tests required

The test is the deliverable. Groups and counts (30 lines in total: 29 `ok` and 1 `WAIT`):

- Creation from a spec, fixed detail: 3 (scale factor, name and tags, one item per entry).
- Stroke (line and rect): 2.
- Hatch (outline false and outline default): 2.
- Note (one tip and two tips): 2.
- Dimension (ortho and aligned, and measure): 3.
- Unique ids: 1.
- Weights w1 to w4: 1. Pens: 1.
- Refusals (angular dim and unknown hatch): 2.
- Parallel (spec entry count, spec kinds, same items after rebuild, stroke, note and dim after rebuild): 6.
- Size kept through the parallel: 1, reported as WAIT (section 8).
- Browser source text: 6 (section 9).

Checks that the test can fail: a copy of `sketch/author.js` was changed so a hatch with no outline flag gets outline false (`src.outline !== false` became `src.outline === true`). The test then printed 1 FAIL and exited 1, on the hatch-outline check. The copy was deleted, and the real file was not changed.

## 7. Acceptance criteria

- All checks that the app passes are `ok` on the current code. Met: 29 of 29 `ok`, exit 0.
- A check that the app does not pass is printed as `WAIT`, with the reason, and is not weakened. Met: one WAIT (section 8).
- A deliberate break makes the test fail. Met (section 6).
- No file in the repository is written by the test. Met.
- The browser-only list has a reason for each entry (section 9). Met.

## 8. Risks and possible regressions

- **WAIT: size is lost through the parallel.** The Size chip in `sketch/app/selection.js` lets a person change the size of a note or a dimension. The parallel spec (`SK.parallelOf`) has no size or `text_scale` field, so a note set to twice the paper size comes back at paper size when the parallel is used to build a detail again. The full items list in the parallel is kept exactly, so no data is lost from the saved file itself; only the generated spec is short. Fixing this means adding a field to the saved parallel format, so the owner must decide. The check is kept as is.
- **Browser lines are matched by text.** The six source-text checks fail if one of the listed lines is reformatted or renamed, even when the behaviour is the same. Update the text in the test when that happens.
- **Angular dimensions are not in any spec.** They are made only in the browser, and `SK.parallelOf` leaves them out of the spec (they stay in the items list).
- **Stroke points are doubled.** The check expects the doubled interior corners. If the smoothing rule changes, this check changes too.

## 9. Browser only (not run in Node, with the reason)

These are checked from the source text by section B of the test: the exact line that builds the item is still in the file. They are not run.

| Kind | Function and file | Reason |
|---|---|---|
| Stroke | `startStroke` and `addPoint`, `sketch/app/tools.js` | Built from pointer events, with pressure and time from the browser. Checked: the item literal, and the point as `[x, y, pressure, time]`. |
| Note | `draftUp` (text step), `sketch/app/draft.js` | Built after a tap or drag on the canvas, then opened in the editor. Checked: the item literal, the size and the filled leader. |
| Dimension | `buildDim`, `sketch/app/draft.js` | Built from the picked points and the placed line. Checked: the literal, the two points, and the orientation call. |
| Dimension, angular | `buildDim` (angular branch), `sketch/app/draft.js` | Has no spec form, so the spec refuses it (checked in Node). The three-point build is not run. |
| Hatch | `hatchUp`, `sketch/app/draft.js` | Built from a dragged rectangle or a tap inside a closed shape. Checked: the literal, with the pattern, polygon and outline. |
| Image | `addImage`, `sketch/app/panels.js` | Needs `Image`, a canvas, `URL.createObjectURL` and a file. The item has no spec form. Checked: the id, source, box and `noPrint` literal. The name (file name without its extension) is not run. |

`tests/image.js` (existing) builds its image items by hand, so it does not test image creation either.

## 10. Coverage numbers (name-match method)

Method, as in QD-P0-001: for each file, count the names it defines (`function NAME`, `SK.NAME =`, top-level `var NAME =`) that appear as a whole word in any file in `tests/`. This is an upper bound. "Before" is `tests/` without `object-creation.js`. "After" is with it. A name that appears only in a source-text string (for example `buildDim` in the check text) counts as a match, so the browser-file numbers rise by text match, not by a call.

| File | Before | After |
|---|---|---|
| `sketch/author.js` | 4 of 9 | 4 of 9 |
| `sketch/parallel.js` | 2 of 5 | 2 of 5 |
| `sketch/annot.js` | 19 of 37 | 19 of 37 |
| `sketch/hatch.js` | 6 of 22 | 6 of 22 |
| `sketch/core.js` | 6 of 9 | 6 of 9 |
| `sketch/app/draft.js` | 0 of 10 | 3 of 10 (text match only: `buildDim`, `draftUp`, `hatchUp`) |
| `sketch/app/tools.js` | 0 of 19 | 2 of 19 (text match only: `startStroke`, `addPoint`) |
| `sketch/app/panels.js` | 2 of 13 | 3 of 13 (text match only: `addImage`) |
| All files in `sketch/` and `sketch/app/` | 212 of 739 | 223 of 739 |

The creation functions in `author.js` and `parallel.js` (for example `stroke`, `buildItem`, `specOf`) are reached through `SK.authorDetail` and `SK.parallelOf`, so the name match does not count them. The numbers do not move for them, although the checks now cover them.

## Completion report

- **What changed:** added `tests/object-creation.js` and this ticket. No app file changed.
- **Why:** no test checked the fields and values of the stroke, note, dimension, hatch and image items.
- **Files affected:** `tests/object-creation.js` (new), `docs/tickets/QD-TEST-013.md` (new).
- **Tests added:** 30 lines of checks, 29 ok and 1 WAIT (section 6), with browser-only items listed in section 9.
- **Tests executed:**
  - `node tests/object-creation.js` on the current code: 29 `ok`, 1 `WAIT`, exit 0.
  - A deliberate break of the hatch outline default in `sketch/author.js`, in a scratch copy: 1 check fails, exit 1. The scratch copy was deleted.
  - The name-match count before and after (section 10).
  - `tools/test-all.js` was not run (not asked, and the ticket rules say to run it only with `--only` or `--sector`).
- **Result:**
  - Pass lines: 29 `ok` lines.
  - Fail lines: none.
  - WAIT lines: `WAIT a note and a dim keep a size other than the paper size through the parallel  the parallel spec does not write text_scale, so a note sized 2x comes back at paper size (0.0938 in, not 0.1875). The owner must decide whether the saved parallel spec carries size (a format change).`
  - Summary line: `all 29 object creation checks passed, 1 WAIT`.
- **App code changed:** none. No check failed for an app error that a small fix would solve.
- **Known limitations:**
  - Image creation, the pointer paths and the angular dimension are browser only (section 9).
  - The browser checks read source text, so they break on a reformat.
  - The size WAIT (section 8).
- **Recommended next:** the owner decides on the parallel size field. Then a browser test for the pointer paths, starting with the note and dimension, which the page builds with the text measure.
