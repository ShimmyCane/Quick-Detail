# QD-TEST-019: Importing a detail from a JSON file: record the gap and test what exists

**Version:** 6.1 (worktree branch, not yet pushed)
**Phase:** 4, portable details (JSON import with validation)
**Status:** done, pending review. The import itself is not built.

## 1. Problem being addressed

The roadmap (`docs/planning/master-roadmap.md`, Phase 4) lists "JSON import with validation", with the rule that the round trip Export → Import → Compare must preserve geometry, annotations, scale and relationships. The app has no path that takes a detail JSON file and makes a detail from it. The gap had to be written down and checked, not skipped.

## 2. Expected outcome

`tests/json-import.js` (Node, no dependency) that:

1. searches the app source for a detail JSON import path and records the exact hits;
2. checks that a damaged or wrong version ZIP (the restore path that does exist, `sketch/versions.js` and `sketch/viewer.js`) is refused with a clear message;
3. checks that a detail's items, placed as a library block, keep their ids and fields;
4. prints one `WAIT:` line: the JSON import of a detail is not built yet, and the owner decides when Phase 4 starts.

No import feature is built.

## 3. Files or components likely affected

- `tests/json-import.js` (new): the test.
- `docs/tickets/QD-TEST-019.md` (new): this ticket.
- No app file changed. `sketch/` is untouched. `tools/test-all.js`, `index.html`, `sketch/app/changelog.js`, `docs/conversation-v6.1.md`, `docs/test-report/` and `docs/code-map/` are untouched.

## 4. Dependencies

None beyond Node. The test loads `sketch/core.js`, `sketch/annot.js`, `sketch/blocks.js` and `sketch/versions.js` the same way `tests/versions.js` and `tests/blocks.js` do.

## 5. Implementation instructions

1. Search with a fixed list of patterns over `sketch/` (no `*.min.*`), `index.html`, `files.html` and `viewer.html`. Print each hit as file, line and text. Record what the search means.
2. Build a valid version ZIP the way `viewer.js` saves one (`SK.versionFiles`, then `SK.makeZip`). Damage copies of it and check each one with `SK.readZip`, then with the two parse steps `viewer.js` `openVersion` runs after it (`JSON.parse` of `state.json` and `manifest.json`). The viewer code is in the page and cannot run in Node, so those two steps are copied into the test.
3. Build a source detail with a stroke, a note with a leader, a dimension and a hatch, each with an id. Place it as a block (`SK.flattenItems`) at the origin and at an offset. Compare ids, kinds and fields. Check the source is not changed. Check that `SK.copyInBlock` (the duplicate route) gives new ids, as designed.
4. Print the `WAIT:` line.

## 6. Tests required

The test is the deliverable. Checks are listed below in the order the test prints them. Run:

    node tests/json-import.js

## 7. Acceptance criteria

- The search runs and its hits are printed exactly.
- The damage checks report what the current code does. Gaps show as `FAIL`, with the real behaviour in the line.
- The block checks pass.
- The `WAIT:` line is printed once.
- No file in the repository is written by the test.

## 8. Risks and possible regressions

- **The search is text matching.** A JSON import written in a different style (for example a new file input built in code) would show up only if it used one of the patterns listed. The patterns were chosen from the app's existing file-reading calls.
- **The viewer steps are copied.** If `viewer.js` `openVersion` changes, the copy in the test must change too.
- **The test exits 1 today** because three damage checks fail (see section 11). This is the expected result on the current code, not a broken test. It is not wired into `tools/test-all.js`, as the rules say.

## 9. Search results

Command: `node tests/json-import.js`, search section (exact output):

