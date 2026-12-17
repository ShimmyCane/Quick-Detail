# QD-PERF-001: A performance baseline

**Version:** 6.1 (work on this branch, not yet merged)
**Phase:** 3, Level E, drawing responsiveness
**Status:** done. The test passes 3 runs in a row. The numbers are a baseline, not gates.

## 1. Problem being addressed

Nothing records how long common actions take in Quick Detail. Without a baseline, a later slowdown cannot be seen, and nobody can say whether a change made things faster or slower.

## 2. Expected outcome

- `tests/browser-perf.js` (new): a browser test on the real page (`index.html`), in headless Chromium, with a temporary profile and outside network blocked. It builds three details from fixed, seeded strokes (small 20 strokes; medium 400 strokes and 5 notes; large 3000 strokes, 100 notes and 50 dimensions). It prints one line per number, with its unit: time to open each detail, time for the save to land, time to draw one more stroke on the large detail, time to export the PNG and the JSON Data file for each size, and memory used.
- `docs/performance/baseline.md` (new): the table of medians, the machine, the date, and what the numbers mean. It also states the rule: a later run is compared with this table, and a big change is a question to look at, not a failure.
- The test never fails on a slow number. It fails only if it cannot measure, or if the app shows a page error. It skips with a line when Playwright is missing.

## 3. Files or components affected

- `tests/browser-perf.js` (new).
- `docs/performance/baseline.md` (new).
- `docs/tickets/QD-PERF-001.md` (this ticket, new).

Not touched: `sketch/`, `index.html`, `tools/test-all.js`, `docs/test-report/`, `docs/code-map/`, `docs/conversation-v6.1.md`, `package.json` (none added).

## 4. Dependencies

- Playwright, already used by the other browser tests (found through Node). No new dependency.

## 5. Method notes

- Times are read in the page with `performance.now()`. The export times run from the click to the moment the file is set in the new tab (the app's `showExport` call). The test also checks that a tab opened, and closes it.
- The save time runs from pen up until the IndexedDB record (read with `SK.DB.get`) holds the new item count. It is polled every 20 ms.
- The redraw time runs from the first pointer move of one stroke to the first redraw after it. The redraw function is wrapped to read the time.
- Memory is `performance.memory.usedJSHeapSize`, read once with the large detail open. Chromium gave it, so no WAIT line was printed.
- The content is generated from a fixed seed, not from a recording. Strokes are 3-point lines. Notes are 10 inches wide with one arrow tip. Dimensions are horizontal and 2 to 8 inches long.

## 6. Tests required

Run result, 3 runs (Chromium 158.0.8127.88, Node v22.23.5, 4 CPUs). Every run exited 0 with no page errors.

| Number | Run 1 | Run 2 | Run 3 | Median | Spread (min to max) |
|---|---|---|---|---|---|
| Open detail, small | 24.1 ms | 20.4 ms | 18.8 ms | 20.4 ms | 18.8 to 24.1 ms |
| Open detail, medium | 17.5 ms | 9.6 ms | 11.4 ms | 11.4 ms | 9.6 to 17.5 ms |
| Open detail, large | 77.6 ms | 48.8 ms | 49.8 ms | 49.8 ms | 48.8 to 77.6 ms |
| Save lands, small | 411.6 ms | 414.6 ms | 412.5 ms | 412.5 ms | 411.6 to 414.6 ms |
| Save lands, medium | 433.5 ms | 432.8 ms | 435.0 ms | 433.5 ms | 432.8 to 435.0 ms |
| Save lands, large | 447.1 ms | 439.9 ms | 458.0 ms | 447.1 ms | 439.9 to 458.0 ms |
| Draw one more stroke, large | 195.7 ms | 180.6 ms | 194.6 ms | 194.6 ms | 180.6 to 195.7 ms |
| PNG export, small | 112.6 ms | 69.4 ms | 54.2 ms | 69.4 ms | 54.2 to 112.6 ms |
| PNG export, medium | 113.4 ms | 113.6 ms | 114.8 ms | 113.6 ms | 113.4 to 114.8 ms |
| PNG export, large | 403.7 ms | 317.1 ms | 399.2 ms | 399.2 ms | 317.1 to 403.7 ms |
| JSON Data export, small | 15.2 ms | 7.4 ms | 4.7 ms | 7.4 ms | 4.7 to 15.2 ms |
| JSON Data export, medium | 16.4 ms | 10.1 ms | 11.9 ms | 11.9 ms | 10.1 to 16.4 ms |
| JSON Data export, large | 18.8 ms | 13.3 ms | 26.2 ms | 18.8 ms | 13.3 to 26.2 ms |
| Memory used, large detail open | 9.5 MB | 9.5 MB | 9.5 MB | 9.5 MB | 9.5 MB |

The medians are in `docs/performance/baseline.md`. The save times are mostly the app's 400 ms save delay.
