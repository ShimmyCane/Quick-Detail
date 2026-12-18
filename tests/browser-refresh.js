// QD-TEST-034: a browser refresh in the middle of editing. On the real page (index.html) in headless Chromium:
//   A  a stroke is drawn, the save lands, then the page is reloaded: the stroke is kept (the normal case)
//   B  a stroke is drawn and the page is reloaded 0 ms, 200 ms and 600 ms after the change. For each one the answer is
//      printed as "refresh N ms after the last change: kept" or "lost". DEC-002 (owner decision Q7): the 0 ms and 200 ms
//      refreshes must keep the stroke (a FAIL when lost). A loss of the 600 ms refresh is a FAIL only when the save had
//      landed before the refresh; otherwise it is a WAIT.
//   C  a page reloaded in the middle of a recording keeps the drawing made so far
//   D  no page error on any reload
//   E  after a refresh where the save had landed, the detail opens with the same items as before the refresh
// The waits for conditions (a save landing, a stroke appearing, the app starting) poll the page every 50 ms, up to
// 2 s or 3 s. There is one kind of fixed wait: the 200 ms and 600 ms waits in B. B is about timing, so those waits are
// fixed on purpose. Nothing else uses a fixed sleep.
// The reload time in B is measured in the page (performance.now at the change, and again just before the reload),
// and the measured time is printed next to each answer.
// The browser profile is a new temporary folder for each run, removed at the end. Outside network requests are blocked.
// Nothing is written to the project.
// Run from the project folder:  node tests/browser-refresh.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip.
'use strict';
var path = require('path');
var fs = require('fs');
var os = require('os');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the browser refresh test did not run.');
  process.exit(0);
}

var page_ = path.resolve(path.join(__dirname, '..', 'index.html'));
var failures = 0, waits = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function wait(name, reason) {
  console.log('WAIT ' + name + '  ' + reason);
  waits++;
}

// Mouse drags with the pen, from an offset to an offset from the centre of the sheet. Each drag makes one stroke.
var A_FROM = [-120, -60], A_TO = [120, -20];
var B_FROM = [-120, 0], B_TO = [120, 40];
var C1_FROM = [-120, 90], C1_TO = [-30, 120], C2_FROM = [40, 90], C2_TO = [130, 120];

(async function () {
  if (!fs.existsSync(page_)) { console.log('FAIL index.html is missing'); process.exit(1); }
  var profile = fs.mkdtempSync(path.join(os.tmpdir(), 'qd-refresh-'));
  var context = null;
  try {
    context = await playwright.chromium.launchPersistentContext(profile, { headless: true, viewport: { width: 1200, height: 800 } });
    await run(context);
  } catch (e) {
    console.log('FAIL the test stopped: ' + (e && e.message ? e.message.split('\n')[0] : e));
    failures++;
  } finally {
    if (context) await context.close().catch(function () {});
    fs.rmSync(profile, { recursive: true, force: true });
  }
  process.exit(failures ? 1 : 0);
})();

