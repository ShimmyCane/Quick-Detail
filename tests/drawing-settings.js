// Settings → Drawing in headless Chromium: smoothing on or off, the three shapes, the shape choice kept across a reload,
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
  check('Settings has Smooth out the lines', /Smooth out the lines/.test(panelText));
  // The Changes list still mentions the old option as history, so look only at the Toolbars section.
  var toolbarsText = await page.$$eval('#panelBody section', function (ss) {
    var t = ss.filter(function (s) { var h = s.querySelector('h3'); return h && h.textContent === 'Toolbars'; })[0];
    return t ? t.textContent : '';
  });
  check('the Toolbars section has no show-every-colour option', toolbarsText.length > 0 && !/every colour and line weight/i.test(toolbarsText), toolbarsText.slice(0, 60));

  var opts = await page.$$eval('#panelBody select[aria-label="Line shape"] option', function (os) { return os.map(function (o) { return o.textContent; }); });
  check('the shape choice offers curves and a straight line, with no poly lines', opts.length === 2 && /Curves/.test(opts[0]) && /Straight/.test(opts[1]), opts.join(' | '));

  var smoothOn = await page.evaluate(function () { return SK.strokeShape.smooth; });
  check('smoothing is on by default, with curves', smoothOn === true && (await page.evaluate(function () { return SK.strokeShape.shape; })) === 'curves');

  // Turn smoothing off: the shape choice is greyed out and strokes become straight segments.
  await page.click('#panelBody label.check:has-text("Smooth out the lines") input');
  var disabledOff = await page.$eval('#panelBody select[aria-label="Line shape"]', function (s) { return s.disabled; });
  check('turning smoothing off greys out the shape', disabledOff);
  check('turning smoothing off sets the paint module', (await page.evaluate(function () { return SK.strokeShape.smooth; })) === false);

  // Turn it back on and choose Lines.
  await page.click('#panelBody label.check:has-text("Smooth out the lines") input');
  await page.selectOption('#panelBody select[aria-label="Line shape"]', 'lines');
  check('choosing lines sets the paint module', (await page.evaluate(function () { return SK.strokeShape.shape; })) === 'lines');

  // Draw one stroke with it: the sheet paints without error.
  await page.keyboard.press('Escape');
  await page.mouse.move(400, 300); await page.mouse.down();
  for (var i = 1; i <= 8; i++) await page.mouse.move(400 + i * 20, 300 + (i % 2) * 15);
  await page.mouse.up();
  check('a stroke draws with the lines shape', (await page.evaluate(function () { return window.__sketch.state().detail.items.length; })) >= 1);

  // The choice survives a reload.
  await page.waitForTimeout(400);
  await open();
  check('the shape choice is kept across a reload', (await page.evaluate(function () { return SK.strokeShape.shape; })) === 'lines');

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failures ? failures + ' drawing settings check(s) FAILED' : 'all drawing settings checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
