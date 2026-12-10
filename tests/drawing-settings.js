// Settings → Drawing in headless Chromium: the three shapes, the points-kept slider, the choice kept across a reload,
// and the old "show every colour" option gone.
// Run from the project folder:  node tests/drawing-settings.js
// Needs Playwright. When it is not installed, the test says so and exits without failing.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the drawing settings test did not run.');
  process.exit(0);
}

var page_ = path.resolve(path.join(__dirname, '..', 'index.html'));
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

(async function () {
  var browser = await playwright.chromium.launch();
  var ctx = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  var page = await ctx.newPage();
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });
  async function open() {
    await page.goto('file://' + page_);
    await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
    await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });   // the toolbars start minimized; these checks need them open
    await page.click('#rail [data-act="settings"]');
    await page.waitForTimeout(60);
  }
  await open();

  var panelText = await page.textContent('#panelBody');
  check('Settings has a Drawing section', /Drawing/.test(panelText));
  // The Changes list still mentions the old option as history, so look only at the Toolbars section.
  var toolbarsText = await page.$$eval('#panelBody section', function (ss) {
    var t = ss.filter(function (s) { var h = s.querySelector('h3'); return h && h.textContent === 'Toolbars'; })[0];
    return t ? t.textContent : '';
  });
  check('the Toolbars section has no show-every-colour option', toolbarsText.length > 0 && !/every colour and line weight/i.test(toolbarsText), toolbarsText.slice(0, 60));

  var opts = await page.$$eval('#panelBody select[aria-label="Line shape"] option', function (os) { return os.map(function (o) { return o.textContent; }); });
  check('the shape choice offers curves, poly arcs, a polyline and sketchy', opts.length === 4 && /Curves/.test(opts[0]) && /Poly arcs/.test(opts[1]) && /Polyline/.test(opts[2]) && /Sketchy/.test(opts[3]), opts.join(' | '));
  check('the points kept slider is there, at 100% by default', (await page.$$eval('#panelBody input[aria-label="Points kept"]', function (xs) { return xs.map(function (x) { return x.value; }); })).join() === '100');
  check('the shape is curves by default, with every point kept', (await page.evaluate(function () { return SK.strokeShape.shape + ' ' + SK.strokeShape.keep; })) === 'curves 1');

  // Choose poly arcs, then polyline, and set the points kept to 60%.
  await page.selectOption('#panelBody select[aria-label="Line shape"]', 'arcs');
  check('choosing poly arcs sets the paint module', (await page.evaluate(function () { return SK.strokeShape.shape; })) === 'arcs');
  await page.selectOption('#panelBody select[aria-label="Line shape"]', 'polyline');
  check('choosing polyline sets the paint module', (await page.evaluate(function () { return SK.strokeShape.shape; })) === 'polyline');
  await page.$eval('#panelBody input[aria-label="Points kept"]', function (x) { x.value = '60'; x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); });
  check('the points kept slider sets the paint module', (await page.evaluate(function () { return SK.strokeShape.keep; })) === 0.6);

  // Thinning keeps the first and last point and spreads the rest evenly.
  var thin = await page.evaluate(function () {
    var pts = []; for (var i = 0; i <= 10; i++) pts.push([i, 0]);
    return SK.thinPoints(pts, 0.5).map(function (q) { return q[0]; });
  });
  check('thinning a stroke to half keeps its ends', thin[0] === 0 && thin[thin.length - 1] === 10 && thin.length === 6, thin.join(','));

  // Poly arcs: a round stroke becomes one arc, a straight one stays straight.
  var runs = await page.evaluate(function () {
    var round = []; for (var i = 0; i <= 12; i++) { var t = i * Math.PI / 12; round.push([Math.cos(t) * 2, Math.sin(t) * 2]); }
    var straight = []; for (var j = 0; j <= 6; j++) straight.push([j, j * 0.5]);
    return { round: SK.arcRuns(round, 1).length, roundArc: !!SK.arcRuns(round, 1)[0].arc, straight: SK.arcRuns(straight, 1).every(function (r) { return !r.arc; }) };
  });
  check('poly arcs: a round stroke is one arc', runs.round === 1 && runs.roundArc, JSON.stringify(runs));
  check('poly arcs: a straight stroke has no arcs', runs.straight);

  // Draw one stroke with it: the sheet paints without error.
  await page.keyboard.press('Escape');
  await page.mouse.move(400, 300); await page.mouse.down();
  for (var i = 1; i <= 8; i++) await page.mouse.move(400 + i * 20, 300 + (i % 2) * 15);
  await page.mouse.up();
  check('a stroke draws with the polyline shape', (await page.evaluate(function () { return window.__sketch.state().detail.items.length; })) >= 1);

  // The choice survives a reload.
  await page.waitForTimeout(400);
  await open();
  check('the shape choice is kept across a reload', (await page.evaluate(function () { return SK.strokeShape.shape + ' ' + SK.strokeShape.keep; })) === 'polyline 0.6');

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failures ? failures + ' drawing settings check(s) FAILED' : 'all drawing settings checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
