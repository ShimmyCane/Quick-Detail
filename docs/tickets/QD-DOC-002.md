# QD-DOC-002: Schema versioning and compatibility rules written down

**Phase:** 2.1 (data format). **Status:** done, pending review. Two owner decisions are open (see below).

**Goal:** the schema versioning and compatibility rules are written in one place, and the written rules are checked against the code and the migration tool.

**Changes**
- `docs/format/versioning.md` (new): the three schema values in use (`quick-detail/detail-1`, `quick-detail/parallel-1`, `quick-detail/version-1`), how a new format gets a new number, the migration step rule, the old-version, damaged-file and unknown-field rules, and what a future migration must do (keep every field it does not change; be safe to run twice).
- `tests/versioning-doc.js` (new): checks the three schema values appear exactly in `sketch/store.js`, `sketch/parallel.js` and `sketch/versions.js`; checks `tools/migrate-details.js` has a step to the current detail schema; checks every test file the rules name exists; checks the R-02 reference exists. Owner decisions print as WAIT and do not fail the run.

**Result:** the test prints `all checks pass (WAIT lines need the owner)` with exit 0. Run with `node tests/versioning-doc.js`.

**Owner decisions needed (WAIT)**
- **WAIT-1:** a version file with no pictures shows "No pictures were kept for this version." Is that the wanted result, or should it be refused?
- **WAIT-2:** old version files are not opened for editing (decided), but a detail record with no schema field is opened and edited. Should old detail records also be read-only until they are migrated?
- **WAIT-3:** the backend upgrade of old cloud files: whether, when, and how.

**Limits**
- The test reads the rules from the doc and checks them against the source. It does not check that the rules are followed at runtime.
- `tools/test-all.js` runs every file in `tests/` and fails any file that is in no sector. The new `tests/versioning-doc.js` must be added to a sector in `tools/test-all.js` before a full run passes. That file was not changed for this ticket, as the ticket rules required.
