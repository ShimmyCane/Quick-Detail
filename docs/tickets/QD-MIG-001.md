# QD-MIG-001: Migration tool for saved detail files

**Phase:** 2 (data format). **Status:** done.

**Problem:** old detail files have no schema field, so nothing marks them as the current format.

**Expected:** a tool that adds `schema: "quick-detail/detail-1"` to old detail files and changes nothing else. Dry run by default. `--apply` makes a backup folder first. Future formats add one entry to `STEPS` in the tool.

**Files:** `tools/migrate-details.js`, `tests/migrate-details.js`, this ticket.

**Tests:** 18 checks: the rule, the input is not changed, running twice changes nothing, parallel files are skipped, dry run writes nothing, apply writes and keeps every other field, backup holds the original, usage message.

**Result:** all 18 pass.

**Limit:** the tool reads JSON files. Details saved inside the browser (IndexedDB) are not files, so this tool cannot reach them. The app stamps the schema on every new save anyway.
