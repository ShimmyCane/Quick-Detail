# Quick Detail: master development roadmap

Version 1.0 of the roadmap. This is the single master document. It can be given to Claude or another coding agent alongside the repository. Linked from [`docs/conversation-v6.1.md`](../conversation-v6.1.md).

I've reordered this around one priority: make Quick Detail dependable, testable, and capable of preserving your work before expanding its capabilities.

I've also added instructions for the coding AI to build a testing system, not just write individual tests. The goal is to make each future improvement small, independently verifiable, and safe to build upon.

---

## 1. Product direction

Quick Detail is a simple architectural drawing and explanation application.

The immediate goal is to make sketching, annotating, saving, comparing, and sharing architectural details intuitive and dependable.

The long-term goal is to create a growing library of architectural knowledge that future AI systems can interpret, analyze, search, critique, and reinterpret.

**Core principle:** Preserve useful information today without building unnecessary complexity for tomorrow.

AI capabilities will advance rapidly. Do not attempt to predict or implement every future capability. Build a simple, reliable foundation that preserves the ability to evolve.

### Product rules

1. Drawing is the primary interaction.
2. Keep the interface intuitive and lightweight.
3. Organize information around two conceptual layers:
   - **Drawing:** lines, shapes, hatches, dimensions, images, and other marks.
   - **Explanation:** notes, labels, descriptions, questions, and design intent.
4. Preserve snapshots, branches, and playback.
5. Avoid unnecessary CAD and BIM complexity.
6. Preserve the original user-authored work.
7. Keep AI interpretations separate from original drawings.
8. Prefer portable, understandable data formats.
9. Maintain local-first functionality.
10. Never sacrifice reliability for additional features.

---

## 2. Development priorities

Follow these priorities in order. Do not skip ahead without a documented reason.

### Phase 0: Establish a baseline

**Goal:** Understand the existing application before changing it.

Tasks:

- [ ] Inspect the complete repository.
- [ ] Identify the current application architecture.
- [ ] Identify all existing features and workflows.
- [ ] Identify the current document and drawing data structures.
- [ ] Identify all persistence mechanisms.
- [ ] Identify snapshot, branch, and playback behavior.
- [ ] Identify existing automated tests.
- [ ] Identify features that currently lack tests.
- [ ] Identify known bugs and technical debt.
- [ ] Record the current working state.

Deliverables:

- Current architecture diagram.
- Feature inventory.
- Data structure overview.
- Existing test inventory.
- Prioritized risk register.
- Baseline test results.

**Instruction:** Do not refactor or redesign the application during this phase.

### Phase 1: Build the testing foundation

**Goal:** Make it possible to change the application without unknowingly breaking existing functionality.

This phase is a prerequisite for future development.

#### 1.1 Automated testing infrastructure

- [ ] Establish a reliable automated test command.
- [ ] Separate unit, integration, and browser-level tests.
- [ ] Ensure tests can run repeatedly with predictable results.
- [ ] Create isolated test data.
- [ ] Ensure tests do not modify real user documents or production cloud data.
- [ ] Add clear failure messages.
- [ ] Document how to run the tests.
- [ ] Add a test report showing passed, failed, and skipped tests.

#### 1.2 Unit tests

Test individual functions independently.

Prioritize:

- Geometry calculations.
- Units and scale conversions.
- Coordinate transformations.
- Drawing object creation.
- Dimension calculations.
- Annotation handling.
- Serialization and deserialization.
- Snapshot creation.
- Branch creation.
- Undo and redo.
- Import and export.

#### 1.3 Integration tests

Test multiple components working together.

Prioritize:

- Drawing and saving.
- Saving and reopening.
- Creating snapshots and restoring them.
- Creating branches and switching between them.
- Playback and event recording.
- Drawing object references.
- Local database persistence.
- Cloud synchronization.
- Importing and exporting complete documents.

#### 1.4 Browser tests

Create automated tests that interact with the actual application.

Test:

- Application loading.
- Tool selection.
- Drawing with mouse input.
- Drawing with touch input.
- Text annotation.
- Dimensions.
- Zoom and pan.
- Selection and deletion.
- Saving and reopening.
- Snapshot and branch workflows.
- Playback.
- Export.

