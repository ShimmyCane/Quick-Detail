# QD-TEST-006: The export file names and the pure export logic are tested

**Version:** 6.1 (work in PR #102)
**Phase:** 1, tests for the export code (Phase 0 inventory: `sketch/app/export.js` has 1 of 12 functions covered)
**Status:** done, pending review. One check fails on purpose (section 8).

## 1. Problem being addressed

`sketch/app/export.js` builds the file names, the metadata and the contents of every export: PNG, JPEG with its metadata, the scene series, the data JSON and the parallel JSON. No test checked any of them, so a change could rename a file or drop a metadata field without a test failing.

## 2. Expected outcome

1. An inventory of every function in `export.js`, marked pure or browser only (section 5).
2. `tests/export-files.js`: fixed inputs with exact expected outputs for the file names (from a detail name, with spaces, punctuation, empty names and the slug rules), the metadata text and object, the JPEG metadata (inside the picture and in the sidecar, with the slim fallback), the scene series names, the data and parallel contents, the element tags, and the scale factors used by the export.
3. Functions that need the browser are not forced into Node. They are listed as browser only, with the reason.

## 3. Files or components likely affected

- `tests/export-files.js` (new): the Node test.
- `docs/tickets/QD-TEST-006.md` (this ticket, new).
- No app file changed. `sketch/`, `index.html`, `sketch/app/changelog.js`, `tools/test-all.js` and `docs/conversation-v6.1.md` are untouched.

## 4. Dependencies

- QD-TEST-002 and QD-P0-001, which put the test runner and the untested-module list in place. This ticket does not need the runner.
- `export.js` is a plain script, not a module, so it cannot be `require`d. The test loads it into a `vm` context with the sketch files it reads: `sketch/core.js`, `units.js`, `annot.js`, `blocks.js`, `history.js`, `analyze.js`, `app/base.js`, `app/log.js` and `app/export.js`. They run in the same relative order as the page's `<script>` list. `base.js` supplies `slug`, `factorOf` and `acFor`; `log.js` supplies `sessionBounds`.

## 5. Implementation instructions

### Inventory (step 1)

Every function in `sketch/app/export.js`, with its line and what it touches:

| Function | Line | What it does | Class |
|---|---|---|---|
| `sheetCanvas` | 10 | Draws the sheet and the title on a canvas | **Browser only.** Canvas 2D drawing. Replaced by a recorder in the test; not run. |
| `analysis` | 40 | `SK.analyze` on the open detail, sessions and the annotation context | **Pure.** Reads page state only (`detail`, `sessions`, `ac()`), no DOM. Tested. |
| `metadataPreview` | 43 | One-line summary for the Info panel | **Pure.** Reads page state only. Tested. |
| `tagElements` | 49 | Writes each element's tags onto its item, saves, shows a toast | Logic tested with `saveNow` and `toast` replaced. The project-panel redraw (`renderProject`) is **browser only**: it needs the DOM. |
| `jpegWithMeta` | 73 | Encodes the sheet to JPEG, embeds the metadata as a JPEG comment, writes the sidecar, slims the metadata if it is too big | The encoder (`canvas.toBlob`) is **browser only**. The embedding, the slim fallback and the sidecar name are tested with a stub encoder that returns fixed bytes. |
| `exportTab` | 99 | `window.open` for a new tab | **Browser only.** Opens a tab. Replaced in the test. |
| `showExport` | 102 | Object URL into the tab, or a download | **Browser only.** Replaced in the test. The name it receives is passed to `download` unchanged (not tested). |
| `exportPng` | 110 | Sheet as a transparent PNG, named `<slug>.png` | **Browser only** (drawing and download). Its file name and options are tested with recorders. |
| `exportJpeg` | 120 | Sheet as JPEG with its metadata, two tabs | **Browser only** (drawing and download). Its file names, options and metadata are tested with recorders. |
| `exportSeries` | 130 | One JPEG per scene, numbered `-01` to `-NN`, 500 ms apart | **Browser only** (drawing and download). Names, count, toast and per-scene metadata are tested with recorders; the pause is shortened. |
| `exportData` | 161 | The detail and every recording as one JSON file | **Browser only** for the download. The JSON content is built from page state and is tested through a recorder. |
| `exportParallel` | 180 | Saves, then writes the stored parallel JSON | **Browser only** for the download and IndexedDB. Tested with `saveNow` and `SK.DB.get` replaced. |

Helpers used by `export.js` that are pure and tested directly: `slug` and `factorOf` (`app/base.js`), `SK.scaleOf` (`units.js`), `SK.detailMetadata`, `SK.sceneMetadata`, `SK.jpegWithComment` and `SK.jpegComment` (`analyze.js`).

### Tests (step 2 and 3)

1. Load the files as in section 4.
2. Replace the browser boundary after loading: `sheetCanvas`, `exportTab`, `showExport`, `saveNow`, `toast`, `SK.DB`, and `SK.measure` (text width, as in `tests/analyze.js`, because `paint.js` needs a canvas).
3. Call each export function with fixed fixtures (a two-element detail: a vertical stroke and a note; a ten-scene recording; a 1000-stroke detail for the slim case). Compare names and contents exactly, using a canonical JSON text that sorts keys.
4. No file is written. Nothing is downloaded.

## 6. Tests required

The test is the deliverable. Its checks (61 in total) are grouped as: slug rules (9), scale factors and labels (6), metadata summary (3), metadata object (2), PNG (8), JPEG (8), JPEG slim fallback (3), scene series (6), data (9), parallel (3), element tags (4).

Check that the test can fail: a scratch copy of `sketch/` had `export.js` changed to write `.par.json` instead of `.parallel.json`. The test then failed the parallel file-name check and exited 1. The copy was deleted; the repository was not changed.

## 7. Acceptance criteria

- The inventory lists all 12 functions in `export.js`, each as pure or browser only, with the reason.
- The file names of every export are checked with exact expected names.
- The metadata text and object are checked with exact expected values.
- A change to a file name fails the test (checked, section 6).
- The browser-only functions are listed, not forced into Node.
- The one difference found (section 8) is kept as a failing check, with the actual output reported.

## 8. Risks and possible regressions

- **A real difference found (kept as a failing check).** An unnamed detail gets an empty name in its metadata summary. The check expects `Untitled detail at 3"=1'-0". Contains 1 line, 1 note. Tags: door, line, note, membrane, sill.` and the code gives ` at 3"=1'-0". Contains 1 line, 1 note. Tags: door, line, note, membrane, sill.` The cause: `SK.detailMetadata` (`sketch/analyze.js`, the summary line) uses `detail.name` as it is. The sheet title (`export.js` line 29, "Untitled detail") and the file name (`slug`, which gives `detail`) both fall back, so the summary is the only place that does not. The case is reachable: the name field in the Info panel writes the raw value (`sketch/app/panels.js`, `detail.name = e.target.value`), so clearing the name saves an empty name. This was not changed (test-only ticket); the fix belongs in `analyze.js`.
- **Slug drops non-ASCII letters.** `slug('Café wall')` gives `caf-wall`. The test pins the current rule (only ASCII letters and digits are kept). Accented names lose their letters in file names.
- **Names that differ only in punctuation give the same file name.** `Sill` and `sill!` both export as `sill.png`. Not tested; noted for the file-name rule.
- **Legacy names in the data file.** The data JSON still says `app: "wall-sketch"` and the metadata format is `wall-sketch/metadata-1`. The test pins these as they are, since changing them would change the format.
- **Browser only.** The sheet's drawing and title text (`NOT TO SCALE`, `SCALE: …`, uppercase tags) are not checked by any test. A short browser check would be the place for them; none is added in this ticket.
- **Stubs stand in for the browser.** The stub encoder returns fixed bytes, so the JPEG is not a real picture. The metadata embedding is checked on those bytes (`SK.jpegComment` reads it back).
- **Not in the sector list.** `tools/test-all.js` is not edited (per the ticket rules), so this file is not run by a sector run yet. It should be added to "Export and GIF".

## Completion report

- **What changed:** added `tests/export-files.js` and this ticket. Nothing else.
- **Why:** the export file names, metadata and contents had no test (Phase 0: 1 of 12 `export.js` functions covered).
- **Files affected:** `tests/export-files.js` (new), `docs/tickets/QD-TEST-006.md` (new).
- **Tests added:** 61 checks in 11 groups (section 6). Browser-only functions are listed in section 5, with the reason for each.
- **Tests executed:** `node tests/export-files.js` (60 pass, 1 fails on purpose, exit 1); the mutation check in section 6 (scratch copy only, deleted).
- **Result:**
  - Pass lines: 60 `ok` lines.
  - Fail line: `FAIL metadataPreview: an unnamed detail is "Untitled detail", as on the sheet  actual: " at 3\"=1'-0\". Contains 1 line, 1 note. Tags: door, line, note, membrane, sill."`
  - Summary line: `1 failed`.
- **Output that differs from what was expected:** the one `FAIL` above. Expected `Untitled detail at 3"=1'-0". Contains 1 line, 1 note. Tags: door, line, note, membrane, sill.`; actual ` at 3"=1'-0". Contains 1 line, 1 note. Tags: door, line, note, membrane, sill.` The app was not changed.
- **Known limitations:** Node only; the sheet drawing is not checked; the stub encoder does not produce a real JPEG; the file is not in the sector list yet.
- **Recommended next:** fix the unnamed-detail summary in `analyze.js` (so this check passes), add the test to the "Export and GIF" sector, then repeat the QD-P0-001 count so the `export.js` gap is measured again (`jpegWithMeta` is exercised but not named in the test, so a whole-word count will still list it).

## Follow-up: fixed in the same PR

The checks above failed when the test was written. The app was then fixed, with the checks unchanged, except where noted:

- `sketch/analyze.js`: `SK.detailMetadata` uses "Untitled detail" in the summary when the name is empty, as the sheet and the export heading already do. The raw name in the metadata record is unchanged.
