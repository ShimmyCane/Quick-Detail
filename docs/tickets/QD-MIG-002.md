# QD-MIG-002: Run the migration tool on old details

**Phase:** 2. **Status:** done.

**Problem:** the tool from QD-MIG-001 has to be run on real old files, safely, and the result has to be checked.

**Expected:** a dry run and an apply run on a copy of old-format details, each result checked (every field kept, schema added, second run does nothing), and a short report. Future details: the same steps, written down.

**Files:** `docs/migration/report.md` (new), this ticket.

**Result:** done. Dry run and apply run on five test files: 3 migrated, 2 skipped (parallel, not JSON). Second apply: 3 already current, no file changed. All field checks pass. Report in `docs/migration/report.md`. One finding, not fixed: a non-null unknown schema value is reported as "already current" (see report).

**Limit:** the sandbox has no user data. Files are made from the test fixtures. Details inside the browser need an export to JSON first; that path is noted in the report, not built here.
