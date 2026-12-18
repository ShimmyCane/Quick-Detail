# QD-TEST-017: Drawing object references: a block points to its source, and the copy stays correct

**Version:** 6.1
**Phase:** 1, unit tests (Level A) for object references: blocks, saved-version copies, flags and the save round trip
**Status:** done, pending review. 28 checks pass, 2 WAIT for the owner, no check fails. No app file changed.

## 1. Problem being addressed

A detail can hold a block, which is a copy of another detail (its source, by `sourceId`). The app draws the block as the source's lines at the block's place, copies every source a saved version uses into that version, and flags a copy that changed or whose source went missing. `tests/blocks.js` and `tests/versions.js` cover parts of this. The gaps were: no single test covered the whole list of guarantees (one copy per source, sources inside sources, missing sources, cycles, changed sources, and the references through a save and a read back), and no test checked that a cycle in stored data stops and is reported.

## 2. Expected outcome

`tests/object-references.js` (new) runs in Node with fixed fixtures and checks:

- A. A block shows its source's lines on the sheet, moved by the block's position. The source is not moved.
- B. A source used by two or more blocks is embedded once, and its copy holds the source's items.
- C. A source inside a source is embedded too, up to four levels down, and the copy keeps the inner block's reference.
- D. A block whose source is missing is left out (no copy, nothing drawn) and reported (listed for the sheet's placeholder). A source that holds a missing block keeps its own copy.
- E. A cycle (A contains B, B contains A) stops, with a limit on the number of lookups so a loop fails the test instead of hanging it. Saving and drawing a cycle each keep each source once. Adding a block that would close a loop is refused with a reason. Whether a loop already in stored data is reported to the user is a WAIT (see section 8).
- F. A changed source is flagged, an unchanged one is not, and a source gone from the device is flagged as missing. Whether the app shows these flags is a WAIT (see section 8).
- G. The references survive a save and a read back: the drawing's block references (source id, place, scale and turn) and the saved copies come back unchanged, the references still resolve to the same drawing, and a change after the read back is still flagged.

## 3. Files or components likely affected

- `tests/object-references.js` (new): the Node test.
- `docs/tickets/QD-TEST-017.md` (this ticket, new).
- No app file changed. `sketch/`, `index.html`, `sketch/app/changelog.js`, `tools/test-all.js`, `docs/conversation-v6.1.md`, `docs/test-report/` and `docs/code-map/` are untouched.

## 4. Dependencies

- None needed to run the test. It is a plain Node script with no new package.
- It loads the real files with `require`, as `tests/blocks.js` and `tests/versions.js` do: `sketch/core.js`, `sketch/units.js`, `sketch/annot.js`, `sketch/blocks.js` and `sketch/versions.js`. Nothing is written to disk.
- The coverage method is the name match from `docs/tickets/QD-P0-001.md` (section 5). That ticket is on the `claude/epic-pascal-7dlk9m` branch, not on this branch.

## 5. Implementation instructions

1. Look up the functions in the three files: `SK.flattenItems`, `SK.missingBlocks`, `SK.blockRefusal` and `SK.nestingOf` (`sketch/blocks.js`); `SK.embedsOf`, `SK.embedFlags`, `SK.versionFiles`, `SK.makeZip` and `SK.readZip` (`sketch/versions.js`).
2. Build small fixtures: a source with two lines, a wall that holds a block of it, a house that holds a block of the wall, and a loop A to B to A.
3. Pass the library as a lookup function that counts its calls and throws past 10,000, so a loop fails a check rather than hanging the run.
4. Run `node tests/object-references.js` from the project folder. A check that cannot pass because the owner must decide is printed as `WAIT`, with the reason on the same line.

## 6. Tests required

The test is the deliverable. It has 30 checks, printed one per line: 28 pass and 2 are `WAIT`.

Check that the test can fail. Two breaks were made in scratch copies of `sketch/` and `tests/` (not in the repository), then the scratch copies were deleted:

- **Embed-once guard removed** (`SK.embedsOf` no longer skips a source already embedded). The cycle then recurses until the stack limit. Check E2 failed with "Maximum call stack size exceeded" and the test exited 1. Only that check failed; the other checks still ran.
- **Changed-flag test inverted** (`SK.embedFlags` flags a source that did match). Checks F1, F2, F3 and G5 failed, and the test exited 1.

A first run of the first break ended with an uncaught error in the test itself, from a call that was not guarded. That call was wrapped, and the break was run again to confirm the fix.

## 7. Acceptance criteria

- All checks that the app can pass pass on the current code. Met: 28 `ok`, 2 `WAIT`, exit 0.
- A deliberate break makes the test fail. Met: two breaks, each failed the expected checks and exited 1.
- A cycle never hangs the test. Met: each walk is limited by the lookup counter, and recursion errors are caught.
- No file in the repository is written by the test. Met.
- Browser-only parts are listed, with the reason (section 9). Met.

## 8. Risks and possible regressions

- **A loop in stored data is not reported (WAIT, check E5).** `SK.flattenItems` and `SK.embedsOf` stop the loop and return quietly. Nothing shows the user that the stored data holds a loop. The fix needs a new message or a new way to show it, which changes what the user sees. That is a product choice, so the owner decides. The test does not change the app.
- **Changed and missing flags are not shown (WAIT, check F4).** `SK.embedFlags` has no caller in the app. The saved-version list (`sketch/viewer.js`, about line 627) shows only "on this device" or "not on this device", so a changed copy is never shown as changed. Showing it is a product choice, so the owner decides. The function itself is tested (F1 to F3, G5).
- **A cycle that returns to the saved detail embeds that detail (observed, not checked).** Saving detail A, where A contains B and B contains A, writes a copy of A inside A's own version (`SK.embedsOf` returns A and B). This does no harm while A is unchanged, but once A is edited its own copy will show as changed. Leaving the saved detail out of its own copies would change the saved format, so it is not changed here. It is listed for the owner.
- **Depth limit only in drawing.** `SK.flattenItems` stops at `SK.MAX_BLOCK_DEPTH` (5) levels. `SK.embedsOf` has no depth limit, so a stored chain deeper than 5 is copied in full while it is not drawn in full. Not tested here; it is not one of the ticket's guarantees.
- **Fixtures are hand-written.** If a block or stroke shape changes, the fixtures must change too.
- **Browser only** (section 9): the browser code is not run here.

## 9. Browser only (not run in Node, with the reason)

| Part | File | Reason |
|---|---|---|
| The placeholder box drawn for a missing block | `sketch/app/canvas.js` (`drawPlaceholder`, called from `redraw`) | Draws on a canvas. The list of missing blocks it uses (`SK.missingBlocks`) is tested in D3. |
| Drawing the underlay of a block | `sketch/app/canvas.js` (`drawUnderlay`) | Draws on a canvas. |
| The saved-version list and "Restore the copy here" | `sketch/viewer.js` (about lines 620 to 660, `restoreCopy`) | Builds page elements and writes to the local database. |
| Uploading a version to the cloud | `sketch/viewer.js` (the save path, about lines 510 to 560) | Needs the cloud client (`SK.Cloud`), the bucket and a network. The pure steps it uses (`SK.embedsOf`, `SK.versionFiles`, `SK.makeZip`) are tested. |
| Saving the detail record and reading it back | `SK.DB` (IndexedDB) | Needs a browser database. The block references are plain fields that survive a JSON round trip (G1). |

## 10. Results

Command: `node tests/object-references.js` (from the project folder, on the unchanged app code).

Final output (all 28 `ok` checks pass; the two `WAIT` lines are for the owner):

```
ok   A1 a block shows the source lines, moved by the block position
ok   A2 showing a block does not move the source itself
ok   A3 two blocks of one source show it twice, each at its own place
ok   B1 a source used by three blocks is embedded once
ok   B2 a source used directly and through another source is embedded once
ok   B3 the embedded copy holds the source items, as they were
ok   C1 a source inside a source is embedded
ok   C2 a source four levels down is embedded
ok   C3 the copy of the inner source keeps its block reference
ok   D1 a block with a missing source adds no embedded copy
ok   D2 a block with a missing source draws nothing, not a guessed copy
ok   D3 the missing block is reported (the sheet shows its placeholder)
ok   D4 a source that holds a missing source keeps its own copy and leaves the missing one out
ok   D5 a source with a missing inner block draws only its own lines
ok   E1 flattening a cycle stops
ok   E1b flattening a cycle draws each line once, through the loop
ok   E2 saving a cycle stops and keeps each source once
ok   E3 the depth of a cycle is a finite number
ok   E4 adding a block that would close a loop is refused, with the reason
WAIT E5 a loop already in stored data is reported to the user
ok   F1 nothing is flagged while the copies match their sources
ok   F2 a changed source is flagged, and only that one
ok   F3 a source gone from this device is flagged as missing
WAIT F4 the app shows the changed and missing flags to the user
ok   G0 the saved version reads back as a zip with its state file
ok   G1 the block references in the drawing keep their source id, place, scale and turn
ok   G2 every source used is kept in the version with its name and version
ok   G3 a source inside a source keeps its own reference in the saved copy
ok   G4 after the read back the drawing draws the same as before the save
ok   G5 after the read back a change to the source is still flagged

all 28 object-reference checks passed, 2 WAIT for the owner
```

The summary line counts the 28 passing checks. The 2 `WAIT` lines are not in that count.

Exit code: 0 (WAIT lines do not fail the run).

Coverage by the name-match method (upper bound, as in QD-P0-001), before and after this test:

| File | Before | After |
|---|---|---|
| `sketch/blocks.js` | 14 of 21 | 16 of 21 |
| `sketch/versions.js` | 10 of 11 | 10 of 11 |
| `sketch/core.js` | 6 of 9 | 6 of 9 |

The two new names in `sketch/blocks.js` are `SK.nestingOf` (a real call) and `place`. The word "place" also appears in a check name, so `place` counts as covered by text match alone. Not named by any test: `pt` and `placeholderBox` (internal helpers), `reaches` (internal, reached through `SK.blockRefusal`), `MAX_BLOCK_DEPTH` and `blockPlaceholder`. In `sketch/versions.js`, `walk` is an internal helper inside `SK.embedsOf`.

## Completion report

- **What changed:** added `tests/object-references.js`, and this ticket. No app file changed.
- **Why:** no single test covered the object-reference guarantees, and no test showed that a cycle in stored data stops.
- **Files affected:** `tests/object-references.js` (new), `docs/tickets/QD-TEST-017.md` (new).
- **Tests added:** 30 checks in groups A to G (section 10): 28 pass, 2 are WAIT for the owner.
- **Tests executed:**
  - `node tests/object-references.js` on the unchanged app code: 28 pass, 2 WAIT, exit 0.
  - Two deliberate breaks in scratch copies (embed-once guard removed; changed-flag test inverted). Both made the test fail with exit 1. The scratch copies were deleted.
  - The name-match count before and after (section 10).
  - `tools/test-all.js` was not run, as the rules require (`--only` or `--sector` only).
- **Result:**
  - Pass lines: 28 `ok`.
  - WAIT lines: E5 (a loop in stored data is not reported) and F4 (the changed and missing flags are not shown in the app).
  - Fail lines: none on the current code.
  - Summary line: `all 28 object-reference checks passed, 2 WAIT for the owner`.
- **App code changed:** none. No check failed because of a small app bug, so no fix was made in `sketch/`.
- **Known limitations:**
  - Node only. The browser-only parts are in section 9.
  - Fixtures are hand-written.
  - Coverage numbers are an upper bound.
  - The depth limit of `SK.embedsOf` is not tested (section 8).
  - Saving a cycle embeds the saved detail in its own version (section 8). Changing that changes the saved format, so it is for the owner.
- **Recommended next:** the owner decides E5 (how to report a stored loop) and F4 (whether to show changed copies in the saved-version list). Then add `tests/object-references.js` to the sector runner once it is on this branch.
