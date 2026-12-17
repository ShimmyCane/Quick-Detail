# QD-TEST-025: Browser test: playback and export on the real page

**Version:** 6.1
**Phase:** test coverage (browser)
**Status:** done, pending review

## 1. Problem being addressed

The playback bar test checks the Playback button and its palette, and the recording tests check the data. Nothing in the browser checks the end of the loop: a stroke drawn with the mouse, replayed from the Playback button, and then exported from the Info panel as a PNG and as JSON data. No test confirms that the replay ends with the stroke drawn, that the palette's play, pause and Done controls work, that the export files are named from the detail name, or that the PNG and JSON files hold what the page holds.

## 2. Expected outcome

A Playwright test in headless Chromium, run on the real `index.html` with a temporary profile and outside network blocked. It checks:

- A: the Playback button replays the stroke in steps, and the replay ends with the stroke drawn.
- B: the palette's play, pause and Done controls work; pause holds the replay still, and Done ends it and keeps the stroke.
- C: the Info panel's PNG and Data buttons start a download named from the detail name (`wall-head-test.png`, `wall-head-test.json`).
- D: the downloaded PNG starts with the PNG signature, and the downloaded JSON parses and holds the stroke (compared with the page's own data).
- E: export of a detail with no items: PNG shows a clear message, and Data still works.
- F: no page errors.

## 3. Files or components likely affected

- `tests/browser-playback-export.js` (new): the browser test.
- `docs/tickets/QD-TEST-025.md` (new): this ticket.
- No app file changed.

## 4. Dependencies

Playwright, installed globally in this container. The test skips with a `skip:` line when it is missing. No new package.

## 5. Implementation instructions

1. Controls and shapes were read from the app source:
   - Playback button: `#rail [data-act="playback"]` (`sketch/app/rail.js`, `startPlayback` in `sketch/app/log.js`).
   - Palette: `#playBarPlay` (play or pause, `togglePlay`), `#playBarDone` (`exitReplay`), both in `sketch/app/log.js`.
   - Replay state: the page's `pb` object (`pb.T`, `pb.playing`, `pb.items`). Strokes are drawn point by point in the replay (`ev.anim` in `sketch/core.js`).
   - Info panel: `[data-act="project"]` opens it. Export buttons are labelled PNG, JPEG, Scenes, Data and Parallel (`sketch/app/panels.js`). The "JSON data" file in the ticket is the **Data** button, which writes `slug(name).json` (`exportData` in `sketch/app/export.js`).
   - File names: `slug(detail.name)` plus `.png` or `.json` (`sketch/app/base.js`, `sketch/app/export.js`).
   - Empty detail: `exportPng` shows the toast "Nothing to export yet." (`#toast`) and writes no file.
2. Export opens in a new tab by design (`exportTab` and `showExport` in `sketch/app/export.js`). The app downloads only when that tab is blocked. The test therefore checks two things:
   - With a new tab allowed, the download event is a WAIT line, with the reason. The app is not changed, because a download in place of the tab would change how exports behave.
   - The file name, the PNG signature and the JSON content are checked through the app's own fallback: `window.open` is replaced by a function that returns `null` for the duration of each click, then restored.
3. The stroke's points in the JSON are compared with the page's own `detail.items`, not with screen pixels. The PNG check reads only the first eight bytes.
4. Run with `node tests/browser-playback-export.js`. Missing controls print a `WAIT` line with the reason and are not counted as failures.

## 6. Tests required

The test is the deliverable. Its checks are A to F, listed in the test header.

Check that the test can fail: a scratch copy of the app had the Data export written with `detail.items` set to an empty list. The JSON stroke check failed (`stroke points in file: 0, on the sheet: 13`), and the test exited 1. The scratch copy was deleted.

## 7. Acceptance criteria

- All checks pass on the current code, with the download-event checks for the new-tab mode as WAIT lines.
- A deliberate break in the exported data makes the test fail.
- No file in the repository is written by the test. Its browser profile is temporary.
- No app file is changed.

## 8. Risks and possible regressions

- **New-tab export.** If the app later downloads directly instead of opening a tab, the WAIT lines for the download event will turn into checks of the file name, and the test will still pass on the file checks. If the app opens a blank tab but writes no file, only the download checks catch it.
- **Blocked-tab fallback.** The file checks rely on the app's documented fallback (a blocked tab downloads the file). If that fallback is removed, the C and D download checks fail.
- **Replay timing.** The stroke is drawn over about 400 ms with a 30 ms pause between mouse moves, so the replay shows it in steps. A much faster machine could make the steps harder to see; the check then fails on "drawn in steps", not on the export.
- **Recording wait.** The test waits up to 12 s for the recording to save (5 s after the last pen activity, from `AUTO_STOP_MS` in `sketch/app/base.js`).
- **Chromium only.** Touch and Apple Pencil input are not covered.

## Completion report

- **What changed:** added `tests/browser-playback-export.js` and this ticket. No app file was changed, and no check was weakened or removed.
- **Why:** nothing in the browser tests ran the playback to the end and then checked the exported files against the page's own data.
- **Files affected:** `tests/browser-playback-export.js`, `docs/tickets/QD-TEST-025.md`.
- **Tests added:** 19 checks and 2 WAIT lines, in groups A to F.
- **Tests executed:** the test alone, on the current code: all checks passed, 2 WAIT, exit 0. The test against a scratch copy with the Data export broken: 1 check failed (the JSON stroke check), exit 1. The scratch copy was deleted. `tools/test-all.js` was not run.
- **Results (current code):**
  - A: the replay drew the stroke in steps (2 to 13 points seen), and ended with all 13 points.
  - B: play restarts the replay from the start, pause holds the time still, play resumes, Done ends the replay and hides the palette, and the stroke stays on the sheet.
  - C: the downloads (tabs blocked) were named `wall-head-test.png` and `wall-head-test.json`.
  - D: the PNG is 11138 bytes and starts with the PNG signature. The JSON holds the stroke with 13 points, the same as the sheet, and one recording.
  - E: PNG on an empty detail shows "Nothing to export yet."; Data on an empty detail downloads `untitled-0001.json` with no items.
  - F: no page errors.
- **WAIT lines:**
  - `C: PNG starts a download` and `C: Data starts a download` with a new tab allowed. In headless Chromium the app opens each file in a new tab, as its code does by design, and no download event fires. The download is checked with tabs blocked instead. The file name in the new-tab mode is not checked for the same reason.
- **App changes:** none.
- **Known limitations:** Chromium only, mouse input only. The file name and content checks depend on the blocked-tab fallback. The new-tab files are not read, because they are blobs in their own origin.
- **Recommended next ticket:** a decision on whether the Info export should download in place or open a tab. If it should download, the WAIT lines become ordinary checks and the file name is checked in both modes.
