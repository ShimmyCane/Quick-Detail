# Portable document (quick-detail/portable-1)

The portable document is one self-contained JSON object that holds a whole detail: its name, scale, tags, rating, fire rating, dates, every sheet item with its geometry, and the branch link. Anything that reads JSON can use it, with no browser storage needed. It is built by `SK.portable.toJSON(detail, opts)` in `sketch/portable.js`, a pure function with no DOM and no IndexedDB. Its tests are in `tests/portable-export.js`.

This document describes the export side only. The import side is a separate ticket.

## What it holds

- **Schema stamp.** `schema` is always `quick-detail/portable-1`.
- **Units.** Every length is in real inches, the size of the thing on the paper. Nothing is in screen pixels.
- **Metadata.** `id`, `name`, `tags`, `rating`, `fireRating`, `created` and `modified`. A value the detail does not have is written as `null`. `fireRating` is the code (`1hr` to `4hr`), or `null` when Unrated.
- **Scale.** `scale` gives the scale key and its `factor`, the real inches per paper inch. Notes and dimensions keep a fixed size on paper, so the factor is what turns their paper sizes into real inches.
- **Lane.** `lane.parentId` is the id of the detail this one branched from (`null` for a main line). `lane.fork` is `{ step }`, the scene in the parent it came from, or `null`.
- **Items.** `items` lists every sheet item in drawing order. Each keeps its `id`, `kind`, `c` and `grp`, and its geometry exactly as stored (see below).
- **Takes (optional).** When the caller passes `opts.takes`, a `takes` list holds each recording's commands, speech and scenes, the same data as the parallel file.
- **Unknown fields.** Any top-level field of the detail the export does not model is copied as it is. The same goes for any field on an item. Nothing is dropped.

## How items are written

- `stroke`, `hatch`, `dim`, `note`, `block` and any other kind: every field is copied as stored. Points, widths, positions and leader tips are already real inches, so they are not converted.
- `note` and `dim`: the paper text size `size` is replaced by `textHeight`, in real inches. It is `size` times the scale factor. An item with no `size` gets the paper default (`SK.PAPER.text`, 3/32 in) times the factor.
- `image`: the JPEG data URL in `src` is replaced by `image: { mime, base64 }`. The `base64` is the part of the data URL after the comma. An image with no data URL, or a data URL that is not base64, keeps its `src` unchanged. Images with no picture carry no `image` field at all.

Arrowhead lengths, tick lengths and gaps are not written. They are fixed paper sizes (`SK.PAPER` in `sketch/units.js`) and are scaled by the factor when drawn.

## Rules the output keeps

- No value is `undefined` and no value is a function. A number that is not finite (NaN or infinity) is written as `null`.
- The output survives `JSON.parse(JSON.stringify(x))` unchanged.
- The detail passed in is not changed.

## Example

A detail at the default scale (`3"=1'-0"`, factor 4) with one stroke and one note. Values are illustrative.

```json
{
  "schema": "quick-detail/portable-1",
  "units": { "length": "in", "note": "Every length is in real inches on the sheet. Text heights are real inches (textHeight)." },
  "id": "d42",
  "name": "Window sill, concrete",
  "scale": { "key": "3\"=1'-0\"", "factor": 4, "note": "real inches per paper inch" },
  "tags": ["wall", "concrete"],
  "rating": 4,
  "fireRating": "2hr",
  "created": 1700000000000,
  "modified": 1700000123000,
  "lane": { "parentId": null, "fork": null },
  "items": [
    {
      "id": "s1",
      "kind": "stroke",
      "w": 0.14,
      "pts": [[0, 0, 0.5, 0], [12, 0, 0.5, 0]]
    },
    {
      "id": "n1",
      "kind": "note",
      "text": "12 in concrete wall",
      "at": [3, 4],
      "width": 2.5,
      "height": null,
      "textHeight": 0.75,
      "justify": "auto",
      "leaders": [{ "id": "l1", "tip": [1.25, 5.5], "bends": [], "arrow": "filled" }]
    }
  ]
}
```

In this example the note's paper text size was `3/16` in (two times the paper default of `3/32` in). At factor 4 that is `0.75` real inches, which is what `textHeight` holds.

## Open questions

- WAIT: Should the portable document carry the `takes` list by default, or only when asked? Today the export includes it only when the caller passes `opts.takes`.
- WAIT: The import side (reading this file back into a detail) is not written yet. Its ticket will decide how it handles `textHeight` and the base64 pictures.