async function run(context) {
  var page = context.pages()[0] || await context.newPage();
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  page.on('dialog', function (d) { d.accept(); });
  await context.route(/^https?:\/\//, function (r) { r.abort(); });   // no network
  await page.goto('file://' + page_);
  await startedWait();
  check('app starts', true);

  // ---- helpers ----

  // Waits until the app has started and a detail is open, then shows the toolbars (they start minimized).
  async function startedWait() {
    await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
    await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });
  }
  // Reloads the page and waits for the app to open again. Returns the number of page errors raised by the reload.
  var reloads = 0;
  async function reload() {
    reloads++;
    var before = errors.length;
    await page.reload({ waitUntil: 'load' });
    await startedWait();
    return errors.length - before;
  }
  // Waits until a condition holds in the page (checked every 50 ms, for up to 2 s). It never throws: the check after it
  // still decides, so a condition that never holds still fails that check.
  async function until(fn, arg) {
    await page.waitForFunction(fn, arg === undefined ? null : arg, { timeout: 2000, polling: 50 }).catch(function () {});
  }
  // The same, for a condition that reads the database. Runs it again every 50 ms until it is true or 3 s have passed.
  async function untilTrue(fn) {
    var end = Date.now() + 3000;
    while (Date.now() < end) {
      if (await page.evaluate(fn).catch(function () { return false; })) return true;
      await page.waitForTimeout(50);
    }
    return false;
  }
  // The open detail's id, and its items as they are on the sheet now (JSON text, and the list of ids).
  function sheetSnapshot() {
    return page.evaluate(function () {
      var d = window.__sketch.state().detail;
      return { id: d.id, json: JSON.stringify(d.items), ids: d.items.map(function (i) { return i.id; }), count: d.items.length };
    });
  }
  // True when the open sheet's items are the same as the saved copy in the database.
  function landedNow() {
    return page.evaluate(function () {
      var d = window.__sketch.state().detail;
      var live = JSON.stringify(d.items);
      return SK.DB.get('details', d.id).then(function (s) { return !!s && JSON.stringify(s.items) === live; }, function () { return false; });
    });
  }
  // Waits until the save has landed (the sheet and the saved copy match).
  async function waitLanded() {
    return untilTrue(function () {
      var d = window.__sketch.state().detail;
      var live = JSON.stringify(d.items);
      return SK.DB.get('details', d.id).then(function (s) { return !!s && JSON.stringify(s.items) === live; }, function () { return false; });
    });
  }
  // The number of recordings (takes) saved for the open detail.
  function savedTakes() {
    return page.evaluate(function () {
      var d = window.__sketch.state().detail;
      return SK.DB.sessionsOf(d.id).then(function (list) { return list.length; }, function () { return -1; });
    });
  }
  // True while a recording is in progress.
  function takeRunning() {
    return page.evaluate(function () { return !!window.__sketch.state().take; });
  }
  // The centre of the sheet, in page pixels.
  function sheetCentre() {
    return page.evaluate(function () {
      var r = document.getElementById('sheet').getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    });
  }
  // Draws one stroke with the pen. Returns the stroke's id and the page time (performance.now) of the change, which is
  // the pen going up: the stroke is committed then.
  async function drawStroke(fromOff, toOff) {
    var c = await sheetCentre();
    var before = (await sheetSnapshot()).count;
    var from = [c[0] + fromOff[0], c[1] + fromOff[1]], to = [c[0] + toOff[0], c[1] + toOff[1]];
    await page.mouse.move(from[0], from[1]);
    await page.mouse.down();
    for (var i = 1; i <= 12; i++) await page.mouse.move(from[0] + (to[0] - from[0]) * i / 12, from[1] + (to[1] - from[1]) * i / 12);
    await page.mouse.up();
    var changeAt = await page.evaluate(function () { return performance.now(); });
    await until(function (n) { return window.__sketch.state().detail.items.length > n; }, before);
    var snap = await sheetSnapshot();
    return { id: snap.count > before ? snap.ids[snap.ids.length - 1] : null, changeAt: changeAt };
  }
  // Waits (for the timing case only) until ms have passed since the change. Returns the time that really passed.
  async function timeSinceChange(ms, changeAt) {
    var now = await page.evaluate(function () { return performance.now(); });
    var left = ms - (now - changeAt);
    if (left > 0) await page.waitForTimeout(left);   // the one fixed wait: this case is about timing
    var later = await page.evaluate(function () { return performance.now(); });
    return later - changeAt;
  }
  function hasId(snap, id) { return !!id && snap.ids.indexOf(id) >= 0; }

  // ---- A: the normal case, the save has landed before the refresh ----
  var a = await drawStroke(A_FROM, A_TO);
  var aLanded = await waitLanded();
  check('A  the save has landed before the refresh', aLanded && !!a.id);
  var aBefore = await sheetSnapshot();
  var aErrors = await reload();
  var aAfter = await sheetSnapshot();
  check('A  a stroke drawn and saved is kept after a refresh', hasId(aAfter, a.id), 'items before ' + aBefore.count + ', after ' + aAfter.count);
  check('E  after a refresh with the save landed, the detail opens with the same items', aAfter.json === aBefore.json && aAfter.id === aBefore.id);

  // ---- B: a refresh 0 ms, 200 ms and 600 ms after the change ----
  var results = [];
  var offsets = [[B_FROM, B_TO], [[-120, 140], [120, 180]], [[-120, 200], [120, 240]]];
  var times = [0, 200, 600];
  for (var k = 0; k < times.length; k++) {
    var ms = times[k];
    var s = await drawStroke(offsets[k][0], offsets[k][1]);
    var passed = await timeSinceChange(ms, s.changeAt);
    var landedBefore = await landedNow();
    var beforeSnap = await sheetSnapshot();
    var bErrors = await reload();
    var afterSnap = await sheetSnapshot();
    var kept = hasId(afterSnap, s.id);
    console.log('refresh ' + ms + ' ms after the last change: ' + (kept ? 'kept' : 'lost'));
    console.log('      measured ' + Math.round(passed) + ' ms from the change to the refresh; the save had landed before it: ' + (landedBefore ? 'yes' : 'no'));
    results.push({ ms: ms, kept: kept, landedBefore: landedBefore });
    if (landedBefore) {
      check('B  a stroke whose save had landed is kept (refresh ' + ms + ' ms)', kept);
      check('E  after a refresh with the save landed, the items are the same (refresh ' + ms + ' ms)', afterSnap.json === beforeSnap.json);
    }
    if (bErrors) check('D  no page error on the refresh ' + ms + ' ms', false, bErrors + ' error(s)');
  }
  // Owner decision Q7 (DEC-002): a change not yet saved is saved at once when the page is hidden or closed, so the 0 ms
  // and 200 ms refreshes must keep the stroke. They are checks now, not waits. The 600 ms case is a check too, and a WAIT
  // only if it is lost while the save had not landed (that cannot happen with a 400 ms save delay, so it is not expected).
  check('B  a stroke refreshed 0 ms after the change is kept (DEC-002, owner decision Q7)', results[0].kept);
  check('B  a stroke refreshed 200 ms after the change is kept (DEC-002, owner decision Q7)', results[1].kept);
  if (results[2].kept) check('B  a stroke refreshed 600 ms after the change is kept', true);
  else wait('refresh 600 ms after the last change: lost, and the save had not landed before the refresh.',
    'Not expected with the 400 ms save delay. Looked at, not changed here.');

  // ---- C: a refresh in the middle of a recording ----
  var c1 = await drawStroke(C1_FROM, C1_TO);
  var c2 = await drawStroke(C2_FROM, C2_TO);
  var cLanded = await waitLanded();
  var cRunning = await takeRunning();
  check('C  a recording is in progress before the refresh', cRunning && !!c1.id && !!c2.id);
  var cBefore = await sheetSnapshot();
  var takesBefore = await savedTakes();
  var cErrors = await reload();
  var cAfter = await sheetSnapshot();
  check('C  the drawing made so far is kept after a refresh in the middle of a recording',
    cLanded && hasId(cAfter, c1.id) && hasId(cAfter, c2.id) && cAfter.json === cBefore.json,
    'strokes ' + cBefore.count + ' before, ' + cAfter.count + ' after');
  check('E  after a refresh in the middle of a recording, the items are the same', cAfter.json === cBefore.json);
  var takesAfter = await savedTakes();
  var takeNow = await takeRunning();
  if (!takeNow) {
    wait('the recording in progress is not running after a refresh (saved takes on this detail: ' + takesBefore + ' before, ' + takesAfter + ' after, read once right after the reload).',
      'The drawing is kept. The take in progress is not saved by the refresh: its pen timing and voice are lost. Whether a refresh should save the take is a product decision.');
  }
  if (cErrors) check('D  no page error on the refresh in the middle of a recording', false, cErrors + ' error(s)');

  // ---- D: no page error on any reload, and none at all during the run ----
  check('D  no page error on any reload', errors.length === 0, (errors.length ? errors[0] : 'no error') + '; reloads in this run: ' + reloads);
  console.log('summary: ' + (failures ? failures + ' FAIL' : 'no FAIL') + ', ' + waits + ' WAIT');
}
