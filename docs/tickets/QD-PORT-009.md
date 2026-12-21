# QD-PORT-009: Detail format doc checked against the code

**Goal:** `docs/format/detail-format.md` matches what the code writes and reads today. The code is not changed. The format check in `tests/format-doc.js` also checks the new facts: fire rating, schema stamps, and `text_scale`.

**What changed**
- `docs/format/detail-format.md`: the writer lists now name every file that writes each field (for example `deletedAt` is also set by `deleteDetail` in `sketch/app/branches.js`, and `cloudSeen` is written by `uploadNow`). The `schema` row says only the `details` store is stamped and that a record with no schema is read-only. The `fireRating` row lists all four labels. Section 2 has a paragraph on the cloud row (`sketch_details`). Section 3 says what leader ids look like in an item made by `sketch/author.js`. Section 6 lists the parallel's top-level keys, the five spec entry kinds with their fields, the take fields, and the `text_scale` forms that `sketch/author.js` reads. Section 7 has the new differences: the `detail` comment in `sketch/app/base.js`, `cloudSeen` copied as an extra field into the parallel, `fromCloudRow` setting `fireRating` to the string `unrated` on in-memory rows, and `block` entries that `sketch/author.js` skips. The two section 8 WAIT rows are unchanged.
- `tests/format-doc.js`: `SK.setFireRating` calls now count as `fireRating` writers (the old run reported a WAIT for it). New section 5 checks: the fire-rating codes and labels, the write rule, and the parallel and cloud values; the two schema values and the stamp rule; the read-only rule; the parallel's top-level keys and take keys; the extra fields the parallel copies; `text_scale` written by the parallel and read back by `sketch/author.js`; and the `block` case. Section 5 loads the pure modules (`core`, `units`, `hatch`, `annot`, `author`, `parallel`) in Node, as `tests/author.js` does. No browser.

**Gaps found** (in plain English; the doc now covers each one)
1. `deletedAt` is also set by the Delete button path (`deleteDetail` in `sketch/app/branches.js`), not only by the bin functions.
2. `cloudSeen` is written by `uploadNow`, which `uploadToCloud` calls; the doc said `uploadToCloud`.
3. `rating` is also set when a cloud copy is opened or loaded; `scale`, `tags` and `name` are also set when a record is opened with defaults, by the Info panel, by the library's copy paths and by `loadCloudCopy`.
4. `cloudSeen` and `deletedAt` are copied into the parallel's `detail` block as extra fields, because the parallel's known-field list does not name them. The doc named only `deletedAt`.
5. The `schema` row did not say that only the `details` store is stamped, or that a record with no schema is read-only.
6. The `fireRating` row named only the codes' endpoint labels.
7. The parallel's top-level keys (`saved`, `detailId`, `spec`) and the take fields were not listed; neither were the five spec entry kinds and their fields.
8. `text_scale` also has a spec-level form and `text_class`, which `sketch/author.js` reads. The doc named only the item form.
9. Leader ids made by `sketch/author.js` are the item id plus `l` and an index (for example `j3l0`), not `l` ids; the doc said `l` ids.
10. The parallel writes `block` spec entries, but `sketch/author.js` has no reader for them and skips them as an unknown kind.
11. `fromCloudRow` puts the string `unrated` into `fireRating` on in-memory rows. Those rows are never saved as they are.

**How tested**
- `node tests/format-doc.js` on the fixed doc: exit 0. The output is all `ok` lines plus the two existing WAIT lines (the `rating: null` question, and the test not being in a sector). Count: 14 documented fields, 6 item kinds, 15 detail writers, 35 item writers, and the section 5 checks all pass.
- The same test run on the doc as it was at 95eb420: exit 1 with 7 FAIL lines. These are the gaps the new checks catch (the two missing label names, the schema stamp and read-only rows, the `cloudSeen` section 7 mention, the `text_scale` forms, and the `block` mention).

**Open questions**
- Should `sketch/author.js` read `block` entries from a parallel (so a rebuild from the parallel's spec brings back the blocks), or should the parallel stop writing them into `spec.items`? The parallel's own `items` list keeps them either way. This is an owner decision and is not a WAIT row in the doc, since the ticket said to keep the existing ones as they are.
- The cloud recording and snapshot tables (`sketch_recordings`, `sketch_snapshots`) are not described in this doc. They are separate records; say if they should be.
- `tests/format-doc.js` is still in no sector in `tools/test-all.js` (an existing WAIT row). Not changed here, as the lead does `tools/test-all.js`.
