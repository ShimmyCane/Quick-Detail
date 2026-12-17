# QD-TEST-031: Malformed or incomplete records open safely, with defaults and a clear message

**Version:** 6.1 (no version bump: this branch is not merged)
**Phase:** 2, roadmap item 2.3
**Status:** done, pending review. The new browser test passed five runs in a row. One small app fix was made in `sketch/app/details.js` and `sketch/app/rail.js`.

## 1. Problem being addressed

A saved detail record can be incomplete or damaged: no items, no tags, no scale, a scale the app does not know, or an item with a missing field. The roadmap says the app must fail safely and never silently discard data.

Before this ticket the app did three wrong things with such records:

- A record with no items, or a stroke with no points, made the page throw while opening. The app then opened an unsaved new sketch under the message "Storage is unavailable, so nothing will be kept", which is false and hides the real record.
- A record with no tags opened, but the Info panel threw a page error when it was opened.
- A record with an unknown scale opened with no message. The Info panel's scale list then showed the first entry (6" = 1'-0") as if it were the sketch's scale.

## 2. Expected outcome

1. `tests/browser-malformed.js` (new). A Playwright test against the real `index.html`. For each of five damaged records it writes the record into IndexedDB with `SK.DB.put('details', record)`, reloads, and checks what the app does.
2. For each case the test checks: no page error; the detail opens (or the app says why not); the defaults are in place and the Info panel shows them; the app's message names the field it filled in and says the saved record is unchanged until an edit; the stored record is the same JSON after the open; and the stored record is still the same after the tab is hidden and the person opens another sketch without an edit.
3. Where the app is wrong and the fix is small and changes no saved format or product rule, make the smallest fix in `sketch/`. Where it is not, keep the check FAIL and report.
4. No new dependency, no `package.json`. `tools/test-all.js`, `index.html`, `docs/test-report/`, `docs/code-map/` and `docs/conversation-v6.1.md` are not edited. `tools/test-all.js` is not run.

## 3. Files or components likely affected

- `tests/browser-malformed.js` (new): the test.
- `sketch/app/details.js`: `openDetail` fills in defaults for the open copy; saves skip an untouched copy.
- `sketch/app/rail.js`: the hidden-tab save uses the same guard (one line).
- `docs/tickets/QD-TEST-031.md` (new): this ticket.

## 4. Dependencies

- None added. Playwright is found the same way the other browser tests find it.

## 5. Implementation instructions

What the app reads (from `sketch/app/base.js`, `sketch/app/details.js`, `sketch/app/panels.js`, `sketch/units.js`):

- `items` is read by the canvas, the bounds and the library card. `openDetail` reads it right away, so a missing list stops the open.
- `tags` is read by the Info panel's tag list and by the tag counts.
- `scale` is read by `SK.scaleOf`, which already falls back to `SK.DEFAULT_SCALE` for drawing. The Info panel select does not, so an unknown scale selects the wrong entry.
- A stroke's `pts` is read by the drawing code, the bounds and the hit test.
- `name` is used for the detail's name in the app (the test checks the open sketch's name and that it is not missing).

The fix (in `sketch/app/details.js`):

1. `withDefaults(raw)` (new). Returns a copy of the record with a default for each missing or unknown field: `name` becomes `untitledName()`; `items` becomes `[]`; `tags` becomes `[]`; an unknown or missing `scale` becomes `SK.DEFAULT_SCALE`; a stroke with no `pts` gets `pts: []`. It returns the same object when nothing was missing, and a list of plain-English notes otherwise.
2. `openDetail` calls `withDefaults` first. When there are notes, a toast says what was filled in and that the saved record is unchanged until an edit.
3. `defaultsOnly` (new variable) holds the open copy while it is untouched. `saveUnlessDefaults()` (new) skips the save for that copy. It is used when switching to another sketch (`openDetail`) and when the tab is hidden (`sketch/app/rail.js`, the `visibilitychange` handler). Explicit saves (Save button, Ctrl+S, rating, tags, export) still save. `saveSoon()` and `saveNow()` clear `defaultsOnly`, because a save or an edit makes the copy the person's.

Why the switch-away guard was needed: before it, opening a damaged record and then opening another sketch rewrote the damaged record with the defaults. That was confirmed in a probe (the stored record gained `"items": []`). The toast's promise "unchanged until you edit it" would have been false.

## 6. Tests required

Run alone, five times in a row (`node tests/browser-malformed.js`):

