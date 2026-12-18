# How to run the tests

This guide is for anyone who checks that Quick Detail still works, including people who do not write code. You do not need to read the test files to use it.

The tests check the app by running it. Some check the code directly. Others open the real page in a browser and draw on it, the way a person would.

## Run every test

Open a terminal in the project folder (the folder that holds `index.html`) and run:

```
node tools/test-all.js
```

- You need Node.js installed. `node` is the program that runs the command.
- The run goes through every test, one group at a time (see the list of groups below). The browser tests open the real page, so the run can take a while.
- At the end, the run prints one line per group and a total. It also writes the report (see the next section).
- The command ends with exit code 0 when nothing failed, and 1 when something failed.

## Read the report

After a full run, two files are written:

- `docs/test-report/index.html` is the report page. Double-click it, or open it in any web browser. It needs no server and no internet. It shows the overall result, a table for each group, a table for each test file, and the key lines of each failure.
- `docs/test-report/errors.md` is a plain-text copy of the failures. Hand this file to a coding session when something fails.

A run with `--sector` or `--only` (see below) prints to the terminal only. It does not rewrite the report, so the report always shows a full run.

## What each status means

Every test file ends with one of these statuses.

| Status | What it means | Does it fail the run? |
|---|---|---|
| **PASSED** | The test ran and every check passed. | No |
| **FAILED** | A check printed FAIL, the test exited with an error, or it ran longer than 5 minutes. | Yes |
| **SKIPPED** | The test did not run. The usual cause is that Playwright is missing (see below). | Yes. A skip is not a pass. |
| **WAITING** | The test needs a decision that only the project owner can make. The line after WAITING says what the decision is. | No |

The run as a whole is marked **PASSED** when no test is FAILED or SKIPPED, and **FAILED** otherwise. A WAITING test does not change that result, but the summary counts it so the owner does not miss it.

## Run one group (sector)

To run only the groups whose name contains a word, use `--sector`:

```
node tools/test-all.js --sector pen
```

This runs the group **Pen and tablet**, because its name contains "pen". The match ignores capital letters. It prints to the terminal only.

## Run one test file

To run one test file through the runner, use `--only` with the file name, without the `.js`:

```
node tools/test-all.js --only hatch
```

To run a single test file directly, without the runner, name its path:

```
node tests/hatch.js
```

Both print to the terminal only.

## The groups (sectors)

The tests are sorted into eight groups:

- **Sheet and drawing**: lines, shapes, hatching, images, blocks, and dimensions on the sheet.
- **Pen and tablet**: pen calibration and tablet tools.
- **Recording, scenes and history**: recording and playback, undo and redo, and snapshots and branches.
- **Saving, versions and cloud**: saving and reopening details, versions, the library, and the cloud copy.
- **Export and GIF**: exported files and animated GIFs.
- **Notes, analysis and author**: notes, analysis, and the author tools.
- **Interface and help**: the panels, the help toggle, and the change log.
- **Browser (real page)**: tests that open `index.html` in a browser and use it like a person.

## Browser tests and Playwright

The browser tests use Playwright, a library that drives a Chromium browser with no window.

- A browser test that cannot find Playwright prints a line that starts with `skip:`. For `tests/browser-smoke.js` the line reads: `skip: Playwright is not installed, so the browser smoke test did not run.` The runner marks that file **SKIPPED**, and the run fails.
- The browser tests load Playwright with `require('playwright')`. The repository has no package file and no install step, so the repository does not say how to install it. Do not guess a command. Ask the person who maintains the machine where the tests run whether Playwright and its Chromium browser are installed there.
- A missing Playwright never counts as a pass. Install it, or get the maintainer to, and run again.

## When a test fails

1. Open `docs/test-report/errors.md`, or the failures section of `docs/test-report/index.html`. Read the file name, its group, the reason, and the key lines.
2. Run only that file to see it on its own. For example, if `hatch` failed, run `node tests/hatch.js`.
3. Decide what is wrong:
   - If the app broke, fix the app, then run the file again.
   - If the test is wrong, raise it with the project owner. Do not change the test to make it pass.
4. Run the full command again (`node tools/test-all.js`) before you push a change.

## The rule: a test is never deleted or weakened to pass

A test is never deleted, skipped, or made easier so that it passes. A test that fails shows that something may be broken. Fix the cause, or raise the problem with the project owner. If the owner needs to decide, the test prints a WAITING line instead of failing.
