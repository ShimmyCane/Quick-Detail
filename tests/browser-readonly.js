// QD-DEC-004 (owner decision Q14): a detail record with no schema field opens READ-ONLY. On the real page (index.html)
// in headless Chromium, with real pointer input:
//   A  a record with NO schema field (written straight into IndexedDB, as an older app saved it) opens in the sheet,
//      and opening it does not write it back (its stored JSON is the same before and after the open),
//   B  a stroke drawn on it with the mouse is refused: the item count is unchanged, the refusal message is shown, and the
//      stored record is still the same JSON, also after the tab is hidden and another sketch is opened (the implicit saves),
//   C  the sheet still zooms (the view changes) on a read-only record,
//   D  a record with the current schema accepts a stroke drawn with the mouse: the item count goes up, no refusal is shown,
//      and the stored record now carries the schema,
//   E  no page errors.
// Each case uses a new temporary browser profile (a new context), so no real user document is touched. Outside network
// requests are blocked. Every wait is on a condition in the page; there are no fixed sleeps.
// Run from the project folder:  node tests/browser-readonly.js [path/to/index.html]
// Needs Playwright. When it is not installed, the test says so and exits with a skip (the runner counts that as a failure).
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the read-only detail test did not run.');
  process.exit(0);
}

var page_ = path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

var REFUSAL = 'This detail is read-only until it is migrated. Migration is planned on the backend.';
var DEFAULT_SCALE = '3"=1\'-0"';
var SEED_STROKE = { id: 's1', kind: 'stroke', t0: 0, w: 0.02, c: 'ink', pts: [[0, 0, 0.5, 0], [4, 0, 0.5, 16]] };

// The record as an older app saved it: no schema field. Written with raw IndexedDB, because SK.DB.put adds the field.
function legacyRecord(id) {
  return { id: id, name: 'QD-DEC-004 no schema', scale: DEFAULT_SCALE, tags: ['test'], parentId: null, created: 1760000000000, modified: 1760000000000, rating: 3, items: [JSON.parse(JSON.stringify(SEED_STROKE))] };
}
// The same record written by the current app, with the schema stamped by SK.DB.put.
function currentRecord(id) {
  var r = legacyRecord(id);
  r.name = 'QD-DEC-004 current schema';
  return r;
}

