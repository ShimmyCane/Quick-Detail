// Offline test: loads index.html in headless Chromium with the network off from the start, and checks that the
// app still works on this device.
// Checks:
//   - with the browser offline before the page loads, the app starts and throws no page error;
//   - a stroke and a typed note are saved to IndexedDB (SK.DB, store 'details') once the save settles;
//   - a reload, with the network still off, opens the same detail with the same drawing and note;
//   - the cloud dot is in its warn state (class 'cloud-dot warn', set in sketch/app/cloud-ui.js renderCloudDot);
//   - when the network comes back (setOffline(false)), nothing is lost and the drawing is still shown.
// NOT tested here: the upload to the cloud when the network returns. The cloud library is blocked by this test, so
// no upload runs. That is a separate check.
// Every outside (http and https) request is blocked. The browser uses a fresh temporary profile for each run.
// Run from the project folder:  node tests/browser-offline.js [path/to/index.html]
// Needs Playwright. When it is not installed, the test says so and exits without failing.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the browser offline test did not run.');
  process.exit(0);
}

var page_ = path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

(async function () {
  var browser = await playwright.chromium.launch();
  // A new context is a temporary profile: its IndexedDB is empty at the start and is thrown away at the end.
  var context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  await context.setOffline(true);   // the network is off before the page loads
  await context.route(/^https?:\/\//, function (r) { r.abort(); });   // no outside network: the cloud library is unavailable
  var page = await context.newPage();
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  // Console errors about the network are expected while offline (the cloud library cannot load). Other console errors count.
  page.on('console', function (m) { if (m.type() === 'error' && !/supabase|ERR_|net::|Failed to load resource/i.test(m.text())) errors.push(m.text()); });

  await page.goto('file://' + page_);
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
  await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });   // the toolbars start minimized
  var offline = await page.evaluate(function () { return navigator.onLine === false; });
  check('the browser is offline before the app is used', offline);
  check('the app starts offline with no page error', errors.length === 0, errors.join(' | '));

  async function state() {
    return page.evaluate(function () {
      var s = window.__sketch.state();
      return { id: s.detail.id, items: s.detail.items.length, kinds: s.detail.items.map(function (i) { return i.kind; }).join(','), z: s.view.z, vx: s.view.x, vy: s.view.y };
    });
  }
  async function stroke(x0, y0, x1, y1) {
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (var i = 1; i <= 10; i++) await page.mouse.move(x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * i / 10);
    await page.mouse.up();
  }
  // Waits until fn (run in the page, with arg) is true. Checks every 50 ms, for up to 2 seconds. On timeout it returns
  // false instead of throwing, so the check after it still reports the real result.
  async function settle(fn, arg) {
    try { await page.waitForFunction(fn, arg === undefined ? null : arg, { polling: 50, timeout: 2000 }); return true; }
    catch (e) { if (e.name === 'TimeoutError') return false; throw e; }
  }
  // Waits until the saved detail in IndexedDB holds the same items as the open detail in the app. This is the save settling.
  // Each check reads IndexedDB and awaits the read. It waits for the next animation frame between checks, with no fixed
  // sleep. (page.waitForFunction does not await an async predicate, so it is not used here.) It gives up after 5 seconds and returns false.
  async function savedSettles() {
    var deadline = Date.now() + 5000;
    for (;;) {
      var same = await page.evaluate(async function () {
        var d = window.__sketch.state().detail;
        var saved = await SK.DB.get('details', d.id);
        return !!saved && JSON.stringify(saved.items) === JSON.stringify(d.items);
      });
      if (same) return true;
      if (Date.now() > deadline) return false;
      await page.evaluate(function () { return new Promise(function (resolve) { requestAnimationFrame(function () { resolve(); }); }); });
    }
  }
  // What IndexedDB holds for the open detail: its item kinds, and the text of its notes.
  async function savedDetail() {
    return page.evaluate(async function () {
      var d = window.__sketch.state().detail;
      var saved = await SK.DB.get('details', d.id);
      return saved ? { id: saved.id, kinds: saved.items.map(function (i) { return i.kind; }).join(','), notes: saved.items.filter(function (i) { return i.kind === 'note'; }).map(function (i) { return i.text; }) } : null;
    });
  }
  // The dark pixels on the drawing sheet. Used to tell whether the sheet painted anything after a reload.
  async function inkPixels() {
    return page.evaluate(function () {
      var c = document.getElementById('sheet');
      var data = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      var n = 0;
      for (var i = 0; i < data.length; i += 4) if (data[i + 3] > 0 && data[i] + data[i + 1] + data[i + 2] < 300) n++;
      return n;
    });
  }

  // Draw a stroke, then type a note: arrow point, text start, type, Done.
  var s0 = await state();
  await stroke(400, 300, 600, 320);
  check('a stroke draws on the offline sheet', (await state()).items === s0.items + 1);
  check('the stroke is saved locally', await savedSettles());

  await page.keyboard.press('t');
  await settle(function () { return typeof draft !== 'undefined' && draft && draft.tool === 'text'; });
  await page.mouse.click(500, 310);
  await settle(function () { return typeof draft !== 'undefined' && draft && draft.tool === 'text' && draft.step === 1; });
  await page.mouse.click(700, 250);
  await settle(function () { return document.activeElement === document.getElementById('editor'); });   // focus is set a moment after the editor shows
  await page.keyboard.type('SILL PAN');
  await page.keyboard.press('Control+Enter');
  var s1 = await state();
  check('the note is added on the offline sheet', /note/.test(s1.kinds), s1.kinds);
  check('the note is saved locally', await savedSettles());

  var saved1 = await savedDetail();
  check('IndexedDB holds the stroke and the note', !!saved1 && saved1.id === s1.id && /stroke/.test(saved1.kinds) && /note/.test(saved1.kinds) && saved1.notes.some(function (t) { return /SILL PAN/.test(t); }),
    saved1 ? saved1.kinds + ' notes ' + JSON.stringify(saved1.notes) : 'no record');
  var ink1 = await inkPixels();
  check('the sheet shows the drawing before the reload', ink1 > 0, 'ink pixels ' + ink1);

  // Reload with the network still off.
  await page.reload();
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
  await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });
  var s2 = await state();
  check('the reload opens the same detail', s2.id === s1.id, s2.id);
  check('the reload shows the same drawing and note', s2.kinds === s1.kinds, s2.kinds);
  check('the saved note text is still there after the reload', (await savedDetail()).notes.some(function (t) { return /SILL PAN/.test(t); }));
  var ink2 = await inkPixels();
  // The view is fitted again when a detail opens, so the drawing sits at a different place on the sheet. Only paint is checked here.
  check('the sheet paints the drawing after the reload', ink2 > 0, 'ink pixels ' + ink2 + ' (view ' + s1.z.toFixed(2) + ' -> ' + s2.z.toFixed(2) + ', ' + s1.vx.toFixed(2) + ',' + s1.vy.toFixed(2) + ' -> ' + s2.vx.toFixed(2) + ',' + s2.vy.toFixed(2) + ')');

  // The cloud dot, read from its class (sketch/app/cloud-ui.js sets class "cloud-dot " + state; state "warn" when offline).
  var dot = await page.evaluate(function () {
    var d = document.querySelector('#libViews [data-view="cloud"] .cloud-dot');
    return d ? { cls: d.className, title: d.title } : null;
  });
  check('the cloud dot shows the warn state while offline', !!dot && /\bcloud-dot\b/.test(dot.cls) && / warn\b/.test(dot.cls), dot ? dot.cls + ' | ' + dot.title : 'no dot');

  // The network comes back. Nothing should be lost, and the drawing stays on the sheet.
  await context.setOffline(false);
  var online = await page.evaluate(function () { return navigator.onLine === true; });
  check('the browser is back online', online);
  var s3 = await state();
  check('after the network returns, the drawing is still on the sheet', s3.id === s1.id && s3.kinds === s1.kinds, s3.kinds);
  check('after the network returns, the saved detail matches the sheet', await savedSettles());
  var saved3 = await savedDetail();
  check('after the network returns, the note is still saved', !!saved3 && saved3.notes.some(function (t) { return /SILL PAN/.test(t); }));
  var ink3 = await inkPixels();
  check('after the network returns, the sheet still paints the same view of the drawing', ink3 > 0 && ink3 === ink2, 'ink pixels ' + ink3);

  check('no page errors', errors.length === 0, errors.join(' | '));
  await context.close();
  await browser.close();
  console.log(failures ? failures + ' failed' : 'all passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
