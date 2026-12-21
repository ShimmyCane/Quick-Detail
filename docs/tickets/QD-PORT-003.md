# QD-PORT-003: Portable JSON document export

## Goal

Give every detail a self-contained JSON document that holds the whole detail: its metadata, every sheet item with its geometry in real inches, the branch link, and (optionally) the recorded takes. The document is built by a pure function with no browser storage, so it can be written from the page or from Node.

## What changed

- `sketch/portable.js` (new): `SK.portable.toJSON(detail, opts)` and the schema value `SK.PORTABLE_SCHEMA = 'quick-detail/portable-1'`. Geometry is copied as stored, which is already real inches. Note and dim paper sizes become `textHeight` in real inches. Picture data URLs become base64 in `image`. Unknown top-level and item fields are kept. The input detail is not changed.
- `tests/portable-export.js` (new): 46 checks on the schema stamp, units, metadata, lane, every item, exact geometry, unknown fields, takes, no undefined values, and JSON round trip.
- `docs/format/portable.md` (new): the schema in plain English, with a small example.

Not changed: the detail record, the parallel file, the storage layer, the app pages. The import side is not written (another ticket).

## How it was tested

- `node tests/portable-export.js`: all checks pass (exit 0).

## Open questions

- Should takes be in the portable document by default, or only when the caller asks? Today only when the caller passes `opts.takes`.
- `docs/format/versioning.md` does not list `quick-detail/portable-1` in its schema table yet. That table is checked by `tests/versioning-doc.js` for the three existing values only, so the test still passes. The lead can decide whether to add a row.
- The import side will need to decide how to read `textHeight` and the base64 pictures back.