(async function () {
  var browser = await playwright.chromium.launch();

  // Waits until fn (run in the page, with arg) is true. Checks every 50 ms, for up to 3 seconds. On timeout it returns
  // false, so the check after it still reports the real result.
  async function settle(page, fn, arg) {
    try { await page.waitForFunction(fn, arg === undefined ? null : arg, { polling: 50, timeout: 3000 }); return true; }
    catch (e) { if (e.name === 'TimeoutError') return false; throw e; }
  }

  // The stored record as raw JSON text, read straight from IndexedDB (not through the app). Null when there is none.
  function rawRead(page, id) {
    return page.evaluate(function (x) {
      return new Promise(function (resolve, reject) {
        var req = indexedDB.open('wallsketch', 2);
        req.onsuccess = function () {
          var db = req.result;
          var g = db.transaction('details', 'readonly').objectStore('details').get(x);
          g.onsuccess = function () { db.close(); resolve(g.result ? JSON.stringify(g.result) : null); };
          g.onerror = function () { reject(g.error); };
        };
        req.onerror = function () { reject(req.error); };
      });
    }, id);
  }

  // Writes a record with raw IndexedDB, then makes it the last open detail (kv currentDetail), which the app reopens.
  function seedRaw(page, rec) {
    return page.evaluate(function (r) {
      return new Promise(function (resolve, reject) {
        var req = indexedDB.open('wallsketch', 2);
        req.onsuccess = function () {
          var db = req.result;
          var tx = db.transaction(['details', 'kv'], 'readwrite');
          tx.objectStore('details').put(r);
          tx.objectStore('kv').put(r.id, 'currentDetail');
          tx.oncomplete = function () { db.close(); resolve(); };
          tx.onerror = function () { reject(tx.error); };
        };
        req.onerror = function () { reject(req.error); };
      });
    }, rec);
  }

  async function startPage(context, errors) {
    var page = await context.newPage();
    page.on('pageerror', function (e) { errors.push(e.message); });
    page.on('console', function (m) { if (m.type() === 'error' && !/supabase|ERR_|net::|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
    page.on('dialog', function (d) { d.accept(); });
    await page.route(/^https?:\/\//, function (r) { r.abort(); });   // no network
    await page.goto('file://' + page_);
    await page.waitForFunction(function () { return window.__started && window.__sketch; }, null, { timeout: 10000 });
    await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });   // the toolbars start minimized
    return page;
  }

  // Draws one stroke with the mouse across the sheet's middle, the way a person does (the draw tool is the default).
  async function drawStroke(page) {
    var box = await page.locator('#sheet').boundingBox();
    var x0 = box.x + box.width * 0.3, y0 = box.y + box.height * 0.4;
    var x1 = box.x + box.width * 0.7, y1 = box.y + box.height * 0.6;
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (var i = 1; i <= 12; i++) await page.mouse.move(x0 + (x1 - x0) * i / 12, y0 + (y1 - y0) * i / 12);
    await page.mouse.up();
    await settle(page, function () { return drawing === null; });   // the stroke in progress is cleared on pointer up
  }
  function itemCount(page) { return page.evaluate(function () { return detail.items.length; }); }
  function toastText(page) {
    return page.evaluate(function () { var t = document.getElementById('toast'); return t && !t.hidden ? t.textContent : ''; });
  }

  // ---- Case A and B: a record with no schema field ----
  var errors = [];
  var ctxA = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  var pageA = await startPage(ctxA, errors);
  var roId = 'qd-dec-004-no-schema';
  await seedRaw(pageA, legacyRecord(roId));
  await pageA.reload();
  await pageA.waitForFunction(function () { return window.__started && window.__sketch; }, null, { timeout: 10000 });
  await pageA.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });
  var openedA = await settle(pageA, function (id) { var s = window.__sketch.state(); return !!(s.detail && s.detail.id === id); }, roId);
  var rawBefore = await rawRead(pageA, roId);
  check('A the record with no schema field opens in the sheet', openedA, openedA ? '' : 'no detail is open');
  check('A the stored record has no schema field before the open', !!rawBefore && JSON.parse(rawBefore).schema === undefined);
  await settle(pageA, async function () { return !!(await SK.DB.get('parallels', 'qd-dec-004-no-schema')); });
  var rawAfterOpen = await rawRead(pageA, roId);
  check('A opening it does not write the stored record', rawAfterOpen === rawBefore,
    rawAfterOpen === rawBefore ? '' : 'before: ' + String(rawBefore).slice(0, 120) + ' | after: ' + String(rawAfterOpen).slice(0, 120));

  var countBefore = await itemCount(pageA);
  await drawStroke(pageA);
  var refused = await settle(pageA, function (msg) {
    var t = document.getElementById('toast');
    return !!(t && !t.hidden && t.textContent === msg);
  }, REFUSAL);
  var shownNow = await toastText(pageA);
  check('B a stroke drawn on it is refused: the refusal message is shown', refused, 'message: ' + JSON.stringify(shownNow));
  var countAfter = await itemCount(pageA);
  check('B the item count is unchanged after the stroke', countAfter === countBefore && countBefore === 1, 'before ' + countBefore + ', after ' + countAfter);

  // The implicit saves: hide the tab, then open another sketch. Each of these would save the open copy if it could.
  var stampedAt = await pageA.evaluate(function () { return Date.now(); });
  await pageA.evaluate(function () {
    Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return true; } });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.hidden;
  });
  var otherId = await pageA.evaluate(function () { var o = newDetail('QD-DEC-004 other'); openDetail(o); return o.id; });
  await settle(pageA, function (oid) { var s = window.__sketch.state(); return !!(s.detail && s.detail.id === oid); }, otherId);
  // Wait past the app's own 400 ms save delay, as a condition: the save timer would have fired by then.
  await pageA.waitForFunction(function (t) { return Date.now() - t > 700; }, stampedAt, { polling: 50, timeout: 3000 }).catch(function () {});
  var rawAfterHide = await rawRead(pageA, roId);
  check('B the stored record is still the same JSON after the refusal, the tab hidden and another sketch opened',
    rawAfterHide === rawBefore, rawAfterHide === rawBefore ? '' : 'after: ' + String(rawAfterHide).slice(0, 160));
  check('B the record has still no schema field', !!rawAfterHide && JSON.parse(rawAfterHide).schema === undefined);

  // ---- Case C: the sheet still zooms on a read-only record ----
  await pageA.evaluate(function (id) { openDetail(allDetails.filter(function (d) { return d.id === id; })[0]); }, roId);
  await settle(pageA, function (id) { var s = window.__sketch.state(); return !!(s.detail && s.detail.id === id); }, roId);
  var zBefore = await pageA.evaluate(function () { return view.z; });
  var box = await pageA.locator('#sheet').boundingBox();
  await pageA.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await pageA.keyboard.down('Control');   // Ctrl + wheel zooms (a plain wheel pans)
  await pageA.mouse.wheel(0, -300);
  await pageA.keyboard.up('Control');
  var zoomed = await settle(pageA, function (z0) { return view.z !== z0; }, zBefore);
  check('C the sheet zooms on a read-only record', zoomed, 'zoom before ' + zBefore + ', after ' + (await pageA.evaluate(function () { return view.z; })));
  await ctxA.close();

  // ---- Case D: a record with the current schema accepts a stroke ----
  var ctxD = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  var pageD = await startPage(ctxD, errors);
  var okId = 'qd-dec-004-current';
  // Written through the app's own store, so SK.DB.put stamps the current schema on it.
  await pageD.evaluate(async function (rec) { await SK.DB.put('details', rec); await SK.DB.put('kv', rec.id, 'currentDetail'); }, currentRecord(okId));
  await pageD.reload();
  await pageD.waitForFunction(function () { return window.__started && window.__sketch; }, null, { timeout: 10000 });
  await pageD.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });
  var openedD = await settle(pageD, function (id) { var s = window.__sketch.state(); return !!(s.detail && s.detail.id === id); }, okId);
  check('D the record with the current schema opens', openedD);
  var countD = await itemCount(pageD);
  await drawStroke(pageD);
  var countD2 = await itemCount(pageD);
  check('D a stroke drawn on it is accepted: the item count goes up', openedD && countD2 === countD + 1, 'before ' + countD + ', after ' + countD2);
  check('D no refusal is shown', !(await toastText(pageD)).includes('read-only'), 'message: ' + JSON.stringify(await toastText(pageD)));
  var storedD = await settle(pageD, async function (id) {
    var r = await SK.DB.get('details', id);
    return !!(r && r.items.length === 2 && r.schema === 'quick-detail/detail-1');
  }, okId);
  check('D the stored record is saved with the stroke and the current schema', storedD);
  await ctxD.close();

  check('E the page throws no error', errors.length === 0, errors.join(' | '));

  await browser.close();
  console.log(failures ? failures + ' check(s) failed' : 'all read-only detail checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.log('FAIL read-only detail test stopped: ' + (e && e.message)); process.exit(1); });
