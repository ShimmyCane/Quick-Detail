# QD-PORT-004: JSON import with validation

**Phase:** 4, portable details
**Status:** done on the worktree branch, not pushed. No UI is wired.

## 1. Goal

Read a portable detail JSON file (schema `quick-detail/portable-1`) and either return a detail, or return a clear list of what is wrong with the file. The reader never throws.

## 2. What changed

- `sketch/portable-import.js` (new): defines `SK.portable.fromJSON(text)` and `SK.PORTABLE_SCHEMA`. It returns `{ ok: true, detail, warnings }` or `{ ok: false, errors }`, where each error or warning has a `path` and a `reason`.
- `tests/portable-import.js` (new): 83 checks.
- `docs/tickets/QD-PORT-004.md` (new): this ticket.
- `sketch/portable.js` was not created. The file that `SK.portable.toJSON` will go in is written by another ticket, and this code only creates the `SK.portable` namespace if it is missing.

The checks, in plain terms:

- Text must be non-empty and valid JSON, with an object at the top level.
- `schema` must be `quick-detail/portable-1`. A different schema stops the import with that one error.
- `name` is a non-empty string. `scale` must be a key from `SK.SCALES`. `tags` is a list of strings (default empty).
- `items` is a list. Each item has a known `kind` (stroke, note, dim, hatch, image, block) and the fields that kind needs. A pen colour must be `ink`, a known pen name, or `#rrggbb`.
- Every number must be finite and within plus or minus 1,000,000. Widths, sizes and sizes of pictures must be above zero. Pressure is 0 to 1. Block multiplier `k` is 0.05 to 20.
- Every item gets a fresh id (kind prefix, time, counter, random), and so does each note leader. Ids in the file are not used.
- Unknown top-level fields and unknown item or leader fields are kept on the detail and reported as warnings. A field named `__proto__` is kept as data and does not change any object's prototype.
- `parentId`, `fork` and `id` are not imported. Each gives a warning.
- Errors are collected for every bad field, not just the first.

## 3. How it was tested

`node tests/portable-import.js`: 83 checks, 83 passed, 0 failed. They cover a valid file with all six kinds, each kind of bad field, the 1e6 limit at its edges, `1e400` (which parses to Infinity), `NaN` in the text, truncated JSON, trailing text, wrong and missing schema, empty and non-text input, unknown fields kept and warned, fresh ids, and calls with no input or with the wrong type, which must not throw.

Nearby tests `tests/parallel.js` and `tests/format-doc.js` still pass.

## 4. Open questions (plain English)

1. **File shape.** The parallel file nests the detail fields under a `detail` block. This ticket reads a flat file: `schema`, `name`, `scale`, `tags`, `items` at the top level. Should the import also accept the parallel's nested shape?
2. **Detail id.** The function does not give the detail an id. The caller that saves it must give one, as the app does for new details.
3. **Loading order.** The file needs `sketch/units.js` loaded first, for the scale list. Pen colours are checked against `SK.PENS` when it is loaded.
4. **Wiring.** `index.html` does not load this file yet, and no UI calls it. The lead decides where it is loaded and when the import button appears.
