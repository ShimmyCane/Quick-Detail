# QD-PORT-006: DXF export

## Goal

Export a detail's sheet items as a DXF file that CAD programs can open. The export is a pure module with no UI wired yet.

## What changed

- `sketch/dxf-export.js` (new). Exposes `SK.dxf.fromItems(items, options)`, which returns the DXF file as one string.
  - Writes AutoCAD R12 (AC1009) ASCII. Sections: HEADER, TABLES, ENTITIES, then EOF.
  - HEADER sets `$INSUNITS` to 1 (inches).
  - TABLES holds one LTYPE (CONTINUOUS) and a LAYER table with layer 0 and six detail layers.
  - Layers: `DETAIL_LINES` (strokes), `DETAIL_TEXT` (note text), `DETAIL_DIMS` (dimensions), `DETAIL_LEADERS` (note leaders), `DETAIL_HATCH` (hatch boundaries), `DETAIL_IMAGES` (picture outlines).
  - Entities: LINE and TEXT only. Curves are chains of short LINE segments. LWPOLYLINE is not used because it is not part of R12.
- `tests/dxf-export.js` (new). 60 checks.
- `docs/tickets/QD-PORT-006.md` (this file).

Per item kind:

| Kind | Output |
| --- | --- |
| `stroke` | A chain of LINEs through its valid points. Fewer than two valid points draws nothing. |
| `note` | One TEXT per non-empty line of text, and one LINE chain per leader. |
| `dim` | Two extension lines, a dimension line, and a TEXT value. Angular dimensions get a 24-segment arc. |
| `hatch` | The closed boundary as LINEs. The hatch pattern itself is not drawn. |
| `image` | The outline box as LINEs, rotated by `rot`. The picture data is not exported. |
| `block` | Nothing drawn. Reported, because the source detail is not in the record. |

Formatting rules:

- Line endings are CRLF. The file ends with CRLF after `EOF`. The number of lines is always even.
- Numbers have up to 10 decimal places, with trailing zeros removed. Negative zero is written as `0`.
- y is negated on output by default, because the sheet's y grows downward and DXF's grows upward. Pass `flipY: false` to keep y as it is in the sheet.
- Text height is the item's paper size times `options.factor` (real inches per paper inch, default 1).

Invalid input:

- A coordinate or size that is not a finite number, or is larger than 1e12 in absolute value, is not written. Each one is pushed to `options.report`, which is an array the caller passes in. The entry names the item id, kind, field, and value.
- Unknown kinds and items that are not drawn are also pushed to `options.report`, with a reason.
- Nothing is thrown for bad items. A factor that is not a positive number does throw.

## How it was tested

Run with `node tests/dxf-export.js`. Result: 60 of 60 checks passed, 0 failed, exit 0.

The tests cover section order, the EOF marker, the even line count, CRLF only, each entity kind, layer names, exact coordinates (including the y flip and `flipY: false`), factor scaling, invalid numbers (counted and named), unknown and undrawn items, null items, and an empty detail.

Not tested: opening the file in a real CAD program or a DXF reader. The Python `ezdxf` package is not installed here, and it was not installed for this check.

## Open questions for the owner

1. **Y direction.** The file negates y by default, so the top of the sheet is at the top in a CAD program. If the CAD side expects sheet coordinates as they are, set `flipY: false` at the call site. Which default is right?
2. **Note wrapping.** The app wraps note text to the box width when it draws. The export writes only the line breaks the person typed, so long lines stay long in CAD. Fixing this needs a text-width measure from the page, which this pure module does not have.
3. **Leader start point.** A leader starts at the top-left corner of the note's box. The app may start it from a different point, such as the edge nearest the tip. The export does not match the app here.
4. **Hatch patterns.** Hatch boundaries are exported, but the fill lines are not. CAD users will see an empty outline. Writing the pattern lines would need the pattern tables in `sketch/hatch.js`.
5. **Image rotation.** The sign of `rot` is taken from the standard rotation formula in y-down coordinates. This has not been checked against how the app draws a rotated image.
6. **Pen colours.** Items are not given DXF colours. Everything is colour 7. The app's named pens could map to DXF colour numbers.
7. **Commit attribution.** The lead's rule asked for a `Co-Authored-By: Claude <noreply@anthropic.com>` line and no model name. That is what the commit uses.

## Not done

- No UI wiring (as asked). Nothing calls `SK.dxf` yet. `sketch/dxf-export.js` is not in `index.html`, and it is not in `tools/test-all.js`.
- `docs/code-map/`, `docs/test-report/`, `sketch/app/changelog.js`, and `docs/conversation-v6.1.md` are not changed. The lead does those.
