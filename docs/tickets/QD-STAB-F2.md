# QD-STAB-F2: replace fixed waits in two browser tests

Phase 1.1, predictable repeat runs. Base commit: 420d37f (QD-STAB-A).

## Files

### tests/browser-snapshot-branch.js

Fixed waits replaced: 9 of 9.

- Stroke drag (was 30 ms): waits until the sheet has one more item.
- Scene button tap (was 450 ms): waits until the 400 ms flash is hidden.
- Hold to stop (was 900 ms): holds until the app stops the take on its own hold time, then releases. The existing wait for the take to clear stays.
- Recording saved after a hold stop (was 150 ms): waits until the recording list grows.
- Log open (was 100 ms): waits for the current track in the Log.
- Restore snapshot 1 (was 80 ms): waits until the sheet equals the snapshot's drawing.
- Three settle waits before "saved copy unchanged" and "branch saved" checks (were 700 ms each): new helper `saveLanded()` waits until the open detail's saved copy in the database matches the sheet on screen.

New helper `until()`: polls every 50 ms for up to 2 s and never throws, so a condition that never holds still reaches its check and prints FAIL.

No check, name, expected value or WAIT line was changed.

### tests/library-cloud.js

Fixed waits replaced: 1 of 1.

- Press on a card (was a 300 ms and a 700 ms hold, one fixed wait in `pressCard`):
  - slow press: released once the card has the `flipping` class (past the flip threshold, before any frame change);
  - long hold: released once the flip label has moved to a second frame.

The earlier fixed waits in this file were already state waits at this base.

No check, name, expected value or wait line was changed.

## Results

Each file run 5 times alone (`node tests/<name>.js`):

| File | Runs | Exit | FAIL lines |
|---|---|---|---|
| tests/browser-snapshot-branch.js | 5 | 0 in all 5 (about 7 s each) | 0 |
| tests/library-cloud.js | 5 | 0 in all 5 (about 2 s each) | 0 |

Loaded: three `node tests/browser-smoke.js` loops ran in the background for the whole time the files ran. Each file was run twice under full load. Two earlier passes with three smoke runs overlapped the file runs by about 1 s only, and they also passed.

| File | Runs under full load | Exit | FAIL lines |
|---|---|---|---|
| tests/browser-snapshot-branch.js | 2 | 0 in both | 0 |
| tests/library-cloud.js | 2 | 0 in both | 0 |

Background smoke runs: 42 complete runs, all exit 0, no FAIL lines. Three further runs were cut off when the background command ended; their logs hold no FAIL lines.

## Not changed

- tests/browser-snapshot-branch.js and tests/library-cloud.js were the only files edited.
- No app file, no package.json, no tools/test-all.js, no docs/test-report, docs/code-map or docs/conversation-v6.1.md.
