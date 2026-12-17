# Conversation v6: the master roadmap, and what comes first

Working notes for the next version of Quick Detail. Written so someone who was not in the conversation can pick it up.

- **Current app:** v5.5 in PR #102 (the previous current version, 5.4, is archived). Branch `claude/epic-pascal-7dlk9m`.
- **Done so far:** Phase 0 baseline, in `docs/roadmap/phase-0-baseline.md`. Read-only. Nothing in the app changed.
- **Not yet decided:** the version number, the branch, the roadmap file, and the first ticket. See section 3.
- **How to use this file:** Section 3 holds the questions. Each has a **default**. If it is not answered, the default is what happens next.

---

## 1. What we have agreed

The master roadmap (the pasted document, "Version 1.0" of the roadmap itself) sets these rules. None of them is a question now.

1. **Priority order:** baseline, then testing foundation, then protect the document and data model, then protect the user experience, then portable export, then project context, then AI preparation. Do not skip ahead without a written reason.
2. **Phase 1 (testing foundation) is a project of its own**, not a few tickets inside development.
3. **No refactoring during Phase 0.** Done.
4. **Local-first, no build step, vanilla JavaScript.** Keep the app usable without AI. Preserve snapshots, branches and playback.
5. **Never silently discard user data.** Every confirmed bug gets a regression test that stays in the suite.
6. **Small tickets.** Each ticket has an ID, problem, expected outcome, files, dependencies, tests, acceptance criteria, and risks.
7. **Completion report for each ticket:** what changed, why, files, tests added, tests run, results, limits, next ticket.
8. **Never use real user data or the production Supabase project in destructive tests.**

## 2. What Phase 0 found

Full detail in `docs/roadmap/phase-0-baseline.md`. The short version:

- All 25 test files in `tests/` pass. `browser-smoke.js` runs for real here, because Playwright is installed in this container. Without Playwright it prints "skip" and exits 0, which looks like a pass.
- Persistence: IndexedDB, localStorage (pen preferences), an optional live JSON file (Chrome and Edge only), Supabase cloud, and saved version ZIPs.
- The detail JSON has **no schema version**. Only the version ZIP has one.
- Modules that write user files, `export.js` and `livefile.js`, have no test that references them.
- The cloud upload path has never been tested live from this sandbox.
- No automated test covers save and reopen of a whole detail, interrupted-save recovery, or a cloud round trip.

## 3. Open questions (with defaults)

| # | Question | Default if unanswered |
|---|---|---|
| Q1 | **Version number for this work.** You asked to call the current version 5.4, but PR #102 makes v5.5 current and archives 5.4. Which number should the roadmap work use? | **v5.6** for the Phase 1 work (a minor version, since it adds no user-facing features). v6 is reserved for a major change you name. PR #102 keeps v5.5 unless you say otherwise. |
| Q2 | **Branch.** The roadmap work is currently sitting on the branch that PR #102 uses. | **A new branch off `main`**, for example `claude/roadmap-phase-1`. The Phase 0 doc moves there, and PR #102 keeps only the version bump. |
| Q3 | **Roadmap file.** Save the master roadmap in the repo so the coding agent has it? | **Yes**, as `docs/roadmap/master-roadmap.md`, on the new branch. |
| Q4 | **First ticket.** | **QD-TEST-001: a single test command** that runs every test, reports passed, failed and skipped, and **fails when a browser test is skipped**. It does not change the app. |
| Q5 | **Test tooling.** The repo has no `package.json`. Adding one means a dependency. | **No new dependency.** Keep plain Node scripts. Playwright stays optional and is used when installed. |
| Q6 | **Cloud tests.** They need a separate Supabase project for tests. | **None yet.** Cloud tests stay manual and are written as a checklist until you say which test project to use. Never the production project. |
| Q7 | **Devices.** Who checks iPad pen, finger and touch, and speech in Safari? | **You, by hand**, using a checklist that the testing phase will write. |
| Q8 | **Document schema.** Freeze the current detail format as "version 1" and add a `schema` field to newly saved files only? | **Yes.** Existing files still open unchanged. Nothing is re-saved without the user acting. |
| Q9 | **Export order (Phase 4).** PDF for Bluebeam first, or JSON round trip first? | **JSON round trip first**, because a round-trip test is what proves the export is complete. PDF second. |
| Q10 | **Coverage target.** Should untested modules get tests before new features are added? | **Yes, for `export.js` and `livefile.js` first**, since they write user files. |

## 4. Next step

Once you answer Q1 to Q4, the next step is:

1. Create the branch and move the Phase 0 doc to it (Q2).
2. Save the master roadmap (Q3).
3. Write ticket QD-TEST-001 in full, in the ticket format from the roadmap, and implement it.
4. Report in the completion format.

Nothing else starts until QD-TEST-001 is merged, so the rest of Phase 1 always has a working test command to run.

## 5. Changes log for this file

- v6, first draft: Phase 0 summary, agreed rules, open questions with defaults.
