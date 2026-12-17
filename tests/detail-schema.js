// QD-DATA-001: a detail saved now carries the schema field, and a detail saved before the field existed opens unchanged.
//   1  a detail saved now has schema 'quick-detail/detail-1' in the stored record,
//   2  a record written without a schema field opens in the app and its items are unchanged,
//   3  opening that record does not write it back: its stored JSON is the same before and after the open.
// The page is reloaded between save and read, so nothing is read from memory.
// The schema-less record is written straight into IndexedDB, because SK.DB.put now adds the field.
// Each run uses a new browser profile, so no real user document is touched.
// Run from the project folder:  node tests/detail-schema.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip (the runner counts that as a failure).
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the detail schema test did not run.');
  process.exit(0);
}

var page_ = path.resolve(path.join(__dirname, '..', 'index.html'));
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

// Wait until the app has started and a detail is open.
async function ready(page) {
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
}

(async function () {
  var browser = await playwright.chromium.launch();
  var page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  page.on('dialog', function (d) { d.accept(); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });
  await page.goto('file://' + page_);
  await ready(page);

  // 1: a detail saved now carries the schema.
  var newId = await page.evaluate(async function () {
    var d = newDetail('QD-DATA-001 new detail');
    d.items = [
      { id: 's1', kind: 'stroke', t0: 0, w: 0.02, c: 'ink', pts: [[0, 0, 0.5, 0], [4, 0, 0.5, 16], [4, 3, 0.5, 16]] },
      { id: 'n1', kind: 'note', text: 'Schema check note', c: 'ink', at: [1, 2], width: 3, height: null, size: 0.125, justify: 'left', leaders: [] }
    ];
    openDetail(d);
    await saveNow();
    return d.id;
  });
  await page.reload();
  await ready(page);
  var stored = await page.evaluate(async function (id) { return SK.DB.get('details', id); }, newId);
  check('1: a detail saved now has schema quick-detail/detail-1 in the stored record',
    !!stored && stored.schema === 'quick-detail/detail-1', stored ? 'schema: ' + JSON.stringify(stored.schema) : 'no record');

  // Set up: a record as the app wrote it before this ticket, with a realistic item list and no schema field.
  // It is written with raw IndexedDB, because SK.DB.put now adds the field.
  var legacy = await page.evaluate(async function () {
    var rec = {
      id: 'd_qd_data_001_legacy', name: 'QD-DATA-001 saved before the schema', scale: SK.DEFAULT_SCALE, tags: ['test'],
      parentId: null, created: 1760000000000, modified: 1760000000000, rating: 3,
      items: [
        { id: 's1', kind: 'stroke', t0: 0, w: 0.02, c: 'ink', pts: [[0, 0, 0.5, 0], [6, 0, 0.5, 16], [6, 4, 0.5, 16]] },
        { id: 'n1', kind: 'note', text: 'Flashing to lap over sill', c: 'ink', at: [2, 3], width: 3, height: null, size: 0.125, justify: 'left',
          leaders: [{ id: 'l1', tip: [1, 0], bends: [], arrow: true }] },
        { id: 'm1', kind: 'dim', mode: 'ortho', c: 'ink', p1: [0, 0], p2: [6, 0], vertex: null, at: [3, -1], orient: 'h', text: null, size: 0.125, end: 'tick', roundTo: null },
        { id: 'h1', kind: 'hatch', pattern: 'wood1', pts: [[0, 5], [6, 5], [6, 8], [0, 8]], outline: true, c: 'ink' }
      ]
    };
    await new Promise(function (resolve, reject) {
      var req = indexedDB.open('wallsketch', 2);
      req.onsuccess = function () {
        var db = req.result;
        var tx = db.transaction('details', 'readwrite');
        tx.objectStore('details').put(rec);
        tx.oncomplete = function () { db.close(); resolve(); };
        tx.onerror = function () { reject(tx.error); };
      };
      req.onerror = function () { reject(req.error); };
    });
    return { id: rec.id, items: JSON.parse(JSON.stringify(rec.items)), name: rec.name };
  });

  // Read the raw stored JSON of the legacy record, without going through the app.
  function rawRead(id) {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open('wallsketch', 2);
      req.onsuccess = function () {
        var db = req.result;
        var g = db.transaction('details', 'readonly').objectStore('details').get(id);
        g.onsuccess = function () { db.close(); resolve(g.result ? JSON.stringify(g.result) : null); };
        g.onerror = function () { reject(g.error); };
      };
      req.onerror = function () { reject(req.error); };
    });
  }

  // Reload, then read the stored record before it is opened, as the app would see it.
  await page.reload();
  await ready(page);
  var before = await page.evaluate(rawRead, legacy.id);
  var hasSchemaBefore = !!before && Object.prototype.hasOwnProperty.call(JSON.parse(before), 'schema');
  check('setup: the legacy record is stored without a schema field', !!before && !hasSchemaBefore, before ? '' : 'no record');

  // 2: open it in the app, as a person would, and compare the items.
  var opened = await page.evaluate(async function (id) {
    await loadDetails();
    var d = allDetails.filter(function (x) { return x.id === id; })[0];
    if (!d) return null;
    openDetail(d);
    await new Promise(function (r) { setTimeout(r, 500); });
    return { items: JSON.stringify(detail.items), name: detail.name, id: detail.id };
  }, legacy.id);
  check('2: the schema-less record opens in the app and its items are unchanged',
    !!opened && opened.id === legacy.id && opened.items === JSON.stringify(legacy.items) && opened.name === legacy.name,
    opened ? JSON.parse(opened.items).length + ' items' : 'not found in the library');

  // 3: opening did not write the record back.
  var after = await page.evaluate(rawRead, legacy.id);
  check('3: opening the schema-less record does not write it back', after === before, after === before ? '' : 'stored JSON changed on open');

  check('no page errors during the run', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failures ? failures + ' check(s) failed' : 'all detail schema checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.log('FAIL detail schema test stopped: ' + (e && e.message)); process.exit(1); });
