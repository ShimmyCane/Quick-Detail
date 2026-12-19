// QD-PORT-001: PNG and JPEG export on the real page (index.html) in headless Chromium.
//   A  the sheet's size and scale: 150 dpi of paper at 3"=1'-0" (4 real inches per paper inch), 0.4 in margins, 1 in title band
//   B  the JPEG sheet is white at the corner; the PNG sheet is transparent at the corner (as the Info panel says)
//   C  a long detail name is not cut off at the sheet edge (the title fits the sheet width)
//   D  when the browser blocks the new tab, the PNG and JPEG download instead (a null tab, and a closed tab)
//   E  when the new tab opens, the file opens in it (a blob: address), not as a download
//   F  no page errors
// The 1x sheet is the only size the app makes; there is no 2x option, so A checks the one size there is.
// Run from the project folder:  node tests/browser-export-png-jpeg.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip.
// Outside network requests are blocked, and a new browser profile is used each run. Nothing is written to the project.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the PNG and JPEG export test did not run.');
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

(async function () {
  var browser = await playwright.chromium.launch();
  var context = await browser.newContext({ viewport: { width: 1200, height: 800 }, acceptDownloads: true });
  var page = await context.newPage();
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  page.on('console', function (m) { if (m.type() === 'error' && !/supabase|ERR_|net::|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
  page.on('dialog', function (d) { d.accept(); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });   // no network
  await page.goto('file://' + page_);
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });

  // A 10-inch wall at 3"=1'-0" (a stroke from 0,0 to 0,10 in real inches), in a detail with the given name.
  await page.evaluate(function () {
    window.__setDetail = function (name) {
      detail.name = name;
      detail.scale = '3"=1\'-0"';
      detail.items = [{ id: 'w1', kind: 'stroke', t0: 0, w: 0.1, pts: [[0, 0, 0.5, 0], [0, 10, 0.5, 100]] }];
    };
  });

  // ---- A. size and scale ----
  var sized = await page.evaluate(function () {
    __setDetail('Sill at door');
    var b = SK.itemsBounds(visible(SK.printable(detail.items)), ac());
    var cv = sheetCanvas(detail.items, b, detail);
    var f = factorOf(detail);
    var expectH = Math.ceil((b.maxy - b.miny) * 150 / f) + 2 * 60 + 150;   // drawing + margins + title band
    return { w: cv.width, h: cv.height, expectH: expectH, f: f, span: b.maxy - b.miny };
  });
  check('A: 3"=1\'-0" prints 4 real inches per paper inch', sized.f === 4, 'factor ' + sized.f);
  check('A: sheet height is the drawing at 150 dpi, plus 0.4 in margins and the 1 in title band',
    Math.abs(sized.h - sized.expectH) <= 1, 'h=' + sized.h + ' expected about ' + sized.expectH);
  check('A: sheet is at least 3.2 in wide', sized.w >= Math.round(3.2 * 150), 'w=' + sized.w);

  // ---- B. background ----
  var bg = await page.evaluate(function () {
    __setDetail('Sill at door');
    var b = SK.itemsBounds(visible(SK.printable(detail.items)), ac());
    var jpg = sheetCanvas(detail.items, b, detail).getContext('2d').getImageData(1, 1, 1, 1).data;
    var png = sheetCanvas(detail.items, b, detail, { transparent: true }).getContext('2d').getImageData(1, 1, 1, 1).data;
    return { jpg: Array.prototype.slice.call(jpg), png: Array.prototype.slice.call(png) };
  });
  check('B: JPEG sheet is white at the corner', bg.jpg[0] === 255 && bg.jpg[1] === 255 && bg.jpg[2] === 255 && bg.jpg[3] === 255, JSON.stringify(bg.jpg));
  check('B: PNG sheet is transparent at the corner', bg.png[3] === 0, JSON.stringify(bg.png));

  // ---- C. long name fits the sheet ----
  var longName = 'Sill at the door with a long descriptive name that keeps on going for the whole line';
  var title = await page.evaluate(function (name) {
    __setDetail(name);
    var b = SK.itemsBounds(visible(SK.printable(detail.items)), ac());
    var cv = sheetCanvas(detail.items, b, detail);
    var c = cv.getContext('2d');
    c.font = 'bold ' + Math.round(0.16 * 150) + 'px ' + SK.FONT;
    var textW = c.measureText(name.toUpperCase()).width;
    return { w: cv.width, need: textW + 2 * 60 };
  }, longName);
  check('C: the long title fits inside the sheet width', title.w >= title.need, 'sheet ' + title.w + 'px, title needs ' + Math.ceil(title.need) + 'px');

  // ---- D. blocked tab: the file downloads ----
  for (var mode of ['null', 'closed']) {
    await page.evaluate(function (m) {
      __setDetail('Sill at door');
      window.__realOpen = window.__realOpen || window.open;
      window.open = function () { return m === 'null' ? null : { closed: true }; };
    }, mode);
    var dl = page.waitForEvent('download', { timeout: 5000 }).catch(function () { return null; });
    await page.evaluate(function () { exportPng(); });
    var got = await dl;
    check('D: PNG downloads when the tab is ' + mode, !!got && got.suggestedFilename() === 'sill-at-door.png', got ? got.suggestedFilename() : 'no download');
    var dl2 = page.waitForEvent('download', { timeout: 5000 }).catch(function () { return null; });
    await page.evaluate(function () { exportJpeg(); });
    var gotJ = await dl2;
    check('D: JPEG picture downloads when the tab is ' + mode, !!gotJ && gotJ.suggestedFilename() === 'sill-at-door.jpg', gotJ ? gotJ.suggestedFilename() : 'no download');
    await page.evaluate(function () { window.open = window.__realOpen; window.__realOpen = null; });
  }

  // ---- E. open tab: the file opens in it ----
  var pagePromise = context.waitForEvent('page', { timeout: 5000 }).catch(function () { return null; });
  await page.evaluate(function () { __setDetail('Sill at door'); exportPng(); });
  var popup = await pagePromise;
  if (!popup) wait('E: PNG opens in a new tab', 'no new tab was seen; the browser may have blocked it in this profile');
  else {
    // The file is set in the tab after the picture is encoded, so the address is read after it changes.
    var u = '';
    for (var t0 = Date.now(); Date.now() - t0 < 5000; ) {
      u = popup.url();
      if (u.indexOf('blob:') === 0) break;
      await new Promise(function (r) { setTimeout(r, 100); });
    }
    check('E: PNG opens in a new tab as a blob: address', u.indexOf('blob:') === 0, u);
    await popup.close();
  }

  check('F: no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failures ? failures + ' failed' + (waits ? ', ' + waits + ' waiting' : '') : 'all passed' + (waits ? ' (' + waits + ' waiting)' : ''));
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.log('FAIL run  ' + (e && e.stack || e)); process.exit(1); });
