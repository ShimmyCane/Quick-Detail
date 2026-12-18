# QD-TEST-015: Serialization round trips are tested

**Version:** 6.1 (test ticket, with one small app fix)
**Phase:** 1, unit tests (Level A) for the saved text and ZIP forms of a detail
**Status:** done, pending review. 31 checks pass. 3 checks wait for an owner decision (WAIT). One app fix, in `sketch/versions.js`.

## 1. Problem being addressed

A detail is written in two saved forms: a JSON copy (the parallel, `sketch/parallel.js`) and a version file (a ZIP with `state.json` and `manifest.json`, `sketch/versions.js`). Both must read back with nothing lost. `tests/parallel.js` and `tests/versions.js` check parts of this. They did not check:

- a detail with every item kind, through a JSON text round trip;
- that writing the same detail twice gives the same text;
- what happens to a damaged ZIP;
- the rule for unknown fields (decided in QD-TEST-004).

The check of damaged ZIPs found a real gap. `SK.readZip` did not check the checksum of each file. A changed byte in `state.json` was read back with no error, so a damaged version would open with wrong content. Also, some damaged files failed with a `RangeError` instead of a clear message.

## 2. Expected outcome

`tests/serialization.js` (new, Node) checks:

1. A detail with every item kind (stroke, hatch, note, dimension, image, block) is written with `SK.parallelOf` and read back with `JSON.parse`. Every item is kept, with its id, its points and its text.
2. The parallel's schema value is `quick-detail/parallel-1`.
3. Writing the same detail twice gives the same text, except for the saved time.
4. A version ZIP with `state.json` and `manifest.json` reads back to the same bytes.
5. A damaged ZIP is refused with a clear error ("Not a version file: ..."), not a crash.
6. A wrong schema is refused with a clear error. (No reader does this yet: see WAIT below.)
7. The parallel keeps unknown top-level detail fields and unknown item keys, with the check values from QD-TEST-004.

## 3. Files or components likely affected

- `tests/serialization.js` (new): the Node test.
- `sketch/versions.js`: `SK.readZip` (lines 89 to 125). One fix, described in the completion report.
- `docs/tickets/QD-TEST-015.md` (this ticket, new).
- Not edited, as the ticket requires: `tools/test-all.js`, `index.html`, `sketch/app/changelog.js`, `docs/conversation-v6.1.md`, `docs/test-report/`, `docs/code-map/`.

## 4. Dependencies

- No new dependency. No `package.json`. Node only.
- The check values for unknown fields come from QD-TEST-004 (`futureField`, `futureNumber`, and `extra` on a stroke and a note).
- The coverage method is the name match in QD-P0-001.
- Some of those tickets are not on this branch. They were read from the git history of the other branches, and the `docs/tickets/` folder was created here for this ticket only.

## 5. Implementation instructions

1. Read `sketch/parallel.js` and `sketch/versions.js`.
2. Load them as `tests/parallel.js` does: `require` of `core.js`, `units.js`, `hatch.js`, `annot.js`, `author.js`, `parallel.js` and `versions.js`. Each file sets `globalThis.SK`.
3. Build the detail from `docs/examples/window-sill-concrete-12in.json` with `SK.authorDetail`. That gives strokes, hatches, notes and dimensions. Add an image and a block by hand, in the shapes that `sketch/annot.js` and `sketch/blocks.js` describe.
4. Write the parallel with `SK.parallelOf`, then read it back with `JSON.parse`, and compare the items and the parts of the parallel with the detail.
5. Write the same detail with two saved times, and compare the texts after replacing the saved time.
6. Build the ZIP with `SK.versionFiles` and `SK.makeZip`, read it with `SK.readZip`, and compare the bytes.
7. Damage copies of the ZIP in twelve ways (see section 6) and check each is refused with a "Not a version file" error.
8. Check the wrong-schema cases, and the unknown-field cases, as described in section 6. Where the app does not pass yet, print a WAIT line instead of FAIL.
9. Run `node tests/serialization.js` from the project folder. Nothing is written to disk.

## 6. Tests required

The test is the deliverable. Its checks are:

