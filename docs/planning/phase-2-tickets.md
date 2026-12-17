# Phase 2 (protect the document and data model): ticket list

| Ticket | Roadmap item | What it covers |
|---|---|---|
| QD-DOC-001 | 2.1 | The detail format written down (fields, units, coordinate system, IDs), checked against the code |
| QD-DOC-002 | 2.1 | Schema versioning and compatibility rules written down, checked against the migration tool |
| QD-TEST-029 | 2.3 | Copying and duplicating keep every item, with new IDs, and do not change the original |
| QD-TEST-030 | 2.3 | Deleting to the bin and restoring brings back identical content |
| QD-TEST-031 | 2.3 | Malformed or incomplete records open safely, with defaults and a clear message |
| QD-TEST-032 | 2.4 | Offline: saving still works locally, and the cloud state shows offline |
| QD-TEST-033 | 2.4 | Conflict detection: records what happens today when two copies disagree (owner decision needed) |

Known gaps found while planning: conflict detection does not exist (cloud saves are last-write-wins).

## Phases after 2 (not started)
- Phase 3 (protect the user experience): about 5 tickets (performance baseline, screen sizes, drawing responsiveness).
- Phase 4 (portable): JSON import with validation, SVG export (vectors preferred), round-trip tests, DXF when practical. Needs owner decisions on order.
- Phase 5 (project context): about 4 tickets. A feature build: needs owner decisions.
- Phase 6 (AI preparation): design notes only. Nothing built.
