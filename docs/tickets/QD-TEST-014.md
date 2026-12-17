# QD-TEST-014: Annotation handling is tested: note boxes, leader lines and text lines

**Version:** 5.4 (the current version on `main`; this ticket does not change it)
**Phase:** 1, unit tests (Level A) for notes and their leaders
**Status:** done, pending review. One small app fix in `sketch/annot.js`. One WAIT for the owner.

## 1. Problem being addressed

A note is a text box with one or more leader arrows that point at the drawing. Its text is broken into lines at the set width. Its box height follows the number of lines, and its leaders are worked out from its place and its tips. The existing Node tests touch these functions only in passing (`tests/sketch.js` checks the wrap and one leader), and no test checks the rules directly with exact numbers. Nothing checks the justify setting, an empty note, or a note made from a spec.

## 2. Expected outcome

`tests/annotation.js` (new) runs with fixed numbers and exact expected results, and checks:

1. Text breaks into lines at the set width. The same text always gives the same lines. A line exactly as wide as the box is kept whole. A single long word is kept whole, on a line of its own, and no text is lost.
2. The box height follows the number of lines. A set height is used, and text that does not fit a set height is cut with an ellipsis.
3. The leader starts at the tip, and ends beside the box (the stored path goes from the tip to the box). The arrowhead has its point at the tip. A leader on the right side ends beside the right edge. A bent leader keeps its bend.
4. A note with several leaders gives one path per leader, each on the side of the box it points from, each with its own arrowhead.
5. The justify setting (left, centre, right) moves the text to the right anchor. Auto justify follows the leaders.
6. An empty note gives no text lines and no error. Its box is one line high and it keeps its leader.
7. A note made from a spec (`SK.authorDetail`) gets one leader per tip, with ids in order, and lays out its text as the same rules say.
8. A note with no width: see the WAIT in section 6.

## 3. Files or components likely affected

- `tests/annotation.js` (new): the Node test.
- `sketch/annot.js`: three small edits in `SK.noteLayout` (section 11). No other app file changed.
- `docs/tickets/QD-TEST-014.md` (this ticket, new). The `docs/tickets/` folder was not on this branch; this ticket starts it.
- Not touched: `tools/test-all.js` (not on this branch in any case), `index.html`, `sketch/app/changelog.js`, `docs/conversation-v6.1.md`, `docs/test-report/`, `docs/code-map/`, `package.json` (none exists).

## 4. Dependencies

- None needed to run the test. It is a plain Node script with no new package.
- The method for the coverage numbers is the name-match method in QD-P0-001 (section 10).
- The test loads the real files, as `tests/author.js` and `tests/sketch.js` do: `sketch/core.js`, `sketch/units.js`, `sketch/hatch.js`, `sketch/annot.js` and `sketch/author.js`, with `require`. Nothing is written to disk and no browser is started.

## 5. Implementation instructions

1. Read `sketch/annot.js` (`noteLayout`, and the private `wrap` it uses), and `sketch/author.js` (`buildItem`, the note branch), and the note creation in `sketch/app/draft.js`.
2. Text is measured with a fixed rule: each character is half the text height wide. This makes each expected line break a hand-worked number. For example, the text "aa bb cc dd ee" in a 3-inch box at 1-inch text gives "aa bb", "cc dd", "ee", because "aa bb cc" is 4 inches wide.
3. Expected values come from the formulas in `noteLayout`. For example, a leader from the left to a note at (0, 0) with 1-inch text: the gap is half the text height (0.5), the shoulder is an eighth of an inch (0.125) and the leader lands at 0.6 of the text height down. So the leader ends at (-0.5, 0.6) and its shoulder is at (-0.625, 0.6).
4. Run `node tests/annotation.js` from the project folder.

## 6. Tests required

The test is the deliverable. It prints 43 lines: 42 `ok` and 1 `WAIT`. Groups:

- Text lines: 7 checks.
- Box height: 6 checks.
- Leader and arrowhead: 7 checks.
- Several leaders: 5 checks.
- Justify: 5 checks.
- Empty note: 5 checks.
- Automatic size: 1 `ok` (a spec note with no width is refused) and 1 `WAIT` (see below).
- A note made from a spec: 6 checks.

**The WAIT.** `a note with no width gets an automatic width`. The app has no automatic width. A note with no width gets a box width of `undefined`, which the page cannot draw, and `SK.authorDetail` refuses such a note. The draft tool always sets a width (the drag, or 2 paper inches when there is no drag). The owner must decide what the automatic width is (for example, the width of the longest line). The app was not changed, because that is a product rule. The test prints WAIT, not FAIL, and it still checks for the rule.

**Checks for the test itself.**

- Before the app fix, four checks failed: centre justify, an empty note, a note with no text, and an empty spec note. That is the test catching the three faults in section 11.
- A deliberate break in a scratch copy (not in the repository) removed the three fixes. The test then failed 4 checks and exited 1. The scratch copy was deleted.

## 7. Acceptance criteria

- All checks pass on the app as changed by this ticket, and the one WAIT is printed. Met: 42 `ok`, 1 `WAIT`, exit 0.
- A deliberate break in the note layout makes the test fail. Met: 4 failures, exit 1.
- The other Node-only tests still pass. Met: 16 files, all exit 0 (listed in the completion report).
- No file in the repository is written by the test. Met.

## 8. Risks and possible regressions

