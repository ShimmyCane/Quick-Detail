# Phase 1 (testing foundation): ticket list

Plain list of every Phase 1 item from the master roadmap, and where each one stands.
Status: done = ticket written and merged to PR #102. Batch = the batch that runs it.

| Ticket | Roadmap item | What it covers | Status |
|---|---|---|---|
| QD-TEST-001 | 1.1 | One command runs all tests, with a report | done |
| QD-TEST-002 | 1.3 | A whole detail saves and reopens unchanged | done |
| QD-TEST-003 | 1.3 / acceptance 5 | A failed save keeps the last saved state | done (fixed) |
| QD-TEST-004 | acceptance 7 | Unknown fields are kept | done (fixed) |
| QD-TEST-005 | 1.3 | Live JSON file writes in order | done (fixed) |
| QD-TEST-006 | 1.2 | Export file names and pure export logic | done (fixed) |
| QD-TEST-007 | 1.2 | Coordinate conversions (sheet and screen) | batch 2 |
| QD-TEST-008 | 1.2 | Units and scale conversions | batch 2 |
| QD-TEST-009 | 1.2 | Dimension calculations | batch 2 |
| QD-TEST-010 | 1.2 / acceptance 2, 3 | Snapshots and branches | batch 2 |
| QD-TEST-011 | 1.2 | Undo and redo | batch 2 |
| QD-TEST-012 | 1.2 | Geometry: hit testing and bounds of items | remaining |
| QD-TEST-013 | 1.2 | Drawing object creation (strokes, notes, dimensions, hatches, images) | remaining |
| QD-TEST-014 | 1.2 | Annotation handling (note boxes, leaders, text lines) | remaining |
| QD-TEST-015 | 1.2 | Serialization: parallel JSON and saved version files round trip | remaining |
| QD-TEST-016 | 1.3 | Playback and event recording | remaining |
| QD-TEST-017 | 1.3 | Drawing object references (blocks point to sources) | remaining |
| QD-TEST-018 | 1.3 | Cloud sync: manual checklist (no automated test project yet) | remaining |
| QD-TEST-019 | 1.3 | Import of a JSON detail (import does not exist yet; test the gap) | remaining |
| QD-TEST-020 | 1.4 | Browser: tool selection and mouse drawing | remaining |
| QD-TEST-021 | 1.4 | Browser: touch drawing | remaining |
| QD-TEST-022 | 1.4 | Browser: text annotation and dimensions | remaining |
| QD-TEST-023 | 1.4 | Browser: zoom, pan, selection and deletion | remaining |
| QD-TEST-024 | 1.4 | Browser: snapshot and branch workflow | remaining |
| QD-TEST-025 | 1.4 | Browser: playback and export | remaining |
| QD-TEST-026 | 1.1 | How to run the tests, written down and checked | remaining |
| QD-TEST-027 | 1.1 | Repeat runs give the same result (run twice, compare) | remaining |
| QD-TEST-028 | 1.5 | Regression index: every fixed bug links to its test | remaining |

Remaining after batch 2: 17 tickets (QD-TEST-012 to QD-TEST-028).

## Decisions (owner, 17 Dec)
- No branch is ever deleted. The relettering check in QD-TEST-010 is retired.
- The final product is what gets exported. Old files are upgraded later, with an LLM on the backend, for files in the cloud. No in-browser upgrade button is planned.
