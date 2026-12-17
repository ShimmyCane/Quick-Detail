# QD-TEST-032: Offline operation: saving works on this device, and the cloud state shows offline

**Version:** 6.1 (no app change)
**Phase:** 2, roadmap item 2.4 (offline operation)
**Status:** done, pending review. The browser test prints no FAIL and exits 0 on five runs in a row. No app file changed.

## 1. Problem being addressed

The app is local-first. Drawings and notes are saved to IndexedDB on this device, and the Cloud button shows a warning dot when the device is offline (`sketch/app/cloud-ui.js`, `cloudDotState` and `renderCloudDot`). No test checked that drawing and saving still work with the network off, or that the data is still there after a reload.

## 2. Expected outcome

1. `tests/browser-offline.js` (new). A Node test with Playwright, headless Chromium, the real `index.html`, and a temporary browser context. The network is off before the page loads. Every outside (http and https) request is blocked. If Playwright is missing, the test prints a skip line and exits 0. It waits for conditions and uses no fixed sleeps.
2. The checks:
   - the browser is offline before the app is used, and the app starts with no page error;
   - a stroke is drawn and a note is typed, and both are saved to IndexedDB (`SK.DB`, store `details`) once the save settles;
   - the reload, with the network still off, opens the same detail, with the same stroke and note, and the sheet paints the drawing;
   - the cloud dot has the `warn` class (read from the dot's class set by `renderCloudDot`, not from its colour);
   - when the network comes back (`setOffline(false)`), nothing is lost, and the sheet still shows the drawing;
   - no page error at the end.
3. `docs/tickets/QD-TEST-032.md` (this ticket).

## 3. Files or components likely affected

- `tests/browser-offline.js` (new): the test.
- `docs/tickets/QD-TEST-032.md` (new): this ticket.
- No file under `sketch/` or `index.html` is changed.
- `tools/test-all.js` is not edited and not run. `docs/test-report/`, `docs/code-map/` and `docs/conversation-v6.1.md` are not edited.

## 4. Dependencies

- Playwright, already installed on this machine (it is not a new dependency and there is no `package.json`).
- No change to the app.

## 5. Implementation notes

- The save is debounced by 400 ms (`saveSoon` in `sketch/app/details.js`). The test waits until the IndexedDB copy of the open detail has the same items as the open detail in the app. It reads IndexedDB and awaits each read, with one animation frame between checks.
- Playwright's `page.waitForFunction` does not await a predicate that returns a Promise. It treats the Promise as true at once. The first version of the test used it for the save wait and passed too early, so the save wait now awaits each read. This was a fault in the test, not in the app.
- The view is fitted again when a detail opens. After the reload the drawing sits at a different place on the sheet (the view moved from `-5.63, -3.75` to `-2.09, -4.83`), so the pixel count of the sheet differs by a small amount (4071 before, 4144 after). The test therefore checks that the sheet paints dark pixels after the reload, and does not require the same count. It requires the same count only between the reload and the return of the network, when the view does not move.
- The cloud library is blocked in this test, so the dot is `warn` for that reason too. The dot does not tell "offline" apart from "library did not load" in this test. The test checks the `warn` class, which both causes give.

## 6. Tests required

Run on this branch: `node tests/browser-offline.js`, five times, one after another, each run alone.

Output of one run (all five runs gave the same result):

```
ok   the browser is offline before the app is used
ok   the app starts offline with no page error
ok   a stroke draws on the offline sheet
ok   the stroke is saved locally
ok   the note is added on the offline sheet  stroke,note
ok   the note is saved locally
ok   IndexedDB holds the stroke and the note  stroke,note notes ["SILL PAN"]
ok   the sheet shows the drawing before the reload  ink pixels 4071
ok   the reload opens the same detail
ok   the reload shows the same drawing and note  stroke,note
ok   the saved note text is still there after the reload
ok   the sheet paints the drawing after the reload
ok   the cloud dot shows the warn state while offline  cloud-dot warn | Cloud connection problem
ok   the browser is back online
ok   after the network returns, the drawing is still on the sheet  stroke,note
ok   after the network returns, the saved detail matches the sheet
ok   after the network returns, the note is still saved
ok   after the network returns, the sheet still paints the same view of the drawing
ok   no page errors
all passed
```

5-run result: runs 1 to 5 each exit 0, with 19 ok and 0 FAIL. Result: pass.

## 7. Completion report

- Done: `tests/browser-offline.js` written. It covers the offline start, saving to IndexedDB while offline, the reload while offline, the cloud dot's warn state, and the network returning with no data lost.
- App change: none. Every check passed with the app as it is, so no fix was needed.
- Test fault found and fixed while writing it: an async predicate passed to `waitForFunction` was not awaited (see section 5). The save wait now awaits each read. The test was corrected, and no check was weakened or removed.
- Open: nothing in this test waits on an owner decision.

## 8. What is NOT tested

- The upload to the cloud when the network returns. The cloud library is blocked in this test, so no upload runs, and this test makes no claim about it. A separate check is needed for the upload and for the Cloud dot once the library is reachable and signed in.
- The cloud dot's `offline` cause as distinct from "the library did not load". Both give `warn`.
- Real network loss in the middle of a save, and a Supabase response after the network returns.
- Touch and pen input while offline (the test uses the mouse).
