# QD-PORT-001: Reliable PNG and JPEG export

**Base:** 95eb420
**Status:** done, pending review

## 1. Goal

Check the Info panel's PNG and JPEG exports: sheet size and scale, the background, the metadata inside the JPEG, and whether each file opens in a new tab or downloads when the tab is blocked. Fix only the defects a test can show. The file formats do not change.

## 2. What changed

Two real defects were found and fixed in `sketch/app/export.js`:

- **Large metadata lost the picture.** A JPEG comment holds about 64 KB. When the metadata was bigger even after the slim copy (for example, many elements with long note text, or a scene with many elements on the sheet), the export threw and no picture was written. The new `jpegMetaBytes` tries the full record, then the slim copy, then the element lists halved until they fit, and last with no lists. The picture is always written, marked `truncated: true` when cut down. The sidecar file still holds every element.
- **Long names were cut off.** The sheet was at least 3.2 in wide, but the title did not get wider for a long name, so the name ran past the right edge. The sheet is now also at least as wide as its title and tag lines (`sheetCanvas`). The sheet height and scale are unchanged.

Checked and found correct, no change: the 150 dpi scale and 4:1 factor at 3"=1'-0", the 0.4 in margins and 1 in title band, the white JPEG paper, the transparent PNG, the file names, the JPEG sidecar, and the new-tab-then-download fallback when the tab is null or closed.

## 3. How it was tested

- `tests/export-png-jpeg.js` (new, pure, 16 checks): loads the real export code with the canvas and downloads replaced by recorders. Covers the PNG and JPEG file names and types, the sheet options, the JPEG start marker, the large-metadata fallback for the detail and for a scene, and that normal metadata is kept whole. Result: 16 ok, 0 FAIL. Before the fix, 5 checks failed (the large-metadata export threw).
- `tests/browser-export-png-jpeg.js` (new, Playwright, real `index.html`): checks the sheet size and scale, the white JPEG and transparent PNG corners, the long-title fit, the download fallback with a null and a closed tab, the blob: address in a new tab, and no page errors. Result: 12 ok, 0 FAIL, 0 WAIT. Before the fix, the long-title check failed (sheet 480 px, title needs 1294 px).
- Regression: `tests/export-files.js` 61 ok, 0 FAIL; `tests/browser-playback-export.js` 21 ok, 0 FAIL.

## 4. Open questions (plain English)

- **2x export.** The app has no 2x option. The sheet is always 150 dpi of paper. Should a 2x PNG be added? It would be a feature, not a fix, so it is not done here.
- **PNG background.** The PNG is transparent by design (the Info panel says so), and the JPEG is white. Should the PNG be white instead? Leaving it as is.
- **Capped sheets.** Very large details are shrunk to keep the picture under 7000 px. The title still says the drawn scale (for example 3"=1'-0"), which is then no longer true for that picture. Should the title say "reduced" when the cap applies?
- **Scene series tabs.** Each scene opens its tabs after a timer, not from the click, so a browser may block the later tabs and the files download instead. The fallback works, but the user may see many downloads. Not tested in a real browser with many scenes.
