// Node checks for the save bookkeeping in sketch/app/details.js: the unsaved mark and edit counts are kept per detail,
// a save of one detail cannot mark another detail's changes as saved, a save still in flight for the detail the sheet
// switched away from is covered by the flush, and each detail has its own live JSON timer (a quick switch keeps the
// old detail's last write). The app file is loaded into a vm context, with stand-ins for storage, the live file and the page.
// Run from the project folder:  node tests/save-marks.js
'use strict';
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function delay(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }

// ---- stand-ins ----
var stored = {};            // "store/id" -> the last record written
var putLog = [];            // every putMany, as the ids written
var failNextPut = {};       // id -> how many of its next putMany calls reject
var sessionsByDetail = {};  // detail id -> sessions (for sessionsOf)
var liveWrites = [];        // [id, text] in the order they were written
var linked = {};            // detail id -> linked to a live file
var marks = [];             // what the unsaved mark showed, in order
var toasts = [];
var localStore = {};

function putMany(writes) {
  var ids = writes.filter(function (w) { return w.store === 'details'; }).map(function (w) { return w.value.id; });
  var id = ids[0];
  putLog.push(id);
  if (failNextPut[id] > 0) { failNextPut[id]--; return Promise.reject(new Error('storage refused ' + id)); }
  return delay(20).then(function () {
    writes.forEach(function (w) { stored[w.store + '/' + (w.key !== undefined ? w.key : w.value.id)] = JSON.parse(JSON.stringify(w.value)); });
  });
}

var ctx = {
  console: console,
  setTimeout: setTimeout, clearTimeout: clearTimeout, Promise: Promise, JSON: JSON, Object: Object, Array: Array, Date: Date, Math: Math,
  Set: Set, String: String, Number: Number, Error: Error,
  localStorage: {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(localStore, k) ? localStore[k] : null; },
    setItem: function (k, v) { localStore[k] = String(v); },
    removeItem: function (k) { delete localStore[k]; }
  },
  SK: {
    DB: {
      putMany: putMany,
      put: function () { return Promise.resolve(); },
      sessionsOf: function (id) { return Promise.resolve(sessionsByDetail[id] || []); }
    },
    LiveFile: {
      linked: function (id) { return !!linked[id]; },
      write: function (id, text) { liveWrites.push([id, text]); return Promise.resolve(); },
      restore: function () { return Promise.resolve(null); }
    },
    parallelOf: function (d, takes) { return { id: d.id, name: d.name, takes: takes.length }; },
    SCALES: [{ key: '3"=1\'-0"', factor: 4 }], DEFAULT_SCALE: '3"=1\'-0"',
    scaleOf: function () { return { factor: 4 }; },
    itemsBounds: function () { return null; },
    usersOf: function () { return []; }
  },
  uid: function (p) { return p + Math.random().toString(36).slice(2); },
  cacheDetail: function (d) { ctx.sources[d.id] = d; },
  showSaveMark: function (text) { marks.push(text || ''); },
  toast: function (t) { toasts.push(t); },
  fail: function () {},
  redraw: function () {}, updateScenes: function () {}, renderLog: function () {},
  loadDetails: function () { return Promise.resolve([]); },
  W: function () { return 800; }, H: function () { return 600; },
  visible: function (items) { return items; }, acFor: function () { return {}; },
  endDraft: function () {}, stopRecording: function () { return Promise.resolve(); },
  exitReplay: function () {}, logHistory: { clear: function () {} },
  $: function () { return { appendChild: function () {} }; }, el: function () { return {}; },
  readOnlyIds: {}, sources: {}, allDetails: [], detail: null, sessions: [], take: null, pb: null,
  saveTimer: 0, panelKind: null, ops: [], redos: [], sel: null, view: null, originHost: null, defaultsOnly: null
};
ctx.window = ctx;
vm.createContext(ctx);
var src = fs.readFileSync(path.join(__dirname, '..', 'sketch', 'app', 'details.js'), 'utf8');
vm.runInContext(src, ctx, { filename: 'details.js' });
// The mark is drawn in the page's title block; here it is recorded instead.
ctx.showSaveMark = function (text) { marks.push(text || ''); };
// recording.js is loaded too: its stop, and the wait openDetail makes for a take being saved (section 8).
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'sketch', 'app', 'recording.js'), 'utf8'), ctx, { filename: 'recording.js' });