```
--- search of sketch/, index.html, files.html, viewer.html (excluding *.min.*) ---
search: file picker (showOpenFilePicker) - 0 line(s)
search: file input (type="file") - 1 line(s)
  index.html:139: <input type="file" id="imageFile" accept="image/*" hidden>
search: file reading (FileReader, readAsText) - 0 line(s)
search: import (word) - 8 line(s)
  sketch/app/changelog.js:47: ['7 Nov', 'Open from the Detail Library: a link with #import=<id> opens that cloud copy here, its picture as the background (never printed)'],
  sketch/app/cloud-ui.js:246: // Opens a cloud copy named by an id, as a link does: index.html#import=<id>. A copy made in the Detail Library
  sketch/app/cloud-ui.js:248: function importCloudLink(localId) {
  sketch/app/cloud-ui.js:267: // Reads index.html#import=<id> once at startup, then clears it from the address bar.
  sketch/app/cloud-ui.js:268: function importFromHash() {
  sketch/app/cloud-ui.js:269: var m = /^#import=(.+)$/.exec(location.hash || '');
  sketch/app/cloud-ui.js:273: return importCloudLink(id);
  sketch/app/start.js:31: .then(function () { return importFromHash(); })
search: restore (word) - 33 line(s)
  sketch/app/bin.js:7: // Delete from the library. The detail goes to the recycle bin, where it can be restored until the bin is emptied.
  sketch/app/bin.js:15: confirmBin('recycle bin', 'Its recordings go with it. You can restore it from Library → Recycle bin until you empty the bin.', d, go);
  sketch/app/bin.js:53: function restoreDetail(d) {
  sketch/app/bin.js:57: toast('Restored "' + d.name + '".');
  sketch/app/bin.js:59: }).catch(function (e) { fail(e, 'Could not restore: '); });
  sketch/app/bin.js:87: ? gone.length + (gone.length === 1 ? ' detail' : ' details') + ' in the bin. Restore them, or empty the bin to delete them for good.'
  sketch/app/bin.js:96: el('button', { class: 'btn', text: 'Restore', on: { click: function () { restoreDetail(d); } } }),
  sketch/app/changelog.js:77: ['31 Oct', 'Cloud recycle bin: × on each cloud card moves it to the bin, where it can be restored or deleted for good. The local copy stays'],
  sketch/app/changes.js:57: // Replaces every item at once, as one undo step (draw order, restore, copy in).
  sketch/app/cloud-ui.js:180: confirmBin('cloud recycle bin', 'Its recordings go with it. You can restore it from Library → Recycle bin until you empty the cloud bin. The copy in this browser stays.', d, go);
  sketch/app/cloud-ui.js:205: el('p', { class: 'muted', text: rows.length + (rows.length === 1 ? ' detail' : ' details') + ' in the cloud bin. Restore them, or delete them for good from the cloud.' }),
  sketch/app/cloud-ui.js:213: el('button', { class: 'btn', text: 'Restore', on: { click: function () {
  sketch/app/cloud-ui.js:214: SK.Cloud.restore(r.id).then(function () {
  sketch/app/cloud-ui.js:215: toast('Restored "' + r.name + '" from the cloud bin.');
  sketch/app/cloud-ui.js:218: }).catch(function (e) { fail(e, 'Could not restore: '); });
  sketch/app/details.js:118: SK.LiveFile.restore(d.id).then(function (live) { if (live && detail === d) writeLive(d.id); });
  sketch/app/log.js:160: el('button', { class: 'chip', text: 'Restore', on: { click: function (e) {
  sketch/app/log.js:164: toast('Restored. Undo to go back.');
  sketch/cloud.js:252: restore: function (id) {
  sketch/core.js:18: //   { t, type: 'replace', items }    the whole sheet swapped (clear, restore, undo of a restore)
  sketch/livefile.js:37: restore: function (id) {
  sketch/paint.js:231: c.restore();
  sketch/paint.js:316: c.restore();
  sketch/versions.js:2: //   state.json     the editable drawing at each restore point of every lane, and the copies of the sources its blocks use
  sketch/versions.js:4: //   points/<lane>-<step>.png   one transparent PNG per restore point, for looking at it outside the app
  sketch/versions.js:149: // ---- restore points: the state of each lane at each fork it has, and at its end ----
  sketch/viewer.js:454: // ---- cloud versions: a save is one ZIP with the editable state, a transparent PNG per restore point, and the copies
  sketch/viewer.js:477: // Every restore point of every lane, with its items and its picture.
  sketch/viewer.js:592: // A saved version, shown from its ZIP: each lane's restore points as pictures, and the copies of its sources.
  sketch/viewer.js:636: if (!here) kids.push(el('button', { class: 'chip', type: 'button', text: 'Restore the copy here', on: { click: function () { restoreCopy(id, e); } } }
  sketch/viewer.js:658: function restoreCopy(id, e) {
  sketch/viewer.js:661: SK.DB.put('details', d).then(function () { toast('Restored "' + e.name + '" here.'); openVersions(); })
  sketch/viewer.js:662: .catch(function (err) { toast('Could not restore: ' + (err && err.message ? err.message : err)); });
search: open file (words) - 1 line(s)
  sketch/app/settings.js:209: el('button', { class: 'btn', text: 'Open files', on: { click: function () { window.open('files.html', '_blank', 'noopener'); } } })
search: JSON paste into a detail (drawFromSpec) - 3 line(s)
  sketch/app/panels.js:108: function drawFromSpec(spec) {
  sketch/app/panels.js:130: drawFromSpec(box.value).then(function (d) { toast('Drawn: ' + d.name + '.'); });
  sketch/app/start.js:39: window.QuickDetail = { draw: drawFromSpec };
search: exported detail JSON tag (wall-sketch) - 3 line(s)
  sketch/analyze.js:187: format: 'wall-sketch/metadata-1',
  sketch/analyze.js:208: format: 'wall-sketch/scene-1',
  sketch/app/export.js:163: app: 'wall-sketch',
search: version ZIP reader (readZip) - 2 line(s)
  sketch/versions.js:90: SK.readZip = function (bytes) {
  sketch/viewer.js:599: var files = SK.readZip(new Uint8Array(ab));
finding: file inputs or pickers for a JSON file: 0 (other file inputs: index.html:139: <input type="file" id="imageFile" accept="image/*" hidden>)
finding: a detail JSON file import path: NOT FOUND. The only JSON entry is the paste box (drawFromSpec); the only file input accepts images.
```