- **Parallel of a detail (13 checks, all ok):** the text parses; every item is kept in order; each item keeps its id and kind; the fixture holds all six kinds; strokes and hatches keep their points; notes keep their text and tips; dimensions keep their two points; the image keeps its picture, place and size; the block keeps its source and place; the schema is `quick-detail/parallel-1`; the detail block keeps name, scale and tags; the take keeps its commands and speech; two writes differ only in the saved time.
- **Version ZIP round trip (4 checks, all ok):** the ZIP holds exactly `state.json` and `manifest.json`; each reads back to the same bytes; the state keeps its schema, version and copied source.
- **Damaged ZIPs refused with a clear error (12 checks, all ok):** a ZIP cut in half; cut short by five bytes; an empty file; random bytes; a changed byte in `state.json`; a changed byte in `manifest.json`; a directory offset past the end; a directory entry with a bad signature; a file header with a bad signature; an entry marked as compressed; a directory count larger than the entries; a file longer than the ZIP.
- **Undamaged ZIP still read (1 check, ok).**
- **Unknown item keys (1 check, ok):** `extra` on a stroke and a note survives the parallel.
- **WAIT (3 lines, not counted as failures):**
  - a version file with another schema is refused (no reader checks it);
  - a parallel with another schema is refused by `SK.authorDetail` with a message that names the schema;
  - the parallel keeps unknown top-level detail fields (`futureField`, `futureNumber`).

Result on the final code: 31 ok, 0 failed, 3 WAIT. Exit code 0.

Checks that the test can fail:

- A deliberate break in `SK.parallelOf` (in a scratch copy, the items list drops its first item) made 3 checks fail (the item list, the item ids and kinds, and the stroke points). Exit code 1.
- The original `SK.readZip` (from `HEAD`, in a scratch copy) made 5 checks fail: the checksum cases for `state.json` and `manifest.json`, the bad file header, the bad directory offset, and the file longer than the ZIP. Exit code 1. This is why the fix in section 8 is needed.

## 7. Acceptance criteria

- The test runs on the final code: 31 ok, 0 failed, exit 0. Met.
- A deliberate break in the parallel makes the test fail with exit 1. Met.
- The original `readZip` fails the damaged-ZIP checks. Met (5 failures).
- WAIT checks stay in the file and are not deleted or weakened. Met.
- The test writes no file to the repository. Met.
- The name-match coverage is measured with the QD-P0-001 method (section 10). Met.
- `tests/parallel.js` and `tests/versions.js` still pass after the fix. Met.
- `tools/test-all.js` is not run: the file is not on this branch, and the ticket allows a run only with `--only` or `--sector`. Not run.

## 8. The app fix: `SK.readZip` in `sketch/versions.js`

**What changed.** `SK.readZip` now:

- checks every read against the length of the file, so a bad offset or length gives `Not a version file: the ZIP is damaged (it ends too early).` instead of a `RangeError`;
- checks each file's bytes against the CRC-32 in its directory entry, and refuses a file that does not match with `Not a version file: "<name>" does not match its checksum (the file is damaged).`;
- refuses a file header with the wrong signature, with a clear message.

**Why.** The ticket requires damaged ZIPs to be refused with a clear error. Before this change a changed byte was read back silently, so a damaged version could open with wrong content.

**What did not change.** The writer (`SK.makeZip`) and the saved format are the same. Files written by the app already carry correct checksums, so they still read. Good files give the same bytes as before (checks in section 6).

## 9. Browser only (not run in Node, with the reason)

| Part | File | Reason |
|---|---|---|
| Saving the parallel to the browser database | `sketch/app/details.js` (`parallelOf` wrapper, `saveDetail`) | Needs IndexedDB. The save and reopen round trip is QD-TEST-002. |
| The parallel as a file in the cloud | `sketch/app/cloud-ui.js` (around line 324) | Needs the cloud connection. |
| The live JSON file on disk | `sketch/livefile.js` | Uses the browser's file-handle API. |
| Building a version and writing its ZIP | `sketch/viewer.js` (around lines 540 to 550) | Draws the pictures in the page and reads the open history. |
| Opening a version from the cloud | `sketch/viewer.js` (`openVersion`, `renderVersion`) | Downloads from cloud storage and draws the pictures. The schema check (WAIT) would live here. |
| The picture files in the ZIP (`points/*.png`) | `sketch/viewer.js` | Drawn in the page. The test checks only `state.json` and `manifest.json`, as the ticket asks. |

