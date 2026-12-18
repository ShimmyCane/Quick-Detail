# QD-TEST-020: Browser test: tool selection and mouse drawing on the real page

**Version:** 6.1
**Phase:** test coverage (browser)
**Status:** done, pending review

## 1. Problem being addressed

The browser smoke test opens the page and clicks some things, but nothing draws with the mouse and checks what came out. No test confirms that each tool button changes the active tool, that a pen drag stores a stroke whose points follow the drag, or that undo and redo act on the right item.

## 2. Expected outcome

A Playwright test in headless Chromium, run on the real `index.html` with a temporary profile and outside network blocked. It checks:

- A: each tool button changes the active tool (pen, note, dimension, hatch, select).
- B: a mouse drag with the pen adds one stroke, and its points follow the drag.
- C: the note tool adds a note with the typed text.
- D: the undo button removes the last item, and redo brings it back unchanged.
- E: a second drag adds a second stroke, and the first stroke is not changed.
- F: no page errors.

## 3. Files or components likely affected

- `tests/browser-tools-mouse.js` (new): the browser test.
- `docs/tickets/QD-TEST-020.md` (new): this ticket.
- No app file changed.

## 4. Dependencies

Playwright, installed globally in this container. The test skips with a `skip:` line when it is missing.

## 5. Implementation instructions

1. Read the controls and item shapes from the app source, not from memory:
   - Tool buttons: `.lrail [data-act="…"]` in `index.html`, with the tool set by `onLeftBarTool` in `sketch/app/rail.js`.
   - The pen has no button. It is the default tool (`tool = 'draw'`, `sketch/app/base.js`), and the arrow button pressed a second time returns to it.
   - The dimension tool is chosen from the picker: `#dimCur` opens it, and `#dimPicker [data-dimmode="ortho"]` picks it (`sketch/app/rail.js`).
   - Undo: a tap on `#undoCorner`. Redo: hold `#undoCorner`, drag onto `#redoItem` and let go (`sketch/app/rail.js`, `sketch/app/changes.js`).
   - Stroke: `{ id, kind: 'stroke', t0, w, c, pts: [[x, y, pressure, time], …] }` (`startStroke` and `addPoint` in `sketch/app/tools.js`).
   - Note: `{ id, kind: 'note', text, c, at, width, height, size, justify, leaders: [{ id, tip, bends, arrow }] }` (`draftUp` in `sketch/app/draft.js`).
2. Read the active tool with the page's own `tool` variable, and the items with `detail.items`.
3. Convert stored stroke points to screen coordinates with `SK.toScreen(view, …)`, then compare them with the mouse path. The tolerance is 1.5 px.
4. Run with `node tests/browser-tools-mouse.js`. A missing control prints a `WAIT` line with the reason, and is not counted as a failure.

## 6. Tests required

The test is the deliverable. Its checks are A to F, listed in the test header.

Check that the test can fail: a scratch copy of the app had `addPoint` shifted 0.5 world units to the right. The two stroke-follow checks failed (`NOT FOLLOWING`), and the test exited 1. The copy was deleted.

## 7. Acceptance criteria

- All checks pass on the current code.
- A deliberate break in stroke points makes the test fail.
- No file in the repository is written by the test. Its browser profile is temporary.
- No app file is changed.

## 8. Risks and possible regressions

- **Pen selection path.** The pen is reached by pressing the arrow button a second time. If the app adds a real pen button, the check should use it.
- **Dimension picker.** The test opens the picker with a press on `#dimCur`. A change to the picker's press behaviour would make that step fail, or print a `WAIT` if the control moves.
- **Hold timing.** Redo waits up to 2 s for the undo menu to open after a press that lasts 450 ms in the app.
- **Chromium only.** Touch and Apple Pencil input are not covered; they are in the manual device checklist.

## Completion report

- **What changed:** added `tests/browser-tools-mouse.js` and this ticket. No app file was changed, and no check was weakened.
- **Why:** nothing in the browser tests drew with the mouse and checked the stored result.
- **Files affected:** `tests/browser-tools-mouse.js`, `docs/tickets/QD-TEST-020.md`.
- **Tests added:** 20 checks in groups A to F, including "app starts" and the pen-active checks.
- **Tests executed:** the test alone, on the current code (all 20 passed, 0 WAIT); the test against a scratch copy with a deliberate break in stroke points (2 checks failed, exit 1). The scratch copy was deleted.
- **Results:** all passed. Stored stroke points were within 0.01 px of the drag line, and both ends matched the drag ends. The note stored the typed text with one leader. Redo restored the note exactly as it was before undo.
- **Known limitations:** Chromium only, mouse input only. The pen is selected by the second press of the arrow button, because the app has no separate pen button.
- **Recommended next ticket:** a touch and pen version of the same drawing checks, for the device checklist.
