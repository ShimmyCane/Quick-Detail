# Lessons learned

One place for what the work has taught us. Newest entries first within each section. Keep entries short, and record the decision and why, so the next run starts from it.

Sections:

1. [Version control log](#1-version-control-log): branches, PRs and merges, and the rules that came out of them.
2. [AI drafting](#2-ai-drafting-draft_ai_detail): the `draft_AI_detail` skill and its runs.
3. [AI markup](#3-ai-markup-ai_collab): the `ai_collab` skill and its rules.
4. [Cloud library](#4-cloud-library): what is stored, and what the review found.
5. [Tools and environment](#5-tools-and-environment): what works in this sandbox and what does not.
6. [Hatch](lessons-learned_hatch.md): hatch patterns. The shared reference is `hatch-reference.md`.
7. [Practice and rating](#7-practice-and-rating): how the owner works and judges a drawing.
8. [User interface](#8-user-interface): what to check before saying a UI change is live.
9. [Working lessons from the 31 Oct session](#9-working-lessons-from-the-31-oct-session): how the left bar, grid and scale work went, start to finish.
10. [Code layout](#10-code-layout-v5-compaction): the split into parts, the code map, and how to check a refactor.

---

## 1. Version control log

The repo's history is the record of what changed. This log adds the decisions behind the merges. The in-app version log in Settings tracks the sheet app's own versions and is separate.

### Recent merges to `main`

| PR | Merged | What |
|---|---|---|
| #18 | 2026-10-29 | Quick Detail blocks |
| #19 | 2026-10-29 | Roof detail drafts and the categorized details to-do (`7480d84`) |
| #20 | 2026-10-29 | `draft_AI_detail` skill, lessons log, AI tags on the roof drafts (`da35fa5`) |
| #21–#25 | 2026-10-29 | Round 3 quick detail, to-do, library header, boot cache, library hold and rename |
| #26–#28 | 2026-10-29 | Library GIFs, Hatch Collab swatches, `ai_collab` skill |
| #29–#30 | 2026-10-29 | Version log in Settings (v3 changes, v4 as current) |
| #32 | 2026-10-30 | Underlays under the pen; hatch draw order |

PR numbers are taken from the commit subjects on `main`. Some commits were squash-merged without a merge commit, so a number may be missing from the merge list.

### Rules that came out of the log

- **Reset a branch after its PR merges.** Do not add commits to a merged branch. Restart it from `origin/main` with the same name: `git checkout -B <branch> origin/main`. Then push with `--force-with-lease`. This is safe only because the old history is already merged.
- **Draft, then ready, then merge.** Open new PRs as drafts. Mark ready for review with the CCR route when the work is done. Merge only when the user asks.
- **Check mergeability before merging.** Read `mergeable` and `mergeable_state` first. Both were `clean` for #19 and #20.
- **Use REST when GraphQL is blocked.** `gh pr list` and similar calls fail in this sandbox with a GraphQL 403. Use `gh api repos/<owner>/<repo>/pulls...`.
- **Keep the to-do file honest.** Mark an item done only when its file exists. A first draft of the to-do marked two undrawn items as samples. They were corrected before the commit.
- **Commit messages carry no model name.** The session link stays. The model line in the attribution reminder is left out, because the system rules forbid model names in commits and PRs.
- **Subscribe to every PR you create.** Notifications come in as events; read them, act on any CI or review item, and stop once the PR is merged.

---

## 2. AI drafting (`draft_AI_detail`)

Process: `.claude/skills/draft_AI_detail/SKILL.md`. Each run adds one entry below.

### Entry template

```
### YYYY-MM-DD: detail name
- References used: ...   Rejected: ...
- Questions and answers: ...
- Assumptions: accepted ... / changed ... / rejected ...
- Variants: A ... B ... C ...   Chosen: ...   Changes in review: ...
- Next time: ...
```

### 2026-10-29: Roof drafts (first run, before the skill existed)

These five drafts were made before `draft_AI_detail` existed. They are tagged AI and carry `"ai_inferred": true`. No variants were drawn, and the user has not reviewed them.

- References used: `roof-1hr-rated.json` (roof/ceiling layers, hatch and note style), `floor-1hr-concrete-topping.json` (concrete and rigid layering), `window-sill-concrete-12in.json` (note and dimension style).
- Questions asked: none. Scope was taken from the request, so the assumptions below carry the risk.
- Assumptions made (open, for review): 3"=1'-0" scale; low-slope roofs with a 2 in. rigid insulation layer; 6 in. concrete deck or 3/4 in. plywood on joists as the structure; membrane terminations and flashing heights as typical, not from a manufacturer.
- Next time: ask the scope questions before drawing. The membrane, insulation, and flashing heights should be confirmed first.

### Lessons from drafting

- **Ask before drafting.** The first drafts assumed their scope. Stage 2 of the skill exists for this.
- **Tag every AI file.** Tags are `AI` and `draft`, plus `"ai_inferred": true` in the JSON. Human work stays untagged. An unknown origin is left untagged and reported as unknown.
- **Validate every spec.** Load it with `SK.authorDetail` in Node. A spec that throws is not done.
- **Export for review.** The app's JPEG export (150 dpi, with the title block) is the review image for Bluebeam. This session did not render images.

---

## 3. AI markup (`ai_collab`)

Process: `.claude/skills/ai_collab/SKILL.md`. These rules came from its design.

- **Back up before any write.** Save the current `items` and `tags` to a JSON file in the scratchpad, named by `local_id`. This is how the user undoes a change.
- **Number the name, not the tag.** The name gets the run number (`Hatch Collab 2`). The tag is `ai collab` for every run. It is not the `AI` tag, because a human drawing marked up with the AI keeps its human origin.
- **Prefix new ids.** Every item from a run starts `ai-collab-N-`, so a run can be found and removed as a set.
- **Never delete or move existing items** unless the scope asks for it, and then only after the backup.
- **Check each hatch draws.** Call `SK.hatchPrims` in Node for every new hatch. An empty result means the fill will not show.

---

## 4. Cloud library

Architecture Supabase project (`xabgankckrcuhcgdolrg`). Tables: `sketch_details`, `sketch_recordings`, `sketch_snapshots`, `table_index`.

### Review findings (2026-10-29)

- Six detail rows: 1 HR Wall with concrete floor (58 items, 13 recordings, 44 snapshots), Door jamb (15 items, 2 recordings, 10 snapshots), Roof Skylight (13 items, 2 recordings, 3 snapshots), Maze detail (1 item, 1 recording, 1 snapshot), and the 1 HR Roof and Floor examples (22 items each, no recordings).
- Maze detail looks like a stray test. It is kept until the user decides.
- The practice tables (`projects`, `intake_answers`, `proposals`, `fee_milestones`, `lessons_learned`) are empty.
- The review was read-only. Nothing in the database was changed.

### Rules

- Read the library before drafting, and never write to it from a drafting skill.
- Rows hold JSON, so a checked row can be trusted only after the spec that produced it is validated.

---

## 5. Tools and environment

- **GitHub MCP connector**: `plugin:github:github` failed with a 403 from the proxy in this session. Use the `gh api` REST routes instead.
- **Supabase**: the MCP tools read the cloud library in this sandbox. The upload path from the browser is still untested live (see `docs/checklist.md`).
- **Node tests**: run each file with `node tests/<name>.js`. All seven passed at the start of this session.
- **Scratchpad**: it was removed mid-session. Write backups and temporary files somewhere the session can still reach, and say where they went.

---

## 7. Practice and rating

How the owner works. It decides what the app should do, so read it before building a library feature.

- **Tags sort; they do not manage.** A tag puts a file in a group. Editing a tag never deletes the file it is on (decided 2026-10-31).
- **Local is an offline copy.** The cloud holds the active documents. This browser's copy exists so the work runs without a connection. Edits made here must reach the cloud too (decided 2026-10-31).
- **Start each drawing at one star.** The owner begins every piece with one star and something interesting in it. Stars go up only when a drawing earns them, so a higher rating means a stronger chance it is kept for later (decided 2026-10-31). The rating is 0 to 5 stars, and new details start at 1.
- **Hide what is not needed, but keep it one tap away.** Tags are tucked under More. Only the controls used every time stay in the header.

---

## 8. User interface

**Stale files hid the changes (31 Oct).** The owner reported that the grid and the grouped left bar were missing. Two causes, both invisible from the code:

- The stylesheet link still carried an old `?v=` string, so the browser kept the old CSS. Scripts had also been bumped only once, before later edits.
- Settings saved earlier carried `grid: false`, and saved settings are merged over the new defaults, so the new default never reached that browser.

Rules that came out of it:

1. Every change to a script or stylesheet bumps its `?v=` string, including the stylesheet link. Use one version string for the round and check every `src` and `href` before merging.
2. A new default that users must see needs a one-off migration for settings already saved (the grid uses `gridOn2`). A default in code alone does not reach a browser that has saved settings.
3. Say in the PR what the owner should see after a fresh load, and ask for a hard refresh if the old look persists.

**Check the real size before calling a layout done (31 Oct).** The left bar was checked at desktop size only. Measure it at phone size (390 px wide) and at a short height (460 px), where the overflow column takes over. Measure against the title block as well, which is taller than it looks (about 97 px with its margin).

**Measure, do not eyeball, alignment (31 Oct).** Centring was wrong until the groups filled the bar's width. Compare each tool's centre with its group's centre in the browser.

**Keep grid colours as shades of the background (31 Oct).** The owner's rule: no hue unless the background is coloured. Minor lines are 10 points from the background and major lines 25 points.

---

**Version 5 (31 Oct).** Decisions from the right-panel review:

- The clean screen (⤢) hides the title card as well as the toolbars.
- Replay opens in the right panel from the Log's Replay chip, with the same controls. Closing the panel or Done ends the replay. A separate ▶ rail entry was archived: it only repeated the Log's scenes, so it was dropped (the code is in PR #46).
- Rail order, top to bottom: clean screen, library, info, settings, log.
- Info is compact: New at the top, the name edited in place, Export labels short, JSON folded away, Delete last.
- Settings text is short; Version and Changes fold away. v4 is kept at `history/v4/` and linked from Version.
- Ratings and the GIF button are on library cards, not in Info. The checklist said "info panel"; that is corrected.
- Screenshots of each version are in `history/screenshots/`.
- Annotations keep their paper size when the scale changes. Text, arrows, ticks, dots and gaps already multiply by the factor. The note box width, a dimension's offset from its points and a pen line's width are real inches, so `SK.rescaleAnnotations` converts them by the ratio of the new factor to the old. A pen line's width is stored in real inches when it is drawn, so it stays the same thickness on paper. Anchor points (note tips, dimension points) stay on the drawing. One undo step brings back the scale and the items.
- Graphic scale: whole increments only (1", 2", 3", 6", then 1'-0", 2'-0", …). The bar is drawn at the true length of its label at the current zoom, so its right edge moves as you zoom and the label changes only at a step. Logic is `SK.scaleBarChoice` in `sketch/units.js`.

Narrow screens (560 px and under, including iPhone): opening a side panel hides the left bar; closing the panel brings it back. The Log sheet does not hide it. Wide screens are unchanged.

---

## 9. Working lessons from the 31 Oct session

The whole session, from the left-bar rework to the grid, the phone layout and this log. Each rule is what the next run should start from.

**Asking and reading requests**

- When an example contradicts its own wording, restate the reading with concrete numbers and ask before building. Examples: "darker" gave a lighter example; "3 inches = 1 foot" was read three ways before the owner confirmed the grid square is one true inch.
- Check what already exists before asking. Export and print scale were already in the ⓘ panel, so no control moved. The "eye" button the owner named did not exist.
- Say in the final message which reading was built, so the owner can redirect.
- Stop and wait when the owner interrupts. Do not resume the interrupted action from memory.

**Merging and PRs**

- Merge only when the owner asks. Each merge request was explicit; other pushes were left as draft PRs.
- After an interrupted tool call, check the PR state (open, draft, merged) before retrying. A merge may have partly run.
- Mark a draft ready and merge only on the owner's ask; unsubscribe from PR activity once it is merged.
- Branch from the latest `origin/main`. When switching branches with uncommitted work, stash, switch, then pop.
- Commit and PR text carries no model identifier. The session trailer stays.

**Version log and caches**

- Keep the in-app version log current with each merge. It lagged PR #37 until the owner asked.
- Bump every `?v=` string (stylesheet and every script) on each change, including the stylesheet link. Stale strings hid the grouped bar.
- A new default does not reach a browser with saved settings. Migrate saved settings (`gridOn2`).

**Testing**

- Node tests cover pure logic, and that is where new maths belongs (`sketch/units.js`). Gridlines, shades and scale labels are all pure.
- Browser checks catch what node cannot: drag-to-pick, the hold menu, redo, Duplicate, the phone bar. Run them at the sizes the owner uses.
- Before calling a bug real, replay the exact sequence. A second tap on the open picker is meant to close it.
- Measure alignment and clearance in the browser. Eyeballing missed the off-centre tools and the overlap with the title block.

**Scale and grid**

- Keep the scale rule in one place. The sheet is in real inches; `factor` is real inches per printed inch; a minor square is one printed inch; every fifth line is major (5 in. × 5 in. printed).
- Screen-only overlays (the grid) stay out of the print and export paths.
- The grid colour is a shade of the background, never a hue, unless the background is coloured.

**Undo, redo and state**

- Every new change clears the redo stack. Scale changes are undoable too.
- Pickers and menus close on a second tap and on a tap outside. Test both.

**Phone and small screens**

- Check at 390 px wide and at a 460 px height. Tools stay at least 34 px and the mic and scene at 38 px.
- Measure the title block; it is taller than it looks (about 97 px with its margin).

---

## 10. Code layout (v5 compaction)

**Split, 31 Oct.** `sketch/app.js` (3,832 lines) became 23 parts in `sketch/app/`, and `style.css` became seven files in `sketch/css/`. Decisions and why:

- **Plain scripts sharing one global scope, not modules.** Every line moved as it was, with no renaming, and the page still runs from `file://`, where modules do not load. The cost is about 315 global names. `tests/app-parts.js` fails on a name declared twice or one that shadows a browser global.
- **Load order matters only for code that runs while the page loads.** Functions can call across parts at any time. Wiring that runs at load may use only earlier parts, so `start.js` is last.
- **CSS was cut in its original order.** Later rules refine earlier ones, so regrouping by component would change the cascade. Consolidate only with the screenshot check below.
- **Descriptions live in the code.** Each file's header and the comment above each function feed `tools/codemap.js`, which writes `docs/code-map/`. Run it after a change; do not edit the generated pages.

**How to check a refactor:**

1. Compare against `origin/main`, not the local `main`, which can be stale in this sandbox (it was at PR #33 and gave a false alarm).
2. Run `tests/browser-smoke.js` on the old page (a `git worktree` of `origin/main`) and on the new one. The results must match.
3. Screenshot the same views on both at 1200 and 390 px and compare the bytes. Blank out dates first.
4. Watch the code map's "not used anywhere" list: it found `jpeg()`, which a plain word search had missed because of `'image/jpeg'` strings.


---

## 11. Rand Hall, Cornell, plans, elevations and isometric (AI draft, 5 Nov 2026)

- **Request:** research Rand Hall as it stood in the 2000s, with no other input from the user. Draw plans, elevations and an isometric in at most 10 iterations, tracked in the edit-history viewer.
- **References used:** none from the library, because there is no building-scale detail in it. The facts came from Wikipedia, Cornell Facilities, Architectural Record and Ochshorn (see `docs/rand-hall/README.md`).
- **Questions asked:** none. The user asked for no input, so every assumption is listed in the README as open.
- **Method:** `tools/rand-hall.js` writes one spec per iteration and builds each with `SK.authorDetail`. It then writes the iterations as recordings, one scene per iteration, separated by a gap longer than `SK.IDLE_MS` and a mark. The result is a lane tree: 0 for the 2-D views, 0.6 for the north-elevation option, and 0.7 for the isometric. The exported viewer is built the way Export HTML builds it.
- **Went wrong first:** at 1/4"=1'-0" on a 200 ft building, paper-size notes cannot be read in a review render. Notes and dims are now at `text_scale` 2.5, with widths ×2.2. Mirrored views (the north elevation) put their level labels on the wrong side, so the labels now go outward based on the screen direction.
- **Next time:** check each view's title position against the views drawn before it, because iterations 5 and 6 first put their titles in the same place. Ask for archive photos if the user can give them; the pane counts and the sawtooth direction are the weakest assumptions.
- **Text passes (same day):** text needs a hierarchy, not one scale. At 1/4" titles read at 6×, callouts at 4×, labels at 3.5×. Note widths have to grow with the text, or every callout wraps into a column. Each view needs room below it for its title (about 2 lines of title text) and room above for a row of callouts. Check mirrored views and labels sitting on closely spaced levels (Grade and 1st floor) on their own.

---

## 12. Review of the Rand Hall session (5 Nov 2026)

What happened in the session, and what to do differently. The skills `note_text_blocks` and `building_from_research` come from this review.

**Text**

- **Notes are blocks, not lines** (from the user). Use 4 to 10 words a line, aiming for about 7. A note of 4 to 10 words may sit on one line; a longer one wraps into several rows. The first two text passes made the text large enough but kept long 11 to 25 word lines, which read poorly. `tools/note-blocks.js` counts the words on each wrapped line and suggests widths: 20 of the 56 Rand Hall notes were out of range after those passes.
- **Size alone is not enough.** The first renders used paper-size text, which disappears on a 200 ft building at 1/4". A hierarchy fixed it: titles 6×, callouts 4×, labels and dimensions 3.5×. Store `text_class` on each note, so tools can work with the classes.
- **Look at every render before showing it.** Each pass found problems only a picture showed: titles of neighbouring views meeting, callouts stacked on a facade, a mirrored view's labels on the wrong side, and Grade and 1st floor labels on top of each other.

**Research**

- **The user expected pictures.** A text-only draft disappointed: "at least pull a google map view or articles and a few picture references". For a building, gather a map or aerial view, the footprint and photos first, or say up front that they cannot be reached.
- **Check the network first.** The default environment blocked every reference host (Wikimedia, Wikipedia, OSM, Overpass, blogs). Ask for all of them in one environment change at the start, not after each fetch fails. A Google static map needs an API key; OpenStreetMap does not.
- **Stop means stop.** When the user interrupted a fetch and then said to drop the maps, the right move was to stop, report what had run, and carry on without it.

**Viewer and iterations**

- The "increment viewer" is the edit-history viewer (`viewer.html`). Iterations map cleanly onto it: one scene for each iteration, branches for options, and the exported file to share.
- Keep the iteration cap the user sets. Record later text passes as renders kept beside the iterations, not as extra scenes, so the count stays as agreed.

**Process**

- When an auto-mode check gives no verdict, retry once and use the read tools meanwhile; it cleared on its own.
- Merge only when the user asks. This repo has no CI, so run `tests/` locally and say so when merging.

---

## 13. Rules are made to be questioned; graphical clarity comes first

Set by the user on 5 Nov 2026: *rules are made to be questioned. In drawing, graphical clarity comes first.*

- **A rule is a default with a reason.** When a rule and the drawing disagree, find the reason behind the rule. If the reason is not served, change the rule and say why. The 4 to 10 words a line rule is a default. It exists so notes read as blocks. A note that is clearer on one line stays on one line, and the reason is written beside it.
- **Clarity beats counts.** A sheet is judged by whether it reads at its scale: no text on text, no text on linework, and each title near its view. Word counts, item counts and the number of iterations come second.
- **Question assumed limits too.** The skills and the to-do file treated the cloud row as too large to save. The database takes rows up to about 272 KB (commit 9018ba9). The limit I hit was my SQL channel, not the database. Check where a limit comes from before designing around it.
- **Put settings where the file is.** The Rand Hall generator set text sizes after building the spec, so the spec alone did not reproduce the drawing. `sketch/author.js` now reads `text_scale` (a number, or by class: title, note, small, dim) and each note's `text_class`. The generator relies on the spec, and a rebuild reproduces all 212 notes exactly.
- **What changed.** The spec reader's tests cover the defaults, each class, a number, and the two refusals (an unknown class, a non-positive size). The note checker stays advisory. `--strict` is opt-in.

---

## 14. CAAM, Exposition Park: plans, elevations and isometric with no input (AI draft, 5 Nov 2026)

- **Request:** research the California African American Museum, then draw a plan, elevations and an isometric in 10 iterations. Log the actions, make incremental view pages, and merge. No further input, so every decision and fix was made unasked (`docs/caam/LOG.md`).
- **When a reference host fails, find another way to the same fact.** Overpass dropped every connection, so the footprint was traced from OSM tiles instead. The traced area (46,406 sf) was checked against the published 44,000 sf. The Commons API rate-limited, so thumbnails came from upload.wikimedia.org by the filename's MD5. Wikimedia wants a descriptive User-Agent; never use the user's email there.
- **One model, many views.** The plaza and east elevations and the isometric come from one block model. They are drawn far to near with solid-tone faces (a `steel` hatch in a hex pen), so nearer faces hide farther ones. Each new view is then a projection, not a new drawing.
- **The same bugs as Rand Hall came back:** titles on top of each other, and labels on the wrong end of a view. They are now part of the review: check each title against the views before it, and check each view's axis when placing marks.
- **Fit note widths in the generator.** Hand widths left 36 of 57 notes out of range. A word-count estimate fixed 32. The rest took the widths `note-blocks.js` measured, because the page wraps by measured width.
- **Text size goes with the building.** At 250 × 349 ft, the Rand Hall hierarchy was too small, so this sheet uses it at 1.5×.

---

## 15. Working lessons from the 9 Dec session

What the long UI session taught us. Each entry is the decision and why, so the next run starts from it.

- **Check which branch a feature is on before calling it done.** The selection work (mic state, undo and redo, group, the help eye, block size) lived on draft PR #80, not `main`, so the owner thought some of it was already live. Say which PR a feature is on, and whether `main` has it, in every status report.
- **Every PR bumps every `?v=`, so stacked PRs conflict in `index.html`.** Merge them in order and expect to resolve the version line each time, or bump it once at merge.
- **The cache value in `index.html` must be read, not remembered.** A summary had it as `20261209f`; the file held `20261209a`. Read the real value before bumping it.
- **A failing `grep` in an `&&` chain silently skips the edit after it.** After any scripted multi-file edit, run `git status` and check each file changed. Edits guarded by an assertion stop the script partway, so files written before the failure are changed and the rest are not.
- **Headless tests cannot check pop-up blocking or new tabs on an iPad.** Say so in the PR test plan and leave the device check unticked. Export to a new tab was built this way and still needs that check.
- **Tests that pin old behaviour must be rewritten when the rule changes.** The scale bar moved from "closest to 110 px" to "a third to half of the screen". Check the rule against its reachable range: whole-inch steps can leave gaps, so a 1½" step was added (each step is at most 1.5 times the one before).
- **Keep heavy data out of list queries.** The cloud list read every drawing (`items`) just to show a thumbnail. Now the list reads a small stored picture (`metadata.preview`), a drawing is read only when its card opens, and older uploads get a picture once, when the list is first read.
- **A help or information button belongs on every bar, not one.** The eye was on the selection row only. It now sits outside each bar (so it takes no room from the buttons) and has one global switch in Settings → Help.
- **The `Co-Authored-By` model line conflicts with the rule against model names in commits.** The rule wins, so commits carry the session link and the generated-with footer only. Commit 853b475 on `main` still carries the line; rewriting it needs the owner's go-ahead.

Open after this session: see `docs/checklist.md` (the items for hardware checks, the Supabase sign-in setup and the decisions for the owner).
