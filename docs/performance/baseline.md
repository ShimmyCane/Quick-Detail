# Performance baseline

These numbers were measured by `tests/browser-perf.js` on the real page (`index.html`) in headless Chromium. Each number is the median of 3 runs. The spread (lowest to highest of the 3 runs) is in brackets.

## Machine and date

| Item | Value |
|---|---|
| Date | 2026-12-17 |
| Node | v22.23.5 |
| CPUs (from node's `os` module) | 4 |
| Browser | Chromium 158.0.8127.88 (headless, from the page's user agent) |
| Operating system | Linux 6.18.44-fc-v2771 |

## Numbers

Details are built from fixed, seeded strokes, notes and dimensions, so every run draws the same content.

| What is measured | Small (20 strokes) | Medium (400 strokes, 5 notes) | Large (3000 strokes, 100 notes, 50 dimensions) |
|---|---|---|---|
| Time to open the detail | 20.4 ms [18.8 to 24.1] | 11.4 ms [9.6 to 17.5] | 49.8 ms [48.8 to 77.6] |
| Time for the save to land (from pen up to the saved record holding the new item) | 412.5 ms [411.6 to 414.6] | 433.5 ms [432.8 to 435.0] | 447.1 ms [439.9 to 458.0] |
| Time to export the PNG (click to the file in the new tab) | 69.4 ms [54.2 to 112.6] | 113.6 ms [113.4 to 114.8] | 399.2 ms [317.1 to 403.7] |
| Time to export the JSON Data file (click to the file in the new tab) | 7.4 ms [4.7 to 15.2] | 11.9 ms [10.1 to 16.4] | 18.8 ms [13.3 to 26.2] |

| What is measured | Value |
|---|---|
| Time to draw one more stroke on the large detail (first pointer move to the redraw after it) | 194.6 ms [180.6 to 195.7] |
| Memory used (JS heap, large detail open) | 9.5 MB [9.5 to 9.5] |

All times are in milliseconds (ms). Memory is in megabytes (MB). The save time is mostly the app's built-in wait: the app waits 400 ms after the last change before it saves, so a save cannot land sooner than that.

## What the numbers mean

These are the speeds this machine and browser gave on the day of the run. They are a reference point, not a target. They show roughly how long each action takes, so a later change that makes one of them much slower can be seen. Compare a later run with this table, and a big change is a question to look at, not a failure. Check first whether the machine, the browser or the test changed before reading the change as a slowdown in the app.

The test never fails on a slow number. It fails only if it cannot measure, or if the app shows a page error.
