# QD-PORT-010: Sample portable files for testing

**Status:** done, pending the import module merge
**Phase:** portable format, test fixtures

## 1. Goal

Give the import tests a fixed set of sample portable files, each with a known answer: which files must be accepted and which must be rejected, and why. The samples use the schema `quick-detail/portable-1`.

## 2. What changed

- `tests/fixtures/portable/minimal-valid.json`: the smallest valid file, no items. Accepted.
- `tests/fixtures/portable/all-item-kinds.json`: one item of each kind (stroke, note, dim, hatch, image, block), with `rating` 3 and `fireRating` `2hr`. Accepted.
- `tests/fixtures/portable/unknown-extra-fields.json`: extra top-level and item fields that portable-1 does not define. Accepted, and the extra fields are kept.
- `tests/fixtures/portable/fire-rating-and-rating.json`: `rating` 4 and `fireRating` `4hr`. Accepted.
- `tests/fixtures/portable/bad-number.json`: `rating` is 7, outside 0 to 5. Rejected.
- `tests/fixtures/portable/wrong-schema.json`: `schema` is `quick-detail/detail-1` (the stored-record schema). Rejected.
- `tests/fixtures/portable/expected.json`: one entry per file, with `ok` and a plain reason.
- `tests/portable-fixtures.js`: reads every fixture and checks it against `expected.json` through a loader passed in as a function. Run directly, it uses `SK.portable.fromJSON` from the global object if that exists. If not, it prints a WAIT line and exits 0. It requires no other module.

Field names follow `docs/format/detail-format.md`. The item shapes follow section 3 of that page. The `dim` `orient` values are `h` and `v`, as `SK.orthoOrient` returns them in `sketch/annot.js`. The image `src` is a JPEG data URL, but its bytes are a placeholder; the test checks structure, not pixels.

## 3. How it was tested

- Every fixture file and `expected.json` parse as JSON (checked with `node`).
- `node tests/portable-fixtures.js` on this branch: prints one WAIT line, exit 0, because `SK.portable.fromJSON` is not merged yet.
- With a stub loader passed in (accepts `portable-1` files with rating 5 or less, rejects the rest): 6 passed, 0 failed.

## 4. Open questions

- The portable file layout here is a flat copy of the detail record with the schema set to `portable-1`. The parallel file (`quick-detail/parallel-1`) nests the record in a `detail` block. The import module should say which layout it reads. The fixtures assume the flat layout.
- The `expected.json` reasons are for people to read. The test checks that a rejection has a reason, but not its wording.
- Should the import module reject a file with unknown fields, or keep them as the parallel does? The fixture `unknown-extra-fields.json` assumes keep.
