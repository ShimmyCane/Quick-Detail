// QD-TEST-036: visual regression. Draws one fixed detail on the real page (index.html) in headless Chromium at
// 1280 x 800 with a device scale factor of 1, screenshots the sheet (the #sheet canvas), and compares the picture with
// docs/visual/baseline.png inside the page, pixel by pixel.
//   A  the first run, when docs/visual/baseline.png does not exist, stores the screenshot there and prints a WAIT line
//   B  later runs: a pixel counts as different when any channel (red, green, blue or alpha) differs by more than 16.
//      The check passes when fewer than 0.5 percent of the pixels are different. The count and percentage are printed.
//   C  sensitivity: a copy of the drawing with the hatch moved 20 screen pixels to the right is screenshotted and
//      compared with the baseline the same way. That comparison must FAIL (0.5 percent or more different).
//   D  no page errors
// Every wait is a condition checked in the page (no fixed sleeps). The browser profile is a new temporary folder
// for each run, removed at the end. Outside network requests are blocked. The only file written is the baseline, and
// only on the first run.
// Run from the project folder:  node tests/visual-regression.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip.
'use strict';
var path = require('path');
var fs = require('fs');
var os = require('os');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the visual regression test did not run.');
  process.exit(0);
}

var ROOT = path.join(__dirname, '..');
var page_ = path.resolve(path.join(ROOT, 'index.html'));
var BASELINE = path.join(ROOT, 'docs', 'visual', 'baseline.png');
var VIEW_W = 1280, VIEW_H = 800;
var CHANNEL_TOLERANCE = 16;     // a channel differs by more than this to count the pixel as different
var MAX_PERCENT = 0.5;          // the check passes below this share of different pixels
var HATCH_SHIFT_PX = 20;        // the sensitivity copy moves the hatch this far on screen

// The fixed drawing: strokes, a rect, one hatch, one note and one dimension, in the app's JSON spec form.
var SPEC = { name: 'Visual regression sill', tags: ['visual test'], items: [
  { kind: 'line', pts: [[0, 0], [12, 0]], weight: 'w3' },
  { kind: 'line', pts: [[0, 2], [0, 10]], weight: 'w2' },
  { kind: 'line', pts: [[0, 10], [4, 10]], weight: 'w2' },
  { kind: 'hatch', pattern: 'concrete', pts: [[6, 0], [12, 0], [12, 10], [6, 10]], outline: true },
  { kind: 'note', text: 'WOOD SILL', at: [13, 1], width: 12, tip: [12, 0], arrow: 'filled' },
  { kind: 'dim', mode: 'ortho', p1: [0, 0], p2: [12, 0], at: [6, -2] }
] };
// The fixed framing of the sheet: the app's own fit would centre on the note's text box and cut the dimension off.
var FRAME = { x: -1.5, y: -3, z: 60 };

var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

// Compares two PNG data URLs inside the page. Both pictures are drawn on canvases, and every pixel is read back.
// Returns the sizes, the number of different pixels and the total number of pixels.
function comparePictures(page, urlA, urlB, tolerance) {
  return page.evaluate(async function (args) {
    function load(url) {
      return new Promise(function (resolve, reject) {
        var img = new Image();
        img.onload = function () { resolve(img); };
        img.onerror = function () { reject(new Error('picture did not load')); };
        img.src = url;
      });
    }
    function pixels(img) {
      var c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      var cx = c.getContext('2d');
      cx.drawImage(img, 0, 0);
      return { w: c.width, h: c.height, data: cx.getImageData(0, 0, c.width, c.height).data };
    }
    var a = pixels(await load(args.a)), b = pixels(await load(args.b));
    if (a.w !== b.w || a.h !== b.h) return { w1: a.w, h1: a.h, w2: b.w, h2: b.h, count: -1, total: a.w * a.h };
    var count = 0, total = a.w * a.h;
    for (var i = 0; i < a.data.length; i += 4) {
      var differs = false;
      for (var k = 0; k < 4; k++) {
        if (Math.abs(a.data[i + k] - b.data[i + k]) > args.tol) { differs = true; break; }
      }
      if (differs) count++;
    }
    return { w1: a.w, h1: a.h, w2: b.w, h2: b.h, count: count, total: total };
  }, { a: urlA, b: urlB, tol: tolerance });
}

function pngUrl(buf) { return 'data:image/png;base64,' + buf.toString('base64'); }
function percentOf(r) { return r.count < 0 ? 100 : 100 * r.count / r.total; }

