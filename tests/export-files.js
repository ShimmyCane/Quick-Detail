// Node tests for the export file names, the metadata, and the export contents. Run from the project folder:  node tests/export-files.js
//
// The real sketch files are loaded into one vm context (core, units, annot, blocks, history, analyze, app/base, app/log,
// app/export), with only the browser replaced by small stubs. Three things are browser only and are not run here:
//   sheetCanvas  (canvas drawing of the sheet and its title)
//   exportTab    (window.open)
//   showExport   (object URLs and the download)
// Functions that call those three are run with the canvas encoder and the download replaced by recorders. That checks
// their file names, their options and the content they hand over, without drawing a picture.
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
// Stable JSON text: keys sorted, so two values compare equal when their contents are equal.
function canon(v) {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(function (k) { return JSON.stringify(k) + ':' + canon(v[k]); }).join(',') + '}';
  return JSON.stringify(v);
}
function fresh(v) { return JSON.parse(JSON.stringify(v)); }
function waitFor(cond) {
  return new Promise(function (resolve, reject) {
    var t0 = Date.now();
    (function poll() {
      if (cond()) return resolve();
      if (Date.now() - t0 > 5000) return reject(new Error('timed out waiting for the export'));
      setTimeout(poll, 5);
    })();
  });
}
async function attempt(name, fn) {
  try { await fn(); } catch (e) { check(name + ' (threw)', false, e && e.message); }
}

// ---- the page, reduced to what the export code reads ----
var recorded;
function reset() { recorded = { tabs: 0, files: [], sheets: [], toasts: [], saves: 0, dbGets: [] }; }
reset();
var JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
var PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
var PARALLEL = { schema: 'quick-detail/parallel-1', detailId: 'd1', items: [] };
function stubEl() {
  return { getContext: function () { return {}; }, style: {}, appendChild: function () {}, addEventListener: function () {}, setAttribute: function () {}, remove: function () {} };
}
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
// Text width for notes. paint.js measures text on a canvas, so it is not loaded; this stands in for it, as in tests/analyze.js.
SK.measure = function (text, size) { return String(text).length * size * 0.6; };

// Browser boundary. Replaced after loading, because export.js defines these as functions of its own.
ctx.sheetCanvas = function (items, b, d, opts) {
  recorded.sheets.push({ ids: items.map(function (it) { return it.id; }), opts: opts });
  return {
    toBlob: function (cb, type) { cb(new Blob([type === 'image/png' ? PNG_BYTES : JPEG_BYTES], { type: type })); }
  };
};
ctx.exportTab = function () { recorded.tabs++; return { tab: recorded.tabs }; };
ctx.showExport = function (tab, blob, name) { recorded.files.push({ tab: tab, blob: blob, name: name }); };
ctx.saveNow = function () { recorded.saves++; return Promise.resolve(); };
ctx.toast = function (msg) { recorded.toasts.push(msg); };
SK.DB = { get: function (store, id) { recorded.dbGets.push([store, id]); return Promise.resolve(PARALLEL); } };

// ---- fixtures ----
var SCALE = '3"=1\'-0"';
function pts(list) { return list.map(function (p, i) { return [p[0], p[1], 0.5, i * 100]; }); }
var WALL = { id: 'w1', kind: 'stroke', t0: 0, w: 0.1, pts: pts([[0, 0], [0, 10]]) };
var NOTE = { id: 'n1', kind: 'note', text: 'Membrane over sill', at: [6, 2], width: 3, height: null, size: 0.09, justify: 'auto', leaders: [] };
function sillDetail(over) {
  return Object.assign({ id: 'd1', name: 'Sill at door', scale: SCALE, tags: ['door'], items: [fresh(WALL), fresh(NOTE)], parentId: null, rating: 1 }, over || {});
}
// Ten scene marks, one a second apart, with one stroke drawn inside the first scene.
function seriesSession() {
  var events = [{ t: 500, type: 'put', item: fresh(WALL), anim: false }];
  for (var i = 0; i < 10; i++) events.push({ t: i * 1000, type: 'mark' });
  events.sort(function (a, b) { return a.t - b.t; });
  return { id: 'r1', created: 1000, duration: 10000, scale: SCALE, base: [], speech: [], voice: [], events: events };
}
var SCENE_NAMES = [];
for (var k = 1; k <= 10; k++) SCENE_NAMES.push('sill-at-door-scene-' + (k < 10 ? '0' : '') + k + '.jpg');

function setState(d, list) { ctx.detail = d; ctx.sessions = list || []; }