- **Fixed text width.** The test uses a made-up measure (half the text height per character). Real fonts give other widths, so the line breaks in the page can differ. The rules being checked (break at the width, keep a word whole, the height of the box) do not depend on the font.
- **A long word runs past the box.** A single word wider than the box is kept whole, which is what the ticket asks. It is not cut at the edge, so it runs past the right side of the box. The test checks that it is not lost. Whether it should be cut or wrapped is a product question, not a test failure, and it is not in the WAIT list.
- **Leader direction.** The stored leader path runs from the tip to the box. The ticket wording "starts at the box and ends at the tip" describes the same two ends in the other order. The test checks the stored order, with exact points.
- **Justify has no control.** No control in the page sets the `justify` setting (only `auto` is set, by the draft tool and the spec). The centre fix therefore changes nothing a user can see today. It matters only for data that sets `justify` to `center`.
- **Ellipsis.** Text cut to fit a set height loses its last words, by design. The test checks the ellipsis rule only.

## 9. Browser only (not run in Node, with the reason)

These parts are not run by `tests/annotation.js`.

| Function or part | File | Reason |
|---|---|---|
| `SK.measure` (the real text width) | `sketch/paint.js` | Needs a canvas. The test uses a fixed measure, as in section 5. |
| `redraw`, and drawing the text and arrows | `sketch/app/canvas.js`, `SK.paint` in `sketch/paint.js` | Draw on a 2D canvas. Checking the picture needs a canvas to compare. |
| `handlesOf` (drag handles of a note) | `sketch/app/canvas.js` | Builds the handles from the page's current settings and view. |
| The draft tool (tap or drag to place a note; width from the drag) | `sketch/app/draft.js` | Reads pointer events. |
| Note text editing (`openEditor`) | `sketch/app/editor.js` | Uses the page's text box and keyboard. |
| Justify control | none | No control in the page sets `justify`, so there is nothing to test in the page. |

## 10. Coverage numbers (name-match method)

Method, as in QD-P0-001: for each file, count the names it defines (`function NAME`, `SK.NAME =`, top-level `var NAME =`) that appear as a whole word in any file in `tests/`. The counts are an upper bound. "Before" is the `tests/` folder without `annotation.js`. "After" is with it.

| File | Before | After |
|---|---|---|
| `sketch/annot.js` | 19 of 37 | 20 of 37 |
| `sketch/author.js` | 4 of 9 | 4 of 9 |

Reading these numbers: `noteLayout` and `authorDetail` were already named by existing tests, so the count does not show the new depth. The count cannot see a name that is only reached through another function. Private helpers such as `wrap` are not counted at all. For this area, the checks in `tests/annotation.js` are the better measure. The one new name is `SK.arrowPrims`, which has a direct check for its point and back.

## 11. The app change

Three small edits in `SK.noteLayout` (`sketch/annot.js`). Nothing else.

1. **Empty and missing text give no text lines.** Before: an empty note's text was split into one blank line, and a note with no `text` field showed the word "undefined". After: a missing `text` counts as empty (`note.text == null` gives `''`), and empty text gives no lines (`text === '' ? []`). Why: the rule is "an empty note gives no text lines and no error". Nothing visible changes, because a blank line draws nothing. The box height is unchanged (one line for an empty note, from `Math.max(1, lines.length)`). Nothing in the canvas or in `tools/note-blocks.js` depends on an empty note's blank line (checked).
2. **Centre justify is centred.** Before: the text anchor was the left edge of the box for centre as well as left, so centred text sat on the left edge. After: the anchor is the middle of the box for `center` (`x + w / 2`). Why: the ticket's expected outcome is that the justify setting moves the text the right way. No control sets `center` in the page, so no user sees the change today.

Nothing changes in the saved format, the item shape, or any product rule.

## Completion report

- **What changed:** added `tests/annotation.js` and this ticket. Three small edits in `sketch/annot.js` (section 11).
- **Why:** the note and leader rules had no direct check. Four checks failed on the unchanged app: centre justify, an empty note (one blank line), a note with no text ("undefined"), and an empty spec note. These are the faults in section 11.
- **Files affected:** `tests/annotation.js` (new), `sketch/annot.js` (lines 126 to 128 and 144 to 147), `docs/tickets/QD-TEST-014.md` (new).
- **Tests added:** 43 checks in 8 groups (section 6). Browser-only parts are listed in section 9.
- **Tests executed:**
  - `node tests/annotation.js` before the app fix: 4 FAIL, exit 1.
  - `node tests/annotation.js` after the app fix: all `ok` except one WAIT, exit 0.
  - A deliberate break of the three fixes in a scratch copy: 4 FAIL, exit 1. The scratch copy was deleted.
  - The other Node-only tests, run one by one, all exit 0: `analyze`, `app-parts`, `author`, `blocks`, `cloud`, `gif`, `hatch`, `image`, `lanes`, `parallel`, `pen-calibration`, `sketch`, `sketchy-line`, `stroke-arc`, `versions`, and `annotation` itself (16 files). Browser tests (any file that mentions Playwright or Chromium) were not run.
  - `tools/test-all.js` is not on this branch, so no sector run was done.
- **Results:**
  - Pass lines: 42.
  - WAIT lines: 1. `WAIT a note with no width gets an automatic width  box width undefined (the app has no automatic width yet; the owner must decide what it is)`.
  - Fail lines: none on the current code.
  - Summary lines: `all annotation checks passed` and `1 WAIT: the owner must decide (see the WAIT lines above)`.
- **App code changed:** `sketch/annot.js`, as in section 11.
- **Known limitations:**
  - The text width is a fixed made-up measure, not a real font (section 8).
  - A single long word runs past the box edge; it is kept whole, not cut (section 8).
  - Browser parts are not tested (section 9).
  - Coverage numbers are an upper bound (section 10).
  - Not in any sector (the sector runner is not on this branch).
- **Recommended next:**
  - The owner decides the automatic width for a note with no width (the WAIT).
  - The owner decides what a single long word should do at the box edge.
  - Test the hit test and snap points of notes (`SK.hitItem`, `SK.snapPoints`), which no test checks by name.
