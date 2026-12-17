# QD-TEST-016: Playback and event recording: what was drawn and said is replayed at the right moment

**Version:** 6.1 (work in PR #102)
**Phase:** 1, unit tests (Level A) for playback, scene splits, scene numbers and the take that records the events
**Status:** done, pending review. No check fails. No app file changed.

## 1. Problem being addressed

A recording is a list of timed events: strokes drawn, items put or deleted, the sheet swapped, and scene marks. Playback shows the sheet as it was at any moment, and a recording is split into scenes whenever the pen is quiet for 3 seconds (`SK.IDLE_MS`). Scene numbers then count across every recording of a lane. No test pinned these rules end to end. The existing lane test (`tests/lanes.js`) checks numbering only, from marks alone.

## 2. Expected outcome

`tests/playback-events.js` (new) runs in Node with fixed fixtures and checks:

1. Replaying the events up to time t shows exactly the items drawn by then. A stroke shows the points drawn by t, and a finished stroke shows in full.
2. An item deleted before t is not shown. It is still shown just before its delete time.
3. The scene split happens after a quiet gap of 3000 ms, and not before: a gap of 2999 ms does not split, 3000 ms does, and 3001 ms does.
4. A recording with no events gives an empty sheet at every time, with no scenes and no steps.
5. The time of each event is kept in order, and playback reads events by their time, not by their place in the list.
6. Playback to the very end shows the final sheet, the same as playback to the stored duration and the same as applying every event in order.
7. The scene count matches the number of scenes, and step numbers run from 1 across recordings and match the scene count.

## 3. Files or components likely affected

- `tests/playback-events.js` (new): the Node test.
- `docs/tickets/QD-TEST-016.md` (this ticket, new). The `docs/tickets/` folder is new on this branch.
- No app file changed. `sketch/`, `index.html`, `sketch/app/changelog.js`, `docs/conversation-v6.1.md`, `docs/test-report/` and `docs/code-map/` are untouched. `tools/test-all.js` is not on this branch, so it was not edited and not run.

## 4. Dependencies

- None needed to run the test. It is a plain Node script with no new package and no `package.json`.
- The ticket format comes from `docs/tickets/QD-TEST-007.md`, and the coverage method from `docs/tickets/QD-P0-001.md`. Both are on the `claude/epic-pascal-7dlk9m` branch, not on this one, so they were read from there.
- The files are loaded as the page loads them, in one `vm` context: `sketch/core.js`, `sketch/lanes.js` and `sketch/record.js`. The context's `window` is the context itself, and `navigator`, `performance` and the timers are passed in. This is the same approach as `tests/sketchy-line.js`.

## 5. Implementation instructions

1. Read `sketch/core.js` (replay and segment), `sketch/record.js` (the take and its event list) and `sketch/lanes.js` (the steps). The event shapes come from the comment at the top of `sketch/core.js`. Where the app writes events is in `sketch/app/changes.js` (`logEvent`, `commitPut`, `commitDel`, `commitReplace`) and `sketch/app/recording.js` (`newScene`, which writes a `mark`).
2. Load the three files in one context (section 4).
3. Build fixtures by hand, with times worked out on paper:
   - `sample`: strokes `s1` (0 to 1500 ms), `s2` (3000 to 4000) and `s3` (6000 to 6400), a note `n1` placed at 2000, and `s1` deleted at 5000.
   - `gaps`: strokes `A` (0 to 1000), `B` (starts 2999 ms after A ends), `C` (starts 3000 ms after B ends) and `D` (starts 3001 ms after C ends).
   - `talk`: the `gaps` strokes, with speech at 500 and a voice span from 4500 to 7200. The voice keeps `C` in the same scene.
   - `marks`: stroke `A`, a scene mark at 1500, then stroke `B` at 1600.
   - `restore`: stroke `A`, then a replace event at 2000 that swaps the sheet for one note.
   - `empty`: no events.
4. Write the checks with exact expected values, not values read back from the app.
5. Run `node tests/playback-events.js` from the project folder. Nothing is written to disk and no browser is started.

## 6. Tests required

The test is the deliverable. It has 43 checks, in these groups:

- Replay at a moment: 12 checks. These cover an empty sheet before the first event, strokes drawn point by point, notes at their time, deletes at their time, the sheet at 6200 ms, a later event not changing an earlier sheet, and playback leaving the recording unchanged.
- An empty recording: 2 checks.
- Event order: 5 checks, one per fixture (`sample`, `gaps`, `talk`, `marks`, `restore`).
- Scene split: 7 checks. These cover the 3000 ms constant, the 2999, 3000 and 3001 ms gaps, the scene end times, a voice span that holds a scene, and speech text kept on its scene.
- Scene marks: 1 check. A mark starts a new scene inside a pen run.
- Scene count and steps: 5 checks. These cover the count of scenes, steps numbered 1 to 5 across three recordings, the last step number, and each step's recording and start time.
- Playback to the end: 4 checks. These cover the final sheet, the stored duration, the same sheet from applying events in order, and a replace event.
- Scene labels: 2 checks. `formatTime` and `firstWords`.
- The take that records events (`sketch/record.js`): 5 checks. A new take has no events, speech or voice; the base is kept; the microphone starts muted; and a stopped take gives a duration and no audio, and is no longer live.

Checks for the test itself:

- **Deliberate break 1 (scene split).** In a scratch copy, `sp.start - cur.end >= SK.IDLE_MS` was changed to `>`. Nine checks failed: the 2999, exact 3000 and 3001 ms split checks; the scene end times; the scene count; the step count; the last step number; the step recording and start times; and the scene ids m1 to m3. The run printed a summary and exited 1. The copy was deleted.
- **Deliberate break 2 (replay time).** In a scratch copy, the `ev.t > T` test in `SK.stateAt` was removed. Eight replay checks failed, and the run exited 1. The copy was deleted.
- A first version of the test threw an error on a missing scene, instead of failing that check. This was fixed before the final run: each array lookup now goes through a helper that returns an empty object when the entry is missing. The broken copy now reports each failing check and a summary.

## 7. Acceptance criteria

- All checks pass on the current code, with no app change. Met: 43 of 43 pass, exit 0.
- A deliberate break in the scene split or in replay makes the test fail. Met (section 6).
- No file in the repository is written by the test. Met.
- No check was weakened or removed to make it pass. Met.
- The coverage numbers in section 10 are measured with the same method as QD-P0-001. Met.

## 8. Risks and possible regressions

- **Hand-written fixtures.** The item and event shapes are copied from the comment at the top of `sketch/core.js`. If a shape changes, the fixtures must change too.
- **Event order is only checked on the fixtures.** The real order comes from `logEvent` in `sketch/app/changes.js`, which stamps each event with the live clock of the take. That clock is browser-only (section 9). The test checks that the replay reads events by their time, and that the fixtures are in order. It does not check the live clock.
- **A session with no `events` key throws.** `stateAt` and `segment` call `session.events.forEach` directly. Stored recordings always have the key (`stopRecording` writes `events: r.events`, which is an array), so this case is not tested and is not treated as a bug.
- **Exact millisecond edges.** The split rule uses `>=`. The test pins the 3000 ms edge as a split, which matches the spec in the ticket. If the owner wants a different edge, this check and the ticket both change.
- **Name match is an upper bound.** `strokeEnd` and `spans` run inside `stateAt` and `segment`, so they are exercised, but the text match does not count them as covered (section 10).

## 9. Browser only (not run in Node, with the reason)

| Function or part | File | Reason |
|---|---|---|
| `logEvent`, and the event times it stamps from the take's clock | `sketch/app/changes.js` | Reads the page's take state and clock (`rel()`). Not loaded. |
| `commitPut`, `commitDel`, `commitReplace`, `undo`, `redo` | `sketch/app/changes.js` | Page state, the undo stacks and redraw. Not loaded. |
| `ensureTake`, `activity`, `stopRecording`, `newScene`, `updateScenes`, `showRec` | `sketch/app/recording.js` | Page state, the recording dot and clock, and saving to the database. Not loaded. |
| `SK.Mic.ensure`, `level`, `resume`, `close`, `setMuted` (the live part) | `sketch/record.js` | Asks for the microphone (`getUserMedia`) and reads the audio analyser. |
| `startSpeech`, `watchVoice`, `startRecorder` | `sketch/record.js` | Speech recognition, `MediaRecorder` and a sampling timer. Browser APIs. |
| The audio part of `SK.stopTake` (the recorded audio blob) | `sketch/record.js` | `MediaRecorder` and `Blob`. The test covers the no-audio path only. |
| The playback bar, the play, pause and seek controls, and the audio playback | `sketch/app/log.js` (playback state `pb`, `renderLog`) and `tests/playback-bar.js` | DOM and audio element. Not run here. |
| Thumbnails of a scene | `sketch/app/log.js`, `sketch/app/library.js` | Draw on a canvas. |

## 10. Coverage numbers (name-match method)

Method, as in QD-P0-001: for each file, count the names it defines (`function NAME`, `SK.NAME =`, and `var NAME =` at the top level of the file's wrapper, which is two spaces in), excluding `SK`, that appear as a whole word in any file in `tests/`. The counts are an upper bound. "Before" is the `tests/` folder without `playback-events.js`. "After" is with it.

| File | Defined | Before | After | Newly covered by name |
|---|---|---|---|---|
| `sketch/core.js` | 9 | 6 | 7 | `IDLE_MS` |
| `sketch/record.js` | 13 | 3 | 6 | `Mic`, `startTake`, `stopTake` |
| `sketch/lanes.js` | 15 | 12 | 12 | none |

Still not named by any test: `spans` and `strokeEnd` (`sketch/core.js`; both run inside `stateAt` and `segment`), and `asking`, `audioOptions`, `begin`, `mic`, `startRecorder`, `startSpeech` and `watchVoice` (`sketch/record.js`; browser parts, section 9). In `sketch/lanes.js`, `place`, `stepOf` and `walk` are the internal helpers of `SK.laneLabels` and `SK.laneOrder`, which are not in this ticket.

## Completion report

- **What changed:** added `tests/playback-events.js` and this ticket. No app file changed.
- **Why:** replay and scene splits had no end-to-end test. A wrong replay time or split edge would show only as a wrong sheet or a wrong scene number on screen.
- **Files affected:** `tests/playback-events.js` (new), `docs/tickets/QD-TEST-016.md` (new).
- **Tests added:** 43 checks in 9 groups (section 6). Browser-only parts are listed in section 9, with the reason for each.
- **Tests executed:**
  - `node tests/playback-events.js` on the unchanged app code: 43 ok, 0 FAIL, 0 WAIT, exit 0.
  - A deliberate break of the 3-second split rule (`>=` changed to `>`) in a scratch copy: nine checks fail, and the run exits 1. The copy was deleted.
  - A deliberate break of replay time (the `ev.t > T` test removed) in a scratch copy: eight replay checks fail, and the run exits 1. The copy was deleted.
  - The name-match count before and after (section 10).
  - `tools/test-all.js` is not on this branch, so no sector run was done.
- **Result (full output of the final run):**

```
ok   before the first event the sheet is empty
ok   a stroke shows the points drawn by then, and no more  got s1 with 2 points
ok   a finished stroke shows in full
ok   a note appears at its time, not before
ok   a stroke not yet started is not shown
ok   a stroke started but not finished shows only its drawn points  points 1
ok   the stroke is complete at its last point
ok   an item deleted at t is still shown just before t
ok   an item deleted before t is not shown  got n1,s2
ok   mid-stroke at 6200 shows the items drawn by then  points 2
ok   a later event does not change the sheet at an earlier time
ok   playback does not change the recording or its items
ok   a recording with no events gives an empty sheet at every time
ok   a recording with no events has no scenes and no steps
ok   the events of "sample" are in time order
ok   the events of "gaps" are in time order
ok   the events of "talk" are in time order
ok   the events of "marks" are in time order
ok   the events of "restore" are in time order
ok   the quiet gap that splits a scene is 3000 ms
ok   a pen gap of 2999 ms does not split the scene  first scene A,B
ok   a pen gap of exactly 3000 ms splits the scene  second scene starts 7499
ok   a pen gap of 3001 ms splits the scene again  third scene starts 10600
ok   the scene ends where its last activity ends  ends 4499,7599,10900
ok   speech and voice count as activity: the scene holds through a voice span  scenes 2, first A,B,C
ok   the speech text is kept on its scene
ok   a scene mark starts a new scene inside a pen run  scenes 2
ok   the scene count is the number of scenes
ok   steps are numbered from 1 across recordings and match the scene count  count 5
ok   the last step number is the number of scenes in all recordings
ok   each step names its recording and starts where its scene starts
ok   scene ids run m1, m2, m3 in order
ok   playback to the end shows the final sheet  got n1,s2,s3
ok   playback to the stored duration matches playback to the end
ok   the final sheet equals the events applied in order
ok   a replace event sets the sheet to the restored items
ok   a time shows as minutes and seconds
ok   the first words of a scene are cut to the count given
ok   a new take starts with no events, speech or voice
ok   the take keeps the base it was started with
ok   the microphone starts muted, so the take records no audio
ok   a stopped take with nothing captured gives a duration and no audio  duration 0
ok   a stopped take is no longer live

playback and event checks: 0 failed, 0 waiting for an owner decision
all playback and event checks passed
```

- **Pass lines:** 43 `ok` lines. **Fail lines:** none. **WAIT lines:** none.
- **App code changed:** none. No check failed on the app, so no fix was made in `sketch/`.
- **Known limitations:**
  - Node only. The live clock, microphone, speech and audio are not run (section 9).
  - Fixtures are hand-written. Event order is checked on the fixtures, not on the live clock.
  - The test is not in a sector: `tools/test-all.js` is not on this branch.
  - Name-match counts are an upper bound and miss `spans` and `strokeEnd`, which run indirectly.
- **Recommended next:** add `tests/playback-events.js` to the sector runner once it is on the branch. Test the live event clock in `sketch/app/changes.js` (`logEvent`) in the browser, to close the event-order gap in section 8.