**Important:** Browser tests must exercise the real user interface. A test that only loads the page is not sufficient.

#### 1.5 Regression testing

Every confirmed bug should produce a test that reproduces it.

Once fixed, that test must remain in the test suite.

Do not remove a failing test simply to make the test suite pass.

### Phase 2: Protect the document and data model

**Goal:** Ensure every drawing remains understandable, portable, and recoverable.

#### 2.1 Document format

- [ ] Define a predictable document structure.
- [ ] Define a document schema version.
- [ ] Define units and coordinate system.
- [ ] Define stable document IDs.
- [ ] Define stable IDs for drawing objects.
- [ ] Define annotation storage.
- [ ] Define snapshot and branch relationships.
- [ ] Preserve backward compatibility.

Keep the structure shallow. Do not introduce a complicated semantic object hierarchy.

#### 2.2 Drawing and explanation

Maintain two conceptual information layers.

**Drawing:**

- Geometry.
- Lines and shapes.
- Hatches.
- Dimensions.
- Images.
- Other visual elements.

**Explanation:**

- Text.
- Labels.
- Notes.
- Descriptions.
- Questions.
- Design intent.

The two layers should remain easy to edit and understand. Do not require every line to represent a recognized architectural object.

#### 2.3 Data preservation

- [ ] Test saving and reopening.
- [ ] Test copying and duplicating.
- [ ] Test deleting and restoring.
- [ ] Test importing and exporting.
- [ ] Test document migration between schema versions.
- [ ] Test malformed or incomplete documents.
- [ ] Test recovery from interrupted saves.
- [ ] Test that unknown future fields are preserved where possible.

**Never silently discard user data.**

#### 2.4 Persistence and synchronization

- [ ] Verify local-first storage.
- [ ] Verify cloud upload and download.
- [ ] Verify synchronization across devices.
- [ ] Verify conflict detection.
- [ ] Verify parent and branch relationships.
- [ ] Verify linked drawing references.
- [ ] Verify offline operation and later synchronization.

Do not assume a successful upload means a successful round trip.

### Phase 3: Protect the existing user experience

**Goal:** Improve the core application without making it more complicated.

Prioritize:

- [ ] Drawing responsiveness.
- [ ] Intuitive tool selection.
- [ ] Accurate dimensions.
- [ ] Text editing.
- [ ] Zoom and pan.
- [ ] Selection and deletion.
- [ ] Snapshot workflow.
- [ ] Branch workflow.
- [ ] Playback and animation.
- [ ] Save and reopen reliability.

Test mouse, touchscreen, and different screen sizes.

Do not introduce conventional CAD layer management unless a demonstrated user need requires it.

Do not remove existing animation or playback functionality without a clear reason.

### Phase 4: Make details portable

**Goal:** Make the information usable outside Quick Detail.

- [ ] Reliable PNG/JPEG export.
- [ ] PDF export suitable for architectural review and Bluebeam.
- [ ] Portable JSON document export.
- [ ] JSON import with validation.
- [ ] SVG export.
- [ ] DXF export when practical.

Prioritize preserving actual geometry rather than exporting only a screenshot.

Create round-trip tests wherever possible: **Export → Import → Compare.** The imported document should preserve its geometry, annotations, scale, and relationships.

### Phase 5: Add project context

**Goal:** Allow details to become part of a larger body of architectural knowledge.

Keep this simple.

- [ ] Add optional project association.
- [ ] Give projects stable IDs.
- [ ] Allow multiple details per project.
- [ ] Preserve detail revision history.
- [ ] Allow project information to be attached without requiring it.
- [ ] Preserve source and authorship information where available.

Do not build a full project management system. Do not build a data lake yet.

Design the relationships so that project information can be added later.

### Phase 6: Prepare for future AI

**Goal:** Make the application understandable and usable by increasingly capable AI systems.

**Do not implement these features yet.**

Prepare the application to eventually support:

- AI reading drawings.
- AI interpreting annotations.
- AI extracting metadata.
- AI identifying design questions.
- AI searching similar details.
- AI comparing details.
- AI ranking precedents using relevance and project outcomes.
- AI creating alternative drawings.
- AI generating 3D representations.
- AI recording and replaying its drawing process.

