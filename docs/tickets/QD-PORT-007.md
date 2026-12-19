# QD-PORT-007: Round-trip compare helper

## Goal

Give the portability work one place that decides whether two details are the same. A detail goes out to a file (export), comes back in (import), and the result is compared with the original. The compare must be strict about content and forgiving only about tiny floating-point noise.

## What changed

- `tests/support/roundtrip-compare.js` (new). A pure function, `compareDetails(a, b, tolerance)`, with no browser and no sketch code. It returns `{ same, differences: [{ path, a, b }] }`.
- `tests/roundtrip-compare.js` (new). 36 hand-made cases. Exit 0 means all pass.
- This ticket doc.

Nothing in the app, `index.html`, the changelog or the test runner was touched.

### What the comparer checks

| Part of the detail | Rule |
|---|---|
| `name`, `scale` | Values. Numbers within tolerance, text exact. |
| `tags` | Same tags, any order. A missing or extra tag is a difference. |
| `rating`, `fireRating` | `null` and absent are the same. For fire rating, absent and `'unrated'` are also the same (core.js treats absent as Unrated). |
| `items` | Matched by `id`, order ignored. Item count compared. An id on one side only is a difference. |
| each item | Every field except `id`: `kind`, geometry (`pts`, `at`, `width`, `p1`, `p2`, ...), note text, leaders, pen and weight. |

Numbers match when `|a - b| <= tolerance`. The boundary counts as the same. The default tolerance is `1e-6` inches. Strings, booleans and `null` must match exactly, so `'0.02'` and `0.02` differ, and a trailing space in note text is a difference. `NaN` matches `NaN` in the same place. `Infinity` matches only `Infinity`.

Each difference names where it is, for example `items[s1].pts[1][0]`, `items[n1].text`, `tags`, `items[d1]` (missing item) or `items.count`.

## How the lead chains export, import and compare

This is for when the other pieces are merged. Nothing here is wired yet.

1. Start from a detail object `original` (the one in the canvas or the library).
2. Export: `var json = SK.portable.toJSON(original);` (`sketch/portable.js`, ticket for export).
3. Import: `var back = SK.portable.fromJSON(json);` (`sketch/portable-import.js`, ticket for import). If the import returns an error or a wrapper object, unwrap it to the detail first.
4. Compare: 
   ```js
   var compareDetails = require('./tests/support/roundtrip-compare.js').compareDetails;
   var res = compareDetails(original, back, 1e-6);
   // res.same must be true; otherwise res.differences lists each path with the two values.
   ```
5. For a browser run (Playwright), the same comparer can be used in the page: load the function, or compare the JSON strings in Node. The helper only needs plain objects, so both work.

The SVG export (`SK.svg.fromItems`, `sketch/svg-export.js`) writes a drawing, not a detail. This helper does not compare SVG output. A check for SVG would need its own comparison of the drawn geometry.

To add the new test to the full run, the lead adds `tests/roundtrip-compare.js` to `tools/test-all.js`. The file `tests/support/roundtrip-compare.js` is a helper module, not a test, so the runner should skip it (or list it as a helper, not a test).

## How it was tested

- `node tests/roundtrip-compare.js` on commit base 95eb420 plus this change: **36 of 36 pass, exit 0.**
- Cases cover: identical details; item and tag order; a moved point; a move under the default tolerance; a difference exactly at the tolerance boundary (passes) and just over it (fails); a difference of 1e-5 with the default tolerance (fails); an extra item; a missing item; changed note text (added letter, trailing space, case change); a missing tag; an extra tag; rating; fire rating; absent versus `'unrated'`; name and scale; NaN against NaN and against a number; Infinity; changed kind; moved note; a tiny move in a dim; a changed leader arrow; a shorter point list; a string against a number; null versus absent rating; no items on either side; a non-object input; the shape of each difference; no change to the inputs; a JSON copy of a detail; and duplicate ids.

## Open questions (plain English, for the lead)

1. **Pen and weight fields.** The comparer checks every field except `id`, so a pen colour or a line weight that comes back different counts as a difference. If the import is allowed to change those (for example, to snap a weight to a standard value), the comparer should skip those fields. Tell me which ones and I will add a skip list.
2. **Rating absent versus 1.** The cloud code treats an unset rating as 1. This helper treats absent and `null` as the same, but absent and `1` as different. Should absent count as 1?
3. **Fire rating code case.** `'unrated'` is matched in any letter case. Other codes are compared exactly.
4. **Tolerance.** The default is `1e-6` inches. If the JSON format writes fewer digits than that, a round trip will fail. The export's number format decides this, so check it against the export ticket before setting the final value.
5. **Duplicate ids.** Two items with the same id are paired in the order they appear. A real app should not produce duplicate ids, so this is a safety net rather than a rule.
