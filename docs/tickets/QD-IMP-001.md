# QD-IMP-001: Partial import of a drawing from JSON

**Version:** 6.1 (this branch)
**Phase:** import, drawing from JSON (sketch/author.js, sketch/app/panels.js)
**Status:** done, pending review. All checks in `tests/author.js` pass. Browser check of the paste box not run (see section 9).

## 1. Problem being addressed

A drawing from JSON was refused as a whole when one item could not be read. The paste box showed only the first problem, so a spec with five bad items took five tries to fix. The person lost the whole drawing for one bad line.

## 2. Expected outcome

Owner decision: when some parts of an imported drawing cannot be read, the app imports the parts it can, and tells the person:

> Some parts did not import correctly. Please review and redraw if needed.

It names how many parts were skipped and which items (by their position in the list), in plain English. It does not refuse the whole drawing for one bad item.

If nothing can be read at all: "Nothing could be imported. Check the drawing as JSON, or redraw it." The paste box stays open.

A valid drawing opens as before.

## 3. Files or components affected

- `sketch/author.js`: `SK.authorDetail` builds each item on its own. An item that cannot be read is left out and recorded in the result's `skipped` list as `{ index, reason }`. `index` is the item's 1-based position in the spec's `items` list. Spec-level problems (no `items` list, an unknown scale, a parallel file of another schema) still throw.
- `sketch/app/panels.js`: `drawFromSpec` and `drawBox` (the paste box) show the message and one line per skipped part. After a partial import the File panel reopens with its JSON section open, so the lines are seen next to the paste box. `window.QuickDetail.draw` keeps its return value (the detail).
- `tests/author.js`: the item-level checks now expect a skipped part instead of a throw, with the same wording checked. New checks cover partial import (section 6).
- `docs/tickets/QD-IMP-001.md` (this ticket, new).

Not changed: `sketch/versions.js`, `sketch/viewer.js`, `sketch/app/draft.js`, `sketch/app/tools.js`, `sketch/app/settings.js`, `tools/test-all.js`, `index.html`, `docs/conversation-v6.1.md`, `docs/test-report/`, `docs/code-map/`, `sketch/app/changelog.js`, `package.json`.

## 4. Dependencies

- None. Plain JavaScript, no new package.

## 5. Implementation notes

