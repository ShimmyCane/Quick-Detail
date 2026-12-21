// Node checks for the cloud flows in sketch/app/cloud-ui.js: what an upload sends, what it records on this device, and
// what the read-only and download rules do. The app file runs in a vm context with the real planner (sketch/core.js,
// units.js, annot.js, analyze.js, cloud.js); the page, the storage and the cloud client are stand-ins that record calls.
// Run from the project folder:  node tests/cloud-upload.js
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
function delay(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }

// ---- stand-ins for the page and the cloud ----
var log = [];            // what the app did, in order
var toasts = [];
var fails = [];
var store = { details: {}, kv: {} };   // SK.DB: the records by key
var cloudRows = {};      // the cloud rows by local id
var uploadCalls = [];    // every SK.Cloud.upload: { plan, media }
var uploadHook = function () { return Promise.resolve(); };   // what an upload does (tests replace it)
var signedIn = true;
var lastOpened = null;   // the detail the app last opened

function el(tag, attrs, kids) {
  attrs = attrs || {};
  return { tag: tag, className: attrs.class || '', title: attrs.title || '', text: attrs.text || '', children: kids || [],
    appendChild: function (c) { this.children.push(c); } };
}

var ctx = {
  console: console, setTimeout: setTimeout, clearTimeout: clearTimeout, Promise: Promise, JSON: JSON, Object: Object,
  Array: Array, Date: Date, Math: Math, Set: Set, Map: Map, String: String, Number: Number, Error: Error, Blob: Blob,
  Uint8Array: Uint8Array, TextEncoder: TextEncoder, TextDecoder: TextDecoder, RegExp: RegExp, Symbol: Symbol,
  navigator: { onLine: true },
  document: { querySelector: function () { return null; }, createElement: function () { return {}; } },
  addEventListener: function () {},
  SK: {},
  toast: function (t) { toasts.push(t); },
  fail: function (e, prefix) { fails.push(prefix + (e && e.message ? e.message : e)); },
  $: function () { return { innerHTML: '', appendChild: function () {} }; },
  el: el,
  dateOf: function () { return 'a date'; },
  section: function () { return el('section'); },
  confirm: function () { return true; },
  lib: { view: 'library', cloudRows: null, sessions: {} },
  openLibrary: function () { log.push('openLibrary'); },
  closeLibrary: function () { log.push('closeLibrary'); },
  renderCloud: function () {}, renderLibrary: function () {}, renderBin: function () {},
  openDetail: function (d) { log.push('openDetail ' + d.id); lastOpened = d; return Promise.resolve(); },
  saveNow: function () { log.push('saveNow ' + (ctx.detail && ctx.detail.id)); return Promise.resolve(); },
  saveDetail: function (d) { log.push('saveDetail ' + d.id); store.details[d.id] = JSON.parse(JSON.stringify(d)); return Promise.resolve(); },
  cacheDetail: function (d) { log.push('cacheDetail ' + d.id); },
  stopRecording: function () { return Promise.resolve(); },
  readOnlyIds: {},
  isReadOnly: function (id) { return !!ctx.readOnlyIds[id]; },
  sourceOf: function () { return null; },
  clone: function (v) { return v == null ? v : JSON.parse(JSON.stringify(v)); },
  detail: null, sessions: [], take: null
};
ctx.window = ctx;
ctx.SK = {
  DB: {
    get: function (s, key) { return Promise.resolve(store[s] && store[s][key] !== undefined ? JSON.parse(JSON.stringify(store[s][key])) : undefined); },
    put: function (s, value, key) {
      var k = key !== undefined ? key : value.id;
      log.push('put ' + s + ' ' + k);
      if (!store[s]) store[s] = {};
      store[s][k] = JSON.parse(JSON.stringify(value));
      return Promise.resolve();
    },
    sessionsOf: function () { return Promise.resolve([]); }
  },
  stopTake: function () { return Promise.reject(new Error('not used here')); },
  Cloud: null
};
vm.createContext(ctx);

function load(rel) { vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel }); }
['sketch/core.js', 'sketch/units.js', 'sketch/annot.js', 'sketch/analyze.js', 'sketch/cloud.js'].forEach(load);

