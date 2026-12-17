# QD-TEST-030: The recycle bin keeps a detail's content

**Version:** 6.1 (work on this branch, not yet merged)
**Phase:** 2.3, bin and restore
**Status:** done. One app change (`sketch/app/branches.js`, 2 lines), made under the failure rule. The test passes 5 runs in a row.

## 1. Problem being addressed

`sketch/app/bin.js` (`moveToBin`, `restoreDetail`, `emptyBin`) had no test that checks content. Nothing showed that a detail with every kind of item comes back from the bin exactly as it went in, that its name, tags and rating survive, that emptying the bin really deletes it, or that a detail in the bin is kept off the sheet.

## 2. Expected outcome

A browser test, `tests/browser-bin.js`, on the real `index.html` in headless Chromium, in a temporary browser profile, with outside network blocked. It checks:

- A: a detail with every item kind (stroke, hatch, note, dim, block, image) is saved.
- B: moved to the bin with the library's × and "Move to bin": it leaves the library list and is in the bin.
- C: restored from the bin, its stored items are exactly the same as before (compared as JSON), its name, tags and rating are kept, and it is back in the library list.
- D: moved to the bin again and emptied: the bin is empty and `SK.DB` has no record with its id.
- E: a detail that is not in the bin is on the sheet's Blocks list (checklist and picker); a detail that is in the bin is not.
- F: no page errors.

Waits are page conditions (`waitForFunction`, 50 ms poll, 2 s limit). No fixed sleeps. A timed-out wait does not throw, so the check after it reports the failure.

## 3. Files or components affected

- `tests/browser-bin.js` (new): the test.
- `sketch/app/branches.js` (app change, see section 5): the Blocks checklist and picker now skip details in the bin.
- `docs/tickets/QD-TEST-030.md` (this ticket, new).

Not touched: `tools/test-all.js`, `index.html`, `docs/test-report/`, `docs/code-map/`, `docs/conversation-v6.1.md`, `package.json` (none added).

## 4. Dependencies

- Playwright, already used by the other browser tests (found through Node). No new dependency.
- The test prints a skip line and exits 0 when Playwright is missing.

## 5. Failure found and the app change

Check E (second half) failed on the first run: a block detail moved to the bin was still listed in the sheet's Blocks checklist and in the "Add a finished detail as a block" picker. The cause is in `sketch/app/branches.js`: `blocksChecklist` and `blocksPicker` filter `allDetails` without looking at `deletedAt`.

Change (2 lines, `sketch/app/branches.js`):
- `blocksChecklist`: `d.id !== detail.id && !d.deletedAt && isBlockDetail(d)`
- `blocksPicker`: `d.id !== detail.id && !d.deletedAt && (d.items || []).length && ...`

Why this is allowed under the failure rule: it is a small fix, it does not change the saved format, and it does not change a product rule. The ticket states the rule itself (a detail in the bin is not on the sheet list). `sketch/app/bin.js`, `sketch/app/library.js` and the stored format are unchanged. `node tests/app-parts.js` still passes.

Note for the owner: a block that is already in a detail and whose source is later binned stays in that detail (the block item is kept). It only stops being offered in the lists. The check does not cover that case.

## 6. Tests required

The test file's own checks (A to F above). Run result:

| Run | Exit code |
|---|---|
| 1 | 0 |
| 2 | 0 |
| 3 | 0 |
| 4 | 0 |
| 5 | 0 |

Last run output (all 15 checks ok):

```
ok   A: the detail is saved with every item kind  stroke,stroke,hatch,note,dim,block,image
ok   A: the saved detail has the rating, tags and name it was given  Bin check wall 4 wall,bin test
ok   B: it is no longer in the library list
ok   B: it is marked as in the bin (deletedAt is set)
ok   B: it is listed in the recycle bin  Bin check wall
ok   C: restored: it is no longer marked as in the bin
ok   C: restored: the stored items are exactly the same as before (JSON)  7 items
ok   C: restored: the name, tags and rating are kept
ok   C: restored: it is back in the library list
ok   E: a detail that is not in the bin is on the sheet Blocks list  {"inList":true,"inPicker":true}
ok   E: a detail that is in the bin is not on the sheet Blocks list  {"inList":false,"inPicker":false}
ok   D: emptying the bin removes the detail for good (no record with its id)
ok   D: the emptied bin shows no details
ok   F: no page errors
All checks passed.
```

Before the app change, the E (second half) check was FAIL: `{"inList":true,"inPicker":true}`.

No check was removed, weakened or skipped. `tools/test-all.js` was not run.

## 7. Completion report

- Test added and passing 5 runs in a row, each exit 0.
- One app fix (section 5), needed for the bin rule the ticket states.
- Open point for the owner: the case in section 5 (a block in a detail whose source is later binned) is not covered.
