# QD-TEST-005: The live JSON file is written correctly, in order, and failures are reported

## Problem

`sketch/livefile.js` keeps a JSON file on the user's computer in step with the open detail, through the browser
File System Access API. No test called any of its functions (QD-P0-001). A write that fails, or lands out of
order, would silently leave a stale or truncated file.

## Expected outcome

`tests/livefile.js`, a Node test that loads `sketch/livefile.js` in a `vm` context. The file handle is a
stand-in (`createWritable()` returning `{ write, close }`, recording text in memory, with injectable failures and
latency), and `SK.DB` is a stand-in in-memory object. It checks:

1. A write replaces the whole file content.
2. Writes for the same detail land in the order they were requested, even when the second is requested before the first finishes.
3. A failed write is reported to the caller, and a later write still succeeds.
4. Without the File System Access API, the module reports it and does not throw.
5. Linking and unlinking a handle for one detail id does not affect another detail's file.

No change to `sketch/` or `index.html`. Checks that fail are kept and reported.

## Result

Run: `node tests/livefile.js` (from the project folder). 21 checks, 18 ok, 3 FAIL, exit code 1.

Failing checks (the module is not changed by this ticket):

- `(2) writes requested in order land in order` and `(2) the file ends with the last text requested` (both FAIL):
  got `second,first`, file ends `first`. `LiveFile.write` has no queue of its own.
  Each call calls `createWritable()` at once, so a slow close can land after a later one. The file ends with the
  stale text (`first`). The app avoids this only because `sketch/app/details.js` (`writeLive`) chains every call on
  `liveChain`. A fix in the module: keep a per-id promise chain inside `SK.LiveFile.write` so ordering does not
  depend on the caller.
- `(4) choose() without the API does not throw`: `choose()` calls `root.showSaveFilePicker` directly, so on a browser
  without the API it throws a synchronous `TypeError` (`root.showSaveFilePicker is not a function`). The panel code
  in `sketch/app/panels.js` checks `supported()` first and hides the control, so the app is not hit. A fix in the
  module: `if (!SK.LiveFile.supported()) return Promise.reject(new Error('This browser cannot write files; use Chrome or Edge on a computer.'));`.

Other observations (not checks):

- A failed write leaves its writable open; the module never calls `abort()`. The browser discards the unclosed
  writable, so the file is not truncated, but an explicit abort would be tidier.
- `write()` for a detail with no linked file resolves silently. This looks intentional (the detail is not linked).

## Files

- `tests/livefile.js` (new)
- `docs/tickets/QD-TEST-005.md` (new)

## Notes

- `docs/conversation-v6.1.md` and `docs/tickets/QD-TEST-002.md` are not in this worktree, so this ticket follows the
  general format and was not checked against QD-TEST-002.
- `tools/test-all.js` is not in this worktree, so it was not run.

## Follow-up: fixed in the same PR

The checks above failed when the test was written. The app was then fixed, with the checks unchanged, except where noted:

- `sketch/livefile.js`: writes for one detail now run in a queue, in the order requested (`chains`, `put`). A failed write is reported, and the next write still runs.
- `choose()` returns a rejected promise when the File System Access API is missing, instead of throwing.
