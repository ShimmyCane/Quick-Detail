# Regression index

Rule (roadmap 1.5): every confirmed bug produces a test that reproduces it, and that test stays in the suite.

This page lists every bug found and fixed so far, the test that reproduces each one, and the file it was fixed in. It also lists the open decisions the owner has still to make, and the one check that was retired by the owner.

Each row has four facts:

- **Test and check name.** The test file, and the check line it prints (the name is copied from the test's source text).
- **Fixed in.** The app file that holds the fix, and the commit that made it.
- **Status.** `fixed`, `waiting on the owner`, or `retired by owner decision`.
- **Fails on old code.** The test was run against the file as it was just before the fix (see the notes below). `yes` means the check printed FAIL there, so the test really catches the bug.

Check every link with `node tests/regression-index.js`. It prints `ok`, `WAIT` or `retired` for each row, and `FAIL` for any broken link.

## Fixed bugs

| ID | Bug, in plain English | Ticket | Reproducing test | Check name (as printed) | Fixed in | Status | Fails on old code |
|---|---|---|---|---|---|---|---|
| R-01 | A save wrote the drawing and its JSON copy in two separate steps. If the second step failed, one could be saved without the other. | QD-TEST-003 | `tests/save-recovery.js` | `(b) first write fails: before any reload, the details record and its parallel come from the same save` | `sketch/store.js` (putMany, one transaction) and `sketch/app/details.js` (saveDetail); commit 0f1b0ed | fixed | yes, at 0f1b0ed^ (3 checks FAIL) |
| R-02 | A detail's unknown top-level fields (for example a future field) were kept in the saved record but dropped from the JSON copy. | QD-TEST-004 | `tests/unknown-fields.js` | `D: the parallel keeps the unknown top-level fields (futureField, futureNumber)` | `sketch/parallel.js` (detailBlock); commit 0f1b0ed | fixed | yes, at 0f1b0ed^ (1 check FAIL) |
| R-03 | Live JSON file writes could land out of order, so an older text could overwrite a newer one. | QD-TEST-005 | `tests/livefile.js` | `(2) writes requested in order land in order` | `sketch/livefile.js`; commit 0f1b0ed | fixed | yes, at 0f1b0ed^ (2 checks FAIL) |
| R-04 | Without the File System Access API, choosing a live JSON file threw an exception instead of saying it is not supported. | QD-TEST-005 | `tests/livefile.js` | `(4) choose() without the API does not throw` | `sketch/livefile.js`; commit 0f1b0ed | fixed | yes, at 0f1b0ed^ (1 check FAIL) |
| R-05 | A detail with no name showed a blank title in its export summary, not "Untitled detail" as on the sheet. | QD-TEST-006 | `tests/export-files.js` | `metadataPreview: an unnamed detail is "Untitled detail", as on the sheet` | `sketch/analyze.js`; commit 0f1b0ed | fixed | yes, at 0f1b0ed^ (1 check FAIL) |
| R-06 | Feet and inches: 12 1/2 inches printed as 1'-1/2" instead of 1'-0 1/2". | QD-TEST-008 | `tests/units-scale.js` | `12 1/2 prints as 1'-0 1/2"` | `sketch/units.js` (formatLength); commit a5ff203 | fixed | yes, at a5ff203^ (FAIL, got 1'-1/2") |
| R-07 | A negative length typed in inches (for example -5") was read as a positive 5. | QD-TEST-008 | `tests/units-scale.js` | `a negative length reads as null` | `sketch/units.js` (parseLength); commit a5ff203 | fixed | yes, at a5ff203^ (FAIL, got 5) |
| R-08 | An angular dimension with both points on one ray from the vertex measured 360 degrees instead of 0. | QD-TEST-009 | `tests/dimension-math.js` | `angular with both points on one ray measures 0 degrees` | `sketch/annot.js` (angularArc); commit e25307a | fixed | yes, at e25307a^ (3 checks FAIL, got 360) |
| R-09 | An empty note gave one blank line of text. | QD-TEST-014 | `tests/annotation.js` | `an empty note gives no text lines` | `sketch/annot.js` (noteLayout); commit 03350f5 | fixed | yes, at 03350f5^ (FAIL, got 1 line) |
| R-10 | A note with no text showed the word "undefined" on the sheet. | QD-TEST-014 | `tests/annotation.js` | `a note with no text at all gives no text lines and no word "undefined"` | `sketch/annot.js` (noteLayout); commit 03350f5 | fixed | yes, at 03350f5^ (FAIL, got "undefined") |
| R-11 | Centre-justified note text sat on the left edge of its box, not in the middle. | QD-TEST-014 | `tests/annotation.js` | `justify centre puts every line centred on the middle of the box` | `sketch/annot.js` (noteLayout); commit 03350f5 | fixed | yes, at 03350f5^ (FAIL, got 0) |
| R-12 | A version file with a changed byte inside a stored file opened without any error. | QD-TEST-015 | `tests/serialization.js` | `a changed byte in state.json (checksum does not match)` | `sketch/versions.js` (readZip checks each file's CRC-32); commit 18ce14b | fixed | yes, at 18ce14b^ (FAIL, no error raised) |
| R-13 | A damaged version file whose directory points past the end failed with a raw RangeError instead of a clear message. | QD-TEST-015 | `tests/serialization.js` | `a directory offset past the end` | `sketch/versions.js` (readZip, bounds checks); commit 0bf24b5 | fixed | yes, at 0bf24b5^ (FAIL, RangeError) |
| R-14 | A version file whose entry header had a bad signature was read without any error. | QD-TEST-015 | `tests/serialization.js` | `a file header with a bad signature` | `sketch/versions.js` (readZip, header check); commit 0bf24b5 | fixed | yes, at 0bf24b5^ (FAIL, no error raised) |
| R-15 | A version file with no state.json was accepted. | QD-TEST-019 | `tests/json-import.js` | `a ZIP that is not a version (no state.json) is refused, naming the missing file` | `sketch/versions.js` (SK.openVersionFiles), `sketch/viewer.js` (openVersion); commit 18ce14b | fixed | yes, at 18ce14b^ (FAIL, the function did not exist yet) |
| R-16 | A version file whose state.json was not JSON gave the raw JSON.parse message and did not name the file. | QD-TEST-019 | `tests/json-import.js` | `a version whose state.json is not JSON is refused, naming state.json` | `sketch/versions.js` (SK.openVersionFiles), `sketch/viewer.js` (openVersion); commit 18ce14b | fixed | yes, at 18ce14b^ (FAIL, the function did not exist yet) |
| R-17 | The migration tool reported a file in an unknown format as already current. | QD-MIG-002 | `tests/migrate-details.js` | `a file with an unknown format is skipped, not reported as current` | `tools/migrate-details.js` (migrateRecord); commit d0c38f8 | fixed | yes, at d0c38f8^ (FAIL) |

## Retired by the owner

| ID | Bug, in plain English | Ticket | Reproducing test | Check name (as printed) | Fixed in | Status | Fails on old code |
|---|---|---|---|---|---|---|---|
| R-18 | When one of several sibling branches was deleted, the letter of the last sibling changed (0.2C became 0.2B). | QD-TEST-010 | `tests/snapshots-branches.js` | `deleting a middle sibling relabels the last sibling (0.2C -> 0.2B)` | none. The branch delete action was removed in commit af6cb4e | retired by owner decision | n/a (printed as a retired note, not counted) |

The owner decided on 17 December that branches are never deleted, so the rule about relettering after a delete cannot arise. The check prints as a retired note and does not count as a failure.

## Open decisions (waiting on the owner)

| ID | Open question, in plain English | Ticket | Test that prints it | Check name (as printed) | Fixed in | Status | Fails on old code |
|---|---|---|---|---|---|---|---|
| W-01 | A note or dimension resized by the person lost its size through the parallel file. Decided (Q1, DEC-003): the size is saved as an optional text_scale field. | QD-TEST-013 | `tests/object-creation.js` | `a note sized 2x comes back at 2x through the parallel` | `sketch/parallel.js`, `sketch/author.js`; DEC-003 | fixed | yes, at 54a5824 (checked, see note) |
| W-02 | A note with no width had no automatic width. Decided (Q2, DEC-001): it takes the tap width, 2 inches on paper. | QD-TEST-014 | `tests/annotation.js` | `a note with no width gets the tap width: 2 inches at factor 1` | `sketch/annot.js` (noteLayout); DEC-001 | fixed | yes, at 54a5824 (checked, see note) |
| W-03 | A version file saved in another format. Decided by the owner: it is not opened for editing; it is shown as its pictures only, with no history. | QD-TEST-015 | `tests/serialization.js` | `a version file with another schema opens as pictures only (not for editing)` | `sketch/versions.js` (openVersionFiles) and `sketch/viewer.js` (renderOldVersion); QD-VER-001 | fixed | yes, at 08981c2^ (1 check FAIL) |
| W-04 | A drawing spec from another format, or with a bad part. Decided by the owner: it is read part by part, and any part that cannot be read is reported, not refused. | QD-TEST-015 | `tests/author.js` | `one bad item in the middle: exactly that part is reported, by index` | `sketch/author.js` (skipped parts) and `sketch/app/panels.js` (message); QD-IMP-001 | fixed | yes, at 5dbad3c^ (author.js run exits 1) |
| W-05 | A loop already in stored data is dropped silently and not reported to the user. Showing it is a product choice. | QD-TEST-017 | `tests/object-references.js` | `E5 a loop already in stored data is reported to the user` | none (owner decision) | waiting on the owner | n/a |
| W-06 | The app does not show when a copied drawing has changed or its source is missing. Showing it is a product choice. | QD-TEST-017 | `tests/object-references.js` | `F4 the app shows the changed and missing flags to the user` | none (owner decision) | waiting on the owner | n/a |
| W-07 | Importing a detail from a JSON file is not built yet. The owner decides when Phase 4 starts. | QD-TEST-019 | `tests/json-import.js` | `the JSON import of a detail is not built yet` | none (owner decision) | waiting on the owner | n/a |
| W-08 | The live cloud sync round trip is run by hand. The owner runs the checklist and records the date. | QD-TEST-018 | `tests/cloud-sync-manual.js` | `the owner must run docs/checklists/cloud-sync.md by hand` | none (owner decision) | waiting on the owner | n/a |
| W-09 | Finger rule. Decided by the owner: with no pen used, a finger draws; once a pen has been used, a finger pans and two fingers zoom. The app already behaves this way; the test now checks it. | QD-TEST-021 | `tests/browser-touch.js` | `decided rule: with no pen used yet, a one-finger drag on the sheet draws a stroke` | `sketch/app/input.js` (no change needed) | retired by owner decision | n/a (closed by decision) |
| W-10 | Export opens in a new tab. Decided by the owner: keep it; the file can be downloaded from that tab afterwards. The test now checks the new tab. | QD-TEST-025 | `tests/browser-playback-export.js` | `opens in a new tab` | `sketch/app/export.js` (no change needed) | retired by owner decision | n/a (closed by decision) |

## Notes

**How the old-code runs were done.** For each fixed row, a scratch copy of the current tree was made from `git archive HEAD`. The fixed file was then replaced with its version from the commit before the fix (`<commit>^`), and the reproducing test was run there. Nothing in the repository was changed. The commits used: 0f1b0ed for R-01 to R-05, a5ff203 for R-06 and R-07, e25307a for R-08, 03350f5 for R-09 to R-11, 18ce14b for R-12, 0bf24b5 for R-13 and R-14, 18ce14b for R-15 and R-16, and d0c38f8 for R-17. R-12 needed 18ce14b^ rather than 0bf24b5^, because the CRC check was added in 18ce14b.

**Printed names with a prefix.** R-12, R-13 and R-14 are printed by `tests/serialization.js` as `refused with a clear error: ` followed by the check name in the table. The table gives only the name part, which is the text in the test's source.

**Rows that fail on old code for a different reason.** R-15 and R-16 fail on old code because `SK.openVersionFiles` did not exist yet, so the check stops at the call and does not reach the "accepted" step. The check is kept as written and not weakened. R-13 and R-14 fail on old code with the exact symptom in their names.

**Found but not indexed.** These are not confirmed bugs with a test, so they are not rows:

- QD-TEST-006: an accented name loses its accented letters in the file name (`Café wall` becomes `caf-wall`). The test pins the current rule.
- QD-TEST-010: a soft-deleted branch can still show in the Log. Found by reading the code, not tested.
- QD-TEST-012: the box select does not count the stroke width. The test pins the current behaviour, and no WAIT line is printed.