## 10. Coverage numbers (name-match method)

Method, as in QD-P0-001: each `function NAME`, `SK.NAME =` and top-level `var NAME =` in the file counts as one name. It is covered if the name appears as a whole word in any file in `tests/`. The counts are an upper bound.

| File | Before (no `serialization.js`) | After |
|---|---|---|
| `sketch/parallel.js` | 2 of 5 | 3 of 5 |
| `sketch/versions.js` | 10 of 11 | 11 of 12 |

Names still not matched: `weightKey` and `specOf` (`sketch/parallel.js`), which are internal helpers called through `parallelOf`; and `walk` (`sketch/versions.js`), a nested helper of `embedsOf`.

The count for `sketch/versions.js` rises by one because of the new nested helper `need` in `SK.readZip`. The word "need" appears in other test files as ordinary English, so this match is false: no real name is newly covered there. The real new name covered is `PARALLEL_SCHEMA` in `sketch/parallel.js`.

## Completion report

- **What changed:** added `tests/serialization.js` (new) and this ticket. Fixed `SK.readZip` in `sketch/versions.js`.
- **Why:** the round trips had no test for damaged ZIPs or for the item kinds through JSON. The damaged-ZIP check showed that a changed byte was read back silently.
- **Files affected:** `tests/serialization.js` (new), `sketch/versions.js` (`SK.readZip`, lines 89 to 125), `docs/tickets/QD-TEST-015.md` (new).
- **Tests added:** 31 checks and 3 WAIT lines (section 6).
- **Tests executed:**
  - `node tests/serialization.js`: 31 ok, 0 failed, 3 WAIT, exit 0.
  - `node tests/parallel.js` and `node tests/versions.js`: both pass, exit 0.
  - A deliberate break in `SK.parallelOf` (scratch copy): 3 failures, exit 1.
  - The original `SK.readZip` from `HEAD` (scratch copy): 5 failures, exit 1.
  - `tools/test-all.js` is not on this branch, so no sector run was done.
- **Results (final code):**

```
31 ok, 0 failed, 3 WAIT for the owner
WAIT a version file with another schema is refused  no reader refuses it: sketch/viewer.js (openVersion) reads state.json and manifest.json without checking "schema". Owner to decide: refuse every other value, or only newer ones.
WAIT a parallel with another schema is refused by SK.authorDetail, saying so  refused, but the message does not name the schema: "Drawing spec: Item 4 has an unknown kind "stroke" (use line, rect, hatch, note or dim)". Owner to decide.
WAIT the parallel keeps unknown top-level detail fields  it drops futureField and futureNumber: parallelOf builds the detail block from five known fields (sketch/parallel.js). Keeping them changes the parallel file, so the owner must confirm.
```

- **App code changed:** `sketch/versions.js`, `SK.readZip` (lines 89 to 125). Reason: damaged ZIPs were read silently or failed with an unclear error. Refusing them with a clear message is the expected behaviour. The write path and saved format are unchanged.
- **Owner decisions needed (WAIT):**
  1. **Unknown top-level fields in the parallel.** The parallel drops `futureField` and `futureNumber`. QD-TEST-004 left this open. A fix exists in commit `0f1b0ed` (branch `claude/epic-pascal-7dlk9m`): it adds the unknown top-level keys to the parallel's `detail` block. It was not applied here, because it changes the saved parallel file.
  2. **Wrong schema in a version file.** No reader checks the schema. The viewer reads any version. The owner must decide whether to refuse every other value or only newer ones.
  3. **Wrong schema in a parallel.** `SK.authorDetail` accepts a parallel with an unknown schema and reads it as a drawing. When it refuses it, the message does not name the schema. Refusing unknown schema values would also block a future `quick-detail/detail-1` spec, so the owner must decide.
- **Known limitations:**
  - Node only. The browser paths are in section 9.
  - The fixture is hand-written for the image and block. If their shapes change, the fixture must change too.
  - The name-match counts are an upper bound (section 10).
- **Recommended next:** the owner's three decisions above. Then add `tests/serialization.js` to a sector once `tools/test-all.js` is on the branch.
