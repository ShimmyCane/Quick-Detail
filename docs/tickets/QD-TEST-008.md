# QD-TEST-008: Units and scale conversions are tested

**Version:** not changed by this ticket
**Phase:** 1, unit tests (units and scales)
**Status:** done, pending review

## 1. Problem being addressed

The app turns real lengths into drawing lengths with the scale list (for example 3" = 1'-0"), and turns numbers into text such as 1'-6 1/2". Only a handful of checks covered this. Nothing checked the factor of each scale, the paper-to-real conversion, negative, very small or very large lengths, or the 1/8, 1/4 and 1/2 rounding choices. Two real bugs were found while writing the checks.

## 2. Expected outcome

A Node test, `tests/units-scale.js`, with fixed inputs and exact expected outputs for:

- each scale on the scale list, its label and its factor;
- the factor of each scale, and the default scale;
- converting a paper length to a real length and back, at every scale;
- formatting lengths in feet and inches: fractions 1/16, 1/8, 1/4, 1/2; zero; very small and very large values; negative values;
- rounding to the nearest 1/16, 1/8, 1/4 and 1/2 inch (the four Settings choices);
- reading typed lengths, the scale-bar label text, and two small helpers.

## 3. Files or components likely affected

- `tests/units-scale.js` (new): the Node test.
- `sketch/units.js`: two one-line fixes (see section 6).
- `docs/tickets/QD-TEST-008.md` (this ticket).

## 4. Dependencies

None new. The test loads `sketch/units.js` with `require`, as `tests/image.js` does. No package and no browser.

## 5. Implementation instructions

1. Read `sketch/units.js`. Name-match each function and constant against `tests/` (the QD-P0-001 method). Before this ticket, `SK.SCALES` and `SK.isHex` were named in no test, and `SK.GRID_MIN_PX` in none either. `scaleOf`, `formatLength`, `parseLength`, `formatScaleLabel` and `gridStep` were named, but each had only a few checks, and none covered negatives, tiny or huge values, or the 1/8, 1/4 and 1/2 rounding.
2. Write each expected value by hand from the scale table and the rules in the code comments. None is copied from the app's output.
3. Paper-to-real conversion is done inline in the app (`factorOf` in `sketch/app/base.js`, calibration in `sketch/app/selection.js`), not in `units.js`. The test does the arithmetic itself, with two small helpers (real = paper x factor; paper = real / factor), and says so in its header.
4. The Settings rounding list is in `sketch/app/base.js`, which needs the page to run. The test reads that one line from the source text and checks the four denominators (16, 8, 4, 2) in order.

## 6. Tests required

The test is the deliverable. It has 148 checks in nine sections. The first run, before any app change, failed five checks:

- `FAIL 12 1/2 prints as 1'-0 1/2"  got "1'-1/2\""`: app bug (see fix A).
- `FAIL a negative length reads as null  got 5`: app bug (see fix B).
- `FAIL 1/8 rounding: 0.1" is 0"  got "1/8\""`: my expectation was wrong (0.1 is nearer 1/8 than 0). Corrected.
- `FAIL 1/4 rounding: 3.4" is 3 1/4"  got "3 1/2\""`: my expectation was wrong (3.4 is nearer 3 1/2 than 3 1/4). Corrected.
- `FAIL Settings rounding list ... got "116,18,14,12"`: my regex kept the "1" of each denominator. Corrected. The list itself was right.

The two app-bug failures show the test can fail. After the two fixes and the three corrections, the run reports 148 ok and 0 FAIL.

## 7. Acceptance criteria

- All checks pass on the current code: `node tests/units-scale.js` prints `all passed` and exits 0. Result: 148 ok, 0 FAIL.
- Every existing Node test still exits 0 after the fixes. Result: all 26 other files in `tests/` exit 0.
- No file in the repository is written by the test.

## 8. Risks and possible regressions

- **Tie rounding is not pinned.** A length exactly halfway between two steps (for example 3/32" at 1/16) rounds up in the code. The test avoids those inputs, so this choice is not locked in.
- **Negative input to `parseLength`.** Now returns null. Any caller that relied on a leading minus being dropped would change. The only caller is the calibration prompt in `sketch/app/selection.js`, which already rejects null with a message.
- **Browser only, not run here.** The Settings dropdown (`sketch/app/settings.js`), the calibration prompt (`window.prompt` in `sketch/app/selection.js`), and the `ROUNDINGS` list in `sketch/app/base.js` (checked by source text only). The pure functions behind them are tested.
- **Not covered by this ticket.** `scaleBarChoice`, `gridShades`, `formatAngle`, `inkFor` and `luma` are already named in `tests/sketch.js`. They were not re-checked here.

## Completion report

- **What changed:** added `tests/units-scale.js`. Fixed two bugs in `sketch/units.js`. Added this ticket.
- **Why:** the scale, length and rounding rules had no full set of checks, and two real bugs were found.
- **Files affected:** `tests/units-scale.js` (new), `sketch/units.js`, `docs/tickets/QD-TEST-008.md` (new).
- **App code changed:**
  - Fix A, `sketch/units.js`, `formatLength`, line 68. The rule for the inch text was `whole ? ... : (fracText || '0')`. With feet and zero whole inches, a fraction printed without the zero, so 12 1/2" gave `1'-1/2"`. Now it is `whole || (feet && fracText) ? ... : (fracText || '0')`, so it gives `1'-0 1/2"`. The old output was not what the app's own format means (feet then inches), and no test depended on it.
  - Fix B, `sketch/units.js`, `parseLength`, line 45. A leading minus was stripped by the separator replace, so `-5"` read as 5. The function's own comment says it returns null for a length that is not more than zero. Now `if (!t || t.charAt(0) === '-') return null;`.
- **Tests added:** 148 checks in nine sections, in `tests/units-scale.js`.
- **Tests executed:** `node tests/units-scale.js` before and after the fixes; `node tests/<file>.js` for each of the 26 other files in `tests/`. `tools/test-all.js` was not run (it is not in this worktree).
- **Results:**
  - Before the fixes: five FAIL lines (listed in section 6). Exit 1.
  - After the fixes: `all passed`, 148 ok, 0 FAIL, exit 0.
  - All 26 other test files: exit 0.
- **Known limitations:**
  - The Settings dropdown and calibration prompt are browser only. Their rounding list is checked by reading source text.
  - Conversion helpers are in the test, not in the app.
  - Tie rounding is not pinned.
- **Note on the docs:** `docs/roadmap/`, `docs/tickets/` and `tools/test-all.js` are not in this worktree's checkout. The format of QD-TEST-002 and the QD-P0-001 method were read from git history (commit `07ca8dc`). This ticket was written into `docs/tickets/`, which I created here.
- **Recommended next ticket:** a test for the scale bar and grid helpers not yet covered by a test of their own (`gridShades`, `formatAngle`), if the roadmap wants them.
