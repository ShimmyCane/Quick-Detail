# QD-TEST-001: High-level test workflow with a static report

**Version:** 6.1 (work in PR #102, see [conversation](../conversation-v6.1.md))
**Phase:** 1, testing foundation
**Status:** done, pending review

## 1. Problem being addressed

After a merge, nothing says quickly which core part of the app broke. Failures show up as a list of 25 file names, with no grouping, no reason, and no written report to hand to a coding session. A browser test that cannot run (Playwright missing) exits with status 0, so it looks like a pass.

## 2. Expected outcome

One command runs every test, grouped by app sector, and says which sector failed. If something fails, it writes an error report that a coding session can work from, and a drill-down command runs just one sector or one file. The result is also a static page, so it can be opened in a browser without any server.

## 3. Files or components likely affected

- `tools/test-all.js` (new): the runner, the sector map, the report writer.
- `docs/test-report/index.html` (new, generated): the static report.
- `docs/test-report/errors.md` (new, generated): the plain-text error report.
- `README.md`: one line on how to run it.

No file in `sketch/`, `index.html` or `tests/` changes. No document format changes.

## 4. Dependencies

None. The runner uses Node's built-in modules only. It works with the existing `tests/*.js` files unchanged. Playwright is used by the browser tests when installed.

## 5. Implementation instructions

1. Sectors are listed in `SECTORS` in `tools/test-all.js`. Each test file belongs to exactly one sector.
2. The run executes every file in its sector with `node`, with a 300-second limit per file.
3. A file is:
   - **PASSED** when it exits 0 and prints no line starting with `FAIL`.
   - **FAILED** when it exits non-zero, times out, or prints a `FAIL` line.
   - **SKIPPED** when it prints a line starting with `skip`. A skip counts as a failure.
4. Any `tests/*.js` file that is not in a sector fails the run ("in no sector"). A sector that names a missing file also fails the run.
5. Commands:
   - `node tools/test-all.js`: every sector. Writes `docs/test-report/index.html` and `errors.md`.
   - `node tools/test-all.js --sector <text>`: sectors whose name contains the text. Console only.
   - `node tools/test-all.js --only <name>`: one test file. Console only.
6. A filtered run does not overwrite the report, so the report always shows a full run.
7. The exit code is 0 when everything passes and 1 otherwise.

## 6. Tests required

- A full run on the current code: all 25 files pass, 8 sectors.
- A probe test that prints `skip:` makes the run fail with status SKIPPED.
- A probe test that prints `FAIL` makes the run fail with status FAILED.
- A test file not listed in any sector makes the run fail (checked by temporarily removing one file from a sector, then restoring it).

The probes are throwaway files created and deleted within the check. They are not committed. The unmapped-file check was run with a throwaway `tests/zz-unmapped.js`; the run failed with "in no sector". The file was then deleted and the report regenerated.

## 7. Acceptance criteria

- `node tools/test-all.js` prints one line per sector and exits 0 on the current code.
- After a failure, `docs/test-report/errors.md` names the file, the sector, the reason, the key lines and the last 40 lines of output.
- The static report opens in a browser with no server and no network.
- No new dependency is added to the repository.

## 8. Risks and possible regressions

- **Missing Playwright** now fails the run. That is intended, but on a machine without Playwright, the run will always fail until it is installed. The message says why.
- **Test output format changes.** The runner depends on the lines `FAIL` and `skip` at the start of a line. A test that prints them differently is not detected. Keep the convention in new tests.
- **Slow tests.** Each file has a 300-second limit. A browser test slower than that shows as FAILED with a timeout reason.
- **Report churn.** The report includes a timestamp and run times, so it changes on every full run. Commit it only when the run is meaningful, or treat it as a generated artifact.

## Completion report

- **What changed:** added the high-level runner, sector map, static report and error report.
- **Why:** you asked for a high-level check after each merge, with a drill-down when it fails.
- **Files affected:** `tools/test-all.js`, `docs/test-report/index.html`, `docs/test-report/errors.md`, this ticket.
- **Tests executed:** full run; `--only cloud`; `--sector pen`; throwaway skip probe; throwaway FAIL probe; throwaway unmapped-file probe.
- **Results:** full run passed 25 of 25 files, exit 0. The skip probe and the FAIL probe each failed the run with the right status. The unmapped-file probe failed the run with "in no sector". The final report was regenerated after the probe was removed and has no probe in it.
- **Known limitations:** the sectors are a first draft. Some files cover more than one sector. The runner tests only what the files check; it does not measure performance, and it does not run cloud tests (those are manual, see the conversation file).
- **Recommended next ticket:** QD-TEST-002, a check that a saved detail reopens unchanged (Phase 1.3 save and reopen).
