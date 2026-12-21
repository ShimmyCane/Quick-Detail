// Node checks for the device identity and the conflict rule (owner decision: each device has its own id and label; when
// both the local copy and the cloud copy changed since they last agreed, the copy that loses is kept as a new detail
// named "<name>_<device label>", tagged conflict). Run from the project folder:  node tests/device-conflict.js
// Part 1 runs the pure helpers in sketch/cloud.js. Part 2 runs the app flow in sketch/app/cloud-ui.js in a vm context,
// with the page, the storage and the cloud client as stand-ins that record calls (the same way tests/cloud-upload.js does).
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

// ---- part 1: the device id, the label and the rule (pure) ----
function memoryStorage(initial) {
  var m = new Map(Object.entries(initial || {}));
  return {
    getItem: function (k) { return m.has(k) ? m.get(k) : null; },
    setItem: function (k, v) { m.set(k, String(v)); },
    removeItem: function (k) { m.delete(k); },
    map: m
  };
}
require('../sketch/cloud.js');
var SK = globalThis.SK;

var st = memoryStorage();
var id1 = SK.deviceId(st);
var id2 = SK.deviceId(st);
check('the device id is six letters and digits', /^[a-z0-9]{6}$/.test(id1), id1);
check('the device id is created once and then stays the same', id1 === id2 && st.map.get('qd.deviceId') === id1, id1 + ' / ' + id2);
check('a browser that already has an id keeps it', SK.deviceId(memoryStorage({ 'qd.deviceId': 'abc123' })) === 'abc123');
check('the id comes from the random source given', SK.newDeviceId(function () { return 0; }) === 'aaaaaa' && SK.newDeviceId(function () { return 0.99; }) === '999999');
var blocked = { getItem: function () { throw new Error('no storage'); }, setItem: function () { throw new Error('no storage'); } };
check('a browser that refuses storage still gets one stable id for the session', SK.deviceId(blocked) === SK.deviceId(blocked));

check('the default label is device- and the id', SK.deviceLabel(memoryStorage({ 'qd.deviceId': 'a1b2c3' })) === 'device-a1b2c3');
var named = memoryStorage({ 'qd.deviceId': 'a1b2c3' });
check('a renamed device shows its name, with spaces tidied', SK.setDeviceLabel(named, '  Office   laptop ') === 'Office laptop' && SK.deviceLabel(named) === 'Office laptop');
check('a name longer than 40 characters is cut to 40', SK.setDeviceLabel(named, new Array(60).join('x')).length === 40);
check('an empty name brings the default back', SK.setDeviceLabel(named, '   ') === 'device-a1b2c3' && !named.map.has('qd.deviceLabel'));

function row(updated, metadata) { return { id: 'uuid-1', local_id: 'dA', name: 'Cloud name', updated_at: new Date(updated).toISOString(), metadata: metadata }; }
var withInfo = { device: 'device-cloud1', syncedModified: 2400 };
// Both changed: this copy after 2000 (when they last agreed), the cloud copy after 2000 too.
check('a conflict: both copies changed since they last agreed', SK.isConflict(2300, row(2400, withInfo), 2000) === true);
check('no conflict: only this copy changed', SK.isConflict(2300, row(2000, withInfo), 2000) === false);
check('no conflict: only the cloud copy changed', SK.isConflict(2000, row(2400, withInfo), 2000) === false);
check('no conflict: neither changed', SK.isConflict(2000, row(2000, withInfo), 2000) === false);
check('no conflict: the two edit times are the same', SK.isConflict(2400, row(2400, withInfo), 2000) === false);
check('no conflict: they never agreed (no last seen time)', SK.isConflict(2300, row(2400, withInfo), null) === false);
check('no conflict: no cloud row', SK.isConflict(2300, null, 2000) === false);
check('no conflict: a row with no device name (written before this rule)', SK.isConflict(2300, row(2400, { syncedModified: 2400 }), 2000) === false);
check('no conflict: a row with no synced time (written before this rule)', SK.isConflict(2300, row(2400, { device: 'x' }), 2000) === false);
check('no conflict: a row with no metadata at all (an old row)', SK.isConflict(2300, row(2400, undefined), 2000) === false);
check('no conflict: an unfinished cloud copy', SK.isConflict(2300, row(2400, Object.assign({ incomplete: true }, withInfo)), 2000) === false);
check('the conflict copy is named name_device label', SK.conflictName('Wall head', 'device-a1b2c3', []) === 'Wall head_device-a1b2c3');
check('a taken conflict name gets a counter', SK.conflictName('Wall head', 'device-a1b2c3', ['Wall head_device-a1b2c3']) === 'Wall head_device-a1b2c3_2'
  && SK.conflictName('Wall head', 'device-a1b2c3', ['Wall head_device-a1b2c3', 'Wall head_device-a1b2c3_2']) === 'Wall head_device-a1b2c3_3');

