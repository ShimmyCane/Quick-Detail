// DEC-007 (owner decision F1): the fire rating is chosen in the Info panel (the ⓘ button). On the real page (index.html)
// in headless Chromium, with real clicks and a real select:
//   A  open a detail's Info panel, choose "2 hour": the stored record has fireRating "2hr" (after the normal save),
//   B  reload: the Info panel shows "2 hour" for that detail,
//   C  choose "Unrated": the stored record has no fireRating field (absent means Unrated),
//   D  a read-only record (no schema field, DEC-004): choosing "3 hour" is refused with the read-only message, and the
//      stored record is the same JSON as before (no fireRating, no schema),
//   E  no page errors.
// Each case uses a new temporary browser profile (a new context), so no real user document is touched. Outside network
// requests are blocked. Every wait is on a condition in the page; there are no fixed sleeps.
// Run from the project folder:  node tests/browser-fire-rating.js [path/to/index.html]
// Needs Playwright. When it is not installed, the test says so and exits with a skip (the runner counts that as a failure).
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the fire rating browser test did not run.');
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

// A record as an older app saved it: no schema field. Written with raw IndexedDB, because SK.DB.put adds the field.
function legacyRecord(id) {
  return { id: id, name: 'DEC-007 no schema', scale: DEFAULT_SCALE, tags: ['test'], parentId: null, created: 1760000000000, modified: 1760000000000, rating: 3, items: [JSON.parse(JSON.stringify(SEED_STROKE))] };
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

  // Opens the Info panel (the ⓘ button) when it is hidden, and waits until it is shown.
  async function openInfo(page) {
    var hidden = await page.evaluate(function () { return document.getElementById('panel').hidden; });
    if (hidden) {
      await page.locator('[data-act="project"]').first().click();
      await settle(page, function () { return !document.getElementById('panel').hidden; });
    }
  }
  // The fire rating select in the Info panel. Its label is the one the person sees.
  function fireSelect(page) { return page.locator('#panel select[aria-label="Fire rating"]'); }
  function shownFire(page) {
    return page.evaluate(function () {
      var s = document.querySelector('#panel select[aria-label="Fire rating"]');
      return s ? s.options[s.selectedIndex].textContent : null;
    });
  }
  // The stored record's fireRating, read through the app's store (null when the record has no such field).
  function storedFire(page, id) {
    return page.evaluate(function (x) {
      return SK.DB.get('details', x).then(function (d) { return d && d.fireRating !== undefined ? d.fireRating : null; });
    }, id);
  }
  // Waits until the stored fireRating is want (null when the field is absent). Each read is awaited here, in Node, one
  // animation frame apart, for up to 3 seconds. Returns true when the stored value matches.
  async function waitStored(page, id, want) {
    var deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
      if ((await storedFire(page, id)) === want) return true;
      await page.evaluate(function () { return new Promise(function (r) { requestAnimationFrame(function () { r(); }); }); });
    }
    return false;
  }
  // Choose a fire rating by its label, then wait until the stored value has the expected code (or no field at all).
  async function choose(page, id, label, expectCode) {
    await fireSelect(page).selectOption({ label: label });
    return waitStored(page, id, expectCode);
  }

  var errors = [];

  // ---- A, B and C: a current-schema detail ----
  var ctxA = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  var pageA = await startPage(ctxA, errors);
  var idA = 'qd-dec-007-current';
  await pageA.evaluate(function (id) {
    var d = newDetail('DEC-007 current');
    d.id = id;
    d.items = [{ id: 's1', kind: 'stroke', t0: 0, w: 0.02, c: 'ink', pts: [[0, 0, 0.5, 0], [4, 0, 0.5, 16]] }];
    return SK.DB.put('details', d).then(function () { return SK.DB.get('details', id); }).then(function (r) { return openDetail(r); });
  }, idA);
  await settle(pageA, function (id) { var s = window.__sketch.state(); return !!(s.detail && s.detail.id === id); }, idA);
  await openInfo(pageA);
  var initialShown = await shownFire(pageA);
  check('A the Info panel opens on a detail with no fire rating, showing Unrated', initialShown === 'Unrated', 'shown: ' + initialShown);

  await choose(pageA, idA, '2 hour', '2hr');
  var savedA = await storedFire(pageA, idA);
  check('A choosing "2 hour" saves the record with fireRating 2hr', savedA === '2hr', 'stored: ' + savedA);

  // B: reload, the same detail opens again and the Info panel shows its fire rating
  await pageA.reload();
  await pageA.waitForFunction(function () { return window.__started && window.__sketch; }, null, { timeout: 10000 });
  await pageA.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });
  await settle(pageA, function (id) { var s = window.__sketch.state(); return !!(s.detail && s.detail.id === id); }, idA);
  await openInfo(pageA);
  var reloaded = await shownFire(pageA);
  check('B after a reload the Info panel shows "2 hour"', reloaded === '2 hour', 'shown: ' + reloaded);

  // C: choose Unrated, the field is removed from the stored record
  await choose(pageA, idA, 'Unrated', null);
  var rawC = await rawRead(pageA, idA);
  var parsedC = rawC ? JSON.parse(rawC) : {};
  check('C choosing "Unrated" removes the fireRating field from the stored record', rawC !== null && !('fireRating' in parsedC), rawC ? 'has fireRating: ' + ('fireRating' in parsedC) : 'no record');
  await ctxA.close();

  // ---- D: a read-only record (no schema field) ----
  var ctxD = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  var pageD = await startPage(ctxD, errors);
  var idD = 'qd-dec-007-no-schema';
  await seedRaw(pageD, legacyRecord(idD));
  await pageD.reload();
  await pageD.waitForFunction(function () { return window.__started && window.__sketch; }, null, { timeout: 10000 });
  await pageD.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });
  await settle(pageD, function (id) { var s = window.__sketch.state(); return !!(s.detail && s.detail.id === id); }, idD);
  var rawBeforeD = await rawRead(pageD, idD);
  await openInfo(pageD);
  var shownD = await shownFire(pageD);
  check('D the read-only record opens with Unrated in the Info panel', shownD === 'Unrated', 'shown: ' + shownD);
  await fireSelect(pageD).selectOption({ label: '3 hour' });
  var refused = await settle(pageD, function (msg) {
    var t = document.getElementById('toast');
    return !!(t && !t.hidden && t.textContent === msg);
  }, REFUSAL);
  check('D choosing "3 hour" on a read-only record shows the read-only message', refused);
  var shownAfterD = await shownFire(pageD);
  check('D the select goes back to Unrated after the refusal', shownAfterD === 'Unrated', 'shown: ' + shownAfterD);
  var rawAfterD = await rawRead(pageD, idD);
  check('D the stored record is the same JSON after the refused change', rawAfterD === rawBeforeD,
    rawAfterD === rawBeforeD ? '' : 'before: ' + String(rawBeforeD).slice(0, 120) + ' | after: ' + String(rawAfterD).slice(0, 120));
  check('D the stored read-only record has no fireRating and no schema', rawAfterD !== null && !('fireRating' in JSON.parse(rawAfterD)) && JSON.parse(rawAfterD).schema === undefined);
  await ctxD.close();

  // ---- E: no page errors ----
  check('E no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  await browser.close();
  console.log(failures ? failures + ' failed' : 'all passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.log('FAIL ' + (e && e.stack || e)); process.exit(1); });