1. Each spec item is built inside a `try`. Its id is still `j` + its position in the spec, so a valid spec gives the same ids as before, and a skipped item leaves a gap (for example `j1, j3`).
2. Item-level messages no longer carry the `Drawing spec: Item N` prefix. The caller adds the position. Reasons end with a full stop.
3. An unknown kind now reads: `unknown kind 'stroke' (use line, rect, hatch, note or dim).` (single quotes, as the owner's example).
4. A parallel file of another schema has no top-level `items`. It is still refused, and the message now names the schema: `this file has schema "quick-detail/parallel-2", so it is not a drawing spec and has no "items" to draw.`
5. In the app, the message lines are one `<p>` each under the paste box. A line for a skipped part reads `Part N: reason`, for example `Part 4: unknown kind 'stroke' (use line, rect, hatch, note or dim).`

## 6. Tests required

`node tests/author.js` (run from the project folder). New or changed checks:

- A valid spec gives no skipped parts, and its items keep ids `j1` to `jN` by position.
- One bad item in the middle: the good items stay, in order (`j1,j3`), and exactly one part is reported, at index 2, with its reason.
- Only bad items: no items come out, and every one is reported by index (1, 2, 3).
- A part that is not an object is reported as such.
- A parallel with another schema is refused, and the message names the schema.
- The three messages are exactly as set in `sketch/app/panels.js` (read from the source, since panels.js needs the page).
- The old throw checks for item errors (unknown kind, pen, hatch, tip, rect size, text_class, text_scale) now check a skipped part with the same wording.

## 7. Acceptance criteria

- A valid spec gives the same output as before. Checked: `docs/examples/window-sill-concrete-12in.json` and a spec with text_scale by class, dims, hatch and a coloured line gave identical items, ids and fields before and after the change (the only new key is `skipped`, which is `[]`).
- One bad item does not stop the others. Met (tests above).
- The paste box shows the exact message and one line per skipped part. Met in a scratch run of the real `drawFromSpec` (section 9).
- Nothing-imported case throws the exact message and makes no detail. Met in the same scratch run.

## 8. Risks and possible regressions

- **Callers that used a throw as validation.** `tools/caam.js`, `tools/rand-hall.js`, `tools/note-blocks.js`, `tools/sheet.js` and `tools/draw-canvas.js` call `SK.authorDetail` on specs they build. A spec with a bad item now comes back with fewer items and no throw. Those tools should check `made.skipped.length` if they need a strict check. Not changed here (outside the list of files for this ticket).
- **Bad text_scale.** A non-positive `text_scale` now skips every note and dim, each with the reason, instead of refusing the spec.
- **Ids have gaps after a skip.** `j1, j3` is expected. Nothing reads the ids in order.
- **`window.QuickDetail.draw` (tools and scripts).** A partial import resolves as before, with no message shown. A spec with nothing that can be read now throws the new message, as a bad spec did before.
- **`tests/serialization.js` is not on this branch.** Its WAIT check (section 10) cannot be replaced here.

## 9. Browser only (not run in Node, with the reason)

- The paste box layout and the reopening of the File panel with the JSON section open. These use the DOM (`el`, `openPanel`, `renderProject`).
- Checked instead: a scratch script loaded the real `sketch/author.js` and `sketch/app/panels.js` into a Node `vm` context, with stubs for `newDetail`, `saveDetail`, `openDetail`, `closePanel` and `openPanel` (not committed). It showed: the partial case reports the message and `Part 4: unknown kind 'stroke' (use line, rect, hatch, note or dim).`; the nothing-imported case throws the message and opens nothing; a valid drawing opens with no report.

## 10. Serialization WAIT (`tests/serialization.js`)

`tests/serialization.js` exists only on branch `claude/epic-pascal-7dlk9m` (commit `0bf24b5`, QD-TEST-015). It is not on this branch, so its WAIT check was not changed. When that file is on the branch, replace the WAIT line

    wait('a parallel with another schema is refused by SK.authorDetail, saying so', ...)

with a check that passes on this change. A parallel-2 copy now throws a message that names the schema, so the regex `/schema/i` in that file matches it and it takes the `check(...)` branch. The `wait(...)` for the "is accepted" case becomes unreachable with this change and can be removed.

## Completion report

- **What changed:** `SK.authorDetail` imports each item on its own and returns `skipped`. `drawFromSpec` and the paste box show the owner's message and one line per skipped part. Item checks in `tests/author.js` now expect a skipped part with the same wording; new partial-import checks added.
- **Why:** one bad line refused a whole drawing, and the message named only the first problem.
- **Files affected:** `sketch/author.js`, `sketch/app/panels.js`, `tests/author.js`, `docs/tickets/QD-IMP-001.md` (new).
- **Tests added or changed:** partial import checks (valid, one bad in the middle, all bad, not-an-object, parallel-2 schema, exact messages). Item-level throw checks changed to skipped checks, with the same wording.
- **Tests executed:** `node tests/author.js`, `node tests/parallel.js`, `node --check` on the two app and library files, and a scratch Node `vm` run of the real `drawFromSpec` (section 9).
- **Result:** see the test output lines in the report to the lead.
- **Known limitations:** no browser run of the paste box. `tests/serialization.js` WAIT not replaced (section 10). Callers in `tools/` that relied on a throw are not changed (section 8).
- **Recommended next:** the owner to decide whether the `tools/` callers should treat `skipped` as a failure; then replace the serialization WAIT when that file is on the branch.
