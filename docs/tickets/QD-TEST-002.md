# QD-TEST-002: A whole detail saves and reopens unchanged

**Version:** 6.1 (work in PR #102)
**Phase:** 1.3, integration (save and reopen)
**Status:** done, pending review

## 1. Problem being addressed

No test checked that a complete detail survives a save and reopen. The existing browser tests draw strokes and check the screen, but nothing stores a detail, reloads the page, and compares what comes back.

## 2. Expected outcome

A detail that holds every item kind (stroke, note with a leader, dimension, hatch, image) is saved, the page is reloaded, and the stored items are identical to the ones made. Its name, scale, tags and rating are kept, its JSON parallel is written, a second detail does not disturb it, and an edit made after reopening is kept.

## 3. Files or components likely affected

- `tests/detail-reopen.js` (new): the browser test.
- `tools/test-all.js`: the test is added to the "Saving, versions and cloud" sector.
- No app file changed.

## 4. Dependencies

QD-TEST-001 (the runner that reports the sector). Playwright, which is installed in this container.

## 5. Implementation instructions

1. Run in the real page (`index.html`) in headless Chromium, in a new browser profile, with all outside network requests blocked.
2. Build the detail inside the page with fixed values. The image is a flat grey JPEG made from a canvas.
3. Save with `saveNow()`, then reload the page, so nothing is read from memory. Read the stored record and parallel from IndexedDB with `SK.DB`.
4. Compare the stored items with the made items, as JSON, item by item.
5. Reopen through the app (`loadDetails()` and `openDetail()`) and compare again.
6. Save a second detail, reload, and check the first again.
7. Edit a note, save, reload, and check the edit.

## 6. Tests required

The test is the deliverable. Its checks are A to E, listed in the test header, plus "no page errors".

Check that the test can fail: a copy of the app was changed so the image is dropped when saving. The test then failed five checks (A twice, C, the reopen check, and the second-save check), and exited 1. The copy was deleted.

## 7. Acceptance criteria

- All checks pass on the current code.
- A deliberate break in saving makes the test fail.
- No file in the repository is written by the test. Its browser profile is temporary.

## 8. Risks and possible regressions

- **Timing.** The test waits 200 ms for the app to open the detail after `openDetail`. On a slow machine this could read too early; the check would then fail rather than pass wrongly.
- **Browser only.** This runs in Chromium. Safari's IndexedDB behaviour (the iPad) is not covered; it is in the manual device checklist.
- **Item shapes are copied by hand** from the source comments. If an item shape changes, the fixture must change too.

## Completion report

- **What changed:** added `tests/detail-reopen.js`, and the test to its sector.
- **Why:** the first save-and-reopen guarantee of the roadmap.
- **Files affected:** `tests/detail-reopen.js`, `tools/test-all.js`, this ticket.
- **Tests added:** five groups of checks (A to E) and an error check.
- **Tests executed:** the test alone; a deliberate break in saving (in a scratch copy only); the full runner.
- **Results:** the test passed all nine checks. The deliberate break made five checks fail.
- **Known limitations:** Chromium only; the fixture is hand-written; no performance measurement.
- **Recommended next ticket:** QD-P0-001 (below), then the schema ticket for Phase 2.