// The cloud client: the real planner runs; the network calls are recorded and answered here.
ctx.SK.Cloud = {
  ready: function () { return true; },
  session: function () { return Promise.resolve(signedIn ? { user: {} } : null); },
  cloudRowOf: function (localId) { log.push('cloudRowOf ' + localId); return Promise.resolve(cloudRows[localId] || null); },
  upload: function (plan, media) {
    log.push('upload ' + plan.detail.local_id);
    uploadCalls.push({ plan: plan, media: media });
    return uploadHook(plan, media);
  },
  itemsOf: function (rowId) { log.push('itemsOf ' + rowId); return Promise.resolve([]); },
  saveVersion: function (rowId, localId, version) { log.push('saveVersion ' + localId + ' v' + version); return Promise.resolve(version); },
  setPreview: function () { return Promise.resolve(); },
  localIdOf: function (rowId) { log.push('localIdOf ' + rowId); return Promise.resolve(rowId === 'uuid-parent' ? 'dParent' : null); },
  details: function () { return Promise.resolve([]); }
};
load('sketch/app/cloud-ui.js');
// Pictures and the app's drawing helpers are stood in: the upload only needs a Blob for each picture.
Object.assign(ctx, {
  previewUrlOf: function () { return Promise.resolve('data:image/jpeg;base64,AAAA'); },
  sheetCanvas: function () { return { toBlob: function (cb) { cb(new Blob(['jpeg'], { type: 'image/jpeg' })); } }; },
  parallelOf: function (d, list) { return { id: d.id, takes: list.length }; },
  acFor: function () { return { factor: 4, caps: true, roundTo: 1 / 16, measure: function (t, s) { return t.length * s * 0.6; } }; },
  visible: function (items) { return items; },
  saveCopyVersion: function (row, copy) { log.push('saveCopyVersion ' + copy.id); return Promise.resolve(); }
});
ctx.SK.itemsBounds = function () { return { minx: 0, miny: 0, maxx: 10, maxy: 10 }; };
ctx.SK.printable = function (items) { return items; };

// ---- fixtures ----
function detailOf(id, modified) {
  var wall = { id: 'w-' + id, kind: 'stroke', t0: 0, w: 0.1, pts: [[0, 0, 0.5, 0], [0, 10, 0.5, 1000]] };
  return { id: id, name: 'Detail ' + id, scale: '3"=1\'-0"', tags: ['door'], items: [wall], parentId: null, created: 1, modified: modified, rating: 2, fireRating: null };
}
function sessionOf(id) {
  return { id: id, created: 1000, duration: 2000, base: [], events: [], speech: [], voice: [], audioOffset: 0, scale: null,
    audio: new Blob(['audio'], { type: 'audio/webm' }) };
}
function reset() {
  log = []; toasts = []; fails = []; uploadCalls = []; cloudRows = {};
  store.details = {}; store.kv = {}; ctx.readOnlyIds = {};
  uploadHook = function () { return Promise.resolve(); };
  ctx.uploads = {};
  ctx.lib.view = 'library';
}
function kvUploads() { return store.kv.uploads || {}; }

