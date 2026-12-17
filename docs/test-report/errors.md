# Test errors

Run: 2026-12-17T16:59:43.780Z

Result: FAILED, 50 of 57 test files passed.

## repeat-runs (Interface and help)

- Status: FAILED — exit code 1
- To run it alone: `node tests/repeat-runs.js`
- To see only this file through the runner: `node tools/test-all.js --only repeat-runs`

Key lines:

```
FAIL tests/browser-text-dims.js: the two runs differ. run 1: exit 1, ok 9, FAIL 1, WAIT 0, skip 0; run 2: exit 0, ok 13, FAIL 0, WAIT 0, skip 0 (line types first differ at line 2: FAIL vs ok)
```

Last lines of output:

```
      run 2 printed: WAIT: the JSON import of a detail is not built yet, the owner decides when Phase 4 starts.
ok   tests/lanes.js: same result in both runs (exit 0, ok 39, FAIL 0, WAIT 0, skip 0)
ok   tests/library-cloud.js: same result in both runs (exit 0, ok 8, FAIL 0, WAIT 0, skip 0)
ok   tests/line-readout.js: same result in both runs (exit 0, ok 5, FAIL 0, WAIT 0, skip 0)
ok   tests/livefile.js: same result in both runs (exit 0, ok 21, FAIL 0, WAIT 0, skip 0)
ok   tests/migrate-details.js: same result in both runs (exit 0, ok 19, FAIL 0, WAIT 0, skip 0)
WAIT tests/object-creation.js: same result in both runs, but the test reports waiting: a note and a dim keep a size other than the paper size through the parallel  the parallel spec does not write text_scale, so a note sized 2x comes back at paper size (0.0938 in, not 0.1875). The owner must decide whether the saved parallel spec carries size (a format change).
      run 1 printed: WAIT a note and a dim keep a size other than the paper size through the parallel  the parallel spec does not write text_scale, so a note sized 2x comes back at paper size (0.0938 in, not 0.1875). The owner must decide whether the saved parallel spec carries size (a format change).
      run 2 printed: WAIT a note and a dim keep a size other than the paper size through the parallel  the parallel spec does not write text_scale, so a note sized 2x comes back at paper size (0.0938 in, not 0.1875). The owner must decide whether the saved parallel spec carries size (a format change).
WAIT tests/object-references.js: same result in both runs, but the test reports waiting: E5 a loop already in stored data is reported to the user  No code reports a loop found in stored data: flattenItems (sketch/blocks.js) and embedsOf (sketch/versions.js) drop it silently. Showing it needs a new message, which is a product choice for the owner.
      run 1 printed: WAIT E5 a loop already in stored data is reported to the user  No code reports a loop found in stored data: flattenItems (sketch/blocks.js) and embedsOf (sketch/versions.js) drop it silently. Showing it needs a new message, which is a product choice for the owner. | WAIT F4 the app shows the changed and missing flags to the user  SK.embedFlags has no caller in the app. The saved-version list (sketch/viewer.js, about line 627) shows only "on this device" or "not on this device". Showing changed copies is a product choice for the owner.
      run 2 printed: WAIT E5 a loop already in stored data is reported to the user  No code reports a loop found in stored data: flattenItems (sketch/blocks.js) and embedsOf (sketch/versions.js) drop it silently. Showing it needs a new message, which is a product choice for the owner. | WAIT F4 the app shows the changed and missing flags to the user  SK.embedFlags has no caller in the app. The saved-version list (sketch/viewer.js, about line 627) shows only "on this device" or "not on this device". Showing changed copies is a product choice for the owner.
ok   tests/parallel.js: same result in both runs (exit 0, ok 12, FAIL 0, WAIT 0, skip 0)
ok   tests/pen-calibration-ui.js: same result in both runs (exit 0, ok 8, FAIL 0, WAIT 0, skip 0)
ok   tests/pen-calibration.js: same result in both runs (exit 0, ok 14, FAIL 0, WAIT 0, skip 0)
ok   tests/playback-bar.js: same result in both runs (exit 0, ok 13, FAIL 0, WAIT 0, skip 0)
ok   tests/playback-events.js: same result in both runs (exit 0, ok 43, FAIL 0, WAIT 0, skip 0)
WAIT tests/regression-index.js: same result in both runs, but the test reports waiting: W-01  a note and a dim keep a size other than the paper size through the parallel  [tests/object-creation.js, waiting on the owner]
      run 1 printed: WAIT  W-01  a note and a dim keep a size other than the paper size through the parallel  [tests/object-creation.js, waiting on the owner] | WAIT  W-02  a note with no width gets an automatic width  [tests/annotation.js, waiting on the owner] | WAIT  W-05  E5 a loop already in stored data is reported to the user  [tests/object-references.js, waiting on the owner] | WAIT  W-06  F4 the app shows the changed and missing flags to the user  [tests/object-references.js, waiting on the owner] | WAIT  W-07  the JSON import of a detail is not built yet  [tests/json-import.js, waiting on the owner] | WAIT  W-08  the owner must run docs/checklists/cloud-sync.md by hand  [tests/cloud-sync-manual.js, waiting on the owner]
      run 2 printed: WAIT  W-01  a note and a dim keep a size other than the paper size through the parallel  [tests/object-creation.js, waiting on the owner] | WAIT  W-02  a note with no width gets an automatic width  [tests/annotation.js, waiting on the owner] | WAIT  W-05  E5 a loop already in stored data is reported to the user  [tests/object-references.js, waiting on the owner] | WAIT  W-06  F4 the app shows the changed and missing flags to the user  [tests/object-references.js, waiting on the owner] | WAIT  W-07  the JSON import of a detail is not built yet  [tests/json-import.js, waiting on the owner] | WAIT  W-08  the owner must run docs/checklists/cloud-sync.md by hand  [tests/cloud-sync-manual.js, waiting on the owner]
ok   tests/save-recovery.js: same result in both runs (exit 0, ok 12, FAIL 0, WAIT 0, skip 0)
ok   tests/serialization.js: same result in both runs (exit 0, ok 34, FAIL 0, WAIT 0, skip 0)
ok   tests/sketch.js: same result in both runs (exit 0, ok 74, FAIL 0, WAIT 0, skip 0)
ok   tests/sketchy-line.js: same result in both runs (exit 0, ok 9, FAIL 0, WAIT 0, skip 0)
ok   tests/snapshots-branches.js: same result in both runs (exit 0, ok 33, FAIL 0, WAIT 0, skip 0)
ok   tests/stroke-arc.js: same result in both runs (exit 0, ok 6, FAIL 0, WAIT 0, skip 0)
ok   tests/tablet-tools.js: same result in both runs (exit 0, ok 27, FAIL 0, WAIT 0, skip 0)
ok   tests/testing-guide.js: same result in both runs (exit 0, ok 35, FAIL 0, WAIT 0, skip 0)
ok   tests/undo-redo.js: same result in both runs (exit 0, ok 44, FAIL 0, WAIT 0, skip 0)
ok   tests/units-scale.js: same result in both runs (exit 0, ok 148, FAIL 0, WAIT 0, skip 0)
ok   tests/unknown-fields.js: same result in both runs (exit 0, ok 12, FAIL 0, WAIT 0, skip 0)
ok   tests/version-log.js: same result in both runs (exit 0, ok 13, FAIL 0, WAIT 0, skip 0)
ok   tests/version-old-format.js: same result in both runs (exit 0, ok 6, FAIL 0, WAIT 0, skip 0)
ok   tests/versions.js: same result in both runs (exit 0, ok 19, FAIL 0, WAIT 0, skip 0)
ok   tests/width-log.js: same result in both runs (exit 0, ok 22, FAIL 0, WAIT 0, skip 0)
ok   leftover: no repository file was added, changed or deleted by the tests

files that differed between runs: tests/browser-text-dims.js
time taken: 161 s for 56 files, 2 runs each
repeat runs: 56 files, 2 runs each: 49 same, 1 differ (6 WAIT, 1 FAIL), 0 repository files left behind — RUN FAILED
```
