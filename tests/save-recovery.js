// QD-TEST-003: an interrupted or failed save leaves the last safely saved state recoverable, in the real page with real IndexedDB.
// A detail is saved successfully (version 1). A later save (version 2) is then made to fail in one of two places:
//   1  at the first write (the 'details' record is refused, so nothing of version 2 is stored by that write),
//   2  at the second write (the 'details' record is written, then the 'parallels' write is refused).
// The failure is simulated by a wrapper around SK.DB.put that rejects for one store only. The wrapper is restored at the end.
// After each failure the page is reloaded, and the stored record and parallel are read back.
// Checks, for each failure point:
//   (a) first write only: the stored details record is exactly as the last successful save left it,
//   (b) the stored details record and its parallel come from the same save,
//   (c) the detail can be opened in the app, and its items match the last successful save.
// (b) is also checked straight after the failure, before any reload. Opening a detail rewrites its parallel from the
// details record (openDetail in sketch/app/details.js), so a reload can hide a mismatch that the store held a moment earlier.
// The checks are kept even where the app does not behave as the roadmap requires. A FAIL line means the app did that, not the test.
// Each run uses a new browser context (a temporary profile), so no real user document is touched.
// Run from the project folder:  node tests/save-recovery.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip (the runner counts that as a failure).
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the save recovery test did not run.');
  process.exit(0);
}

var page_ = path.resolve(path.join(__dirname, '..', 'index.html'));
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function info(name, text) { console.log('info ' + name + '  ' + text); }

// Wait until the app has started and a detail is open.
async function ready(page) {
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
}

// Refuses writes at the IndexedDB layer, below any wrapper the app uses: while window.__qd003.armed names a store,
// a put to that object store throws, as a refused write does. Everything else goes through to the browser.
// (Moved from wrapping SK.DB.put: a save now writes both stores through SK.DB.putMany, so SK.DB.put is not on its path.)
async function installWrapper(page) {
  await page.evaluate(function () {
    var proto = IDBObjectStore.prototype;
    window.__qd003 = { armed: null, original: proto.put };
    proto.put = function () {
      if (window.__qd003.armed === this.name) throw new Error('simulated write failure on ' + this.name);
      return window.__qd003.original.apply(this, arguments);
    };
  });
}
// Puts the original IndexedDB put back.
async function restoreWrapper(page) {
  await page.evaluate(function () {
    if (window.__qd003) { IDBObjectStore.prototype.put = window.__qd003.original; delete window.__qd003; }
  });
}

// Version 1 of a detail: a stroke and a note with a leader. Shapes as the app writes them (see tests/detail-reopen.js).
function fixtureItems(noteText) {
  return [
    { id: 's1', kind: 'stroke', t0: 0, w: 0.02, c: 'ink', pts: [[0, 0, 0.5, 0], [4, 0, 0.5, 16], [4, 3, 0.5, 16]] },
    { id: 'n1', kind: 'note', text: noteText, c: 'ink', at: [1, 2], width: 3, height: null, size: 0.125, justify: 'left',
      leaders: [{ id: 'l1', tip: [0, 0], bends: [], arrow: true }] }
  ];
}

// Saves version 1 of a new detail successfully and returns its id and items.
async function saveVersionOne(page, name) {
  return page.evaluate(async function (args) {
    var d = newDetail(args.name);
    d.items = args.items;
    openDetail(d);
    await saveNow();
    return { id: d.id, name: d.name, items: JSON.stringify(d.items) };
  }, { name: name, items: fixtureItems('Version one note') });
}

// Makes version 2 (a second stroke and a changed note) and saves it with one store's writes refused.
// Returns the error the save reported, if any.
async function failingSave(page, id, store) {
  return page.evaluate(async function (args) {
    await loadDetails();
    var d = allDetails.filter(function (x) { return x.id === args.id; })[0];
    openDetail(d);
    await new Promise(function (r) { setTimeout(r, 200); });
    var note = detail.items.filter(function (i) { return i.kind === 'note'; })[0];
    note.text = 'Version two note';
    detail.items.push({ id: 's2', kind: 'stroke', t0: 0, w: 0.02, c: 'ink', pts: [[0, 1, 0.5, 0], [2, 1, 0.5, 16]] });
    window.__qd003.armed = args.store;
    var error = null;
    try { await saveNow(); } catch (e) { error = e && e.message || String(e); }
    window.__qd003.armed = null;
    return error;
  }, { id: id, store: store });
}

// Reads the stored record and its parallel back from IndexedDB.
async function readStored(page, id) {
  return page.evaluate(async function (id) {
    return { d: await SK.DB.get('details', id), p: await SK.DB.get('parallels', id) };
  }, id);
}

// Opens the detail through the app, as a person would, and returns its items.
async function reopen(page, id) {
  return page.evaluate(async function (id) {
    await loadDetails();
    var d = allDetails.filter(function (x) { return x.id === id; })[0];
    if (!d) return null;
    openDetail(d);
    await new Promise(function (r) { setTimeout(r, 200); });
    return JSON.stringify(detail.items);
  }, id);
}

