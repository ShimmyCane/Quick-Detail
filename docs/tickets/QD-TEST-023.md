# QD-TEST-023: Browser test: zoom, pan, selection and deletion on the real page

**Version:** 6.1
**Phase:** test coverage (browser)
**Status:** done, pending review

## 1. Problem being addressed

The browser tests cover tool selection and mouse drawing (QD-TEST-020), but nothing checks the view controls or what happens to the stored items when the view moves. No test confirms that zooming and panning leave the stored item positions alone, that zoom extents frames every item, that a click or a box drag picks the right strokes, or that the Delete key and the undo button act on exactly those strokes.

## 2. Expected outcome

A Playwright test in headless Chromium, run on the real `index.html` with a temporary profile and outside network blocked. It checks:

- S: two strokes are drawn with the pen (set-up for the rest).
- A: Ctrl+wheel zooms in and back out. The point under the pointer stays where it was, and the stored item positions do not change.
- B: the + and - keys zoom in and back out, and the stored item positions do not change.
- C: with the select tool active, a Space+drag on empty sheet moves the view by the drag, and does not move the items, change the zoom, or select anything.
- D: zoom extents puts every item inside the view, centres them, and does not change the stored positions.
- E: a click on a stroke selects it, and does not move it.
- F: a box drag over two strokes selects both.
- G: the Delete key removes both strokes, and a tap on the undo button brings them back exactly.
- H: a click selects one stroke, the Delete key removes it, and a tap on the undo button brings it back exactly.
- I: no page error.

## 3. Files or components likely affected

- `tests/browser-view-select.js` (new): the browser test.
- `docs/tickets/QD-TEST-023.md` (new): this ticket.
- No app file changed.

## 4. Dependencies

Playwright, installed globally in this container. The test skips with a `skip:` line when it is missing. No new package and no `package.json`.

## 5. Implementation instructions

1. The controls, read from the app source:
   - Zoom with the wheel: Ctrl+wheel on the sheet, handled by the canvas `wheel` listener in `sketch/app/input.js` (`zoomAt`).
   - Zoom with keys: `+` or `=` zooms in by 1.25, `-` zooms out by 0.8 (`sketch/app/rail.js`). The app has no on-screen zoom in or out buttons.
   - Pan: Space+drag (`spaceDown` in `sketch/app/rail.js`, `startPan` in `sketch/app/input.js`). A mouse drag on empty sheet with the select tool draws a box instead, so it is not used as the pan gesture.
   - Zoom extents: `#extentsBtn` (`fitAll` in `sketch/app/input.js`).
   - Select tool: `.lrail [data-act="select"]` (`onLeftBarTool` in `sketch/app/rail.js`). A click on an item picks it (`selectDown` and `pickAt` in `sketch/app/tools.js`).
   - Box select: a drag from empty space, left to right, picks what is wholly inside (`finishMarquee` in `sketch/app/selection.js`).
   - Delete: the Delete or Backspace key with a selection (`sketch/app/rail.js`, `deleteSelected` and `deleteGroup` in `sketch/app/selection.js`).
   - Undo: a tap on `#undoCorner` (`sketch/app/rail.js`, `undo` in `sketch/app/changes.js`).
2. Read the items from `detail.items` and the view from `view`, as copies, so the checks compare the stored data.
3. Convert stored points to screen pixels with `SK.toScreen(view, …)` only to choose where the mouse goes.
4. Run with `node tests/browser-view-select.js`. A missing control prints a `WAIT` line with the reason, and is not counted as a failure.

## 6. Tests required

The test is the deliverable. Its checks are S and A to I, listed in the test header.

Check that the test can fail: a scratch copy of the app had `zoomAt` changed to zoom about the origin instead of the pointer. The check "the zoom keeps the point under the pointer still" failed (world point moved from (-1.6875, -0.1875) to (0, 0)), and the test exited 1. The copy was deleted.

## 7. Acceptance criteria

- All checks pass on the current code, with no FAIL and no WAIT.
- A deliberate break in the zoom makes the test fail.
- No file in the repository is written by the test. Its browser profile is temporary.
- No app file is changed.

## 8. Risks and possible regressions

- **Zoom extents is capped.** `fitAll` passes a maximum zoom of three times the default zoom to `SK.fitView`, so a small drawing is centred but not enlarged to fill the screen. The test checks that the items are inside the view and centred, not that they fill it.
- **Pan wording.** The Select button tooltip (`index.html`), the help text for "Select and move" and the comment on `selectDown` all say that dragging empty space pans. With a mouse or pen, a drag on empty space draws a box (the select hint says so too). Only a finger pans on empty space. The test uses Space+drag for the pan. The wording was left as it is: `index.html` is not to be edited under this ticket, and the choice between the wording and the behaviour is for the owner.
- **Chromium only, mouse input only.** Touch, pen and Apple Pencil input are not covered, and they are in the manual device checklist.
- **Timing.** Each check waits 30 ms after an action. A slow machine could need more.

## Completion report

- **What changed:** added `tests/browser-view-select.js` and this ticket. No app file was changed, and no check was weakened or removed.
- **Why:** nothing in the browser tests checked zoom, pan, click and box selection, Delete, or undo against the stored items.
- **Files affected:** `tests/browser-view-select.js`, `docs/tickets/QD-TEST-023.md`.
- **Tests added:** 27 check lines in groups S and A to I.
- **Tests executed:** `node tests/browser-view-select.js` on the current code: 27 ok, 0 FAIL, 0 WAIT, exit 0. The test against a scratch copy with `zoomAt` broken: "the zoom keeps the point under the pointer still" failed, exit 1. The scratch copy was deleted. `tools/test-all.js` was not run.
- **Results:** all passed. Stored item positions were identical before and after each zoom, pan, extents and click. Zoom extents put both strokes inside the view and centred them, at the zoom cap. Box select picked both strokes. Delete removed them, and undo restored the exact same list in the same order. The single-stroke Delete and undo gave the same result.
- **Known limitations:** Chromium only, mouse input only. Zoom extents is capped, so it does not fill the screen for a small drawing. The pan wording in the Select tooltip does not match the behaviour (see section 8).
- **Recommended next ticket:** a decision on the pan wording (change the tooltip and help text to say Space+drag, or make an empty-space drag pan), then a touch and pen version of these view checks for the device checklist.
