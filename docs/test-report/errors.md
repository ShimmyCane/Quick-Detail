# Test errors

Run: 2026-12-17T03:04:59.081Z

Result: FAILED, 29 of 32 test files passed.

## livefile (Saving, versions and cloud)

- Status: FAILED — exit code 1
- To run it alone: `node tests/livefile.js`
- To see only this file through the runner: `node tools/test-all.js --only livefile`

Key lines:

```
FAIL (2) writes requested in order land in order  second,first
FAIL (2) the file ends with the last text requested  "first"
FAIL (4) choose() without the API does not throw  threw synchronously: root.showSaveFilePicker is not a function
```

Last lines of output:

```
ok   (1) a shorter write leaves only the new text  "short"
ok   (1) a longer write after a shorter one leaves only the new text  "a longer third version of the detail text"
ok   (1) the writable is opened without keepExistingData  [null,null,null]
FAIL (2) writes requested in order land in order  second,first
FAIL (2) the file ends with the last text requested  "first"
ok   (3) a failed write is reported to the caller  rejected: disk full
ok   (3) the file keeps its last good text after a failed write  "good one"
ok   (3) a later write after a failed write succeeds  resolved "good two"
ok   (3) a failure to open the file is reported to the caller  rejected: create refused
ok   (3) a failure to close (save) the file is reported to the caller  rejected: close failed
ok   (3) writes succeed again after the open and close failures  resolved "good three"
ok   (4) supported() is false without the File System Access API
FAIL (4) choose() without the API does not throw  threw synchronously: root.showSaveFilePicker is not a function
ok   (4) write() for a detail with no file does not throw
ok   (4) restore() with nothing saved resolves to false  false
ok   (5) each detail reports its own linked file name
ok   (5) writes go to their own detail's file  A-2 / B-1
ok   (5) each handle is saved under its own detail id
ok   (5) stopping one detail leaves the other linked
ok   (5) stopping one detail removes only its saved handle
ok   (5) after stop, the other detail still writes and the stopped one does not  A-2 / B-2
```

## save-recovery (Saving, versions and cloud)

- Status: FAILED — exit code 1
- To run it alone: `node tests/save-recovery.js`
- To see only this file through the runner: `node tools/test-all.js --only save-recovery`

Key lines:

```
FAIL (b) first write fails: before any reload, the details record and its parallel come from the same save  mismatched in the store until the next open
FAIL (b) second write fails: before any reload, the details record and its parallel come from the same save  mismatched in the store until the next open
FAIL (c) second write fails: its items match the last successful save  opened items differ from version 1
ok   no page errors during the run
```

Last lines of output:

```
ok   baseline: version 1 is stored before any failure
info first write: the save reported  simulated write failure on details
info first write, before reload: details items  ["stroke","note \"Version one note\""]
info first write, before reload: parallel items  ["stroke","note \"Version two note\"","stroke"]
FAIL (b) first write fails: before any reload, the details record and its parallel come from the same save  mismatched in the store until the next open
info first write: stored details items  ["stroke","note \"Version one note\""]
info first write: stored parallel items  ["stroke","note \"Version one note\""]
ok   (a) first write fails: the stored details record is exactly as the last successful save left it
ok   (b) first write fails: the stored details record and its parallel come from the same save
ok   (c) first write fails: the detail can be opened in the app
ok   (c) first write fails: its items match the last successful save
ok   baseline: version 1 of the second detail is stored before any failure
info second write: the save reported  simulated write failure on parallels
info second write, before reload: details items  ["stroke","note \"Version two note\"","stroke"]
info second write, before reload: parallel items  ["stroke","note \"Version one note\""]
FAIL (b) second write fails: before any reload, the details record and its parallel come from the same save  mismatched in the store until the next open
info second write: stored details items  ["stroke","note \"Version two note\"","stroke"]
info second write: stored parallel items  ["stroke","note \"Version two note\"","stroke"]
ok   (b) second write fails: the stored details record and its parallel come from the same save
ok   (c) second write fails: the detail can be opened in the app
FAIL (c) second write fails: its items match the last successful save  opened items differ from version 1
ok   no page errors during the run
3 check(s) failed
```

## export-files (Export and GIF)

- Status: FAILED — exit code 1
- To run it alone: `node tests/export-files.js`
- To see only this file through the runner: `node tools/test-all.js --only export-files`

Key lines:

```
FAIL metadataPreview: an unnamed detail is "Untitled detail", as on the sheet  actual: " at 3\"=1'-0\". Contains 1 line, 1 note. Tags: door, line, note, membrane, sill."
```

Last lines of output:

```
ok   PNG: the picture is a PNG
ok   PNG: the sheet holds the visible items in order  w1,n1
ok   PNG: opens in the tab it was given
ok   PNG: an unnamed detail is exported as detail.png
ok   PNG: punctuation in the name is removed from the file name  wall-roof-junction-2.png
ok   PNG: nothing to export says so, with no file and no tab  ["Nothing to export yet."]
ok   JPEG: picture and sidecar names  sill-at-door.jpg,sill-at-door.metadata.json
ok   JPEG: the sheet has a white paper (not transparent)
ok   JPEG: picture and sidecar go to different tabs
ok   JPEG: picture and sidecar types
ok   JPEG: the picture carries the same metadata as the sidecar
ok   JPEG: a small detail is not marked truncated
ok   JPEG: sidecar is indented by one space
ok   JPEG: an unnamed detail gives detail.jpg and detail.metadata.json  detail.jpg,detail.metadata.json
ok   JPEG slim: the picture says it is truncated
ok   JPEG slim: each element keeps only type, label and tags  ["type","label","tags"]
ok   JPEG slim: the sidecar keeps every element
ok   series: one image per scene, named sill-at-door-scene-01.jpg to sill-at-door-scene-10.jpg  sill-at-door-scene-01.jpg,sill-at-door-scene-02.jpg,sill-at-door-scene-03.jpg,sill-at-door-scene-04.jpg,sill-at-door-scene-05.jpg,sill-at-door-scene-06.jpg,sill-at-door-scene-07.jpg,sill-at-door-scene-08.jpg,sill-at-door-scene-09.jpg,sill-at-door-scene-10.jpg
ok   series: each scene has a sidecar beside it
ok   series: toast says how many images  Exporting 10 images, each in its own tab. Allow pop-ups for this page if the browser asks.
ok   series: the first picture holds scene 1 metadata  {"index":1,"at":0,"end":500,"marked":true,"said":"","tags":[]}
ok   series: scene metadata names the detail
ok   series: no scenes says so, with no file  ["No scenes to export yet."]
ok   data: file name is the slug, .json  sill-at-door.json
ok   data: top-level keys  ["app","detail","exported","recordings","version"]
ok   data: app name and version
ok   data: exported is an ISO time  2026-12-17T03:04:54.487Z
ok   data: the detail is written as it is
ok   data: one recording with its id and start time  "1970-01-01T00:00:01.000Z"
ok   data: recording facts (duration, scale, audio)
ok   data: recording has the scenes from the log  scenes=10
ok   data: recording keeps its events
ok   parallel: saves first, then reads the stored parallel of this detail
ok   parallel: file name is the slug, .parallel.json  sill-at-door.parallel.json
ok   parallel: the stored parallel is written exactly as stored
ok   tag: toast counts the elements  Tagged 2 elements.
ok   tag: stroke gets its tags and label  {"analyzed":1797476694493,"label":"line 10\"","said":[],"tags":["line"],"why":null}
ok   tag: note gets its drawn and spoken tags  ["note","membrane","sill"]
ok   tag: items keep their ids and shapes
1 failed
```