// True when the stored parallel was made from the same save as the stored record: same items, same name.
function sameSave(stored) {
  if (!stored.d || !stored.p) return false;
  return JSON.stringify(stored.p.items) === JSON.stringify(stored.d.items) && stored.p.detail && stored.p.detail.name === stored.d.name;
}

(async function () {
  var browser = await playwright.chromium.launch();
  var context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  var page = await context.newPage();
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  page.on('dialog', function (d) { d.accept(); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });

  // Scenario 1: the first write fails (the details record).
  await page.goto('file://' + page_);
  await ready(page);
  await installWrapper(page);
  var one = await saveVersionOne(page, 'QD-TEST-003 first write');
  await page.reload();
  await ready(page);
  await installWrapper(page);
  var base1 = await readStored(page, one.id);
  check('baseline: version 1 is stored before any failure', !!base1.d && JSON.stringify(base1.d.items) === one.items && sameSave(base1));

  var err1 = await failingSave(page, one.id, 'details');
  await page.waitForTimeout(300);   // let any write already started settle, as it would before the user reloads
  info('first write: the save reported', err1 || 'no error');
  var raw1 = await readStored(page, one.id);   // what the store holds before any reload
  info('first write, before reload: details items', raw1.d ? JSON.stringify(raw1.d.items.map(function (i) { return i.kind + (i.text ? ' "' + i.text + '"' : ''); })) : 'no record');
  info('first write, before reload: parallel items', raw1.p ? JSON.stringify(raw1.p.items.map(function (i) { return i.kind + (i.text ? ' "' + i.text + '"' : ''); })) : 'no parallel');
  check('(b) first write fails: before any reload, the details record and its parallel come from the same save', sameSave(raw1),
    sameSave(raw1) ? '' : 'mismatched in the store until the next open');
  await page.reload();
  await ready(page);
  var after1 = await readStored(page, one.id);
  info('first write: stored details items', after1.d ? JSON.stringify(after1.d.items.map(function (i) { return i.kind + (i.text ? ' "' + i.text + '"' : ''); })) : 'no record');
  info('first write: stored parallel items', after1.p ? JSON.stringify(after1.p.items.map(function (i) { return i.kind + (i.text ? ' "' + i.text + '"' : ''); })) : 'no parallel');

  check('(a) first write fails: the stored details record is exactly as the last successful save left it',
    !!after1.d && JSON.stringify(after1.d) === JSON.stringify(base1.d), err1 ? '' : 'the save did not report an error');
  check('(b) first write fails: the stored details record and its parallel come from the same save', sameSave(after1),
    sameSave(after1) ? '' : 'mismatched after reload');
  var opened1 = await reopen(page, one.id);
  check('(c) first write fails: the detail can be opened in the app', opened1 !== null);
  check('(c) first write fails: its items match the last successful save', opened1 === one.items,
    opened1 === one.items ? '' : 'opened items differ from version 1');
  await restoreWrapper(page);

  // Scenario 2: the first write succeeds, the second (the parallel) fails.
  await page.reload();
  await ready(page);
  await installWrapper(page);
  var two = await saveVersionOne(page, 'QD-TEST-003 second write');
  await page.reload();
  await ready(page);
  await installWrapper(page);
  var base2 = await readStored(page, two.id);
  check('baseline: version 1 of the second detail is stored before any failure', !!base2.d && JSON.stringify(base2.d.items) === two.items && sameSave(base2));

  var err2 = await failingSave(page, two.id, 'parallels');
  await page.waitForTimeout(300);
  info('second write: the save reported', err2 || 'no error');
  var raw2 = await readStored(page, two.id);   // what the store holds before any reload
  info('second write, before reload: details items', raw2.d ? JSON.stringify(raw2.d.items.map(function (i) { return i.kind + (i.text ? ' "' + i.text + '"' : ''); })) : 'no record');
  info('second write, before reload: parallel items', raw2.p ? JSON.stringify(raw2.p.items.map(function (i) { return i.kind + (i.text ? ' "' + i.text + '"' : ''); })) : 'no parallel');
  check('(b) second write fails: before any reload, the details record and its parallel come from the same save', sameSave(raw2),
    sameSave(raw2) ? '' : 'mismatched in the store until the next open');
  await page.reload();
  await ready(page);
  var after2 = await readStored(page, two.id);
  info('second write: stored details items', after2.d ? JSON.stringify(after2.d.items.map(function (i) { return i.kind + (i.text ? ' "' + i.text + '"' : ''); })) : 'no record');
  info('second write: stored parallel items', after2.p ? JSON.stringify(after2.p.items.map(function (i) { return i.kind + (i.text ? ' "' + i.text + '"' : ''); })) : 'no parallel');

  check('(b) second write fails: the stored details record and its parallel come from the same save', sameSave(after2),
    sameSave(after2) ? '' : 'mismatched after reload');
  var opened2 = await reopen(page, two.id);
  check('(c) second write fails: the detail can be opened in the app', opened2 !== null);
  check('(c) second write fails: its items match the last successful save', opened2 === two.items,
    opened2 === two.items ? '' : 'opened items differ from version 1');
  await restoreWrapper(page);

  check('no page errors during the run', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failures ? failures + ' check(s) failed' : 'all save recovery checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.log('FAIL save recovery test stopped: ' + (e && e.message)); process.exit(1); });
