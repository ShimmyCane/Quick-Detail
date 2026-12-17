# QD-TEST-027: Repeat runs give the same result

**Version:** no app version change (test-only). The merge checklist applies when this is merged into `main`.
**Phase:** infrastructure, predictable repeat runs
**Status:** done, pending review. No check fails. No app file changed.

## 1. Problem being addressed

A test that passes once and fails the next time, because of timing, leftover data or the order it runs in, cannot be trusted. Nothing checked that the test files give the same answer twice in a row, or that they leave no files behind in the repository.

## 2. Expected outcome

`tests/repeat-runs.js` (new) runs every `tests/*.js` file except itself, twice in a row, each run as a child process with a 300-second limit. For every file it compares:

1. The exit code.
2. The order of the `ok`, `FAIL`, `WAIT` and `skip` line types (not the timings or timestamps).
3. The count of each line type.

Any difference prints `FAIL` with the file name and both results. A browser test that differs only because one run hit a timeout (a slow machine) prints `WAIT` instead, and names the file.

It also checks the repository for leftover files. It lists the repository before the first run and after the second, and prints `FAIL` for any new file. It ignores `docs/test-report/` and anything under `.claude/`.

## 3. Files or components likely affected

- `tests/repeat-runs.js` (new): the check.
- `docs/tickets/QD-TEST-027.md` (this ticket, new). This folder was not on the branch before this ticket.
- Not changed: `sketch/`, `index.html`, `tools/test-all.js`, `docs/test-report/`, any other test file.

## 4. Dependencies

- None new. It is plain Node with `child_process` and `fs`. No `package.json`.
- Browser tests need Playwright. When it is missing they print `skip`, which the repeat check compares like any other line.

## 5. Implementation

1. Each file is run twice, one after the other, with `spawnSync` and a 300-second limit. A run that hits the limit is recorded as stopped by the limit.
2. The output is read for lines that start with `ok`, `FAIL`, `WAIT` or `skip`. Their order and counts are the result of the run. Timings are not compared.
3. A file is a browser test when its source requires `playwright`.
4. A browser test whose two runs differ is printed as `WAIT` only when exactly one run timed out (the limit, or a Playwright `Timeout N ms exceeded` or `timed out` line). Everything else that differs is `FAIL`.
5. A file that gives the same result twice but fails both times (non-zero exit or `FAIL` lines) is printed as `FAIL`, so a consistent failure is not hidden.
6. A `WAIT` line that a test prints itself is kept visible, with the reason it gives.
7. The repository snapshot records every file's size and modified time, skipping `.git`, `.claude/` and `docs/test-report/`. A new file, a changed file or a deleted file is `FAIL`.
8. The exit code is 1 when any `FAIL` is printed, and 0 otherwise. `WAIT` does not fail the run.

## 6. Tests required

The check is the deliverable. Checks made while writing it:

- Real run on this branch: 25 test files, 2 runs each. All 25 gave the same result. No repository file was left behind. Exit 0.
- Scratch copy (outside the repository), with three planted problems:
  - A file that fails both times: printed as `FAIL` ("fails the same way in both runs").
  - A browser-style file that times out in run 1 only: printed as `WAIT` with the file name.
  - A file that writes into the repository: printed as `FAIL` (leftover).
- Scratch copy, with a file that flips between runs (not a browser test): printed as `FAIL` with both results.

## 7. Acceptance criteria

- The check runs every `tests/*.js` file except itself, twice. Met.
- Differences print `FAIL` with the file name and both results. Met (scratch copy).
- Browser slow-machine differences print `WAIT` and name the file. Met (scratch copy).
- New repository files print `FAIL`. Met (scratch copy).
- The header says how long it takes and that browser tests run twice. Met (about 80 seconds).
- No new dependency, no `package.json`, no app file changed, `tools/test-all.js` not edited or run. Met.

## 8. Risks and possible regressions

- **Time.** About 80 seconds on the development machine, because browser tests run twice. The slowest part is the browser tests.
- **Slow-machine rule.** It uses the timeout text and the 300-second limit as the sign of a slow machine. A browser test that fails on a real bug and also times out in one run would show as `WAIT`. This is the reason the rule needs both runs to differ.
- **Modified-time check.** A test that rewrites an existing repository file, even with the same content, prints `FAIL`. No current test does this.
- **Files outside the repository.** `tests/versions.js` writes a temporary file under the system temp folder and deletes it. Files outside the repository are not checked.
- **Runner coverage.** `tools/test-all.js` is not on this branch. When it is back, `tests/repeat-runs.js` must be listed in a sector, or its coverage check fails. It is not added here, because the runner must not be edited under this ticket. Running it through the runner would also double the time of the run.

## Completion report

- **What changed:** added `tests/repeat-runs.js` and this ticket. No app file changed.
- **Why:** a test that cannot give the same answer twice cannot be trusted, and leftover files can change the next run.
- **Files affected:** `tests/repeat-runs.js` (new), `docs/tickets/QD-TEST-027.md` (new).
- **Tests executed:**
  - `node tests/repeat-runs.js` on this branch: exit 0, summary below.
  - Scratch copy with planted problems (section 6): each planted problem printed the expected `FAIL` or `WAIT`, and the exit code was 1.
- **Result:**
  - Files that differed between runs: none.
  - Repository files left behind: none.
  - Known limits: the browser tests were run here with Playwright installed. Without it they print `skip` in both runs, and the check still compares them.
- **Summary line:** `repeat runs: 25 files, 2 runs each: 25 same, 0 differ (0 WAIT, 0 FAIL), 0 repository files left behind — no failures`
- **Recommended next:** add `tests/repeat-runs.js` to a sector in `tools/test-all.js` when that runner is back on the branch.