AI-generated interpretations must remain separate from original user content.

AI-generated revisions should be reviewable, reversible, and preferably stored as branches or snapshots.

---

## 3. Testing strategy

The testing system must grow alongside the application. Do not treat testing as a final development step.

### Required testing levels

**Level A: Unit tests.** Does an individual function work correctly?
- Does a dimension calculate correctly?
- Does a line retain its coordinates?
- Does a scale conversion produce the expected result?

**Level B: Integration tests.** Do related components work correctly together?
- Does a drawing save and reopen?
- Does a branch preserve its parent relationship?
- Does an imported document preserve annotations?

**Level C: End-to-end tests.** Can a user complete an entire workflow?

1. Open application.
2. Create a detail.
3. Draw geometry.
4. Add text.
5. Create a snapshot.
6. Create a branch.
7. Make changes.
8. Return to the original.
9. Save.
10. Close the application.
11. Reopen.
12. Verify the result.

**Level D: Visual regression tests.** Does the application still look and behave as expected?

Create repeatable test drawings and capture screenshots. Compare:

- Drawing appearance.
- Annotation placement.
- Dimension appearance.
- Toolbars and panels.
- Responsive layouts.

Use tolerances where exact pixel matching is inappropriate.

**Level E: Performance tests.** Does the application remain usable as drawings grow?

Test:

- Small details.
- Medium details.
- Large details.
- Many annotations.
- Many drawing objects.
- Large images.
- Long playback histories.

Record:

- Load time.
- Save time.
- Drawing responsiveness.
- Memory usage where measurable.
- Export time.

Do not optimize prematurely. Establish baseline measurements first.

**Level F: Reliability and failure tests.** What happens when something goes wrong?

Test:

- Browser refresh during editing.
- Interrupted save.
- Offline operation.
- Failed cloud upload.
- Duplicate synchronization.
- Invalid imported files.
- Missing linked references.
- Old document versions.
- Unexpected application shutdown.

The application should fail safely and preserve recoverable work.

**Level G: Human usability tests.** Can a person use the application without understanding its internal architecture?

Create a repeatable checklist for:

- Starting a new detail.
- Drawing a basic assembly.
- Adding annotations.
- Creating alternatives.
- Saving and reopening.
- Exporting a detail.

Test with both mouse and touch. Record confusing interactions and unnecessary steps.

---

## 4. Required testing capabilities

The coding AI should create and maintain the following testing tools.

- [ ] A single command to run all automated tests.
- [ ] A command to run individual test groups.
- [ ] A clear test report.
- [ ] Repeatable sample drawings.
- [ ] Test fixtures for old document versions.
- [ ] Automated save/reopen tests.
- [ ] Automated import/export round-trip tests.
- [ ] Automated snapshot and branch tests.
- [ ] Browser interaction tests.
- [ ] Visual regression screenshots.
- [ ] Performance benchmarks.
- [ ] Failure and recovery tests.
- [ ] Cloud integration tests using isolated test accounts or databases.
- [ ] A manual device-testing checklist.
- [ ] A regression test for every confirmed bug.

Where possible, use deterministic test data and fixed inputs. Never use production user data for destructive tests.

---

## 5. Important acceptance tests

These are the permanent health checks for Quick Detail.

**Test 1: Basic drawing preservation.** Create a detail, draw several objects, add annotations, save, close, and reopen.
Expected: The detail is geometrically and visually preserved.

**Test 2: Snapshot preservation.** Create a detail, take a snapshot, modify the drawing, and restore the snapshot.
Expected: The original state is restored without losing other snapshots.

**Test 3: Branch preservation.** Create a detail, create two branches, and make different changes in each.
Expected: Each branch remains independent and can be revisited.

**Test 4: Export round trip.** Export a detail, import it into a new document, and compare the results.
Expected: Geometry, text, units, and scale are preserved within documented tolerances.

**Test 5: Recovery.** Create a detail, save it, simulate an interruption, and reopen the application.
Expected: The last safely saved state is recoverable.

**Test 6: Cross-device compatibility.** Create a detail on one supported device and open it on another.
Expected: The document remains intact and usable.

**Test 7: Unknown metadata.** Import a document containing additional metadata fields unknown to the current application.
Expected: The application does not crash or silently discard information it can preserve.

