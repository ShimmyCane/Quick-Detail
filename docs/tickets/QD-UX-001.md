# QD-UX-001: Layout works at phone, tablet and desktop sizes

**Phase:** 3
**Status:** open. One check fails intermittently because of an app bug (see section 6). No CSS change was needed.
**Test file:** `tests/browser-screens.js`

## 1. Problem being addressed

The layout has to work at phone, tablet and desktop sizes. Nothing may be off screen, and the panels a person needs (Info, Settings, Library) must open and close within the window.

## 2. Expected outcome

A browser test that loads the real `index.html` at three viewports and checks five things at each:

- (a) the page loads with no page error;
- (b) every visible toolbar button (left bar, right rail, overflow column; read from the DOM, hidden ones skipped) has a box inside the window (1 px allowed);
- (c) the Info, Settings and Library panels open, and their Close control is inside the window;
- (d) nothing is wider than the window: `body.scrollWidth` fits the window, and no visible element except the sheet canvas is wider than the window;
- (e) the title block and the lower-right playback button do not intersect the drawing toolbar.

It prints one `ok` or `FAIL` line per check per viewport.

## 3. Files or components likely affected

- `tests/browser-screens.js` (new).
- `docs/tickets/QD-UX-001.md` (this ticket).

Read for the layout rules, not changed: `index.html`, `sketch/css/*.css` (`left-bar.css`, `tablet.css`, `later.css`, `panels.css`), `sketch/app/rail.js`, `sketch/app/tools.js`, `sketch/app/panels.js`.

## 4. Dependencies

- Playwright (already installed globally in this environment; the test finds it with `npm root -g` when it is not on the normal path). When it is missing, the test prints a `skip:` line and exits 0, as the other browser tests do.
- Chromium for Playwright (the test falls back to the `chrome` channel).

## 5. Implementation instructions

1. Viewports: phone portrait 390x844 (`isMobile` and `hasTouch`); tablet landscape 1194x834 (`hasTouch`, iPad-like); desktop 1440x900.
2. Each viewport gets a new browser context, which is a temporary profile. All `http`/`https` requests are aborted, so the outside network is blocked.
3. The toolbars start minimized (Settings, `startMinimized`), so the test opens them with `setCollapsed(false)` before the checks, as `tests/browser-smoke.js` does.
4. Waits are on conditions (app started, panel shown or hidden, two animation frames), never fixed sleeps.
5. Check (b) reads `#lrail button`, `#lrailMore button` and `#rail button`.
6. Check (c) clicks each rail button (`data-act` project, settings, library), reads the panel and its Close (`#panelClose` or `#libClose`), then closes it.

## 6. Results

### 6.1 Viewport table (passing run)

| Viewport | (a) no page error | (b) toolbar buttons in window | (c) Info | (c) Settings | (c) Library | (d) no overflow | (e) no overlap |
|---|---|---|---|---|---|---|---|
| Phone 390x844 (touch) | ok | ok (21 buttons) | ok | ok | ok | ok | ok |
| Tablet 1194x834 (touch) | ok | ok (21 buttons) | ok | ok | ok | ok | ok |
| Desktop 1440x900 | ok | ok (21 buttons) | ok | ok | ok | ok | ok |

### 6.2 Five runs in a row (`node tests/browser-screens.js`)

| Run | Exit | Failures |
|---|---|---|
| 1 | 0 | none |
| 2 | 0 | none |
| 3 | 0 | none |
| 4 | 0 | none |
| 5 | 1 | phone 390x844 (a): `penXY is not defined` |

Four of five runs exited 0. The ticket does not meet the "all five exit 0" bar, because of the app bug below.

### 6.3 FAIL: page error at start-up (check (a), phone and sometimes other sizes)

- **Symptom:** `Uncaught ReferenceError: penXY is not defined`, at `sketch/app/input.js` line 36 (the `pointermove` handler on the canvas).
- **Cause:** `penXY` is defined in `sketch/app/pen-cal.js`, which `index.html` loads after `sketch/app/input.js`. If a pointer event reaches the canvas while the scripts are still loading, the handler calls `penXY` before it exists.
- **Rate:** about 2 failures in 13 baseline runs, in any viewport.
- **Why not fixed here:** the fix is a script-order change in `index.html`, which this ticket may not edit (the lead bumps its cache values), and it is not a CSS fix. It is a one-line move: put `<script src="sketch/app/pen-cal.js?v=...">` before `<script src="sketch/app/input.js?v=...">`.
- **Evidence for the fix:** in a scratch copy with that one move, 8 runs in a row exited 0 with no page error. This is consistent with the cause, but 8 clean runs do not prove it.
- **Owner:** the lead, in `index.html` (script order). The check stays FAIL until that is done. The check was not weakened.

### 6.4 CSS changes

None. No layout check failed for a CSS reason.

### 6.5 Notes for the owner

- The toolbars start minimized, so on a phone Info, Settings and Library are not visible until the collapse button is tapped. This is the designed default (`startMinimized`), so the test opens the toolbars first. The test does not check the minimized state.
- The overflow column (`#lrailMore`, opened by the `+` on a small screen) is hidden by default and is not checked, as the spec limits (b) to visible buttons.
- `tools/test-all.js` will report `tests/browser-screens.js` as not belonging to any sector, which fails the run. The sector list is outside this ticket (the lead adds `browser-screens` to the Browser sector).

## 7. Tests required

- `node tests/browser-screens.js` (the file itself).
- Five runs in a row, all exit 0. Currently not met (see 6.2 and 6.3).

## 8. Acceptance criteria

- The test loads `index.html` at three viewports and prints an ok or FAIL line per check per viewport.
- No check is weakened or removed.
- The test passes five times in a row. **Not yet met**: it depends on the start-up fix in 6.3.

## 9. Completion report

- Test written: `tests/browser-screens.js`.
- No CSS change. No change to `index.html`, `tools/test-all.js`, `docs/test-report/`, `docs/code-map/`, or `docs/conversation-v6.1.md`.
- No new dependency and no `package.json`.
- One app defect found (6.3). It is intermittent, and it is the only reason the five-run bar is not met.