What the search found:

- **No file picker, file input or file reader reads a detail JSON.** The only file input is `index.html:139` (`imageFile`, `accept="image/*"`). `showOpenFilePicker` and `FileReader`/`readAsText` have no hits in the app.
- **The paste box is the nearest thing.** `sketch/app/panels.js` (`drawBox`, under the "JSON" section of the right panel) takes a pasted drawing spec, passes it to `drawFromSpec` (line 108), and `SK.authorDetail` (`sketch/author.js`) checks it. Errors start with "Drawing spec:". This takes a hand-written spec (name, scale, tags, items such as `line`, `rect`, `note`), not a file, and not the export format. `window.QuickDetail.draw` (`sketch/app/start.js:39`) is the same route.
- **The export format has no reader.** `sketch/app/export.js:163` writes `app: 'wall-sketch'`, `version: 3`, `detail` and `recordings` (Info → Data). Nothing reads that format back. The other `wall-sketch/...` tags are the metadata and scene files in `sketch/analyze.js`.
- **The `#import=<id>` link is not a file import.** `sketch/app/cloud-ui.js:268` opens a cloud copy by its id, from the Detail Library.
- **The only file that is read back is a version ZIP.** `SK.readZip` (`sketch/versions.js:90`) is called once, from `viewer.js:599` (`openVersion`). Restore hits are the recycle bin and "Restore the copy here" in the version viewer; none reads a file from disk.
- **`sketch/livefile.js` writes a JSON file** (the live file, `showSaveFilePicker`). It is a write, not a read.

## 10. Test results