| Run | Exit code | Checks ok | Checks FAIL |
|---|---|---|---|
| 1 | 0 | 40 | 0 |
| 2 | 0 | 40 | 0 |
| 3 | 0 | 40 | 0 |
| 4 | 0 | 40 | 0 |
| 5 | 0 | 40 | 0 |

Other checks run after the fix (each exit 0): `tests/detail-reopen.js`, `tests/browser-smoke.js`, `tests/save-recovery.js`, `tests/detail-schema.js`, `tests/unknown-fields.js`, `tests/migrate-details.js`.

Before the fix, the same test (first version, without the leave-without-edit check) printed 21 FAIL lines and exit 1. The leave-without-edit check was then added, and it was confirmed to fail on all five cases in a scratch copy with the guard removed (5 FAIL, exit 1).

## 7. Completion report

**Result.** All five cases now open safely. Each one shows a message that names what was filled in, and the stored record is unchanged by opening it and by leaving it without an edit.

**App change.** `sketch/app/details.js` (new `withDefaults`, `saveUnlessDefaults`, `defaultsOnly`; changes in `openDetail`, `saveSoon`, `saveNow`) and `sketch/app/rail.js` line 512 (the hidden-tab save uses `saveUnlessDefaults`). Why: cases (a), (b), (c), (d) and (e) each failed on the app, and the switch-away and hidden-tab saves would have rewritten an untouched damaged record. The fix does not change the saved format or any product rule: defaults are filled in only in memory, and only for missing or unknown fields.

**Not done.**

- `tools/test-all.js` does not list `tests/browser-malformed.js`, and the task said not to edit it. The test runs on its own, but the full suite will not run it until the owner adds it.
- No `?v=` cache bump in `index.html`, no changelog and no version entry. These belong to the merge checklist, and nothing is merged here. Browsers may keep the old `details.js` until the cache version changes.
- Other kinds of damage were not tested: a missing `scale` (the code handles it, but no case checks it), a missing `rating`, `created` or `modified`, and a block whose source record is damaged.

## 8. Table of cases and what the app did

| Case | Damaged record | What the app did before the fix | What the app does now | Check result |
|---|---|---|---|---|
| (a) no items | `items` field missing | Page error on open. Opened an unsaved new sketch with the message "Storage is unavailable, so nothing will be kept". | Opens the sketch with no items. Toast: "Opened with defaults for items (none saved, so the sheet is empty). The saved record is unchanged until you edit it." The Info panel opens. The stored record is unchanged, including after leaving it. | All checks ok |
| (b) no tags | `tags` field missing | Opened, but a page error when the Info panel opened. No message. | Opens with `tags: []` and the stroke kept. Toast names tags. The Info panel opens with no error. The stored record is unchanged. | All checks ok |
| (c) unknown scale | `scale` `9"=1'-0"`, not in the list | Opened with no message. Info panel showed the wrong scale (6" = 1'-0", the first entry). | Opens with the default scale 3"=1'-0". Toast: `Opened with defaults for scale "9"=1'-0"" (not known), shown as 3"=1'-0".` Info panel selects 3"=1'-0". The stored record keeps the 9" value until an edit. | All checks ok |
| (d) stroke with no pts | An item of kind `stroke` with no `pts` | Page error on open. Opened an unsaved new sketch under the "Storage is unavailable" message. | Opens with the stroke kept as `pts: []` (no points). Toast: "Opened with defaults for 1 stroke with no points (left blank)." The stored record is unchanged. | All checks ok |
| (e) no name | `name` field missing | Opened, with no name shown and no message. | Opens as `Untitled 0002` (the next free number). Toast: "Opened with defaults for name (shown as Untitled 0002)." The stored record is unchanged, with no name. | All checks ok |

The test checks each row in three steps: the open itself, the page error check, and the stored record before and after opening, the tab being hidden, and switching sketch without an edit.

## 9. Findings for the owner

- Opening a damaged sketch still writes its JSON parallel (`parallels` store) on open, as it did before. That is an existing behaviour and it does not touch the `details` record. Not changed.
- The "Storage is unavailable" message in `sketch/app/start.js` is also shown for any startup error, including ones that are not storage problems. Not changed here; the owner may want a clearer message.
- Defaults are filled in only for the open copy. A block that points at a damaged source record is not covered by this fix.
- Whether the toast should stay up longer than its 2.6 seconds is a product choice. Not changed.
