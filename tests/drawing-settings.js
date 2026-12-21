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

// Waits until a condition in the page holds, checking every 50 ms for up to 2 s. It never throws:
// the check after it still decides ok or FAIL, so a condition that never holds still fails that check.
async function until(page, fn, arg) {
  await page.waitForFunction(fn, arg === undefined ? null : arg, { timeout: 2000, polling: 50 }).catch(function () {});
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
    await until(page, function () { return !document.getElementById('panel').hidden && !!document.querySelector('#panelBody input[aria-label="Points kept"]'); });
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
  await page.$eval('#panelBody input[aria-label="Points kept"]', function (x) { x.value = '60'; x.dispatchEvent(new Event('input', { bubbles: true })); });
  check('the slider alone changes nothing until a line is applied', (await page.evaluate(function () { return SK.strokeShape.keep; })) === 1);
  check('the slider goes down to 10%', (await page.$eval('#panelBody input[aria-label="Points kept"]', function (x) { return x.min; })) === '10');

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

  // Two strokes, drawn in order. Apply 60% to the last one only, then 30% to every line, then undo the second step.
  async function drawStroke(x, y) {
    await page.mouse.move(x, y); await page.mouse.down();
    for (var k = 1; k <= 8; k++) await page.mouse.move(x + k * 20, y + (k % 2) * 15);
    await page.mouse.up();
  }
  await page.keyboard.press('Escape');
  await drawStroke(400, 300);
  await drawStroke(400, 420);
  var strokes = function () { return window.__sketch.state().detail.items.filter(function (it) { return it.kind === 'stroke'; }).map(function (it) { return it.keep == null ? 'default' : it.keep; }); };
  check('two strokes are drawn, neither with its own value', (await page.evaluate(strokes)).join() === 'default,default', (await page.evaluate(strokes)).join());

  await page.click('#rail [data-act="settings"]');
  await page.$eval('#panelBody input[aria-label="Points kept"]', function (x) { x.value = '60'; x.dispatchEvent(new Event('input', { bubbles: true })); });
  var defaultBefore = await page.evaluate(function () { return SK.strokeShape.keep; });
  await page.click('#panelBody button:has-text("Apply to last line")');
  check('apply to last line sets only the last stroke', (await page.evaluate(strokes)).join() === 'default,60', (await page.evaluate(strokes)).join());
  check('apply to last line leaves the default alone (other lines keep it)', (await page.evaluate(function () { return SK.strokeShape.keep; })) === defaultBefore, 'default ' + defaultBefore);

  await page.$eval('#panelBody input[aria-label="Points kept"]', function (x) { x.value = '30'; x.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.click('#panelBody button:has-text("Apply to all lines")');
  check('apply to all lines sets every stroke', (await page.evaluate(strokes)).join() === '30,30', (await page.evaluate(strokes)).join());
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+z');
  check('undo takes back the apply to all', (await page.evaluate(strokes)).join() === 'default,60', (await page.evaluate(strokes)).join());

  // The choice survives a reload.
  // (wait until the settings have been saved to the store: the last values applied above, 30% and polyline)
  await until(page, function () {
    return SK.DB.get('kv', 'settings').then(function (v) { return !!v && v.pointsKept === 30 && v.lineShape === 'polyline'; });
  });
  await open();
  check('the shape choice is kept across a reload', (await page.evaluate(function () { return SK.strokeShape.shape + ' ' + SK.strokeShape.keep; })) === 'polyline 0.3');

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failures ? failures + ' drawing settings check(s) FAILED' : 'all drawing settings checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
