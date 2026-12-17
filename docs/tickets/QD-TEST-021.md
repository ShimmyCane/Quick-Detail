# QD-TEST-021: Browser test: touch drawing on the real page

**Version:** 5.4 (checked out at 822ec23)
**Phase:** 1.4, touch testing on the real page (headless Chromium through Playwright)
**Status:** done, pending review. No check fails. One WAIT line, for a rule question the owner must decide. No app file changed.

## 1. Problem being addressed

The app is used on an iPad with a finger and a pen. Touch input is handled separately from the mouse in `sketch/app/input.js`: the pen draws, a finger pans once a pen has been seen, two fingers pinch, and a finger in select mode pans on empty sheet (`sketch/app/tools.js`). No test sent touch input to the real page, so none of these rules was checked in a browser. The roadmap asks for touch testing (Phase 1.4). I did not find a roadmap file in the repository, so the phase number is taken from the ticket.

## 2. Expected outcome

`tests/browser-touch.js` (new) loads the real `index.html` in headless Chromium, in a touch-enabled browser context (`hasTouch: true`) with a temporary profile and outside network blocked. It checks:

1. A one-finger drag with the pen tool, before any pen has been used, adds one stroke.
2. A one-finger drag on empty sheet pans and does not draw when no pen is in use. (See section 8: the app draws here, so this is a WAIT.)
3. A pen drag adds one stroke, and the page receives it as pen input.
4. Once a pen is in use, a one-finger drag pans the view by the exact drag distance and draws nothing.
5. A two-finger pinch changes the zoom by the ratio of the finger distances, and draws nothing.
6. The page throws no error.

If touch cannot be simulated, the touch checks print WAIT lines that say the owner must test on an iPad (`docs/checklist.md`, the "Pen and finger on the iPad" line). The pen and page-error checks still run.

## 3. Files or components likely affected

- `tests/browser-touch.js` (new): the Playwright test.
- `docs/tickets/QD-TEST-021.md` (this ticket, new).
- No app file changed. `sketch/`, `index.html`, `sketch/app/changelog.js`, `tools/test-all.js`, `docs/conversation-v6.1.md`, `docs/test-report/` and `docs/code-map/` are untouched.

## 4. Dependencies

- Playwright, already used by `tests/browser-smoke.js` and `tests/tablet-tools.js`. No new dependency and no `package.json`. When Playwright is missing, the test prints a `skip:` line and exits 0.
- Chromium, which Playwright finds on this machine (`/usr/bin/google-chrome` is present).

## 5. Implementation instructions

1. Read the finger and pen rules in `sketch/app/input.js`:
   - `pointerdown` with a touch pointer records the finger. Two fingers at once abort the stroke and start a pinch.
   - A single finger starts a pan only when `penSeen` is true (a pen has been used in this page session; the flag is never cleared) or when playback is open. Otherwise the finger falls through and draws with the current tool.
   - `pointermove` and `pointerup` follow the pan or pinch gesture, or the tool's action.
2. Send touch input with the Chrome DevTools Protocol (`Input.dispatchTouchEvent`), which the browser turns into real touch pointer events. Send pen input with `Input.dispatchMouseEvent` and `pointerType: 'pen'`.
3. Record every `pointerdown` type on the sheet, so the test can tell whether touch really arrived. If it did not, the touch checks print WAIT lines.
4. Each check is worked out by hand:
   - Pan: the view moves by minus the drag distance divided by the zoom. Dragging left 100 px and up 50 px moves `view.x` by 100/z and `view.y` by 50/z (tolerance 1e-6).
   - Pinch: the zoom scales by the ratio of the finger distances (200 px apart to 520 px apart gives 2.6, tolerance 1e-6). The zoom clamp is not reached at this level.
5. Run `node tests/browser-touch.js` from the project folder.

## 6. Tests required

Result on the checked-out code, `node tests/browser-touch.js`, exit 0:

