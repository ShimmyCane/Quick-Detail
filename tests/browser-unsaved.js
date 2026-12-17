// DEC-002 (owner decisions Q7 and Q9). On the real page (index.html) in headless Chromium:
//   a  right after a stroke, the "Not saved yet" mark under the title is visible
//   b  after the save lands, the mark is gone
//   c  a stroke drawn and the page reloaded at once (0 ms after the change) is kept
//   d  a stroke drawn and the page hidden (visibilitychange with document.hidden true) is saved at once: it is in the
//      database before the 400 ms save timer (sketch/app/details.js) would have run
//   e  no page error during the run
// The waits for conditions (a save landing, the mark changing, the app starting) poll the page every 50 ms, up to 2 s
// or 3 s. There are no fixed sleeps. The browser profile is a new temporary folder for each run, removed at the end.
// Outside network requests are blocked. Nothing is written to the project.
// Run from the project folder:  node tests/browser-unsaved.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip.
'use strict';
var path = require('path');
var fs = require('fs');
var os = require('os');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the unsaved-change test did not run.');
  process.exit(0);
}

var page_ = path.resolve(path.join(__dirname, '..', 'index.html'));
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

// Mouse drags with the pen, from an offset to an offset from the centre of the sheet. Each drag makes one stroke.
var A_FROM = [-120, -60], A_TO = [120, -20];
var C_FROM = [-120, 0], C_TO = [120, 40];
var D_FROM = [-120, 90], D_TO = [120, 130];

(async function () {
  if (!fs.existsSync(page_)) { console.log('FAIL index.html is missing'); process.exit(1); }
  var profile = fs.mkdtempSync(path.join(os.tmpdir(), 'qd-unsaved-'));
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

  // Waits until the app has started and a detail is open, then shows the toolbars (they start minimized).
  async function startedWait() {
    await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
    await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });
  }
  // Reloads the page and waits for the app to open again.
  async function reload() {
    await page.reload({ waitUntil: 'load' });
    await startedWait();
  }
  // Waits until a condition holds in the page (checked every 50 ms, for up to 2 s). It never throws: the check after it
  // still decides, so a condition that never holds still fails that check.
  async function until(fn, arg) {
    await page.waitForFunction(fn, arg === undefined ? null : arg, { timeout: 2000, polling: 50 }).catch(function () {});
  }
  // The open detail's items as they are on the sheet now (JSON text, and the list of ids).
  function sheetSnapshot() {
    return page.evaluate(function () {
      var d = window.__sketch.state().detail;
      return { id: d.id, json: JSON.stringify(d.items), ids: d.items.map(function (i) { return i.id; }), count: d.items.length };
    });
  }
  // The unsaved mark: whether it is shown, and its text.
  function markState() {
    return page.evaluate(function () {
      var m = document.getElementById('saveMark');
      return { exists: !!m, shown: !!m && !m.hidden, text: m ? m.textContent : '' };
    });
  }
  // Waits until the save has landed (the sheet and the saved copy in the database match).
  function waitLanded() {
    return page.waitForFunction(function () {
      var d = window.__sketch.state().detail;
      var live = JSON.stringify(d.items);
      return SK.DB.get('details', d.id).then(function (s) { return !!s && JSON.stringify(s.items) === live; }, function () { return false; });
    }, null, { timeout: 3000, polling: 50 }).then(function () { return true; }, function () { return false; });
  }
  // Draws one stroke with the pen. Returns the stroke's id and the page time (performance.now) of the change, which is
  // the pen going up: the stroke is committed then.
  async function drawStroke(fromOff, toOff) {
    var c = await page.evaluate(function () {
      var r = document.getElementById('sheet').getBoundingClientRect();
      return [r.left + r.width / 2, r.top + r.height / 2];
    });
    var before = (await sheetSnapshot()).count;
    var from = [c[0] + fromOff[0], c[1] + fromOff[1]], to = [c[0] + toOff[0], c[1] + toOff[1]];
    await page.mouse.move(from[0], from[1]);
    await page.mouse.down();
    for (var i = 1; i <= 12; i++) await page.mouse.move(from[0] + (to[0] - from[0]) * i / 12, from[1] + (to[1] - from[1]) * i / 12);
    await page.mouse.up();
    var changeAt = await page.evaluate(function () { return performance.now(); });
    await page.waitForFunction(function (n) { return window.__sketch.state().detail.items.length > n; }, before, { timeout: 2000, polling: 50 }).catch(function () {});
    var snap = await sheetSnapshot();
    return { id: snap.count > before ? snap.ids[snap.ids.length - 1] : null, changeAt: changeAt };
  }
  function hasId(snap, id) { return !!id && snap.ids.indexOf(id) >= 0; }

  // ---- a: right after a stroke, the mark is shown ----
  var a = await drawStroke(A_FROM, A_TO);
  var aMark = await markState();
  check('a  right after a stroke, the "Not saved yet" mark is visible',
    !!a.id && aMark.shown && aMark.text === 'Not saved yet', 'mark: ' + (aMark.shown ? '"' + aMark.text + '"' : 'hidden'));

  // ---- b: once the save lands, the mark is gone ----
  var bLanded = await waitLanded();
  await until(function () { var m = document.getElementById('saveMark'); return !!m && m.hidden; });
  var bMark = await markState();
  check('b  after the save lands, the mark is gone', bLanded && !bMark.shown, 'save landed: ' + (bLanded ? 'yes' : 'no') + '; mark: ' + (bMark.shown ? 'shown' : 'hidden'));

  // ---- c: a stroke drawn and the page reloaded at once is kept ----
  var c = await drawStroke(C_FROM, C_TO);
  await reload();
  var cAfter = await sheetSnapshot();
  check('c  a stroke drawn and the page reloaded at once (0 ms) is kept', hasId(cAfter, c.id),
    'items after the reload: ' + cAfter.count);

  // ---- d: a stroke drawn and the page hidden is saved at once ----
  var dStroke = await drawStroke(D_FROM, D_TO);
  var landedAt = await page.evaluate(function () {
    return new Promise(function (resolve) {
      Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return true; } });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;   // back to the page's own value
      var end = performance.now() + 2000;
      (function poll() {
        var d = window.__sketch.state().detail;
        var live = JSON.stringify(d.items);
        SK.DB.get('details', d.id).then(function (s) {
          if (s && JSON.stringify(s.items) === live) return resolve(performance.now());
          if (performance.now() > end) return resolve(null);
          setTimeout(poll, 20);
        }, function () { resolve(null); });
      })();
    });
  }, dStroke.changeAt);
  var dElapsed = landedAt === null ? null : Math.round(landedAt - dStroke.changeAt);
  check('d  a stroke drawn and the page hidden is saved at once (before the 400 ms timer)',
    dStroke.id && dElapsed !== null && dElapsed < 400, dElapsed === null ? 'not saved' : 'saved ' + dElapsed + ' ms after the change');
  await until(function () { var m = document.getElementById('saveMark'); return !!m && m.hidden; });
  var dMark = await markState();
  check('d  the mark is gone once the hidden-page save lands', !dMark.shown);

  check('e  no page error during the run', errors.length === 0, errors.length ? errors[0] : 'no error');
  console.log('summary: ' + (failures ? failures + ' FAIL' : 'no FAIL'));
}
