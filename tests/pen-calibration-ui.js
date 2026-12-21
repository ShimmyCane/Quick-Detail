// Pen calibration in headless Chromium: the calibration screen opens for profile 1, a pencil that lands a few pixels off
// is followed along the grey lines, Calculate and then Done save a profile that helps, and only pen input is corrected by it.
// Run from the project folder:  node tests/pen-calibration-ui.js
// Needs Playwright. When it is not installed, the test says so and exits without failing.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the pen calibration screen test did not run.');
  process.exit(0);
}

var page_ = path.resolve(path.join(__dirname, '..', 'index.html'));
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

// The same synthetic drift as tests/pen-calibration.js: a shift, a slow turn and a wave, a few pixels in all.
function drift(p) {
  var x = p[0], y = p[1];
  return [3 + 0.006 * y - 0.004 * x + 2.5 * Math.sin(x / 140), -2 + 0.005 * x + 2.5 * Math.cos(y / 110)];
}
function landed(t) { var e = drift(t); return [t[0] + e[0], t[1] + e[1]]; }

(async function () {
  var browser = await playwright.chromium.launch();
  var page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });
  await page.goto('file://' + page_);
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
  await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });   // the toolbars start minimized; these checks need them open

  var segs = await page.evaluate(function () { return SK.penTargets(window.innerWidth, window.innerHeight); });
  await page.evaluate(function () { penStartCalibration('1'); });
  check('the calibration screen opens for profile 1', await page.evaluate(function () { return !!document.getElementById('penCalOverlay'); }));

  // Only the pen records (sketch/app/pen-cal.js). A mouse line is ignored: it adds no points.
  await page.mouse.move(300, 300);
  await page.mouse.down();
  await page.mouse.move(340, 300);
  await page.mouse.up();
  check('a mouse line on the calibration screen records nothing', await page.evaluate(function () { return penCal.points.length === 0 && penCal.strokes.length === 0; }));

  // Follow every grey line end to end with the drifting pencil, every 8 px along each line. The pencil is sent as pen
  // input (CDP mouse events with pointerType 'pen'), because the calibration records the pen only.
  var cdp = await page.context().newCDPSession(page);
  function penEvent(type, p, buttons) {
    return cdp.send('Input.dispatchMouseEvent', { type: type, x: Math.round(p[0]), y: Math.round(p[1]), button: 'left', buttons: buttons, clickCount: 1, pointerType: 'pen' });
  }
  for (var k = 0; k < segs.length; k++) {
    var s = segs[k], len = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.ceil(len / 8);
    var first = landed([s[0], s[1]]);
    await penEvent('mousePressed', first, 1);
    for (var i = 1; i <= n; i++) {
      var u = i / n, t = [s[0] + u * (s[2] - s[0]), s[1] + u * (s[3] - s[1])], d = landed(t);
      await penEvent('mouseMoved', d, 1);
    }
    await penEvent('mouseReleased', landed([s[2], s[3]]), 0);
  }

  // Calculate works out the profile, then the bar offers Done (save and go back) or Retry.
  await page.evaluate(function () {
    var b = Array.prototype.find.call(document.querySelectorAll('#penCalOverlay button'), function (x) { return x.textContent === 'Calculate'; });
    b.click();
  });
  await page.waitForFunction(function () {
    return Array.prototype.some.call(document.querySelectorAll('#penCalOverlay button'), function (x) { return x.textContent === 'Done'; });
  }, null, { timeout: 20000 });
  await page.evaluate(function () {
    Array.prototype.find.call(document.querySelectorAll('#penCalOverlay button'), function (x) { return x.textContent === 'Done'; }).click();
  });
  var saved = await page.evaluate(function () {
    var p = settings.penProfiles && settings.penProfiles['1'];
    return { open: !!document.getElementById('penCalOverlay'), active: settings.penProfile, before: p && p.before, after: p && p.after };
  });
  check('Done closes the calibration screen', !saved.open);
  check('profile 1 is saved and becomes the active profile', saved.active === '1' && saved.before != null, JSON.stringify(saved));
  check('the saved profile helps', saved.after < saved.before && saved.after < 1.5, saved.before && (saved.before.toFixed(2) + ' -> ' + saved.after.toFixed(2) + ' px'));

  // Pen input is corrected by the active profile; mouse input is not.
  var corr = await page.evaluate(function () {
    var raw = [600, 350];
    var pen = penXY({ pointerType: 'pen', clientX: raw[0], clientY: raw[1] });
    var mouse = penXY({ pointerType: 'mouse', clientX: raw[0], clientY: raw[1] });
    settings.penProfile = 'D';
    var def = penXY({ pointerType: 'pen', clientX: raw[0], clientY: raw[1] });
    settings.penProfile = '1';
    return { pen: pen, mouse: mouse, def: def };
  });
  check('mouse input is not corrected', corr.mouse[0] === 600 && corr.mouse[1] === 350);
  check('profile D leaves pen input as it is', corr.def[0] === 600 && corr.def[1] === 350);
  check('the active profile corrects pen input', Math.hypot(corr.pen[0] - 600, corr.pen[1] - 350) > 0.5, corr.pen.map(function (v) { return v.toFixed(2); }).join(', '));

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failures ? failures + ' failed' : 'all pen calibration screen checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.log('FAIL the test itself: ' + e.message); process.exit(1); });
