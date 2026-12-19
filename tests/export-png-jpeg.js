// QD-PORT-001: PNG and JPEG export, pure checks. Run from the project folder:  node tests/export-png-jpeg.js
//
// The real sketch files are loaded into one vm context (as in tests/export-files.js). The canvas and the download are
// replaced by recorders, so this checks what the export hands over: the file names and types, the picture bytes, the
// metadata carried inside a JPEG, and the fallbacks when the metadata is too big for a JPEG comment.
// The sheet's pixels (size, white paper, title width) need a real canvas and are checked in tests/browser-export-png-jpeg.js.
'use strict';
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var ROOT = path.join(__dirname, '..');
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function stubEl() {
  return { getContext: function () { return {}; }, style: {}, appendChild: function () {}, addEventListener: function () {}, setAttribute: function () {}, remove: function () {} };
}
var recorded;
function reset() { recorded = { files: [], toasts: [] }; }
reset();
var JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
var PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

var sandbox = {
  console: console, Blob: Blob, TextEncoder: TextEncoder, TextDecoder: TextDecoder, Uint8Array: Uint8Array,
  Promise: Promise, JSON: JSON, Math: Math, Date: Date, Object: Object, Array: Array, Error: Error, Number: Number, String: String,
  setTimeout: function (fn) { setImmediate(fn); return 0; }, clearTimeout: function () {},
  URL: { createObjectURL: function () { return 'blob:stub'; }, revokeObjectURL: function () {} },
  innerWidth: 1200, innerHeight: 800, devicePixelRatio: 1,
  localStorage: { getItem: function () { return null; }, setItem: function () {} },
  document: { getElementById: function () { return stubEl(); }, createElement: function () { return stubEl(); }, body: stubEl() },
  performance: { now: function () { return 0; } }
};
sandbox.window = sandbox;
var ctx = vm.createContext(sandbox);
[
  'sketch/core.js', 'sketch/units.js', 'sketch/annot.js', 'sketch/blocks.js', 'sketch/history.js', 'sketch/analyze.js',
  'sketch/app/base.js', 'sketch/app/log.js', 'sketch/app/export.js'
].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
});
var SK = ctx.SK;
SK.measure = function (text, size) { return String(text).length * size * 0.6; };

// Browser boundary: the canvas encoder and the download are recorders.
var sheetOpts = [];
ctx.sheetCanvas = function (items, b, d, opts) {
  sheetOpts.push(opts);
  return { toBlob: function (cb, type) { cb(new Blob([type === 'image/png' ? PNG_BYTES : JPEG_BYTES], { type: type })); } };
};
ctx.exportTab = function () { return { tab: 1 }; };
ctx.showExport = function (tab, blob, name) { recorded.files.push({ tab: tab, blob: blob, name: name }); };
ctx.saveNow = function () { return Promise.resolve(); };
ctx.toast = function (msg) { recorded.toasts.push(msg); };

function pts(list) { return list.map(function (p, i) { return [p[0], p[1], 0.5, i * 100]; }); }
var SCALE = '3"=1\'-0"';
function detailWith(items, over) {
  return Object.assign({ id: 'd1', name: 'Sill at door', scale: SCALE, tags: ['door'], items: items, parentId: null, rating: 1 }, over || {});
}
function bigMeta(count, labelLen) {
  var label = 'note: ' + new Array(labelLen).join('a');
  var els = [];
  for (var i = 0; i < count; i++) els.push({ type: 'note', label: label + i, tags: ['note'], said: [], why: null });
  return { format: 'wall-sketch/metadata-1', detail: { id: 'd1', name: 'Big', scale: SCALE, tags: [], parent: null }, summary: 'Big detail.', tags: [], elements: els, scenes: [], recordings: [] };
}
function commentOf(blob) { return blob.arrayBuffer().then(function (b) { return SK.jpegComment(new Uint8Array(b)); }); }

