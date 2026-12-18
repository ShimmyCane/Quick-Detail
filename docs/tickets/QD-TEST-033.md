# QD-TEST-033: Conflict detection between devices (recorded as it is today)

**Version:** 6.1 (no app change)
**Phase:** 2, roadmap item 2.4 (conflict detection)
**Status:** done, pending review. The check prints no FAIL and one WAIT line. The conflict rule is waiting on the owner. No app file changed.

## 1. Problem being addressed

The roadmap requires conflict detection between devices to be verified. Today the cloud save is an upsert keyed by `local_id` (`sketch/cloud.js`, `SK.Cloud.upload`), and nothing compares the cloud copy with the local copy before writing. The result is last write wins. Choosing a conflict rule is a product decision (keep both, ask the person, or prefer the newer copy), so this ticket does not build conflict handling. It records what the code does now and makes the decision visible.

## 2. Expected outcome

1. `tests/cloud-conflict.js` (new, Node). It loads `sketch/cloud.js` the same way `tests/cloud.js` does and checks the planner `SK.cloudPlan`. It prints `ok` for what is true, and exactly one `WAIT` line for the owner's decision.
2. `docs/conflicts.md` (new, plain English). What happens today when two devices save the same detail, step by step, from the code. The options for the owner, with the cost of each, and what would have to change in the saved format for each.
3. `docs/tickets/QD-TEST-033.md` (this ticket).

## 3. Files or components likely affected

- `tests/cloud-conflict.js` (new).
- `docs/conflicts.md` (new).
- `docs/tickets/QD-TEST-033.md` (new).
- No file under `sketch/` or `tools/`, no `index.html`. `tools/test-all.js`, `docs/test-report/`, `docs/code-map/` and `docs/conversation-v6.1.md` are not edited. `tools/test-all.js` is not run.

## 4. Dependencies

- None. Plain Node, no new package, no `package.json`.

## 5. Findings from the source

- `SK.cloudPlan(detail, sessions, an)` takes three arguments. None of them is the cloud copy. The planner does not compare anything. It sets the row's `updated_at` from the local `detail.modified` (or from the current time when there is none), and it plans the upload whatever the times are.
- `SK.Cloud.upload` writes with `upsert` on `local_id`, with no read of the cloud copy first. The whole row, including `items`, is replaced.
- The only time comparison is on open, in `openCloudDetail` (`sketch/app/cloud-ui.js`). It asks before it replaces a local copy with a later cloud copy. It does not write to the cloud.
- `uploadDot` compares the local `modified` with this device's own last-upload record. It does not look at the cloud.

## 6. Tests required

`node tests/cloud-conflict.js` prints:

- `ok` for: the planner takes three arguments (so no cloud copy can reach it); a local copy newer than the cloud copy is planned to upload; a local copy older is planned to upload too (no comparison); the row time comes from the local edit time; a detail with no edit time gets the current time; the upload is an upsert keyed by `local_id`; the upload reads nothing from the cloud before it writes; neither the upload nor `cloud.js` compares `updated_at`.
- Exactly one `WAIT` line: `WAIT two devices changed the same detail: today the last save wins; the owner decides the rule (keep both, ask, or prefer the newer).`
- Exit code 0, with no `FAIL` lines.

## 7. Acceptance criteria

- The test prints ok lines for what the code does, and one WAIT line with the exact text above. Met.
- The test does not change any app file, and does not build a conflict rule. Met.
- `docs/conflicts.md` lists the steps from the code, the three options with their costs, and which options need a saved-format change. Met.
- No new dependency and no `package.json`. Met.

## 8. Risks and possible regressions

- **The test is not in the sector runner.** `tools/test-all.js` is not edited here, so `tests/cloud-conflict.js` is run by hand until it is added.
- **The upload checks are source-text checks.** They read `sketch/cloud.js` and look for the upsert, the absence of a read before it, and the absence of `updated_at` comparisons. If the code is rewritten, these checks need updating. They are a record of today's behaviour, not a test of a conflict rule.
- **No cross-device run.** Nothing here runs two browsers or two clocks. The "last save wins" description is from reading the code, not from a live test with two devices.
- **Other direct writes are noted, not tested.** `setTagsItems`, `rename` and `setRating` also replace values without a check. They are described in `docs/conflicts.md`, step 8.

## Completion report

- **What changed:** added `tests/cloud-conflict.js`, `docs/conflicts.md` and this ticket. No app file changed.
- **Why:** roadmap 2.4 needs conflict detection between devices verified. The rule itself is the owner's decision, so this ticket records today's behaviour and makes the decision visible.
- **Files affected:** `tests/cloud-conflict.js` (new), `docs/conflicts.md` (new), `docs/tickets/QD-TEST-033.md` (new).
- **Tests executed:**
  - `node tests/cloud-conflict.js`: 8 `ok` lines, 1 `WAIT` line, exit 0.
  - `node tests/cloud.js` (baseline, unchanged): all passed.
  - `tools/test-all.js` was not run.
- **Result:** no FAIL. The owner decision is waiting on the owner.
- **Known limitations:** the checks read the source text and the planner output. They do not run two devices.
- **Recommended next:** the owner chooses one of the three rules in `docs/conflicts.md`. After that, add `tests/cloud-conflict.js` to the sector runner (when `tools/test-all.js` may be edited) and write a ticket to build the chosen rule.
