# QD-STAB-E: Browser tests: fixed waits replaced with condition waits

**Version:** 6.1
**Phase:** 1.1, predictable repeat runs
**Status:** done for one of three files; two files not on this branch

## 1. Problem being addressed

Some browser tests use fixed waits (`page.waitForTimeout` with a set number of milliseconds). Under load the app may not have caught up within that time, so the test fails for timing reasons, not because of a bug.

## 2. Expected outcome

Each fixed wait is replaced by a wait for the condition it is really waiting for. Every check keeps its meaning and expected value. No check is weakened or removed.

## 3. Files or components affected

- `tests/playback-bar.js`: 4 fixed waits replaced.
  - Pan wait (80 ms) now waits until the view's `y` changes.
  - Zoom wait (80 ms) now waits until the view's `z` changes.
  - Tap-on-sheet wait (50 ms) now waits one animation frame, so the tap has been handled before the page is read.
  - Pause wait (50 ms) now waits until `pb.playing` is false.
- `docs/tickets/QD-STAB-E.md` (new): this ticket.

The waits poll every 50 ms for up to 2 seconds. If the condition never comes true, the wait gives up quietly, so the check after it still runs and prints its real FAIL line.

Not done (files not on this branch):
- `tests/browser-playback-export.js`: not in this worktree's branch. It exists on `worktree-agent-a780f6e3843dd3d9d` (last commit 8114acd, 8 fixed waits).
- `tests/browser-tools-mouse.js`: not in this worktree's branch. It exists on `claude/epic-pascal-7dlk9m` (last commit 8360db7, 7 fixed waits).

## 4. Dependencies

Playwright, already installed in this container. No new dependency and no `package.json` change.

## 5. Verification

Solo, five runs in a row (`node tests/playback-bar.js`): all exit 0, no FAIL line.

Under load: three `node tests/browser-smoke.js` runs were started in the background, and `tests/playback-bar.js` was run five times alongside them. All five exit 0, no FAIL line. All three smoke runs exit 0.

## 6. Open points

- The two missing files need to be brought onto a branch before their waits can be replaced.
- No app bug was found in `playback-bar.js`.
