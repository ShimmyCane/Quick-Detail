# QD-TEST-026: How to run the tests is written down, and every command in it is checked

**Version:** none (docs and test only; no change a user would notice)
**Phase:** 1, testing foundation
**Status:** written; the check fails on this branch because the test runner is not in it (see section 9)

## 1. Problem being addressed

The test runner (`tools/test-all.js`) and its sectors are the way to check the app, but nothing explains them to a person who does not write code. The README only said to run a loop over `tests/*.js`, which does not match how the runner works, and it did not say what the report is, what each status means, or what to do when a test fails. Commands written in notes can also drift from the files they name.

## 2. Expected outcome

- `docs/testing.md` is a plain guide: the one command, the report and where it is, what each status means, how to run one sector or one file, what to do about the Playwright skip, what to do when a test fails, and the rule that a test is never deleted or weakened to pass.
- `README.md` step "Before you push a change" points to that guide.
- `tests/testing-guide.js` checks the guide against the repo. It fails the moment a command names a missing file, a sector name no longer matches the runner, a status name is not one the runner uses, or the runner's `--only` exit code is not 0 for a known passing file.

## 3. Files or components likely affected

- `docs/testing.md` (new): the guide.
- `tests/testing-guide.js` (new): the check. Node only.
- `README.md`: one step changed.
- `docs/tickets/QD-TEST-026.md` (new): this ticket.

No file in `sketch/` or `index.html` changes. `tools/test-all.js` is not edited.

## 4. Dependencies

None. No new package, no `package.json`. The check uses Node's built-in modules.

## 5. Implementation instructions

1. Write the guide in plain English. Every command in it is in a code block or in backticks and starts with `node `, and each names a file that exists.
2. Sector names in the guide are bold items under a "sectors" heading. The check compares them with the `SECTORS` list in `tools/test-all.js`, in both directions. It reads only that list, not other `name:` entries in the runner.
3. Statuses are checked against the status words in `tools/test-all.js`. The runner writes its statuses into the console summary, `docs/test-report/errors.md` and `docs/test-report/index.html`, and it names them in its source, so the source is the check's reference.
4. The `--only` check runs `node tools/test-all.js --only hatch` and expects exit 0. `tests/hatch.js` passes when run on its own, so it is a known passing file.
5. A check that fails prints `FAIL` and the reason. Checks are never removed or loosened.

## 6. Tests required

- `node tests/testing-guide.js` run on this branch (its result is in section 8).
- The same check run in a scratch copy of this branch with `tools/test-all.js` taken from `claude/epic-pascal-7dlk9m` (where the runner is). That copy is not committed.
- `node tools/test-all.js --only hatch` in that scratch copy, to confirm the runner's exit code.

The full runner was not run. It rewrites `docs/test-report/`, which the ticket excludes.

## 7. Acceptance criteria

- The guide covers every item in section 2.
- With the runner present, every check in `tests/testing-guide.js` passes.
- No dependency is added. `sketch/` and `index.html` are unchanged. `tools/test-all.js` is unchanged.

## 8. Risks and possible regressions

- **The runner is not on this branch.** `tools/test-all.js`, the `docs/tickets/` folder and the README runner line are on `claude/epic-pascal-7dlk9m`, not `main`. Until that work is merged, the guide's runner commands name a file that does not exist, and the check fails. That is the check doing its job, so it was not weakened.
- **`tests/testing-guide.js` is not in a runner sector.** When the runner is merged, the full run will report it as "in no sector" until someone adds `'testing-guide'` to a sector in `tools/test-all.js`. That edit is outside this ticket.
- **Wording drift.** Sector names and status words are matched exactly. A rename in the runner fails the check until the guide is updated.

## 9. Completion report

- **What changed:** added `docs/testing.md`, `tests/testing-guide.js` and this ticket; changed README step 1 to point to the guide.
- **Files affected:** `docs/testing.md`, `tests/testing-guide.js`, `README.md`, `docs/tickets/QD-TEST-026.md`.
- **Tests executed on this branch:** `node tests/testing-guide.js`. Result: 8 checks ok, 19 FAIL. Every FAIL has one reason: `tools/test-all.js` is not in this checkout. The 8 that passed do not need the runner: the guide has node commands, the `node tests/hatch.js` command names an existing file, the guide lists sectors, the `--sector` example is present, and the guide explains all four statuses.
- **Tests executed in a scratch copy with the runner from `claude/epic-pascal-7dlk9m`:** `node tests/testing-guide.js` printed "all checks passed" (every check ok). `node tools/test-all.js --only hatch` exited 0 and printed `PASS (single file)` in that copy.
- **Not run:** the full `tools/test-all.js`, because it rewrites `docs/test-report/`.
- **Known limitations:** the check cannot run the runner on this branch. The runner's status names are read from its source, not from a live run, because `--only` output does not print every status word.
- **Recommended next step:** merge the test runner branch first, then add `testing-guide` to a runner sector and re-run this check.