**Test 8: Large document.** Open and edit a document containing a substantially larger number of drawing objects than a typical detail.
Expected: The application remains usable, and performance is measured.

---

## 6. Development ticket rules

Break every phase into small, independent tickets.

Each ticket must contain:

1. Ticket ID.
2. Short title.
3. Problem being addressed.
4. Expected outcome.
5. Files or components likely affected.
6. Dependencies.
7. Implementation instructions.
8. Tests required.
9. Acceptance criteria.
10. Risks and possible regressions.

Each ticket should ideally be small enough to implement and review in one focused coding session.

Avoid combining unrelated improvements.

Do not create a ticket that simply says "improve architecture" or "make application more robust." Break broad tasks into testable outcomes.

**Example:**

> **QD-TEST-001: Verify document save and reopen**
>
> **Problem:** There is no sufficient guarantee that a complete detail survives a save and reopen cycle.
>
> **Implementation:** Create a representative test document containing geometry, annotations, dimensions, images, and other supported object types. Save it, close the document, reopen it, and compare the result.
>
> **Tests:** Verify object counts, IDs, geometry, annotation text, units, and scale.
>
> **Acceptance:** The reopened document matches the original within documented tolerances.

Tickets live in [`docs/tickets/`](../tickets/).

---

## 7. Coding AI operating instructions

These instructions apply to every AI coding session.

### Before changing code

1. Read the relevant documentation.
2. Inspect the affected source files.
3. Identify dependencies.
4. Identify existing tests.
5. Run relevant baseline tests.
6. Explain the intended change briefly.
7. Identify possible regressions.

Do not assume the existing documentation is correct. Verify it against the source code.

### While changing code

1. Make the smallest reasonable change.
2. Preserve existing functionality.
3. Avoid unnecessary dependencies.
4. Avoid introducing frameworks without a demonstrated need.
5. Preserve compatibility with existing documents.
6. Keep drawing logic separate from UI and storage where practical.
7. Do not introduce speculative AI infrastructure.
8. Do not silently change the document format.
9. Add tests alongside the implementation.

### After changing code

1. Run relevant unit tests.
2. Run relevant integration tests.
3. Run browser tests where applicable.
4. Check for regressions.
5. Review console errors.
6. Review the final changes.
7. Update documentation.
8. Report tests that were not run.

**Never claim that a feature works merely because the code was written.**

### Required completion report

Every completed ticket must report:

- What changed.
- Why it changed.
- Files affected.
- Tests added.
- Tests executed.
- Test results.
- Known limitations.
- Recommended next ticket.

If a test cannot be automated, explain why and create a manual verification procedure.

If a test fails, investigate it. Do not weaken or delete the test just to obtain a passing result.

---

## 8. Architectural constraints

Maintain these constraints unless there is a documented reason to change them.

- Keep the application lightweight.
- Prefer the existing vanilla JavaScript architecture where practical.
- Keep the application usable without AI.
- Keep local-first behavior.
- Preserve the original drawing.
- Preserve snapshots and branches.
- Keep the document format portable.
- Separate user-authored information from machine-generated interpretations.
- Avoid mandatory semantic classification of drawing objects.
- Avoid premature 3D, BIM, and CAD infrastructure.
- Avoid speculative complexity.

Future AI systems should be able to read, interpret, and manipulate the document without requiring the application to anticipate every future AI capability.

---

## 9. Definition of success

Quick Detail is successful when:

1. An architect can sketch and explain a detail quickly.
2. The application feels simple rather than like conventional CAD.
3. Drawings and annotations are reliably preserved.
4. Snapshots and branches are dependable.
5. Documents can be exported and shared.
6. The underlying information is portable and understandable.
7. Automated tests catch regressions before release.
8. Future AI systems can interpret the information without requiring a complete rewrite.

The long-term objective is not to make Quick Detail a sophisticated CAD system. It is to create a dependable, growing repository of architectural thinking that can become increasingly valuable as AI capabilities improve.

**Build the smallest reliable system that preserves the greatest number of future possibilities.**

> Recommendation: treat Phase 1 (testing foundation) as a real project of its own, not a few tickets buried under development. It will make every subsequent AI coding session safer and easier to review.