function detailOf(id, name) {
  return { id: id, name: name, scale: '3"=1\'-0"', tags: [], items: [], parentId: null, created: 1, modified: 1, rating: 1 };
}
var A = detailOf('dA', 'Detail A'), B = detailOf('dB', 'Detail B');
ctx.sources.dA = A; ctx.sources.dB = B;

(async function run() {
  // ---- 1. counts are per detail: a save of B does not mark A's change as saved ----
  ctx.detail = A;
  ctx.editCounts.dA = 1;                 // an edit to A, not saved yet
  ctx.detail = B;                        // the sheet switched to B
  await ctx.saveDetail(B, [], null);     // B saves with nothing changed
  check('a save of B does not clear the unsaved state of A', ctx.unsavedFor('dA') === true);
  ctx.detail = A;
  check('A still shows as unsaved when it is the open detail', ctx.unsavedNow() === true);

  // ---- 2. an edit to B made while A's save is in flight keeps B unsaved after A lands ----
  ctx.detail = A;
  await ctx.saveDetail(A, [], null);     // A lands
  check('A is saved once its own save lands', ctx.unsavedFor('dA') === false);
  ctx.detail = B;
  ctx.editCounts.dB = 1;                 // an edit to B
  failNextPut.dA = 0;
  var inflight = ctx.saveDetail(A, [], null);   // A saved again, still in flight when B is edited
  ctx.editCounts.dB = 2;                 // one more edit to B while A's save runs
  await inflight;
  check('a save of A that started before B was edited does not mark B saved', ctx.unsavedFor('dB') === true,
    'landed B=' + ctx.landedCounts.dB + ' edits B=' + ctx.editCounts.dB);

  // ---- 3. the unsaved mark follows the open detail only ----
  marks = [];
  ctx.detail = A;
  ctx.editCounts.dA = 5;
  ctx.showSaveMark('Not saved yet');
  await ctx.saveDetail(B, [], null);     // B saves while A is open: the mark is not cleared by B
  check('a save of a detail that is not open does not touch the mark', marks.length === 1 && marks[0] === 'Not saved yet', JSON.stringify(marks));

  // ---- 4. a failed save of the detail the sheet switched away from is saved again by the flush ----
  ctx.detail = A;
  await ctx.saveDetail(A, [], null).catch(function () {});   // settle A
  ctx.editCounts.dA = (ctx.editCounts.dA || 0) + 1;         // an unsaved change to A
  ctx.sources.dA = Object.assign({}, A, { name: 'Detail A, changed' });
  ctx.sources.dA.items = [{ id: 'x1', kind: 'stroke', pts: [] }];
  failNextPut.dA = 1;
  ctx.detail = B;                                           // switched away while A's save fails
  await ctx.saveDetail(ctx.sources.dA, [], null).catch(function () {});
  check('the failed save leaves A unsaved', ctx.unsavedFor('dA') === true);
  putLog.length = 0;
  ctx.flushUnsaved();
  await delay(80);
  check('the flush saves the unsaved detail it switched away from', putLog.indexOf('dA') >= 0 && ctx.unsavedFor('dA') === false, 'writes: ' + putLog.join(','));
  check('the saved copy of A is the changed one', stored['details/dA'] && stored['details/dA'].name === 'Detail A, changed');

  // ---- 5. the pending copy is removed only for the detail that landed ----
  ctx.detail = B;
  localStore[ctx.PENDING_KEY] = JSON.stringify(A);
  ctx.clearPendingCopy('dB');
  check('a save of B does not remove the pending copy of A', localStore[ctx.PENDING_KEY] !== undefined);
  ctx.clearPendingCopy('dA');
  check('a save of A removes its own pending copy', localStore[ctx.PENDING_KEY] === undefined);

  // ---- 6. live JSON: each detail has its own timer, and the flush writes a detail while it is still open ----
  linked.dA = true; linked.dB = true;
  liveWrites.length = 0;
  ctx.detail = A;
  ctx.sessions = [];
  ctx.scheduleLive();                     // A has a write waiting
  check('A has a live write waiting', !!ctx.liveTimers.dA);
  ctx.flushLive('dA');                    // the sheet is about to leave A: its last state is written now, while A is open
  await delay(10);                        // the write itself follows the live file's queue
  check('the flush writes A at once and clears its timer', liveWrites.length === 1 && liveWrites[0][0] === 'dA' && !ctx.liveTimers.dA,
    liveWrites.map(function (w) { return w[0]; }).join());
  ctx.detail = B;
  ctx.sessions = [];
  ctx.scheduleLive();                     // B is not held back by anything of A's
  check('B gets its own live write timer', !!ctx.liveTimers.dB);
  await delay(300);
  check('B writes its own file after its timer', liveWrites.filter(function (w) { return w[0] === 'dB'; }).length === 1);
  check('no timers are left after the writes', Object.keys(ctx.liveTimers).length === 0, Object.keys(ctx.liveTimers).join());

  // ---- 7. opening another detail writes the old detail's pending live file first ----
  linked.dA = true;
  ctx.detail = A;
  ctx.sessions = [];
  liveWrites.length = 0;
  ctx.scheduleLive();                     // A's write waits when the sheet is switched to B
  await ctx.openDetail(B);
  check('opening B writes the live file of A before the sheet switches', liveWrites.some(function (w) { return w[0] === 'dA'; }), liveWrites.map(function (w) { return w[0]; }).join());
  await delay(300);
  check('the old timer does not write A again after the switch', liveWrites.filter(function (w) { return w[0] === 'dA'; }).length === 1);

  // ---- 8. a take that is stopped is stored before a switch of detail (S2): the switch waits for the save ----
  var storedTakes = [];
  var slowStop = function (r) {
    return delay(60).then(function () { return { duration: 2000, audio: null }; });
  };
  ctx.SK.stopTake = slowStop;
  ctx.SK.DB.put = function (store, value) { if (store === 'sessions') { storedTakes.push(value.id); } return delay(5).then(function () { return undefined; }); };
  ctx.uid = function (p) { return p + 'take'; };
  ctx.detail = A; ctx.sessions = []; ctx.take = { events: [{ t: 0, type: 'put' }], speech: [], voice: [], detailId: 'dA', scale: A.scale, base: [], audioOffset: 0 };
  ctx.showRec = function () {};
  ctx.updateScenes = function () {};
  ctx.stopTimer = 0;
  var stopped = ctx.stopRecording();
  check('a stop returns its save, not an empty result', typeof stopped.then === 'function');
  check('a stopped take is no longer recording while it is saved', ctx.take === null && ctx.takeSaves === 1);
  var switched = false;
  var wait = ctx.openDetail(B).then(function () { switched = true; });
  await delay(20);
  check('a switch of detail waits until the stopped take is stored', switched === false && ctx.detail === A, 'detail is ' + (ctx.detail && ctx.detail.id));
  await wait;
  check('the take is stored and added to the detail it was made on, before the switch', storedTakes.indexOf('rtake') >= 0 && ctx.detail === B && ctx.takeSaves === 0,
    'stored: ' + storedTakes.join() + ', detail ' + (ctx.detail && ctx.detail.id));

  console.log(failures ? failures + ' failed' : 'all save-mark checks passed');
  process.exitCode = failures ? 1 : 0;
})().catch(function (e) { console.log('FAIL save-mark checks threw: ' + (e && e.stack || e)); process.exitCode = 1; });
