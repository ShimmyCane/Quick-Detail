// Live pen width test: the width shown while the pen is down matches the width of the final stroke after pen up.
// Loads index.html in headless Chromium and draws a pen stroke with changing pressure (CDP mouse events with force).
// It records the line width of every live piece (the canvas stroke calls during the drag), then checks:
//   - the last live piece is painted at the width the shared rule gives for the stroke (SK.strokeLinePx);
//   - the final repaint of the committed stroke (SK.paint) uses that same width;
//   - the live width is not the old one (the current pressure of the newest point), which differs for this stroke;
//   - the page throws no error.
// Run from the project folder:  node tests/browser-live-pen-width.js [path/to/index.html]
// Needs Playwright. When it is not installed, the test says so and exits without failing.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the browser live pen width test did not run.');
  process.exit(0);
}

var page_ = path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
var failures = 0;
function check(name, ok, info) { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : '')); if (!ok) failures++; }

(async function () {
  var browser = await playwright.chromium.launch();
  var context = await browser.newContext({ viewport: { width: 1200, height: 800 }, hasTouch: false, isMobile: false });
  var page = await context.newPage();
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  page.on('console', function (m) { if (m.type() === 'error' && !/supabase|ERR_|net::|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });
  await page.goto('file://' + page_);
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
  await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });

  // Record the width of each stroke call made while the pen is down.
  await page.evaluate(function () {
    window.__liveWidths = [];
    window.__recording = false;
    var orig = ctx.stroke;
    ctx.stroke = function () { if (window.__recording) window.__liveWidths.push(this.lineWidth); return orig.apply(this, arguments); };
  });

  var cdp = await context.newCDPSession(page);
  var x0 = 300, y0 = 380;
  var forces = [0.2, 0.9, 0.9, 0.3, 0.6, 0.6, 0.1];
  await page.evaluate(function () { window.__recording = true; });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', buttons: 1, clickCount: 1, pointerType: 'pen', force: forces[0] });
  for (var k = 1; k < forces.length; k++) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + 14 * k, y: y0 + 3 * k, button: 'left', buttons: 1, pointerType: 'pen', force: forces[k] });
  }
  var lastX = x0 + 14 * (forces.length - 1), lastY = y0 + 3 * (forces.length - 1);
  var liveBefore = await page.evaluate(function () { return window.__liveWidths.slice(); });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: lastX, y: lastY, button: 'left', buttons: 0, clickCount: 1, pointerType: 'pen', force: 0 });
  await page.waitForTimeout(200);
  await page.evaluate(function () { window.__recording = false; });

  var r = await page.evaluate(function () {
    var s = window.__sketch.state();
    var it = null;
    for (var i = s.detail.items.length - 1; i >= 0; i--) { if (s.detail.items[i].kind === 'stroke') { it = s.detail.items[i]; break; } }
    if (!it) return null;
    var expected = SK.strokeLinePx(it, s.view.z);
    // The final repaint of this one stroke, with the same paint code the sheet uses after pen up.
    var oc = document.createElement('canvas').getContext('2d'), widths = [];
    var o = oc.stroke;
    oc.stroke = function () { widths.push(this.lineWidth); return o.apply(this, arguments); };
    SK.paint(oc, [it], s.view, { ac: ac(), ink: '#000000', paper: '#ffffff', w: 800, h: 600, ratio: 1 });
    var pressures = it.pts.map(function (p) { return p[2]; });
    var newest = Math.max(it.w * (0.55 + 0.9 * pressures[pressures.length - 1]) * s.view.z, 0.5);
    return { expected: expected, finalWidths: widths, pts: it.pts.length, newestRule: newest, z: s.view.z };
  });

  if (!r) {
    check('the pen stroke was committed', false, 'no stroke found');
  } else {
    var lastLive = liveBefore[liveBefore.length - 1];
    check('live pieces were painted during the drag', liveBefore.length >= forces.length - 1, 'count ' + liveBefore.length);
    check('the last live piece has the width of the final stroke', lastLive !== undefined && Math.abs(lastLive - r.expected) < 1e-6,
      'live ' + (lastLive !== undefined ? lastLive.toFixed(4) : 'none') + ' final ' + r.expected.toFixed(4));
    check('the final repaint uses the same width', r.finalWidths.length === 1 && Math.abs(r.finalWidths[0] - r.expected) < 1e-6,
      'repaint ' + r.finalWidths.map(function (w) { return w.toFixed(4); }).join(',') + ' rule ' + r.expected.toFixed(4));
    check('this stroke tells the old newest-pressure width from the new one', Math.abs(r.newestRule - r.expected) > 0.01,
      'old ' + r.newestRule.toFixed(4) + ' new ' + r.expected.toFixed(4));
  }
  check('no page errors', errors.length === 0, errors.join(' | '));

  await browser.close();
  console.log(failures ? failures + ' failed' : 'all live pen width checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.log('FAIL browser live pen width test crashed: ' + e.message); process.exit(1); });
