# QD-TEST-003: An interrupted or failed save leaves the last safely saved state recoverable

**Version:** 6.1 (test-only ticket)
**Phase:** 1.3, integration (save and recovery). Roadmap acceptance test 5.
**Status:** done, with three checks failing on the current code (kept on purpose, see section 6)

## 1. Problem being addressed

Nothing tested what happens when a save fails part-way. `saveDetail` in `sketch/app/details.js` writes two records in two separate calls inside one `Promise.all`: the detail to the `details` store, and its JSON parallel to the `parallels` store. If the first write fails, or the second fails after the first has succeeded, the stored state could be lost or could mix two saves. The roadmap's acceptance test 5 requires that the last safely saved state stays recoverable.

## 2. Expected outcome

A detail is saved successfully (version 1). A later save (version 2) is then made to fail:

1. at the first write (the `details` record is refused);
2. at the second write (the `details` record is written, then the `parallels` write is refused).

After each failure the page is reloaded and the stored record and parallel are read back. Checks:

- **(a)** first write fails: the stored details record is exactly as the last successful save left it.
- **(b)** after either failure, the stored details record and its parallel come from the same save. Checked straight after the failure (before any reload) and again after the reload.
- **(c)** after either failure, the detail can be opened in the app, and its items match the last successful save.

## 3. Files or components likely affected

- `tests/save-recovery.js` (new): the browser test.
- `docs/tickets/QD-TEST-003.md` (new): this ticket.
- No file under `sketch/` or `index.html` is changed. The test-only rule applies: a failing check is kept, and the app is not fixed here.

## 4. Dependencies

QD-TEST-002 (`tests/detail-reopen.js`, same fixture and reopen pattern). Playwright, which is installed in this container.

## 5. Implementation instructions

1. Run in the real page (`index.html`) in headless Chromium, in a new browser context (a temporary profile), with all outside network requests blocked.
2. A wrapper around `SK.DB.put` refuses a put to one named store while armed, without touching IndexedDB. It is installed per page load and the original is restored at the end of the test.
3. Save version 1 with `saveNow()`, reload, and confirm it is stored.
4. Arm the wrapper for `details`, change the note and add a stroke, and call `saveNow()`. Record the error. Read the store before reload, wait 300 ms, reload, and read again.
5. Repeat on a second detail with the wrapper armed for `parallels`.
6. Reopen through the app (`loadDetails()` and `openDetail()`) and compare the items with version 1.

## 6. Tests required

The test is the deliverable. Its output on the current code:

```
ok   baseline: version 1 is stored before any failure
info first write: the save reported  simulated write failure on details
info first write, before reload: details items  ["stroke","note \"Version one note\""]
info first write, before reload: parallel items  ["stroke","note \"Version two note\"","stroke"]
FAIL (b) first write fails: before any reload, the details record and its parallel come from the same save  mismatched in the store until the next open
info first write: stored details items  ["stroke","note \"Version one note\""]
info first write: stored parallel items  ["stroke","note \"Version one note\""]
ok   (a) first write fails: the stored details record is exactly as the last successful save left it
ok   (b) first write fails: the stored details record and its parallel come from the same save
ok   (c) first write fails: the detail can be opened in the app
ok   (c) first write fails: its items match the last successful save
ok   baseline: version 1 of the second detail is stored before any failure
info second write: the save reported  simulated write failure on parallels
info second write, before reload: details items  ["stroke","note \"Version two note\"","stroke"]
info second write, before reload: parallel items  ["stroke","note \"Version one note\""]
FAIL (b) second write fails: before any reload, the details record and its parallel come from the same save  mismatched in the store until the next open
info second write: stored details items  ["stroke","note \"Version two note\"","stroke"]
info second write: stored parallel items  ["stroke","note \"Version two note\"","stroke"]
ok   (b) second write fails: the stored details record and its parallel come from the same save
ok   (c) second write fails: the detail can be opened in the app
FAIL (c) second write fails: its items match the last successful save  opened items differ from version 1
ok   no page errors during the run
3 check(s) failed
```

Exit code 1. The three FAIL lines are the app's real behaviour, not test errors. They are not weakened or removed.

**Behaviour observed, and why:**

