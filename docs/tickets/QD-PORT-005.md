# QD-PORT-005: SVG export of geometry

## Goal

Export a detail as an SVG made of vectors (lines, text, fills), not a screenshot of the canvas. A CAD or vector tool can then scale and edit it.

## What changed

- `sketch/svg-export.js` (new, global `SK.svg`). `SK.svg.fromItems(items, options)` returns one SVG document as a string. It is pure: no DOM, no UI.
- `tests/svg-export.js` (new). 61 checks, run with `node tests/svg-export.js`.
- This ticket doc.

Nothing is wired into the UI. `index.html` and `tools/test-all.js` are not changed; the lead adds the script tag and the test sector.

### Units (decided)

One SVG user unit is one real inch. The root element has `width` and `height` in `in`, and a `viewBox` in the same inches. It also carries `data-qd-units="in"` and `data-qd-scale-factor` (real inches per paper inch), and `data-qd-scale` when a scale key is passed. The y axis grows downward, as on the sheet, so no flip is needed. Stroke widths are the item weights in inches.

### What each item kind becomes

- `stroke`: one `<path>` polyline. Curves are already sampled points, so they come out as polylines. Pressure is not used. A single point becomes a circle.
- `note`: the layout from `SK.noteLayout` (annot.js). Text lines become `<text>`, leaders and arrowheads become `<path>` and `<circle>`.
- `dim`: the layout from `SK.dimLayout`. Extension lines, dimension line, ticks or arrows, and the measured or overridden text.
- `hatch`: the lines, dots and solid fills from `SK.hatchPrims` (hatch.js). The outline is drawn when set.
- `image` and `block`: not drawn. They are listed in `skipped` with a reason.

Each drawn item is wrapped in `<g data-id data-kind>`.

### Options

`factor`, `scaleKey`, `margin` (inches, default 0.25), `ink`, `mono`, `caps`, `roundTo`, `measure(text, size)`, `title`, and `skipped` (an array that receives `{ id, kind, reason }` for each item left out).

### Escaping and bad input

- Text is escaped for `&`, `<`, `>`, `"` and `'`. Attribute values (ids, the scale key, the title) are escaped the same way.
- Control characters that XML forbids are removed from text.
- A colour is used only if it is an ink, a `SK.PENS` name, or `#rrggbb`. Anything else becomes the ink colour.
- A number that is not finite is dropped. A bad stroke point is removed from its line. A leader or hatch point that is bad removes that primitive. An item whose anchor point is bad is skipped. A bad weight falls back to the thinnest weight times the factor.
- An empty or missing item list gives a valid document with a 1 by 1 inch sheet.

## How it was tested

`node tests/svg-export.js`: 61 of 61 checks pass, exit 0.

- Each item kind, with its geometry checked (path data, widths, colours, text size, arrowheads, dot radius).
- Empty detail, null list, non-object items, unknown kind, unknown dimension mode, angular dimension without a vertex, hatch with too few points, unknown hatch pattern.
- Escaping: markup and quotes in note text decode back to the original; title, scale and item id attributes parse; control characters are removed; an injected colour string falls back to the ink.
- Invalid numbers: NaN and Infinity points dropped; bad options (factor, margin, ink) fall back to defaults.
- Output parses: a small XML checker in the test reads every tag, requires balanced tags and one `svg` root, and requires every `&` to start a valid entity. The checker has its own tests (it must reject broken input).
- A mixed detail with a picture, a bad stroke and an unknown kind: the output parses, four groups are drawn, three items are reported as skipped.

The test runs the real `core.js`, `units.js`, `hatch.js` and `annot.js` in one vm context, as `tests/geometry.js` does. The text width is a stub (half the text height per character) unless a case passes its own `measure`.

## Open questions

- Should pictures (`image`) be exported as embedded `<image>` elements? They are JPEG data URLs and would make the file large. Left out for now.
- Should a detail's `block` references be expanded into their source's geometry? Left out for now; they are reported as skipped.
- The app's real text width comes from the canvas (`SK.measure`). The SVG uses the same `measure` only if the page passes it in, so text wrapping in the SVG may differ slightly from the screen until the UI passes the page's measure.
- Hatch lines use the annotation weight (`SK.PAPER.line` times the factor), as the canvas does. A print-weight setting is not defined yet.
- Rectangles and circles are not item kinds in the format, so there is nothing to draw for them. If a future kind is added, it needs a branch in `drawItem`.
- For the lead: add `<script src="sketch/svg-export.js?v=...">` after `units.js`, `hatch.js` and `annot.js` in `index.html`, and register `tests/svg-export.js` in a sector of `tools/test-all.js`.