async function main() {
  // ---- 1. PNG: transparent sheet, PNG bytes, name and tab ----
  reset();
  ctx.detail = detailWith([{ id: 'w1', kind: 'stroke', t0: 0, w: 0.1, pts: pts([[0, 0], [0, 10]]) }]);
  ctx.sessions = [];
  sheetOpts = [];
  ctx.exportPng();
  check('PNG: one file, named from the detail', recorded.files.length === 1 && recorded.files[0].name === 'sill-at-door.png', recorded.files.map(function (f) { return f.name; }).join());
  check('PNG: type is image/png', recorded.files[0] && recorded.files[0].blob.type === 'image/png');
  check('PNG: sheet is drawn with no paper fill (transparent, as documented)', sheetOpts.length === 1 && sheetOpts[0].transparent === true);

  // ---- 2. JPEG: sheet is filled white, the picture stays a JPEG with its metadata ----
  reset();
  sheetOpts = [];
  ctx.exportJpeg();
  await new Promise(function (r) { setImmediate(r); });
  await new Promise(function (r) { setImmediate(r); });
  check('JPEG: two files, picture then sidecar', recorded.files.length === 2 && recorded.files[0].name === 'sill-at-door.jpg' && recorded.files[1].name === 'sill-at-door.metadata.json',
    recorded.files.map(function (f) { return f.name; }).join());
  var jo = sheetOpts[0] || {};   // exportJpeg passes no options: the sheet keeps its defaults
  check('JPEG: sheet is filled (white paper), not transparent', sheetOpts.length === 1 && jo.transparent !== true && jo.fill !== false);
  check('JPEG: sheet paper is white', jo.paper === undefined || (jo.paper === '#fff' && jo.bg === '#ffffff'));
  if (recorded.files[0]) {
    var pic = new Uint8Array(await recorded.files[0].blob.arrayBuffer());
    check('JPEG: picture still starts with the JPEG start marker', pic[0] === 0xff && pic[1] === 0xd8);
    check('JPEG: picture type is image/jpeg', recorded.files[0].blob.type === 'image/jpeg');
  }

  // ---- 3. Metadata too big for one comment: the picture must still be written ----
  reset();
  var big = bigMeta(300, 300);   // about 90 KB of labels: too big even after the slim copy
  var threw = null;
  try {
    await ctx.jpegWithMeta({ toBlob: function (cb, type) { cb(new Blob([JPEG_BYTES], { type: type })); } }, 'big.jpg', big, { image: { t: 1 }, meta: { t: 2 } });
  } catch (e) { threw = e; }
  check('large metadata: export does not fail', threw === null, threw && threw.message);
  check('large metadata: the picture is still written as a JPEG', recorded.files.length >= 1 && recorded.files[0].name === 'big.jpg' && recorded.files[0].blob.type === 'image/jpeg');
  if (recorded.files[0]) {
    var inPic = JSON.parse(await commentOf(recorded.files[0].blob));
    check('large metadata: picture says it was cut down', inPic.truncated === true, JSON.stringify(Object.keys(inPic)));
    check('large metadata: picture keeps the summary and detail', inPic.summary === 'Big detail.' && inPic.detail && inPic.detail.name === 'Big');
  }
  check('large metadata: sidecar keeps every element', recorded.files[1] && JSON.parse(await recorded.files[1].blob.text()).elements.length === 300);

  // ---- 4. Scene picture with many elements on the sheet: same rule ----
  reset();
  var sceneMeta = {
    format: 'wall-sketch/scene-1', detail: { name: 'Big', scale: SCALE, tags: [] },
    scene: { index: 1, at: 0, end: 1000, marked: true, said: '', tags: [] },
    elementsOnSheet: big.elements.map(function (e) { return { type: e.type, label: e.label, tags: e.tags, why: null }; })
  };
  var sceneThrew = null;
  try {
    await ctx.jpegWithMeta({ toBlob: function (cb, type) { cb(new Blob([JPEG_BYTES], { type: type })); } }, 'big-scene-01.jpg', sceneMeta, { image: {}, meta: {} });
  } catch (e) { sceneThrew = e; }
  check('large scene metadata: export does not fail', sceneThrew === null, sceneThrew && sceneThrew.message);
  check('large scene metadata: the scene picture is written', recorded.files.length >= 1 && recorded.files[0].name === 'big-scene-01.jpg');

  // ---- 5. Metadata that fits is kept whole, with no truncation flag ----
  reset();
  var mid = bigMeta(40, 20);   // about 1.2 KB of labels: fits as it is
  await ctx.jpegWithMeta({ toBlob: function (cb, type) { cb(new Blob([JPEG_BYTES], { type: type })); } }, 'mid.jpg', mid, { image: {}, meta: {} });
  if (recorded.files[0]) {
    var midPic = JSON.parse(await commentOf(recorded.files[0].blob));
    check('mid metadata: all 40 elements kept, not marked truncated', midPic.elements && midPic.elements.length === 40 && midPic.truncated === undefined);
  } else check('mid metadata: all 40 elements kept, not marked truncated', false, 'no picture written');

  console.log(failures ? failures + ' failed' : 'all passed');
  process.exit(failures ? 1 : 0);
}

main().catch(function (e) { console.log('FAIL run  ' + (e && e.stack || e)); process.exit(1); });