async function main() {
  // ---- 1. pure name rules: slug ----
  check('slug: spaces and capitals', ctx.slug('Sill at Door') === 'sill-at-door' && ctx.slug('  Sill   at door  ') === 'sill-at-door');
  check('slug: punctuation becomes one hyphen', ctx.slug('Wall/Roof: junction #2') === 'wall-roof-junction-2', ctx.slug('Wall/Roof: junction #2'));
  check('slug: apostrophe and quote marks', ctx.slug('Owner\'s 3" flashing!') === 'owner-s-3-flashing', ctx.slug('Owner\'s 3" flashing!'));
  check('slug: dots and digits', ctx.slug('Detail v1.2') === 'detail-v1-2', ctx.slug('Detail v1.2'));
  check('slug: non-ASCII letters are separators', ctx.slug('Caf\u00e9 wall') === 'caf-wall', ctx.slug('Caf\u00e9 wall'));
  check('slug: empty name falls back to "detail"', ctx.slug('') === 'detail');
  check('slug: missing name falls back to "detail"', ctx.slug(null) === 'detail' && ctx.slug(undefined) === 'detail');
  check('slug: 0 falls back to "detail"', ctx.slug(0) === 'detail', ctx.slug(0));
  check('slug: only punctuation falls back to "detail"', ctx.slug('---') === 'detail' && ctx.slug('!!!') === 'detail');

  // ---- 2. scale: factor and label used by the export ----
  check('scale: 3"=1\'-0" prints 4 real inches per paper inch', ctx.factorOf({ scale: SCALE }) === 4);
  check('scale: 1/16"=1\'-0" prints 192', ctx.factorOf({ scale: '1/16"=1\'-0"' }) === 192);
  check('scale: full size prints 1', ctx.factorOf({ scale: 'Full size' }) === 1);
  check('scale: not to scale keeps the 3"=1\'-0" factor', ctx.factorOf({ scale: 'NTS' }) === 4);
  check('scale: an unknown key falls back to 3"=1\'-0"', ctx.factorOf({ scale: 'bogus' }) === 4);
  check('scale: label printed under the title', SK.scaleOf('1/4"=1\'-0"').label === '1/4" = 1\'-0"');

  // ---- 3. the metadata summary (pure) ----
  await attempt('metadata summary', async function () {
    setState(sillDetail());
    check('metadataPreview: names, scale, counts and tags',
      ctx.metadataPreview() === 'Sill at door at 3"=1\'-0". Contains 1 line, 1 note. Tags: door, line, note, membrane, sill.',
      JSON.stringify(ctx.metadataPreview()));
    setState(sillDetail({ items: [] }));
    check('metadataPreview: empty detail says what to do',
      ctx.metadataPreview() === 'Nothing to describe yet. Draw, talk, then tag the elements.');
    setState(sillDetail({ name: '' }));
    check('metadataPreview: an unnamed detail is "Untitled detail", as on the sheet',
      ctx.metadataPreview() === 'Untitled detail at 3"=1\'-0". Contains 1 line, 1 note. Tags: door, line, note, membrane, sill.',
      'actual: ' + JSON.stringify(ctx.metadataPreview()));
  });

  // ---- 4. the metadata object (pure) ----
  await attempt('metadata object', async function () {
    setState(sillDetail());
    var an = ctx.analysis();
    var meta = SK.detailMetadata(ctx.detail, an);
    var generated = meta.generated;
    check('metadata: generated is an ISO time', typeof generated === 'string' && /^\d{4}-\d\d-\d\dT/.test(generated));
    delete meta.generated;
    var expected = {
      format: 'wall-sketch/metadata-1',
      detail: { id: 'd1', name: 'Sill at door', scale: SCALE, tags: ['door'], parent: null },
      summary: 'Sill at door at 3"=1\'-0". Contains 1 line, 1 note. Tags: door, line, note, membrane, sill.',
      tags: ['door', 'line', 'note', 'membrane', 'sill'],
      elements: [
        { id: 'w1', type: 'line', label: 'line 10"', tags: ['line'], said: [], why: null },
        { id: 'n1', type: 'note', label: 'note: Membrane over sill', tags: ['note', 'membrane', 'sill'], said: [], why: null }
      ],
      scenes: [],
      recordings: []
    };
    check('metadata: exact object for a two-element detail', canon(meta) === canon(expected), canon(meta));
  });

  // ---- 5. PNG: file name and options (drawing and download are browser only) ----
  await attempt('PNG', async function () {
    reset(); setState(sillDetail());
    ctx.exportPng();
    check('PNG: file name is the slug of the name, .png', recorded.files.length === 1 && recorded.files[0].name === 'sill-at-door.png',
      recorded.files.map(function (f) { return f.name; }).join());
    check('PNG: the sheet is drawn transparent', recorded.sheets.length === 1 && recorded.sheets[0].opts.transparent === true);
    check('PNG: the picture is a PNG', recorded.files[0] && recorded.files[0].blob.type === 'image/png');
    check('PNG: the sheet holds the visible items in order', recorded.sheets[0].ids.join() === 'w1,n1', recorded.sheets[0].ids.join());
    check('PNG: opens in the tab it was given', recorded.files[0].tab.tab === 1);

    reset(); setState(sillDetail({ name: '' }));
    ctx.exportPng();
    check('PNG: an unnamed detail is exported as detail.png', recorded.files.length === 1 && recorded.files[0].name === 'detail.png');

    reset(); setState(sillDetail({ name: 'Wall/Roof: junction #2' }));
    ctx.exportPng();
    check('PNG: punctuation in the name is removed from the file name', recorded.files[0].name === 'wall-roof-junction-2.png', recorded.files[0].name);

    reset(); setState(sillDetail({ items: [] }));
    ctx.exportPng();
    check('PNG: nothing to export says so, with no file and no tab',
      recorded.files.length === 0 && recorded.tabs === 0 && recorded.toasts[0] === 'Nothing to export yet.', JSON.stringify(recorded.toasts));
  });

  // ---- 6. JPEG: file names, metadata inside the picture and in the sidecar ----
  await attempt('JPEG', async function () {
    reset(); setState(sillDetail());
    ctx.exportJpeg();
    await waitFor(function () { return recorded.files.length === 2; });
    check('JPEG: picture and sidecar names',
      recorded.files[0].name === 'sill-at-door.jpg' && recorded.files[1].name === 'sill-at-door.metadata.json',
      recorded.files.map(function (f) { return f.name; }).join());
    check('JPEG: the sheet has a white paper (not transparent)', recorded.sheets.length === 1 && !(recorded.sheets[0].opts && recorded.sheets[0].opts.transparent));
    check('JPEG: picture and sidecar go to different tabs', recorded.files[0].tab.tab !== recorded.files[1].tab.tab);
    check('JPEG: picture and sidecar types', recorded.files[0].blob.type === 'image/jpeg' && recorded.files[1].blob.type === 'application/json');

    var bytes = new Uint8Array(await recorded.files[0].blob.arrayBuffer());
    var inPicture = JSON.parse(SK.jpegComment(bytes));
    var sidecar = JSON.parse(await recorded.files[1].blob.text());
    check('JPEG: the picture carries the same metadata as the sidecar', canon(inPicture) === canon(sidecar));
    check('JPEG: a small detail is not marked truncated', inPicture.truncated === undefined);
    check('JPEG: sidecar is indented by one space', (await recorded.files[1].blob.text()).indexOf('\n "format"') > 0);

    reset(); setState(sillDetail({ name: '' }));
    ctx.exportJpeg();
    await waitFor(function () { return recorded.files.length === 2; });
    check('JPEG: an unnamed detail gives detail.jpg and detail.metadata.json',
      recorded.files[0].name === 'detail.jpg' && recorded.files[1].name === 'detail.metadata.json', recorded.files.map(function (f) { return f.name; }).join());
  });

  // ---- 7. JPEG: metadata too big for a comment is slimmed in the picture only ----
  await attempt('JPEG slim', async function () {
    var items = [];
    for (var i = 0; i < 1000; i++) items.push({ id: 'w' + i, kind: 'stroke', t0: 0, w: 0.1, pts: pts([[0, i * 0.01], [0, i * 0.01 + 5]]) });
    reset(); setState(sillDetail({ items: items }));
    ctx.exportJpeg();
    await waitFor(function () { return recorded.files.length === 2; });
    var slim = JSON.parse(SK.jpegComment(new Uint8Array(await recorded.files[0].blob.arrayBuffer())));
    check('JPEG slim: the picture says it is truncated', slim.truncated === true);
    check('JPEG slim: each element keeps only type, label and tags',
      slim.elements.length === 1000 && canon(Object.keys(slim.elements[0]).sort()) === '["label","tags","type"]', canon(Object.keys(slim.elements[0] || {})));
    var full = JSON.parse(await recorded.files[1].blob.text());
    check('JPEG slim: the sidecar keeps every element', full.elements.length === 1000 && full.truncated === undefined && full.elements[0].id === 'w0');
  });

  // ---- 8. scene series: one image per scene, numbered from 01 ----
  await attempt('scene series', async function () {
    reset(); setState(sillDetail(), [seriesSession()]);
    ctx.exportSeries();
    await waitFor(function () { return recorded.files.length === 20; });
    var images = recorded.files.filter(function (f) { return f.name.slice(-4) === '.jpg'; }).map(function (f) { return f.name; });
    check('series: one image per scene, named ' + SCENE_NAMES[0] + ' to ' + SCENE_NAMES[9], canon(images) === canon(SCENE_NAMES), images.join());
    check('series: each scene has a sidecar beside it', recorded.files.filter(function (f) { return /\.metadata\.json$/.test(f.name); }).length === 10);
    check('series: toast says how many images', recorded.toasts[0].indexOf('Exporting 10 images') === 0, recorded.toasts[0]);
    var first = JSON.parse(SK.jpegComment(new Uint8Array(await recorded.files[0].blob.arrayBuffer())));
    check('series: the first picture holds scene 1 metadata', first.format === 'wall-sketch/scene-1' && first.scene.index === 1, JSON.stringify(first.scene));
    check('series: scene metadata names the detail', canon(first.detail) === canon({ name: 'Sill at door', scale: SCALE, tags: ['door'] }));
  });

  await attempt('scene series, no scenes', async function () {
    reset(); setState(sillDetail(), []);
    ctx.exportSeries();
    check('series: no scenes says so, with no file', recorded.files.length === 0 && recorded.toasts[0] === 'No scenes to export yet.', JSON.stringify(recorded.toasts));
  });

  // ---- 9. data and parallel: names and contents ----
  await attempt('data', async function () {
    reset(); setState(sillDetail(), [seriesSession()]);
    ctx.exportData();
    check('data: file name is the slug, .json', recorded.files.length === 1 && recorded.files[0].name === 'sill-at-door.json', recorded.files.map(function (f) { return f.name; }).join());
    var data = JSON.parse(await recorded.files[0].blob.text());
    check('data: top-level keys', canon(Object.keys(data).sort()) === '["app","detail","exported","recordings","version"]', canon(Object.keys(data).sort()));
    check('data: app name and version', data.app === 'wall-sketch' && data.version === 3);
    check('data: exported is an ISO time', /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(data.exported), data.exported);
    check('data: the detail is written as it is', canon(data.detail) === canon(sillDetail()));
    var rec = data.recordings[0];
    check('data: one recording with its id and start time',
      data.recordings.length === 1 && rec.id === 'r1' && rec.created === '1970-01-01T00:00:01.000Z', JSON.stringify(rec && rec.created));
    check('data: recording facts (duration, scale, audio)', rec.duration === 10000 && rec.scale === SCALE && rec.hasAudio === false);
    check('data: recording has the scenes from the log', rec.scenes.length === 10 && rec.scenes.every(function (s) { return s.marked === true; }),
      'scenes=' + rec.scenes.length);
    check('data: recording keeps its events', canon(rec.events) === canon(seriesSession().events));
  });

  await attempt('parallel', async function () {
    reset(); setState(sillDetail());
    ctx.exportParallel();
    await waitFor(function () { return recorded.files.length === 1; });
    check('parallel: saves first, then reads the stored parallel of this detail', recorded.saves === 1 && canon(recorded.dbGets) === canon([['parallels', 'd1']]));
    check('parallel: file name is the slug, .parallel.json', recorded.files[0].name === 'sill-at-door.parallel.json', recorded.files[0].name);
    check('parallel: the stored parallel is written exactly as stored', await recorded.files[0].blob.text() === JSON.stringify(PARALLEL, null, 1));
  });

  // ---- 10. element tagging: writes the tags onto each item ----
  await attempt('tagElements', async function () {
    reset(); setState(sillDetail());
    ctx.tagElements();
    await waitFor(function () { return recorded.toasts.length === 1; });
    check('tag: toast counts the elements', recorded.toasts[0] === 'Tagged 2 elements.', recorded.toasts[0]);
    var m0 = ctx.detail.items[0].meta, m1 = ctx.detail.items[1].meta;
    check('tag: stroke gets its tags and label', m0.label === 'line 10"' && canon(m0.tags) === '["line"]' && typeof m0.analyzed === 'number', canon(m0));
    check('tag: note gets its drawn and spoken tags', canon(m1.tags) === '["note","membrane","sill"]', canon(m1.tags));
    check('tag: items keep their ids and shapes', ctx.detail.items[0].id === 'w1' && ctx.detail.items[0].pts.length === 2);
  });

  console.log(failures ? failures + ' failed' : 'all passed');
  process.exit(failures ? 1 : 0);
}

main().catch(function (e) { console.log('FAIL run  ' + (e && e.stack || e)); process.exit(1); });