- **First write fails.** The details record stays as version 1 (check (a) passes). But `saveDetail` (`sketch/app/details.js`, lines 48 to 54) issues the `parallels` put in the same `Promise.all`, and it still runs, so the store holds version 2's parallel next to version 1's record until the next open. A reload hides this: `openDetail` (`sketch/app/details.js`, line 110) rewrites the parallel from the details record, so after reload they agree (version 1). The opened detail is version 1 (check (c) passes).
- **Second write fails.** The details record is version 2 (written before the failure), and the parallel stays version 1. Before reload they are mismatched. After reload, `openDetail` rewrites the parallel from the details record, so they agree again, but both now hold version 2, the save that reported an error. Opening the detail shows version 2, not the last successful save (check (c) fails).

**Answer to (b), in plain words:** after a failed second write, the details record and its parallel do come from different saves while the page is still open or the store is untouched; after a reload they match each other, but both reflect the failed save, not the last successful one.

## 7. Acceptance criteria

- The test runs and reports every check, including the three that fail on the current code.
- Its only failing lines are the three described in section 6.
- The wrapper is restored at the end, and the browser context is closed, so no profile is kept.
- No file in the repository is written by the test.

## 8. Risks and possible regressions

- **Simulated failure, not a crash.** The wrapper refuses the put before IndexedDB sees it. A real interruption (tab closed between the two transactions, quota error mid-write) is not reproduced. Two separate transactions mean the same mismatch is possible there.
- **Timing.** The test waits 300 ms after the failed save and 200 ms after `openDetail`. A slow machine could read too early; the check would then fail rather than pass wrongly.
- **Live JSON file not covered.** `writeLive` writes from the in-memory detail, which already holds version 2 after a failed save. Not tested here.
- **Chromium only.** Safari's IndexedDB behaviour is not covered.

## Proposed fix (not implemented here)

The root cause is that `saveDetail` writes two records in two transactions. A fix would:

1. Add a multi-store write to `SK.DB` in `sketch/store.js`, for example `putMany([[store, value, key], ...])`, that uses one `db.transaction(['details', 'parallels'], 'readwrite')`. Either both records commit or neither does. This closes both the first-write and second-write mismatch.
2. Make `saveDetail` (`sketch/app/details.js`, lines 48 to 54) call it instead of `Promise.all`.
3. Decide what the in-memory cache should hold after a failed save. `cacheDetail(d)` on line 49 runs before the write, so memory keeps version 2 while the store holds version 1. Either restore the cache on failure, or mark the detail as unsaved so the next save retries it.
4. Then flip checks (b) and (c) in `tests/save-recovery.js` from FAIL to ok, with no change to the checks themselves.

## Completion report

- **What changed:** added `tests/save-recovery.js` and this ticket. No app file changed.
- **Why:** roadmap acceptance test 5, that the last safely saved state is recoverable after a failed save.
- **Files affected:** `tests/save-recovery.js`, `docs/tickets/QD-TEST-003.md`.
- **Tests added:** checks (a), (b) (before and after reload) and (c) for each of the two failure points, plus "no page errors".
- **Tests executed:** the test alone, with `node tests/save-recovery.js`, on the current code. Output in section 6. A debug script in the scratchpad confirmed that `openDetail` rewrites the parallel on every open.
- **Results:** 9 ok lines and 3 FAIL lines (12 checks in all). The failures are real app behaviour (section 6).
- **Known limitations:** simulated refusals only; Chromium only; the live JSON file is not covered.
- **Recommended next ticket:** a single-transaction write for `saveDetail` (section "Proposed fix"), as its own ticket. It would turn the three FAIL lines into ok.

## Follow-up: fixed in the same PR

The checks above failed when the test was written. The app was then fixed, with the checks unchanged, except where noted:

- `SK.DB.putMany` (sketch/store.js) writes several stores in one IndexedDB transaction. `saveDetail` (sketch/app/details.js) uses it for the details record and its parallel, so a failed save leaves the last saved pair as it was.
- A write that throws midway aborts the whole transaction, so earlier writes in it do not commit.
- The test's failure injection moved from wrapping `SK.DB.put` to refusing `IDBObjectStore.put`, because a save no longer calls `SK.DB.put`. The checks are unchanged. The old code still fails three checks with the new injection.
- Known limit: the in-memory copy of the detail still holds the unsaved change after a failed save. The next save retries it.
