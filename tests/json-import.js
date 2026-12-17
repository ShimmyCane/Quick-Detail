// Node tests for JSON import, as far as it exists. Run from the project folder:  node tests/json-import.js
// (1) Searches the app source for a path that imports a detail from a JSON file, and prints the hits.
// (2) Checks that a damaged or wrong version ZIP is refused with a clear message (the restore path in sketch/versions.js).
// (3) Checks that a detail's items, placed as a library block, keep their ids and fields.
// (4) Prints one WAIT line: the JSON import of a detail is not built yet; the owner decides when Phase 4 starts.
// Reads files only. Writes nothing.
'use strict';
var fs = require('fs');
var path = require('path');
var ROOT = path.join(__dirname, '..');
require('../sketch/core.js');
require('../sketch/annot.js');
require('../sketch/blocks.js');
require('../sketch/versions.js');
var SK = globalThis.SK;
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
var enc = new TextEncoder();
var dec = new TextDecoder();

// ---- (1) search the app source ----
function walk(dir, out) {
  fs.readdirSync(dir, { withFileTypes: true }).forEach(function (e) {
    var p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p, out); }
    else if (/\.(js|html)$/.test(e.name) && !/\.min\./.test(e.name) && p !== __filename) out.push(p);
  });
  return out;
}
var sources = walk(path.join(ROOT, 'sketch'), []).concat(['index.html', 'files.html', 'viewer.html'].map(function (f) { return path.join(ROOT, f); }));
var searches = [
  ['file picker (showOpenFilePicker)', /showOpenFilePicker/],
  ['file input (type="file")', /type=["']file["']/],
  ['file reading (FileReader, readAsText)', /FileReader|readAsText/],
  ['import (word)', /import/i],
  ['restore (word)', /restore/i],
  ['open file (words)', /open file|openFile/i],
  ['JSON paste into a detail (drawFromSpec)', /drawFromSpec/],
  ['exported detail JSON tag (wall-sketch)', /wall-sketch/],
  ['version ZIP reader (readZip)', /readZip/]
];
console.log('--- search of sketch/, index.html, files.html, viewer.html (excluding *.min.*) ---');
var hitsBy = {};
searches.forEach(function (s) {
  var hits = [];
  sources.forEach(function (file) {
    fs.readFileSync(file, 'utf8').split('\n').forEach(function (line, i) {
      if (s[1].test(line)) hits.push(path.relative(ROOT, file) + ':' + (i + 1) + ': ' + line.trim().slice(0, 150));
    });
  });
  hitsBy[s[0]] = hits;
  console.log('search: ' + s[0] + ' - ' + hits.length + ' line(s)');
  hits.forEach(function (h) { console.log('  ' + h); });
});
// What the search means. These are findings, not pass/fail checks: the import is not built yet (see the WAIT line).
var fileHits = hitsBy['file input (type="file")'].concat(hitsBy['file picker (showOpenFilePicker)']);
var jsonFileHits = fileHits.filter(function (h) { return /json/i.test(h); });
console.log('finding: file inputs or pickers for a JSON file: ' + jsonFileHits.length + (fileHits.length ? ' (other file inputs: ' + fileHits.join(' | ') + ')' : ''));
console.log('finding: a detail JSON file import path: ' + (jsonFileHits.length ? 'present' : 'NOT FOUND. The only JSON entry is the paste box (drawFromSpec); the only file input accepts images.'));

// ---- (2) damaged or wrong version ZIP refused with a clear message ----
// A small valid version, built the way sketch/viewer.js saves one.
var made = SK.versionFiles({
  version: 1, now: 0, rootId: 'd1',
  lanes: [{ id: 'd1', label: '0', parentId: null, fork: null, name: 'Sill', points: [{ step: 1, kind: 'end', file: 'points/0-1.png', scale: '3"=1\'-0"', items: [{ id: 's-1', kind: 'stroke', w: 0.1, pts: [[0, 0, 0.5, 0], [2, 0, 0.5, 100]] }] }] }],
  embeds: {}
});
var good = SK.makeZip([
  { name: 'state.json', data: made['state.json'] },
  { name: 'manifest.json', data: made['manifest.json'] },
  { name: 'points/0-1.png', data: new Uint8Array([137, 80, 78, 71]) }
]);
var goodBack = SK.readZip(good);
check('a good version ZIP reads back (baseline)', dec.decode(goodBack['state.json']) === dec.decode(made['state.json']));

// The restore path in sketch/viewer.js (openVersion) does these two steps after readZip. Same steps here.
function openLikeViewer(bytes) {
  var files = SK.readZip(bytes);
  var state = JSON.parse(dec.decode(files['state.json']));
  var manifest = JSON.parse(dec.decode(files['manifest.json']));
  return { state: state, manifest: manifest };
}
function refused(fn, pattern) {
  try { fn(); return { ok: false, msg: 'accepted (no error)' }; }
  catch (e) { return { ok: pattern.test(e.message), msg: e.message }; }
}
function eocdAt(bytes) {
  var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (var i = bytes.length - 22; i >= 0; i--) if (dv.getUint32(i, true) === 0x06054b50) return i;
  return -1;
}

var r;
r = refused(function () { SK.readZip(enc.encode('')); }, /Not a version file/);
check('an empty file is refused: "Not a version file"', r.ok, r.msg);

r = refused(function () { SK.readZip(enc.encode('{"schema":"quick-detail/version-1","lanes":[]}')); }, /Not a version file/);
check('a JSON file given as a version is refused: "Not a version file"', r.ok, r.msg);

r = refused(function () { SK.readZip(good.slice(0, Math.floor(good.length / 2))); }, /Not a version file/);
check('a half-downloaded (truncated) version is refused: "Not a version file"', r.ok, r.msg);

r = refused(function () { SK.readZip(good.slice(0, good.length - 10)); }, /Not a version file/);
check('a version cut short at the end is refused: "Not a version file"', r.ok, r.msg);

// The central directory starts where the end record says (its offset field).
var cdAt = new DataView(good.buffer, good.byteOffset, good.byteLength).getUint32(eocdAt(good) + 16, true);
var broken = good.slice();
broken[cdAt] = 0;
r = refused(function () { SK.readZip(broken); }, /Not a version file: bad directory entry/);
check('a version with a damaged directory entry is refused with a clear message', r.ok, r.msg);

var packed = good.slice();
packed[cdAt + 10] = 8;   // method 8 = deflated, which this reader does not handle
r = refused(function () { SK.readZip(packed); }, /Not a version file: ".*" is compressed/);
check('a version with a compressed entry is refused with a clear message', r.ok, r.msg);

// A byte changed inside a stored file. The ZIP keeps a CRC-32 for each file; readZip does not check it.
var altered = good.slice();
var idx = dec.decode(altered).indexOf('"Sill"');
if (idx >= 0) altered[idx + 1] = 0x78;   // change "S" to "x" inside the stored state.json; the length does not change
r = refused(function () { SK.readZip(altered); }, /CRC|changed|damaged/);
check('a version whose stored file was changed (CRC mismatch) is refused with a clear message', idx >= 0 && r.ok, r.msg + (idx >= 0 ? '' : ' [test could not find "Sill"]'));

// A valid ZIP that is not a version: a file of another kind, with no state.json.
var notVersion = SK.makeZip([{ name: 'notes.txt', data: enc.encode('just a text file in a zip') }]);
r = refused(function () { SK.readZip(notVersion); }, /state\.json/);
check('a ZIP that is not a version (no state.json) is refused, naming the missing file', r.ok, r.msg);

// A version whose state.json is not JSON. The viewer then parses it.
var badState = SK.makeZip([
  { name: 'state.json', data: enc.encode('this is not json') },
  { name: 'manifest.json', data: made['manifest.json'] }
]);
r = refused(function () { openLikeViewer(badState); }, /state\.json/);
check('a version whose state.json is not JSON is refused, naming state.json', r.ok, r.msg);

// ---- (3) a detail's items, placed as a library block, keep their ids and fields ----
var source = {
  id: 'src1', name: 'Sill detail', scale: '3"=1\'-0"',
  items: [
    { id: 's-1', kind: 'stroke', w: 0.1, pen: 'ink', pts: [[0, 0, 0.5, 0], [2, 1, 0.6, 50]] },
    { id: 'n-1', kind: 'note', text: 'Concrete sill', at: [1, 1], width: 2, height: null, size: 0.1, justify: 'left', leaders: [{ id: 'ld-1', tip: [1, 2], bends: [], arrow: true }] },
    { id: 'd-1', kind: 'dim', mode: 'ortho', p1: [0, 0], p2: [3, 0], vertex: null, at: [1.5, -0.5], orient: 'h', text: null, size: 0.1 },
    { id: 'h-1', kind: 'hatch', pts: [[0, 0], [1, 0], [1, 1]] }
  ]
};
var snapshot = JSON.stringify(source.items);
var lib = { src1: source };
function sourceOf(id) { return lib[id] || null; }
function sameFields(a, b, skip) {
  var ka = Object.keys(a).filter(function (k) { return skip.indexOf(k) < 0; }).sort();
  var kb = Object.keys(b).filter(function (k) { return skip.indexOf(k) < 0; }).sort();
  return ka.join() === kb.join() && ka.every(function (k) { return JSON.stringify(a[k]) === JSON.stringify(b[k]); });
}

var flat0 = SK.flattenItems([{ id: 'b1', kind: 'block', sourceId: 'src1', at: [0, 0], k: 1 }], sourceOf);
check('a block at the origin draws the source items with the same ids', flat0.map(function (i) { return i.id; }).join() === 's-1,n-1,d-1,h-1', flat0.map(function (i) { return i.id; }).join());
check('a block at the origin keeps every field of each item', JSON.stringify(flat0) === snapshot);

var flat5 = SK.flattenItems([{ id: 'b2', kind: 'block', sourceId: 'src1', at: [5, 3], k: 1 }], sourceOf);
check('a moved block keeps the ids of the source items', flat5.map(function (i) { return i.id; }).join() === 's-1,n-1,d-1,h-1');
var fieldsKept = flat5.every(function (it, i) {
  var s = source.items[i];
  return it.kind === s.kind && sameFields(it, s, ['pts', 'at', 'p1', 'p2', 'leaders', 'vertex']);
});
check('a moved block keeps the kind and non-position fields (text, pen, weight, size, orient)', fieldsKept);
check('a moved block moves the geometry by the offset', flat5[0].pts[0][0] === 5 && flat5[0].pts[0][1] === 3 && flat5[1].at[0] === 6 && flat5[2].p1[0] === 5);
check('the source detail is not changed by placing a block', JSON.stringify(source.items) === snapshot);

var copies = SK.copyInBlock({ id: 'b3', kind: 'block', sourceId: 'src1', at: [0, 0], k: 1 }, sourceOf, (function () { var n = 0; return function () { return 'new-' + (++n); }; })());
check('the duplicate route (copyInBlock) gives every copy a new id, by design', copies.map(function (c) { return c.id; }).join() === 'new-1,new-2,new-3,new-4', copies.map(function (c) { return c.id; }).join());

// ---- summary and the WAIT line ----
console.log(failures ? failures + ' failed' : 'all JSON import checks passed');
console.log('WAIT: the JSON import of a detail is not built yet, the owner decides when Phase 4 starts.');
process.exitCode = failures ? 1 : 0;
