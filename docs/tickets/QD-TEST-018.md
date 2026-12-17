# QD-TEST-018: Cloud sync has a written by-hand checklist and a planner test

**Version:** 6.1 (no app change)
**Phase:** 1, written checklist for the live round trip, plus a Node check of the upload planner
**Status:** done, pending review. The planner and checklist checks pass (45 of 45). The live round trip is not run by this ticket; the owner runs it by hand.

## 1. Problem being addressed

The cloud round trip (upload, then download, then check) talks to the real Supabase Architecture project. There is no separate test database yet, so it cannot be automated safely. The owner has used it by hand and says it works, but the steps were not written down, so nobody can repeat them the same way or prove that a run happened.

## 2. Expected outcome

1. `docs/checklists/cloud-sync.md` (new): a step-by-step checklist. It covers sign in, upload, reload, download and comparing the name, tags, rating, scale, drawing and counts, the recordings and the `sketch-media` bucket entries, a second device, and a failed upload that is reported while the local copy stays. Each step says what to see, and each has tick boxes. It ends with a Record section where the owner writes the date.
2. `tests/cloud-sync-manual.js` (new, Node): checks that the checklist exists and that every step has tick boxes and an expectation. It also checks the planner `SK.cloudPlan` with fixed inputs, covering what is uploaded and what is skipped. It prints exactly one line starting with `WAIT`, saying the owner must run the checklist by hand and record the date.

## 3. Files or components likely affected

- `docs/checklists/cloud-sync.md` (new): the checklist.
- `tests/cloud-sync-manual.js` (new): the Node test.
- `docs/tickets/QD-TEST-018.md` (this ticket, new).
- No other file changed. `sketch/` is untouched, because no planner check failed. `tools/test-all.js`, `index.html`, `sketch/app/changelog.js`, `docs/conversation-v6.1.md`, `docs/test-report/` and `docs/code-map/` are untouched. No `package.json`, and no new dependency.

## 4. Dependencies

- None. The test is a plain Node script. It loads the real `sketch/core.js`, `units.js`, `annot.js`, `analyze.js` and `cloud.js` the same way `tests/cloud.js` does.
- The test never calls Supabase and never uploads. It does not need a network connection or a browser.
- The live steps need a browser with internet, the owner's sign-in, and a second device or a fresh browser profile. The sandbox cannot reach the Supabase library, so the live steps cannot run from it.

## 5. Implementation instructions

1. Read the upload path in `sketch/cloud.js` (`SK.cloudPlan` and `SK.Cloud.upload`) and the buttons and messages in `sketch/app/cloud-ui.js` and `sketch/app/library-info.js`. The checklist uses the exact button names and toast messages found there (Upload to cloud, Recordings, Open, the × on a card, Delete for good, "Uploaded ...", "Upload failed: ...").
2. Write the checklist as numbered `## Step N: title` sections. Each has a `Do:` part, an `Expect:` part and one or more `- [ ]` boxes.
3. Write the planner checks with hand-worked expectations: three recordings (webm audio, no audio, mp4 audio), one detail with two tags and a rating of 3, and an empty branch. Expected uploads: the two JSON files, `r-a/audio.webm` and `r-c/audio.m4a`, and one JPEG per scene. Expected skips: no audio file or audio path for the recording without audio, and no files at all for an empty detail beyond its two JSON files.
4. Run `node tests/cloud-sync-manual.js` from the project folder.
5. Check that the test can fail. In a scratch copy (not the repository), `SK.cloudPlan` was changed so that every recording gets an audio path, even with no audio. Three checks failed and the test exited 1. The scratch copy was deleted.

## 6. Tests required

`node tests/cloud-sync-manual.js` prints one `ok` or `FAIL` line per check, then the summary line and the `WAIT` line. Groups:

- Checklist: file exists, steps numbered 1 to 11 without gaps, each step has tick boxes and an expectation, the required topics are all covered, the bucket entries and the failed-upload rule are named, a date line with a tick box, and no key, password or email address in the file.
- Planner, uploads: the exact set of non-scene files, one JPEG per scene under its own recording, scene names `scene-01`, `scene-02` ..., audio paths by type (webm and m4a), recording rows in input order, unique file paths, and the metadata path.
- Planner, skips: a recording with no audio has no audio path and no audio file; an empty detail plans no recordings, no snapshots and only its two JSON files.
- Planner, rows: detail name, scale, tags and rating (a set rating of 3 is kept, no rating becomes 1, 0 stays 0); times from the modified and created values; recording audio offset and speech; a branch's parent by local id.

## 7. Acceptance criteria

- `node tests/cloud-sync-manual.js` passes with no FAIL lines. Met: 45 ok, 0 FAIL, exit 0.
- Exactly one line starts with `WAIT`. Met.
- A broken planner makes the test fail. Met: 3 FAIL, exit 1 in a scratch copy.
- The checklist has every step with a tick box and an expectation. Met.
- Nothing real is in the repository: no key, password, sign-in link or user data. Met. The checklist asks the owner to type credentials into the app and does not record them.
- The live round trip is run by the owner. Pending: the owner runs `docs/checklists/cloud-sync.md` and writes the date in its Record section.

## 8. Completion report

**Result:** the checklist and the planner test are written. The planner passed on the first run, so `sketch/` was not changed.

**Test output (exact lines, from `node tests/cloud-sync-manual.js`):**

- `ok   checklist file exists at docs/checklists/cloud-sync.md`
- `ok   checklist has steps numbered from 1 with no gaps  1,2,3,4,5,6,7,8,9,10,11`
- `ok   planner uploads exactly the detail files and the audio that exists  d-check-1/metadata.json | d-check-1/parallel.json | d-check-1/r-a/audio.webm | d-check-1/r-c/audio.m4a`
- `ok   a recording without audio is planned with no audio path (skipped)`
- `ok   an empty detail plans no recordings, no snapshots and no audio (skipped)  d-check-2/metadata.json | d-check-2/parallel.json`
- Summary: `Planner and checklist checks: all passed.`
- `WAIT: the owner must run docs/checklists/cloud-sync.md by hand and record the date in the checklist.`

Totals: 45 ok, 0 FAIL, exit 0. The checklist has 11 steps and 32 tick boxes.

**Live round trip:** not run here. The sandbox cannot reach the Supabase library. The owner runs the checklist by hand and fills in the date in its Record section.

**Notes for the owner:**

- The checklist writes to the real Architecture project. It says to use a test detail that can be deleted later, and to use a fresh browser window for the download step. It does not say to delete anything for good unless you agree.
- Upload failure does not turn the Cloud dot orange by itself. The dot turns orange when the browser is offline, or the library did not load. The checklist's failed-upload step is written to match that. The card dot turns orange ("changed since upload") because the local copy changed.
- The planner lists every file it would write. The skipping of files with no media happens in `SK.Cloud.upload`, which needs a Supabase client, so the test does not check it. The checklist covers it through the live steps.
- `tools/test-all.js` is not present in this worktree, so it was not run. The new test is not added to any runner. Whoever adds it to the runner should do so by hand.
