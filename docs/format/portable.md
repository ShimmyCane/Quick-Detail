# Portable document (quick-detail/portable-1)

The portable document is one self-contained JSON object that holds a detail's drawing and its metadata: name, scale, tags, rating, fire rating, dates and every sheet item with its geometry. It holds no pictures and no recordings (drawing only). Anything that reads JSON can use it, with no browser storage needed. It is built by `SK.portable.toJSON(detail, opts)` in `sketch/portable.js`, a pure function with no DOM and no IndexedDB. Its tests are in `tests/portable-export.js`.

The File panel's Info → Portable writes this file. Import JSON reads it back (see "Import" below). Its tests are in `tests/portable-import.js`, `tests/portable-fixtures.js` and `tests/browser-phase4-export.js`.

## What it holds

- **Schema stamp.** `schema` is always `quick-detail/portable-1`.
- **Units.** Every length is in real inches, the size of the thing on the paper. Nothing is in screen pixels.
- **Metadata.** `id`, `name`, `tags`, `rating`, `fireRating`, `created` and `modified`. A value the detail does not have is written as `null`. `fireRating` is the code (`1hr` to `4hr`), or `null` when Unrated.
- **Scale.** `scale` gives the scale key and its `factor`, the real inches per paper inch. Notes and dimensions keep a fixed size on paper, so the factor is what turns their paper sizes into real inches.
- **Lane.** `lane.parentId` is the id of the detail this one branched from (`null` for a main line). `lane.fork` is `{ step }`, the scene in the parent it came from, or `null`. The import never keeps this link (see "Import").
- **Items.** `items` lists every sheet item in drawing order, except pictures (see below). Each keeps its `id`, `kind`, `c` and `grp`, and its geometry exactly as stored.
- **Unknown fields.** Any top-level field of the detail the export does not model is copied as it is. The same goes for any field on an item. Nothing is dropped.
- **Not written.** Pictures and recordings (takes) are not written. A recording stays in the detail's parallel file (`quick-detail/parallel-1`).

## How items are written

- `stroke`, `hatch`, `dim`, `note`, `block` and any other kind: every field is copied as stored. Points, widths, positions and leader tips are already real inches, so they are not converted.
- `note` and `dim`: the paper text size `size` is replaced by `textHeight`, in real inches. It is `size` times the scale factor. An item with no `size` gets the paper default (`SK.PAPER.text`, 3/32 in) times the factor.
- `image`: never written. A picture is left out, and the export reports how many were left out (`opts.skipped`, one entry per picture). The File panel's toast shows that count.

Arrowhead lengths, tick lengths and gaps are not written. They are fixed paper sizes (`SK.PAPER` in `sketch/units.js`) and are scaled by the factor when drawn.

## Rules the output keeps

- No value is `undefined` and no value is a function. A number that is not finite (NaN or infinity) is written as `null`.
- The output survives `JSON.parse(JSON.stringify(x))` unchanged.
- The detail passed in is not changed.

## Import

`SK.portable.fromJSON(text)` in `sketch/portable-import.js` reads a portable file, or a parallel file (`quick-detail/parallel-1`, written by `sketch/parallel.js`). It is pure and never throws. A bad file comes back as `{ ok: false, errors: [{ path, reason }] }` with every bad field listed. A good file comes back as `{ ok: true, detail, warnings }`. The File panel's Import JSON then makes the detail.

- **Parallel files.** A parallel file keeps the detail's fields in its `detail` block and its items at the top level. The importer reads it that way. Its takes are reported, not imported.
- **Text size.** `textHeight` (real inches) is read back as the paper size the app stores: `size` is `textHeight` divided by the scale factor. The round trip gives the same size.
- **Pictures are skipped, never a reason to refuse.** An image item in an old or new file is left out, with a warning at its path. The rest of the file imports.
- **Recordings are not imported.** A non-empty `takes` list is reported as a warning.
- **A new, unlinked detail.** The import never keeps a branch link (`lane`, `parentId` or `fork`). When the file has one, a warning says so. The File panel makes the detail as a new detail, not linked to any branch, with its created and modified set to the time of import.
- **Id.** The file's `id` is replaced by a new one; a warning says so.
- **Name.** An empty name, or a name of only spaces, is read as `Untitled detail`.
- **Unknown fields.** A top-level unknown field is kept on the detail, and a warning says so. An unknown field on an item (or a leader) is kept on that item, and a warning says so. The File panel keeps them on the detail.
- **Units.** The `units` note is for people. It is read and not kept, with no warning.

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

## Decided

- Portable files hold the drawing only: no recordings, and no pictures. The export counts the pictures it leaves out.
- An imported detail is always a new, unlinked detail.
