# Schema versioning and compatibility

This page says which file formats Quick Detail writes, how a format gets a new number, and what the app does with files written in an older format. The rules are checked by `tests/versioning-doc.js`, which compares this page with the source files.

## The schema values in use

Every saved file carries a `schema` field with a value like `quick-detail/detail-1`. There are three kinds of file that the app writes.

| File | Schema value | Set in |
|---|---|---|
| A detail record (the drawing, its items and its name) | `quick-detail/detail-1` | `sketch/store.js` |
| A parallel file (a JSON copy written beside each detail on every save) | `quick-detail/parallel-1` | `sketch/parallel.js` |
| A saved version file (one ZIP holding a cloud version) | `quick-detail/version-1` | `sketch/versions.js` |

Two other schema values exist and are outside this page: `quick-detail/history-1` (the history bundle written by the CAAM and Rand Hall tools) and `quick-detail/steps-1` (the replay steps).

## The rules

1. **A new format gets a new number.** When a format changes in a way an older app could not read correctly, its schema value goes up by one (for example `quick-detail/detail-2`). The old value stays known to the app.

2. **Each new detail format adds a step.** A new detail format must add a step to `STEPS` in `tools/migrate-details.js`. The step says which value it changes from and which it changes to. Today there is one step: a record with no `schema` field becomes `quick-detail/detail-1`. The test is `tests/migrate-details.js`.

3. **Old version files are not opened for editing.** A saved version in an older format has no editing and no history. It is shown as its pictures only, with one sentence saying so. A version in an older format with no pictures is refused, not shown as an empty page: the app says "This version was saved in an older format and has no pictures, so it cannot be shown." This is the owner's decision (Q13, `docs/planning/owner-answers-round-1.md`, ticket `docs/tickets/DEC-004.md`). The older decision is in `docs/conversation-v6.1.md` section 9 and `docs/tickets/QD-VER-001.md`. The tests are `tests/version-old-format.js`.

4. **Damaged files are refused with a clear message.** A version file that is not a ZIP, that ends early, or whose data does not match its checksum is refused. The message starts with "Not a version file" and says what is wrong. The app does not open part of a damaged file. The test is `tests/json-import.js`.

5. **Unknown fields are kept.** A top-level field this version of the app does not know (written by a later version, or added by hand) is kept when the record is saved, and it is kept in the parallel file as well. Nothing is dropped on a save. This is the fix recorded as R-02 in `docs/regression-index.md`. The test is `tests/unknown-fields.js`.

6. **A detail saved before the schema field existed opens unchanged.** A record with no `schema` field opens in the app and its items are not changed. It is not rewritten on open; it gets the field only when it is saved again or migrated. The test is `tests/detail-schema.js`.

   Owner decision needed (WAIT-2): rule 3 says old files are not opened for editing, but rule 6 says a detail with no schema field is opened and edited. The owner has decided this for version files only. The owner needs to say whether old detail records should also be read-only until they are migrated, or whether editing them is the wanted behaviour.

7. **Upgrades for old cloud files come later.** Old-format cloud files are not upgraded by this app. The notes in `docs/conversation-v6.1.md` say upgrades will come later from the backend.

   Owner decision needed (WAIT-3): the owner has not said whether, when, or how the backend should upgrade old cloud files.

8. **An optional field does not change the number.** A field added in a way that an older app can read, and that an older app can ignore without losing data, is added without a new schema value. The schema value goes up only when an older app could not read the file correctly (rule 1). Example: `text_scale` on a note or dim in the parallel spec (DEC-003) keeps `quick-detail/parallel-1`. An older app reads the spec as before and shows the items at the paper size. Old files are not changed, and no migration step is added for this. Another example is `fireRating` on a detail record (DEC-007): absent means Unrated, so an old record needs no change, and the detail schema stays `quick-detail/detail-1`. The parallel schema stays `quick-detail/parallel-1` too.

## What a future migration must do

A migration is a step in `STEPS` (rule 2). Every migration must follow these two rules.

- **Keep every field it does not change.** A step changes only the fields it names. Every other field, including fields the step does not know about, is kept exactly as it was. The migration must not drop unknown fields (rule 5).
- **Be safe to run twice.** Running a migration a second time must change nothing. A record already at the target value is reported as already current and is not written again. The migration tool checks this with `tests/migrate-details.js`.

A migration also must not guess. A record in a format the tool does not know is skipped and reported as unknown. It is never reported as current.
