# QD-MIG-002: Run the migration tool on old details

**Phase:** 2. **Status:** in progress (agent run).

**Problem:** the tool from QD-MIG-001 has to be run on real old files, safely, and the result has to be checked.

**Expected:** a dry run and an apply run on a copy of old-format details, each result checked (every field kept, schema added, second run does nothing), and a short report. Future details: the same steps, written down.

**Files:** `docs/migration/report.md` (new), this ticket.

**Limit:** the sandbox has no user data. Files are made from the test fixtures. Details inside the browser need an export to JSON first; that path is noted in the report, not built here.