(async function () {
  if (!fs.existsSync(page_)) { console.log('FAIL index.html is missing'); process.exit(1); }
  var profile = fs.mkdtempSync(path.join(os.tmpdir(), 'qd-visual-'));
  var context = await playwright.chromium.launchPersistentContext(profile, {
    headless: true,
    viewport: { width: VIEW_W, height: VIEW_H },
    deviceScaleFactor: 1
  });
  try {
    var page = context.pages()[0] || await context.newPage();
    var errors = [];
    page.on('pageerror', function (e) { errors.push(e.message); });
    await context.route(/^https?:\/\//, function (r) { r.abort(); });   // no network
    await page.goto('file://' + page_);
    await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });

    // Builds the fixed detail with the app's own spec reader, stores it in SK.DB and opens it. The sheet is then painted.
    var drawnId = await page.evaluate(async function (args) {
      var made = SK.authorDetail(args.spec);
      var d = newDetail(made.name);
      d.scale = made.scale;
      d.tags = made.tags;
      d.items = made.items;
      await SK.DB.put('details', d);
      await openDetail(d);
      view = args.frame;
      redraw();
      return d.id;
    }, { spec: SPEC, frame: FRAME });
    await page.waitForFunction(function (id) {
      var s = window.__sketch.state();
      return s.detail && s.detail.id === id && !s.sel;
    }, drawnId, { timeout: 10000 });
    await page.evaluate(function () {
      return document.fonts.ready.then(function () {
        return new Promise(function (resolve) { requestAnimationFrame(function () { requestAnimationFrame(resolve); }); });
      });
    });

    var sheet = page.locator('#sheet');
    var box = await sheet.boundingBox();
    check('the sheet canvas is the window size', box && Math.round(box.width) === VIEW_W && Math.round(box.height) === VIEW_H,
      box ? Math.round(box.width) + 'x' + Math.round(box.height) : 'no box');

    var shot = await sheet.screenshot();
    var shotUrl = pngUrl(shot);

    // ---- A: first run stores the baseline ----
    var haveBaseline = fs.existsSync(BASELINE);
    if (!haveBaseline) {
      fs.mkdirSync(path.dirname(BASELINE), { recursive: true });
      fs.writeFileSync(BASELINE, shot);
      console.log('WAIT baseline created: the owner should look at docs/visual/baseline.png and accept it');
    }

    // ---- B: compare with the stored baseline ----
    var baseUrl = pngUrl(fs.readFileSync(BASELINE));
    var same = await comparePictures(page, shotUrl, baseUrl, CHANNEL_TOLERANCE);
    var pct = percentOf(same);
    var sameSize = same.w1 === same.w2 && same.h1 === same.h2;
    if (!haveBaseline) {
      check('B: the new baseline matches the screenshot it was made from', same.count === 0, same.count + ' pixels differ');
    } else {
      check('B: the picture matches the baseline (fewer than 0.5 percent of pixels differ)',
        sameSize && pct < MAX_PERCENT,
        sameSize ? same.count + ' of ' + same.total + ' pixels differ (' + pct.toFixed(4) + ' percent)'
                 : 'size ' + same.w1 + 'x' + same.h1 + ' vs baseline ' + same.w2 + 'x' + same.h2);
    }

    // ---- C: sensitivity. A copy with the hatch moved 20 screen pixels must fail the comparison. ----
    // The copy is opened on the page only (nothing is saved). openDetail re-fits the view to the content, so the
    // view is put back to the drawing's view right after: only the hatch moves on the sheet.
    var moved = await page.evaluate(function (shift) {
      var keep = { x: view.x, y: view.y, z: view.z };
      var copy = JSON.parse(JSON.stringify(detail));
      var hatch = copy.items.filter(function (it) { return it.kind === 'hatch'; })[0];
      var before = SK.toScreen(keep, hatch.pts[0]);
      var dx = shift / keep.z;   // world units that are shift screen pixels at this zoom
      hatch.pts.forEach(function (p) { p[0] += dx; });
      var after = SK.toScreen(keep, hatch.pts[0]);
      openDetail(copy);
      view = keep;
      redraw();
      return { shiftPx: after[0] - before[0] };
    }, HATCH_SHIFT_PX);
    await page.evaluate(function () { return new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(r); }); }); });
    var movedShot = await sheet.screenshot();
    var sens = await comparePictures(page, pngUrl(movedShot), baseUrl, CHANNEL_TOLERANCE);
    var sensPct = percentOf(sens);
    check('C: the moved hatch moved on screen by ' + HATCH_SHIFT_PX + ' pixels', Math.round(moved.shiftPx) === HATCH_SHIFT_PX, 'measured ' + moved.shiftPx.toFixed(2) + ' px');
    check('C: a hatch moved ' + HATCH_SHIFT_PX + ' px makes the comparison fail (0.5 percent or more different)',
      sensPct >= MAX_PERCENT, sens.count + ' of ' + sens.total + ' pixels differ (' + sensPct.toFixed(4) + ' percent)');

    check('D: no page errors', errors.length === 0, errors.join(' | '));
  } finally {
    await context.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
  process.exit(failures ? 1 : 0);
})().catch(function (e) {
  console.log('FAIL ' + (e && e.stack || e));
  process.exit(1);
});