// ---- part 2: the app flow (sketch/app/cloud-ui.js in a vm context) ----
var log = [];
var toasts = [];
var fails = [];
var store = { details: {}, kv: {} };
var cloudRows = {};
var cloudItems = {};       // the drawing of each cloud row, by row id
var uploadCalls = [];
var signedIn = true;
var confirms = 0;
var newIds = 0;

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
  confirm: function () { confirms++; return true; },
  lib: { view: 'library', cloudRows: null, sessions: {} },
  openLibrary: function () { log.push('openLibrary'); },
  closeLibrary: function () { log.push('closeLibrary'); },
  renderCloud: function () {}, renderLibrary: function () {}, renderBin: function () {},
  openDetail: function (d) { log.push('openDetail ' + d.id); return Promise.resolve(); },
  saveNow: function () { return Promise.resolve(); },
  newDetail: function (name) {
    newIds++;
    return { id: 'new' + newIds, name: name, scale: '3"=1\'-0"', tags: [], items: [], parentId: null, created: 1, modified: 1, rating: 1 };
  },
  saveDetail: function (d) { log.push('saveDetail ' + d.id); store.details[d.id] = JSON.parse(JSON.stringify(d)); return Promise.resolve(); },
  cacheDetail: function () {},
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
    all: function (s) { return Promise.resolve(Object.keys(store[s] || {}).map(function (k) { return store[s][k]; })); },
    sessionsOf: function () { return Promise.resolve([]); }
  },
  stopTake: function () { return Promise.reject(new Error('not used here')); },
  Cloud: null
};
vm.createContext(ctx);
function load(rel) { vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel }); }
['sketch/core.js', 'sketch/units.js', 'sketch/annot.js', 'sketch/analyze.js', 'sketch/cloud.js'].forEach(load);

ctx.SK.Cloud = {
  ready: function () { return true; },
  session: function () { return Promise.resolve(signedIn ? { user: {} } : null); },
  cloudRowOf: function (localId) { log.push('cloudRowOf ' + localId); return Promise.resolve(cloudRows[localId] || null); },
  upload: function (plan, media) { log.push('upload ' + plan.detail.local_id); uploadCalls.push({ plan: plan, media: media }); return Promise.resolve({ recordings: 0 }); },
  itemsOf: function (rowId) { log.push('itemsOf ' + rowId); return Promise.resolve(cloudItems[rowId] || []); },
  saveVersion: function (rowId, localId, version) { log.push('saveVersion ' + localId + ' v' + version); return Promise.resolve(version); },
  setPreview: function () { return Promise.resolve(); },
  localIdOf: function () { return Promise.resolve(null); },
  details: function () { return Promise.resolve([]); }
};
load('sketch/app/cloud-ui.js');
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

function wall(id) { return { id: id, kind: 'stroke', t0: 0, w: 0.1, pts: [[0, 0, 0.5, 0], [0, 10, 0.5, 1000]] }; }
function detailOf(id, name, modified) {
  return { id: id, name: name, scale: '3"=1\'-0"', tags: ['door'], items: [wall('w-' + id)], parentId: null, created: 1, modified: modified, rating: 2, fireRating: null };
}
function reset() {
  log = []; toasts = []; fails = []; uploadCalls = []; cloudRows = {}; cloudItems = {}; confirms = 0;
  store.details = {}; store.kv = {}; ctx.readOnlyIds = {}; ctx.detail = null;
}
// The cloud row of detail dA: the cloud changed at 2400, after both sides agreed on 2000.
function cloudRowA(metadata, updated) {
  return { id: 'uuid-1', local_id: 'dA', name: 'Cloud name', scale: '3"=1\'-0"', tags: ['door'], metadata: metadata, version: 2,
    updated_at: new Date(updated || 2400).toISOString() };
}
var DEVICE_INFO = { device: 'device-cloud1', syncedModified: 2400, rating: 3 };
var CLOUD_WALL = wall('cloud-wall');

