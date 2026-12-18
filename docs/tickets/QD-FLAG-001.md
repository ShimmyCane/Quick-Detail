# QD-FLAG-001: Count note width changes on this device, for one month

**Version:** not bumped here (the lead bumps the version and cache value at the end)
**Phase:** a temporary flag, open question W-02 (a note with no width). Kept for one month.
**Status:** built, pending review. Review date: **2027-01-16** (30 days after the day it shipped, 2026-12-17).

## 1. Problem being addressed

Open question W-02 asks what a note's width should be when it has none. Before the owner decides, it is useful to know how notes actually get their width in real use: how many are made by dragging their width, how many are made with a tap (so they get the default width), and how often a selected note's width handle is dragged. No such count exists today.

## 2. Expected outcome

- The app counts three things per day: `created-drag`, `created-tap` and `handle`.
- The counts stay on the device, in localStorage under `qd.widthLog`. Nothing is sent anywhere.
- Settings → Drawing shows one line with the last 30 days' totals and the review date.
- The counting never breaks drawing. If localStorage is missing or throws, nothing happens.

## 3. Files or components likely affected

- `sketch/widthlog.js` (new): the pure helper, `SK.WidthLog` (`record`, `summary`, `reviewDate`, `settingsText`).
- `sketch/app/draft.js`: records `created-drag` or `created-tap` where a note is created by the text tool.
- `sketch/app/tools.js`: records `handle` once per width-handle drag (a flag on the drag object).
- `sketch/app/settings.js`: shows the Settings line at the end of the Drawing section.
- `index.html`: loads `sketch/widthlog.js` before the first `sketch/app/` script.
- `tests/width-log.js` (new): the Node test.
- `docs/tickets/QD-FLAG-001.md` (this ticket, new).
- Not touched: `tools/test-all.js`, `docs/conversation-v6.1.md`, `docs/test-report/`, `docs/code-map/`, `sketch/app/changelog.js`.

## 4. Dependencies

- None. No new library and no `package.json`. The test is a plain Node script that loads the real `sketch/widthlog.js` into a `vm` context with a fake localStorage and a fake clock.

## 5. Implementation instructions

1. `record(kind)` adds one to today's count for `kind`. Only the three kinds above are kept; any other value is ignored.
2. `summary(days)` gives the totals per kind for today and the `days - 1` days before it (30 by default), plus `daysWithRecords`, the number of days in that window with any record.
3. Each write keeps today and the 89 days before it (90 days in all) and drops older days.
4. The clock is `SK.WidthLog.clock`, a function that returns a Date. Tests replace it.
5. Every localStorage call is inside a `try`. A missing store, a store that throws, and damaged JSON all leave drawing unaffected.
6. The Settings line is built by `SK.WidthLog.settingsText()` each time the panel opens, so the review date is always 30 days after the day the page runs:
   "Note width changes, last 30 days: N created by drag, N created by tap, N width-handle drags. Kept on this device only; review on DATE."
7. Run `node tests/width-log.js` from the project folder. It prints `ok` or `FAIL` lines and exits 1 on any failure.

## 6. Tests required

`tests/width-log.js` has 22 checks in six groups: record and summary; the 30-day window (a record 31 days old is not counted, nor one 30 days old, and one 29 days old is); the 90-day trim; no localStorage, and a localStorage that throws; damaged stored JSON; and the Settings line text and review date, including the review date following the clock.

## 7. Acceptance criteria

- `node tests/width-log.js` prints 22 `ok` lines and exits 0, also under other time zones.
- Existing browser tests still pass: `tests/drawing-settings.js`, `tests/app-parts.js`, `tests/browser-smoke.js`, `tests/help-toggle.js`, `tests/box-select.js`, `tests/tablet-tools.js`.
- In the page, one tap-made note records one `created-tap`. One width-handle drag with several moves records one `handle`.

## 8. Risks and possible regressions

- **Counts are per device.** They show this device only. Nothing is pooled across devices or users.
- **Clearing site data clears the counts.** This is expected; the data is not kept anywhere else.
- **Only the text tool and the width handle are counted.** Notes made by the AI author path (`sketch/author.js`) are not counted, because they are not made by a tap or a drag.
- **Notes with no width (W-02) are not decided here.** This ticket only counts; the owner decides the rule later.

## 9. Decision at the review date (2027-01-16)

The owner decides, from the counts on the device:

1. Whether notes made by tap, and notes with no width, are common enough to need an automatic width (this answers W-02).
2. Whether the width handle is used enough to keep as it is.
3. Whether to remove the counter and the Settings line. If the answer is yes, remove `sketch/widthlog.js`, its three call sites, its line in `index.html` and `sketch/app/settings.js`, and `tests/width-log.js`, and mark this ticket closed.
4. If the counter is kept, refine this ticket: a new review date, and what to count next.

## Completion report

- **What changed:** added the counter (`sketch/widthlog.js`), its three call sites, the Settings line, the script tag, the Node test and this ticket.
- **Why:** to learn how note widths are set in real use before the owner decides W-02.
- **Files affected:** `sketch/widthlog.js` (new), `sketch/app/draft.js`, `sketch/app/tools.js`, `sketch/app/settings.js`, `index.html` (one script line added, no other `?v=` changed), `tests/width-log.js` (new), `docs/tickets/QD-FLAG-001.md` (new).
- **Tests added:** `tests/width-log.js`, 22 checks.
- **Tests executed:**
  - `node tests/width-log.js`: all 22 pass, exit 0, also under TZ Pacific/Auckland, America/Los_Angeles and UTC.
  - `node tests/drawing-settings.js`, `tests/app-parts.js`, `tests/browser-smoke.js`, `tests/help-toggle.js`, `tests/box-select.js`, `tests/tablet-tools.js`: all pass.
  - A scratch browser check (not committed): the Settings line appears with the review date `2027-01-16`; one tap note records one `created-tap`; a three-move handle drag records one `handle`; no page errors.
- **Known limitations:** the counts are per device; the AI author path is not counted.