```
ok   app starts
ok   a finger drag with the pen tool adds one stroke (no pen used yet)  stroke
WAIT a one-finger drag on empty sheet pans and does not draw when no pen is in use  the app draws here, because no pen has been seen yet: a finger starts a stroke (sketch/app/input.js). Product rule, not changed; owner to decide.
ok   a pen drag adds one stroke, received as pen input  stroke,stroke
ok   a one-finger drag pans and draws nothing once a pen is in use  view -4.69,-3.28 items 2
ok   a two-finger pinch changes the zoom by the finger distance ratio  zoom 106.67 -> 277.33 (x2.600)
ok   no page errors
pointer types seen: ["touch","pen","touch","touch","touch"]
all passed, 1 WAIT (owner to check on an iPad or decide a rule)
```

Checks for the test itself, all in scratch copies (not in the repository), both deleted afterwards:

- Finger pan disabled (`if (penSeen || pb)` changed to `if (false)` in `sketch/app/input.js`). The pan check fails: `FAIL a one-finger drag pans and draws nothing once a pen is in use`, and the run exits 1.
- Touch treated as unavailable (the touch-arrived flag forced to false). The four touch checks print WAIT lines that name the iPad test in `docs/checklist.md`. The pen and page-error checks still run, and the run exits 0.

## 7. Acceptance criteria

- All checks pass or print WAIT on the current code, with no app change. Met: no FAIL; one WAIT, for the rule question in section 8.
- The test can fail: a disabled finger pan makes the pan check fail. Met.
- The no-touch path prints WAIT lines and keeps the other checks. Met.
- No new dependency, no `package.json`, and the test writes nothing to disk (it uses a fresh browser context). Met.

## 8. Risks and possible regressions

- **The ticket and the app disagree on the no-pen finger case.** The ticket asked for a one-finger drag to pan and not draw "when no pen is in use". The app does the opposite until a pen has been seen: the finger draws (`sketch/app/input.js`, touch branch of `pointerdown`, which checks `penSeen`). Both expectations cannot hold in the same state. The app was not changed, because this is a product rule (how finger and pen interact). The check is kept as a WAIT. Owner decision needed: keep "a finger draws until a pen is used" (the current code), or change it to "a finger always pans" (a product change, not made here).
- **`penSeen` is sticky.** Once a pen has been used in a page session, a finger pans for the rest of that session, even with the pen put down. This is the current rule and the test follows it. It is not checked on a real pen.
- **Simulated, not real, input.** CDP touch is a real browser touch pointer, but it is not an iPad. Safari's touch and pen handling, pen pressure, tilt and palm rejection are not tested here. The owner must still test on an iPad (`docs/checklist.md`).
- **Pen pressure is not sent.** The pen drag sends position only. The app's pen calibration (`sketch/app/pen-cal.js`) is not exercised.
- **Text match is not a check of the drawing itself.** The stroke count and kind are checked, not the stroke's shape.

## 9. Completion report

- **What changed:** added `tests/browser-touch.js` and this ticket. No app file changed.
- **Why:** touch input is handled separately from the mouse, and no test sent touch to the real page.
- **Files affected:** `tests/browser-touch.js` (new), `docs/tickets/QD-TEST-021.md` (new).
- **Tests added:** six checks (section 2), of which five ran and one is a WAIT.
- **Tests executed:**
  - `node tests/browser-touch.js` on the unchanged app: exit 0, output in section 6.
  - Mutation in a scratch copy (finger pan disabled): the pan check fails, exit 1.
  - Touch-unavailable path in a scratch copy: WAIT lines, exit 0.
- **Result:**
  - Pass lines: 6 `ok` lines (`app starts`, the four touch and pen checks that ran, and `no page errors`).
  - Fail lines: none.
  - WAIT lines: 1 (no-pen finger pan, section 8).
- **App code changed:** none. The one mismatch is a product-rule question, so it is a WAIT, not a fix.
- **Notes on the ticket:** `docs/tickets/QD-TEST-002.md` and `tests/detail-reopen.js` are not in this checkout, so the ticket layout follows `docs/tickets/QD-TEST-007.md`. The Playwright pattern follows `tests/browser-smoke.js`.
- **Recommended next:** the owner tests on an iPad (`docs/checklist.md`) and decides the no-pen finger rule (section 8). Then this WAIT can become a check.