(async function run() {
  // Conflict, this copy newer: the cloud copy is kept as "Cloud name_device-cloud1" and this copy goes up.
  reset();
  var A = Object.assign(detailOf('dA', 'Detail dA', 3000), { cloudSeen: 2000 });
  ctx.detail = A; ctx.sessions = [];
  cloudRows.dA = cloudRowA(DEVICE_INFO);
  cloudItems['uuid-1'] = [CLOUD_WALL];
  ctx.uploadToCloud();
  await delay(40);
  var kept = Object.keys(store.details).map(function (k) { return store.details[k]; }).filter(function (r) { return r.id !== 'dA'; })[0];
  check('a conflict with this copy newer keeps the cloud copy as a new detail', !!kept, Object.keys(store.details).join(','));
  check('the kept copy is named name_device label of the cloud copy', kept && kept.name === 'Cloud name_device-cloud1', kept && kept.name);
  check('the kept copy is tagged conflict, and keeps the drawing of the cloud copy', kept && kept.tags.indexOf('conflict') >= 0 && kept.tags.indexOf('door') >= 0
    && kept.items.length === 1 && kept.items[0].id === 'cloud-wall', JSON.stringify(kept && kept.tags));
  check('the kept copy has an id of its own', kept && kept.id !== 'dA');
  check('the newer copy keeps the detail name and goes up', uploadCalls.length === 1 && uploadCalls[0].plan.detail.local_id === 'dA' && A.name === 'Detail dA');
  check('no version is written for the copy that lost the conflict', !log.some(function (l) { return /^saveVersion|^saveCopyVersion/.test(l); }), log.join(' | '));
  check('the upload records this device as the writer, and the edit time it agrees on',
    uploadCalls.length === 1 && uploadCalls[0].plan.detail.metadata.device === ctx.deviceLabel()
    && uploadCalls[0].plan.detail.metadata.syncedModified === 3000, JSON.stringify(uploadCalls[0] && uploadCalls[0].plan.detail.metadata));
  check('the device label is "device-" and an id', /^device-[a-z0-9]{6}$/.test(ctx.deviceLabel()), ctx.deviceLabel());

  // Conflict, the cloud copy newer: this copy is kept as "Detail dA_<this device>" and the cloud copy is loaded here.
  reset();
  A = Object.assign(detailOf('dA', 'Detail dA', 2100), { cloudSeen: 2000 });
  store.details.dA = Object.assign({}, A, { schema: 'quick-detail/detail-1' });
  ctx.detail = A; ctx.sessions = [];
  cloudRows.dA = cloudRowA(DEVICE_INFO);
  cloudItems['uuid-1'] = [CLOUD_WALL];
  ctx.uploadToCloud();
  await delay(40);
  var mine = Object.keys(store.details).map(function (k) { return store.details[k]; }).filter(function (r) { return r.id !== 'dA'; })[0];
  check('a conflict with the cloud copy newer keeps this browser\'s copy as a new detail', !!mine && mine.name === 'Detail dA_' + ctx.deviceLabel(), mine && mine.name);
  check('that copy keeps this browser\'s drawing and is tagged conflict', mine && mine.items[0].id === 'w-dA' && mine.tags.indexOf('conflict') >= 0);
  check('the detail takes the cloud name and drawing', A.name === 'Cloud name' && A.items[0].id === 'cloud-wall', A.name);
  check('the cloud copy is loaded, not uploaded, and no version is written', uploadCalls.length === 0 && !log.some(function (l) { return /^saveVersion|^saveCopyVersion/.test(l); }), log.join(' | '));
  check('the person is told where this browser\'s copy went', toasts.some(function (t) { return /is in the library as "Detail dA_/.test(t); }), toasts.join(' | '));

  // A name already taken gets a counter.
  reset();
  A = Object.assign(detailOf('dA', 'Detail dA', 3000), { cloudSeen: 2000 });
  ctx.detail = A; ctx.sessions = [];
  store.details.taken = { id: 'taken', name: 'Cloud name_device-cloud1', tags: [], items: [], schema: 'quick-detail/detail-1' };
  cloudRows.dA = cloudRowA(DEVICE_INFO);
  ctx.uploadToCloud();
  await delay(40);
  check('a conflict copy whose name is taken gets _2', Object.values(store.details).some(function (r) { return r.name === 'Cloud name_device-cloud1_2'; }),
    Object.values(store.details).map(function (r) { return r.name; }).join(' | '));

  // Only one side changed: no conflict copy, and the same handling as before.
  reset();
  A = Object.assign(detailOf('dA', 'Detail dA', 3000), { cloudSeen: 2000 });
  ctx.detail = A; ctx.sessions = [];
  cloudRows.dA = cloudRowA(DEVICE_INFO, 2000);   // the cloud has not changed since they agreed
  ctx.uploadToCloud();
  await delay(40);
  check('only this copy changed: no conflict copy, the detail uploads', uploadCalls.length === 1 && Object.keys(store.details).length === 1, Object.keys(store.details).join(','));
  reset();
  A = Object.assign(detailOf('dA', 'Detail dA', 2000), { cloudSeen: 2000 });
  store.details.dA = Object.assign({}, A, { schema: 'quick-detail/detail-1' });
  ctx.detail = A; ctx.sessions = [];
  cloudRows.dA = cloudRowA(DEVICE_INFO);   // the cloud changed; this copy did not
  ctx.uploadToCloud();
  await delay(40);
  check('only the cloud copy changed: no conflict copy, the cloud copy is loaded', Object.keys(store.details).length === 1 && uploadCalls.length === 0 && A.name === 'Cloud name',
    Object.keys(store.details).join(','));

  // Old rows (no device, no synced time) are not conflicts: they keep the old handling, the cloud copy saved as a version.
  reset();
  A = Object.assign(detailOf('dA', 'Detail dA', 2100), { cloudSeen: 2000 });
  store.details.dA = Object.assign({}, A, { schema: 'quick-detail/detail-1' });
  ctx.detail = A; ctx.sessions = [];
  cloudRows.dA = cloudRowA({ rating: 3 });
  ctx.uploadToCloud();
  await delay(40);
  check('an old row with both sides changed: no conflict copy, the cloud copy is loaded and this copy saved as a version',
    Object.keys(store.details).length === 1 && log.indexOf('saveCopyVersion dA') >= 0 && A.name === 'Cloud name' && uploadCalls.length === 0, log.join(' | '));
  check('an old row loads and reads as a cloud copy', ctx.fromCloudRow(cloudRowA({ rating: 3 })).name === 'Cloud name' && ctx.fromCloudRow({ local_id: 'x', name: 'X', updated_at: new Date(1).toISOString() }).notFinished === false);

  // Opening a cloud copy here: a conflict keeps this browser's copy as a new detail and loads the cloud copy, with no question.
  reset();
  store.details.dA = { id: 'dA', name: 'Mine', scale: '3"=1\'-0"', tags: [], items: [wall('mine')], parentId: null, created: 1, modified: 2100,
    cloudSeen: 2000, rating: 1, schema: 'quick-detail/detail-1' };
  cloudItems['uuid-1'] = [CLOUD_WALL];
  var fromList = ctx.fromCloudRow(cloudRowA(DEVICE_INFO));
  await ctx.openCloudDetail(fromList);
  await delay(20);
  var keptOpen = Object.values(store.details).filter(function (r) { return r.id !== 'dA'; })[0];
  check('opening a conflicting cloud copy keeps this browser\'s copy as a new detail', !!keptOpen && keptOpen.name === 'Mine_' + ctx.deviceLabel() && keptOpen.tags.indexOf('conflict') >= 0,
    keptOpen && keptOpen.name);
  check('the cloud copy replaces the detail here, with no question asked', store.details.dA.name === 'Cloud name' && confirms === 0, 'confirms: ' + confirms);

  if (failures) { console.log(failures + ' FAIL'); process.exitCode = 1; }
  else console.log('all device and conflict checks passed');
})().catch(function (e) { console.log('FAIL the device checks threw: ' + (e && e.stack || e)); process.exitCode = 1; });
