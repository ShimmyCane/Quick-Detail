# QD-DATA-001: Schema field on newly saved details

**Version:** 6.1
**Phase:** 2, schema (decisions Q8 and Q15)
**Status:** done, pending review

## 1. Problem being addressed

A saved detail has no version marker. A future change to the detail format could not tell an old record from a new one, so it could not be migrated safely.

## 2. Expected outcome

Every detail written from now on carries a top-level field `schema` with the value `quick-detail/detail-1`. A detail saved before this change has no `schema` field; it still opens and shows its items unchanged, and it is not written back to the store just because it was opened. The JSON parallel keeps its own schema value, `quick-detail/parallel-1`.

## 3. Files or components likely affected

- `sketch/store.js`: the constant `SK.DETAIL_SCHEMA` is defined here, and `SK.DB.put` stamps the field on every write to the `details` store.
- `tests/detail-schema.js` (new): the browser test.
- `docs/tickets/QD-DATA-001.md` (new): this ticket.
- Not changed: `sketch/app/details.js`, `sketch/parallel.js`, `tools/test-all.js`, `index.html`, `sketch/app/changelog.js`, `docs/conversation-v6.1.md`.

## 4. Dependencies

QD-P0-001 and QD-TEST-002 (the save and reopen test, `tests/detail-reopen.js`). Playwright, which is installed in this container.

## 5. Implementation instructions

1. Define `SK.DETAIL_SCHEMA = 'quick-detail/detail-1'` in `sketch/store.js`, next to `SK.DB`.
2. In `SK.DB.put`, when the store is `details` and the value is an object, write a copy of the value with `schema` set to `SK.DETAIL_SCHEMA`. The caller's object is not changed.
3. Do not touch the open path. `openDetail` and `loadDetails` only read the `details` store; they write the `parallels` store, which is not changed here.
4. The test saves a new detail and reads the stored record after a reload. It then writes a schema-less record with a realistic item list, opens it through the app, and compares the items and the raw stored JSON before and after the open.

## 6. Tests required

`tests/detail-schema.js`, in the style of `tests/detail-reopen.js`: real page at `index.html`, temporary profile, outside requests blocked, `ok` or `FAIL` lines, exit 1 on failure, and a `skip:` line when Playwright is missing.

Checks:

- 1: a detail saved now has schema `quick-detail/detail-1` in the stored record.
- setup: the schema-less fixture is stored without a `schema` field (precondition for check 2).
- 2: the schema-less record opens in the app and its items are unchanged.
- 3: opening the schema-less record does not write it back (raw stored JSON is the same before and after).
- no page errors.

Check that the test can fail: in a scratch copy of the repository, the stamp line in `sketch/store.js` was removed. Check 1 then failed with `schema: undefined`, and the test exited 1.

Existing test `tests/detail-reopen.js` is run directly as well.

## 7. Acceptance criteria

- All checks pass on the current code.
- A deliberate break (removing the stamp) makes check 1 fail.
- The existing save and reopen test still passes.
- No file in the repository is written by the test. Its browser profile is temporary.

## 8. Risks and possible regressions

- **Every writer is covered, by design.** The stamp is in `SK.DB.put`, not in `saveDetail`, because 16 places outside `sketch/app/details.js` write the `details` store directly (bin, branches, library, cloud-ui, log, panels, library-info). Putting the stamp only in `saveDetail` would have left most new records unstamped.
- **Fixture bypasses `SK.DB.put`.** Because `SK.DB.put` now adds the field, the schema-less fixture is written through raw IndexedDB. If the fixture shape changes, it must change too.
- **Records gain a field.** Exports and the JSON of a detail record now include `schema`. Nothing in the repository reads it yet, so no behaviour changes.
- **Timing.** The test waits 500 ms after the open before it reads the stored JSON. On a slow machine a late write would be missed, so the check could pass wrongly; this is a known gap.
- **Browser only.** Chromium only. Safari's IndexedDB behaviour is not covered.

## Completion report

- **What changed:** `SK.DETAIL_SCHEMA` and the stamp in `SK.DB.put` (`sketch/store.js`); the new test `tests/detail-schema.js`; this ticket.
- **Why:** Phase 2 schema field (Q8, Q15), so later format changes can be migrated safely.
- **Files affected:** `sketch/store.js`, `tests/detail-schema.js`, `docs/tickets/QD-DATA-001.md`.
- **Tests added:** `tests/detail-schema.js`, checks 1, 2 and 3, the setup check, and the page-error check.
- **Tests executed:** `node tests/detail-schema.js` (pass); `tests/detail-reopen.js` run directly from a scratch copy (pass); a deliberate break in a scratch copy (check 1 failed, exit 1); `versions`, `library-cloud`, `cloud`, `browser-smoke`, `app-parts` and `parallel` run directly (all passed).
- **Results:** `tests/detail-schema.js` printed all five checks `ok`, and "all detail schema checks passed". The deliberate break printed `FAIL 1` and "1 check(s) failed", exit 1.
- **Known limitations:** Chromium only; the 500 ms wait; the fixture is hand-written and bypasses `SK.DB.put`.
- **Recommended next ticket:** the lead's next Phase 2 item, after review.