// ---- the tests ----
(async function run() {
  // S1: the upload is for the detail it started with, whichever detail is open when it ends.
  reset();
  var A = detailOf('dA', 1000), B = detailOf('dB', 2000);
  var sA = sessionOf('sA');
  ctx.detail = A; ctx.sessions = [sA];
  var release;
  uploadHook = function () { return new Promise(function (resolve) { release = resolve; }); };
  ctx.uploadToCloud();
  await delay(20);
  check('an upload that is waiting for the cloud has started for the open detail', uploadCalls.length === 1 && uploadCalls[0].plan.detail.local_id === 'dA');
  ctx.detail = B; ctx.sessions = [];   // the person opens another detail while the upload runs
  release();
  await delay(20);
  var plan = uploadCalls[0].plan;
  check('the upload sends the detail it started with, not the one opened during it', plan.detail.local_id === 'dA' && plan.detail.name === 'Detail dA', plan.detail.local_id);
  check('the upload keeps the recordings it captured', plan.recordings.length === 1 && plan.recordings[0].local_id === 'sA');
  check('the upload records its time on the detail it started with', !!kvUploads().dA && !kvUploads().dB, JSON.stringify(Object.keys(kvUploads())));
  check('the other detail gets no upload record and no write from this upload', !store.details.dB && !log.some(function (l) { return /dB/.test(l) && /upload|put|saveDetail/.test(l); }), log.join(' | '));

  // #7: the record holds the time of the copy that went up, not the detail's later edit time.
  reset();
  A = detailOf('dA', 1000);
  ctx.detail = A; ctx.sessions = [];
  uploadHook = function () { return new Promise(function (resolve) { release = resolve; }); };
  ctx.uploadToCloud();
  await delay(20);
  A.modified = 5000;                   // an edit while the upload runs
  release();
  await delay(20);
  check('the upload record keeps the edit time of the copy that went up (1000), not the later one', kvUploads().dA && kvUploads().dA.modified === 1000, JSON.stringify(kvUploads().dA));
  var dot = ctx.uploadDot(A);
  check('the card shows the detail as changed since that upload', dot && /changed/.test(dot.className), dot && dot.className);
  check('the detail record itself is saved with its edit, not replaced by the copy', A.modified === 5000);

  // A take still being recorded is stored before the upload reads the sessions.
  reset();
  A = detailOf('dA', 1000);
  ctx.detail = A; ctx.sessions = [];
  var late = sessionOf('sLate');
  ctx.take = { id: 'live' };
  ctx.stopRecording = function () {
    return delay(20).then(function () { ctx.sessions.push(late); ctx.take = null; });
  };
  ctx.uploadToCloud();
  await delay(60);
  check('a take stopped for the upload is in the upload', uploadCalls.length === 1 && uploadCalls[0].plan.recordings.some(function (r) { return r.local_id === 'sLate'; }),
    uploadCalls.length ? uploadCalls[0].plan.recordings.map(function (r) { return r.local_id; }).join() : 'no upload');
  ctx.stopRecording = function () { return Promise.resolve(); };

  // S5 and issue 2: a legacy record (no schema, read-only here) is never replaced from the cloud, and never written.
  // S3: the branch link (parent and fork step) survives a download, a local copy and the row read.
  reset();
  var row = { id: 'uuid-child', local_id: 'dChild', name: 'Branch', scale: '3"=1\'-0"', tags: [], items: [], metadata: {}, version: 1,
    updated_at: new Date(4000).toISOString(), parent_id: 'uuid-parent', fork_step: 3 };
  var fromRow = ctx.fromCloudRow(row);
  check('a cloud row keeps its fork step and its parent row id', fromRow.fork && fromRow.fork.step === 3 && fromRow.parentCloudId === 'uuid-parent', JSON.stringify([fromRow.fork, fromRow.parentCloudId]));
  check('a cloud row with no fork step has no fork', ctx.fromCloudRow(Object.assign({}, row, { fork_step: null, parent_id: null })).fork === null);
  await ctx.openCloudDetail(fromRow);
  await delay(10);
  check('a copy opened here is branched from the same local detail as in the cloud', store.details.dChild && store.details.dChild.parentId === 'dParent', JSON.stringify(store.details.dChild));
  check('a copy opened here keeps the step it branched at', store.details.dChild && store.details.dChild.fork && store.details.dChild.fork.step === 3);
  reset();
  // localCopyOf is read from sketch/app/library.js (that file is not loaded whole here: it draws the page when it starts).
  var libSrc = fs.readFileSync(path.join(ROOT, 'sketch', 'app', 'library.js'), 'utf8');
  var from = libSrc.indexOf('function localCopyOf(');
  vm.runInContext(libSrc.slice(from, libSrc.indexOf('\n}\n', from) + 3), ctx);
  var localCopy = await ctx.localCopyOf(ctx.fromCloudRow(row));
  check('a local copy of a cloud branch keeps its parent and fork step', localCopy.parentId === 'dParent' && localCopy.fork.step === 3, JSON.stringify(localCopy));
  reset();
  var keepA = detailOf('dKeep', 1000);
  keepA.parentId = 'dParent'; keepA.fork = { step: 3 };
  ctx.detail = keepA; ctx.sessions = [];
  ctx.uploadToCloud();
  await delay(20);
  check('an upload of a branch sends its parent and fork step', uploadCalls.length === 1 && uploadCalls[0].plan.detail.parent_local_id === 'dParent' && uploadCalls[0].plan.detail.fork_step === 3,
    uploadCalls.length ? JSON.stringify([uploadCalls[0].plan.detail.parent_local_id, uploadCalls[0].plan.detail.fork_step]) : 'no upload');

  // A legacy record (no schema) is never replaced from the cloud, with the S5 message.
  var LEGACY = "This detail was saved by an older version and can't be replaced from the cloud here. Rename it, save it as new, then try again.";
  reset();
  A = detailOf('dA', 1000);
  ctx.detail = A; ctx.sessions = [];
  ctx.readOnlyIds = { dA: true };
  cloudRows.dA = { id: 'u-a', local_id: 'dA', name: 'Changed in the cloud', scale: A.scale, tags: [], metadata: {}, version: 1, updated_at: new Date(3000).toISOString() };
  var confirmed = 0;
  ctx.confirm = function () { confirmed++; return true; };
  ctx.uploadToCloud();
  await delay(20);
  check('a newer cloud copy is refused for a read-only record, with the S5 message', toasts.indexOf(LEGACY) >= 0, toasts.join(' | '));
  check('the refused load writes nothing: no version, no record write, no upload', !log.some(function (l) { return /^(saveVersion|put details|upload)/.test(l); }), log.join(' | '));
  check('the refused load does not change the detail', A.name === 'Detail dA' && A.modified === 1000);

  reset();
  ctx.readOnlyIds = {};
  store.details.dA = { id: 'dA', name: 'Old record', scale: A.scale, tags: [], items: [], modified: 1000 };   // no schema: legacy
  var cloudCopy = { id: 'u-a', local_id: 'dA', name: 'Cloud name', scale: A.scale, tags: [], items: [], metadata: {}, version: 1, updated_at: new Date(3000).toISOString() };
  confirmed = 0;
  ctx.confirm = function () { confirmed++; return true; };
  await ctx.openCloudDetail(Object.assign({}, cloudCopy, { id: 'dA', modified: 3000, cloud: cloudCopy }));
  check('opening a cloud copy over a legacy record refuses before asking, with the S5 message', toasts.indexOf(LEGACY) >= 0 && confirmed === 0, 'confirms asked: ' + confirmed);
  check('the legacy record is not written by the refused open', !log.some(function (l) { return /^put details/.test(l); }) && store.details.dA.name === 'Old record' && store.details.dA.schema === undefined);

  reset();
  store.details.dA = { id: 'dA', name: 'Stamped', scale: A.scale, tags: [], items: [], modified: 1000, schema: 'quick-detail/detail-1' };
  confirmed = 0;
  await ctx.openCloudDetail({ id: 'dA', name: 'Cloud name', scale: A.scale, tags: [], items: [], modified: 3000, cloud: cloudCopy, parentId: null, created: 1 });
  check('a record saved by this version can be replaced from the cloud after the question', confirmed === 1 && !toasts.some(function (t) { return t === LEGACY; }), 'confirms asked: ' + confirmed);

  reset();
  ctx.readOnlyIds = { dB: true };
  var B2 = detailOf('dB', 2000);
  ctx.detail = A;
  await ctx.saveChanged(B2);
  check('saving a read-only record that is not open writes nothing', !log.some(function (l) { return /^put details dB/.test(l); }), log.join(' | '));
  ctx.readOnlyIds = {};

  // #5: a download that replaces this browser's copy saves that copy as a cloud version first, after the open copy's
  // unsaved edits are written, and before the cloud copy is stored here.
  reset();
  var mineA = detailOf('dA', 1000);
  mineA.items = [{ id: 'local-only', kind: 'stroke', pts: [] }];
  store.details.dA = JSON.parse(JSON.stringify(Object.assign({}, mineA, { schema: 'quick-detail/detail-1' })));
  ctx.detail = mineA; ctx.sessions = [];
  cloudRows.dA = { id: 'u-a', local_id: 'dA', name: 'Cloud name', scale: mineA.scale, tags: [], metadata: {}, version: 4, updated_at: new Date(3000).toISOString() };
  ctx.confirm = function () { return true; };
  await ctx.openCloudDetail({ id: 'dA', name: 'Cloud name', scale: mineA.scale, tags: [], items: [], modified: 3000, cloud: cloudRows.dA, parentCloudId: null, fork: null, created: 1 });
  await delay(20);
  var order = function (prefix) { return log.findIndex(function (l) { return l.indexOf(prefix) === 0; }); };
  var iSave = order('saveNow'), iRow = order('cloudRowOf dA'), iVersion = order('saveCopyVersion dA'), iStore = order('saveDetail dA');
  check('a download over a changed copy writes the open copy first, keeps this browser\'s copy as a version, then stores the cloud copy',
    iSave >= 0 && iSave < iRow && iRow < iVersion && iVersion < iStore, log.join(' | '));
  check('the cloud copy then replaces the local one', store.details.dA && store.details.dA.name === 'Cloud name', JSON.stringify(store.details.dA && store.details.dA.name));

  // S4: an upload that stops part way leaves the detail not finished here; the next upload that completes clears it.
  reset();
  A = detailOf('dA', 1000);
  ctx.detail = A; ctx.sessions = [];
  uploadHook = function () { return Promise.reject(new Error('connection lost')); };
  ctx.uploadToCloud();
  await delay(20);
  check('a stopped upload marks the detail not finished on this device', kvUploads().dA && kvUploads().dA.unfinished === true, JSON.stringify(kvUploads().dA));
  var stoppedDot = ctx.uploadDot(A);
  check('the card shows the stopped upload as not finished', stoppedDot && /^Not finished/.test(stoppedDot.title), stoppedDot && stoppedDot.title);
  check('the failure is reported', fails.some(function (f) { return /connection lost/.test(f); }), fails.join(' | '));
  uploadHook = function () { return Promise.resolve(); };
  ctx.uploadToCloud();
  await delay(20);
  check('the next upload that completes clears the mark', kvUploads().dA && kvUploads().dA.unfinished === undefined && typeof kvUploads().dA.modified === 'number', JSON.stringify(kvUploads().dA));

  // S4: a cloud copy that was not finished is never loaded, and this device's copy finishes it.
  reset();
  A = detailOf('dA', 1000);
  ctx.detail = A; ctx.sessions = [];
  cloudRows.dA = { id: 'u-a', local_id: 'dA', name: 'Half written', scale: A.scale, tags: [], metadata: { incomplete: true }, version: 1, updated_at: new Date(3000).toISOString() };
  ctx.uploadToCloud();
  await delay(30);
  check('an unfinished cloud copy newer than this device is not loaded', !log.some(function (l) { return l === 'itemsOf u-a'; }) || log.indexOf('upload dA') >= 0, log.join(' | '));
  check('the unfinished cloud copy is kept as a version, then this copy is uploaded', log.indexOf('saveCopyVersion dA') >= 0 && log.indexOf('upload dA') > log.indexOf('saveCopyVersion dA'), log.join(' | '));
  check('the detail keeps its name (the half copy did not replace it)', A.name === 'Detail dA');

  // The cloud copy's mark, in the list.
  var cardRow = ctx.fromCloudRow({ local_id: 'dX', name: 'X', updated_at: new Date(1).toISOString(), metadata: { incomplete: true } });
  check('a cloud card of an unfinished copy is marked not finished', cardRow.notFinished === true && ctx.cloudMarkOf(cardRow).title === ctx.NOT_FINISHED_TITLE);
  check('a finished cloud card has no mark', ctx.cloudMarkOf(ctx.fromCloudRow({ local_id: 'dY', name: 'Y', updated_at: new Date(1).toISOString(), metadata: {} })) === null);

  // A download with no change to keep (this copy is not older) writes no version.
  reset();
  store.details.dA = Object.assign({}, mineA, { modified: 5000, schema: 'quick-detail/detail-1' });
  ctx.detail = null;
  cloudRows.dA = cloudRows.dA;
  await ctx.openCloudDetail({ id: 'dA', name: 'Cloud name', scale: mineA.scale, tags: [], items: [], modified: 3000, cloud: cloudRows.dA, parentCloudId: null, fork: null, created: 1 });
  await delay(20);
  check('a copy that is not older than the cloud one is kept, with no version written', !log.some(function (l) { return /^saveCopyVersion/.test(l); }) && !log.some(function (l) { return /^saveDetail/.test(l); }), log.join(' | '));

  console.log(failures ? failures + ' failed' : 'all cloud upload checks passed');
  process.exitCode = failures ? 1 : 0;
})().catch(function (e) { console.log('FAIL cloud upload checks threw: ' + (e && e.stack || e)); process.exitCode = 1; });
