# QD-DOC-001: The detail format is written down and checked against the code

**Phase:** 2.1, the detail format
**Status:** done, pending review. The check passes. No app file changed.

## 1. Problem being addressed

The fields of a detail record, the units, the coordinate system and the IDs are spread over several files. Nothing says in one place what a detail record looks like. The roadmap needs a predictable, documented structure before the format can change safely.

## 2. Expected outcome

1. `docs/format/detail-format.md` (new) describes the detail record: each top-level field with its type and meaning, the six sheet item kinds with their fields, the units and coordinate system, how IDs are made, and the parallel file kept separate. The code is the source of truth. Where the code and the reading differ, the doc says so (section 7).
2. `tests/format-doc.js` (new, Node) checks the doc against `sketch/`. It prints `ok` or `FAIL` lines, prints `WAIT` lines for owner decisions, and exits 1 on any FAIL.
3. This ticket.

## 3. Files

- `docs/format/detail-format.md` (new): the format.
- `tests/format-doc.js` (new): the check. Reads files only. No new package.
- `docs/tickets/QD-DOC-001.md` (new): this ticket.
- Not touched: `sketch/`, `index.html`, `tools/test-all.js`, `docs/test-report/`, `docs/code-map/`, `docs/conversation-v6.1.md`, `package.json` (none exists).

## 4. The checks

`node tests/format-doc.js` (or with a path to another copy of the doc):

1. Every top-level field in the doc's section 2 table appears in `sketch/` as a property, key or string.
2. Every item kind in section 3 appears in `sketch/` as `kind: 'name'`.
3. Every field the code writes into a detail record is named in the doc. The writers are read from `sketch/`: the `newDetail` literal, the copy literals in `sketch/app/cloud-ui.js` and `sketch/app/library.js`, assignments to `d`, `detail`, `mine`, `copy`, `p` and `host` fields in `sketch/app/` (except the item-editing files), the `fork` written on a scene delete, and the `schema` stamp in `sketch/store.js`.
4. Every field an item is written with is named in the doc. Item literals are objects with both `id` and `kind` in `sketch/app/draft.js`, `tools.js`, `panels.js`, `branches.js` and `sketch/author.js`. Item edits are assignments to `it`, `n`, `d` in the item-editing files, and `c.grp` in `selection.js`.
5. A documented field with no writer gives a WAIT.
6. Section 8 of the doc gives one WAIT per owner decision.

Negative tests were run on copies of the doc: a missing item field (`rot`) gives a FAIL, a made-up field gives a FAIL, and a made-up item kind gives a FAIL. Exit code 1 on FAIL was confirmed.

Known limits:
- A writer field counts as named if it appears in backticks anywhere in the doc. Section 7 names `deletedAt`, so the check still passes when `deletedAt` is removed from the section 2 table.
- The key scan is a text scan. A `?:` ternary whose true branch is a bare name can read as a key. The output was reviewed by hand for this run, and the list matched the code.
- Cloud rows made in memory (`cloud`, `preview`, `itemsLoaded`) are checked as writers. They are named in the doc as not stored.

## 5. Run result

Run on commit 53718de plus this work:

```
ok: all checks passed (12 fields, 6 item kinds, 13 detail writers, 35 item writers)
```

Exit code 0.

## 6. WAIT lines (owner decisions)

- WAIT: Should `rating: null` mean "not rated" (the library shows 1) or should the cloud row always store a number?
- WAIT: Should the parallel carry `created`, `modified` and `rating`, so a JSON file is a full copy of the record?
- WAIT: Should the code check item ids are unique when a detail loads, or is the current trust in `uid` enough?
- WAIT: `tests/format-doc.js` is not listed in any sector in `tools/test-all.js`, so the full run fails with "in no sector" until it is added there. Not changed here, as asked.

## 7. Where the code and the doc's first reading differ

The doc's section 7 lists these. The main ones:

- The `details` comment in `sketch/app/base.js` leaves out `rating`, `fork`, `schema` and `deletedAt`.
- The `sketch/core.js` comment says items are `stroke`, `note` or `dim`. The code also makes `hatch`, `image` and `block`.
- The parallel's known-field list includes `rating` and `schema`, but its `detail` block does not carry them. `deletedAt` is not on the list, so it is copied as an extra field when set.
- `deletedAt` is not set by `newDetail`. It is set by the recycle bin (`sketch/app/bin.js`), and is absent on details never binned. The brief's field list did not include it; it was found by the writer scan.
- Item ids are not checked for uniqueness.

## 8. Completion report

- Done: the format doc, the check, and this ticket.
- Check: passes, exit 0.
- Not done: no change to `tools/test-all.js` (not allowed), so the new check is not in the full run until the owner adds it to a sector.