Command: `node tests/json-import.js`, exit code 1. Full output without the search section:

```
finding: file inputs or pickers for a JSON file: 0 (other file inputs: index.html:139: <input type="file" id="imageFile" accept="image/*" hidden>)
finding: a detail JSON file import path: NOT FOUND. The only JSON entry is the paste box (drawFromSpec); the only file input accepts images.
ok   a good version ZIP reads back (baseline)
ok   an empty file is refused: "Not a version file"  Not a version file: no directory in the ZIP.
ok   a JSON file given as a version is refused: "Not a version file"  Not a version file: no directory in the ZIP.
ok   a half-downloaded (truncated) version is refused: "Not a version file"  Not a version file: no directory in the ZIP.
ok   a version cut short at the end is refused: "Not a version file"  Not a version file: no directory in the ZIP.
ok   a version with a damaged directory entry is refused with a clear message  Not a version file: bad directory entry.
ok   a version with a compressed entry is refused with a clear message  Not a version file: "state.json" is compressed.
FAIL a version whose stored file was changed (CRC mismatch) is refused with a clear message  accepted (no error)
FAIL a ZIP that is not a version (no state.json) is refused, naming the missing file  accepted (no error)
FAIL a version whose state.json is not JSON is refused, naming state.json  Unexpected token 'h', "this is not json" is not valid JSON
ok   a block at the origin draws the source items with the same ids  s-1,n-1,d-1,h-1
ok   a block at the origin keeps every field of each item
ok   a moved block keeps the ids of the source items
ok   a moved block keeps the kind and non-position fields (text, pen, weight, size, orient)
ok   a moved block moves the geometry by the offset
ok   the source detail is not changed by placing a block
ok   the duplicate route (copyInBlock) gives every copy a new id, by design  new-1,new-2,new-3,new-4
3 failed
WAIT: the JSON import of a detail is not built yet, the owner decides when Phase 4 starts.
```

## 11. Completion report

- **What changed:** added `tests/json-import.js` and this ticket. No app file changed.
- **Why:** Phase 4 lists JSON import with validation. The app has no detail JSON import, so the gap is recorded and the parts that exist are tested.
- **Files affected:** `tests/json-import.js` (new), `docs/tickets/QD-TEST-019.md` (new).
- **Tests added:** search (9 patterns, exact hits printed); 10 version ZIP checks; 7 library block checks; the WAIT line.
- **Tests executed:** `node tests/json-import.js` on the current code.
- **Results:** 14 checks passed, 3 failed, and the WAIT line was printed once. Exit code 1.
- **Gaps found by the failures** (real behaviour of the current code, not changed here):
  1. `SK.readZip` does not check the CRC-32 that the ZIP stores for each file. A changed byte inside `state.json` is accepted without error. The change is silent.
  2. A valid ZIP without `state.json` is accepted by `SK.readZip`, with no error. The test checks this at `readZip` alone. In the viewer the next step decodes the missing file as an empty string (`TextDecoder.decode(undefined)` gives `""` in Node, checked), so `JSON.parse` reports "Unexpected end of JSON input". That message does not name the file. The page itself was not run in a browser, so this is from the code path, not from a screen.
  3. A `state.json` that is not JSON gives the raw `JSON.parse` message ("Unexpected token 'h' ..."). The viewer shows it as "Could not open the version: ...". It names no file.
- **Known limitations:** the search is text matching; the viewer steps are copied into the test; the page path (`openVersion`) was not run in a browser; the roadmap was read from the main checkout because this worktree's branch does not contain `docs/planning/` or `docs/tickets/`.
- **Decision for the owner:** whether and when Phase 4 starts, including the JSON import with validation. The WAIT line is the reminder.
- **Recommended next ticket:** none is started here. If the owner starts Phase 4, a ticket for the detail JSON import (file in, validated, round trip with QD-TEST-002's fixture) comes first. The three version gaps above are small fixes that could go in a separate ticket.
