# QD-PORT-002: PDF export for architectural review and Bluebeam

**Base commit:** 95eb420.
**Status:** module and tests done on this branch, not pushed. Not wired into the export menu (the lead wires it).

## 1. Goal

Make a PDF from the drawings so they can be reviewed in Bluebeam and printed for architectural review. No PDF library is added: the file is written by a small module.

## 2. What changed

- **`sketch/pdf-export.js` (new), `SK.pdf.build(pages)`.** A pure module (no DOM, no network), loaded the same way as `sketch/units.js`. It returns a `Uint8Array` holding a PDF 1.4 file.
  - Each page is one picture, drawn to fill the page. The page size is the picture size in points (72 per inch), so the drawing's real scale is not used.
  - Page input: `{ width, height, image, lines }`.
    - `width`, `height`: points, above 0 and at most 14400 (the PDF limit).
    - `image`: JPEG bytes (a canvas `toDataURL('image/jpeg')` decoded to bytes works), or PNG bytes that are 8-bit gray or RGB and not interlaced.
    - `lines` (optional): text drawn in a white band along the bottom of the page, in Helvetica 9 pt. When there are lines, the picture fills the page above the band.
  - JPEG pictures are embedded as they are (`DCTDecode`). PNG pictures reuse their compressed data (`FlateDecode` with the PNG predictor), so no pixels are decoded.
  - Text is escaped for PDF. Characters outside Latin-1 are written as `?`.
  - Errors are thrown for: pages that are not an array, a bad size, a missing or unknown image, PNG with alpha or palette (use JPEG), and a text band taller than the page.
- **`tests/pdf-export.js` (new).** 28 checks, read from the bytes directly (no PDF parser):
  - header and binary comment;
  - every xref entry points at its `N 0 obj`, and the xref table length matches the trailer position;
  - trailer `/Root`, `/Size` and `startxref`;
  - each stream's `/Length` matches its bytes, and the file ends at `%%EOF`;
  - page count, `/Count`, page order and page sizes;
  - the JPEG and PNG bytes are embedded unchanged;
  - refusal cases.
  - The JPEG fixture is a 16 x 12 picture made by Chromium's canvas and stored as base64 in the test.

## 3. How tested

- `node tests/pdf-export.js`: **28 passed, 0 failed.** Exit code 0.
- Outside the test (not in the repo): a two-page file and a PNG/JPEG file were checked with `pdfinfo` (poppler) and `pypdf`. Both read the pages, sizes, images and text. Poppler rendered both pages and the pixels were right.
- No validator was added to the test. `qpdf` and `mutool` are not installed here; `pdfinfo` and `pypdf` are, and were used only for the check above.

## 4. Open questions

- **Export menu.** Not wired. The lead wires it, so the menu must pass pictures as JPEG bytes (or PNG) with a size in points.
- **Picture stretch.** A picture is stretched to fill its page, so the caller must pass a page size with the same aspect ratio as the picture. Should the module instead fit the picture and keep its ratio? It is a small change.
- **Long text lines.** A line wider than the page is cut at the edge, not wrapped. Wrapping would need font width tables; is that needed for the review sheets?
- **Bluebeam.** Only the file structure has been checked, not a load in Bluebeam itself. Someone with Bluebeam should open one exported file.
