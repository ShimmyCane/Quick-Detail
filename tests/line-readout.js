// The line readout in headless Chromium: while a line is drawn, a readout beside the title block shows its X, Y and
// length; it hides when the line is let go.
// Run from the project folder:  node tests/line-readout.js
// Needs Playwright. When it is not installed, the test says so and exits without failing.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the line readout test did not run.');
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
  var page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });
  await page.goto('file://' + page_);
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
  await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });   // the toolbars start minimized; these checks need them open

  // A pen stroke: down, move in steps, and hold before letting go so the readout is seen.
  await page.mouse.move(400, 300);
  await page.mouse.down();
  for (var i = 1; i <= 10; i++) await page.mouse.move(400 + i * 12, 300 + i * 24);
  // Wait until the readout is shown with its lines (checked every 50 ms, up to 2 seconds). On timeout the checks below still run and report the result.
  try {
    await page.waitForFunction(function () { var r = document.getElementById('lineReadout'); return !r.hidden && /Length/.test(r.textContent); }, null, { polling: 50, timeout: 2000 });
  } catch (e) { if (e.name !== 'TimeoutError') throw e; }
  var shown = await page.evaluate(function () {
    var r = document.getElementById('lineReadout');
    return { hidden: r.hidden, text: r.textContent, left: parseFloat(r.style.left), titleRight: document.getElementById('title').getBoundingClientRect().right };
  });
  check('a line being drawn shows the readout', !shown.hidden, JSON.stringify(shown));
  check('the readout lists X, Y and Length', /X/.test(shown.text) && /Y/.test(shown.text) && /Length/.test(shown.text), shown.text);
  check('the readout sits just right of the title block', Math.abs(shown.left - (shown.titleRight + 12)) < 2, shown.left + ' vs ' + (shown.titleRight + 12));
  await page.mouse.up();
  try {
    await page.waitForFunction(function () { return document.getElementById('lineReadout').hidden === true; }, null, { polling: 50, timeout: 2000 });
  } catch (e) { if (e.name !== 'TimeoutError') throw e; }
  var after = await page.evaluate(function () { return document.getElementById('lineReadout').hidden; });
  check('the readout hides when the line is let go', after === true);

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failures ? failures + ' failed' : 'all line readout checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.log('FAIL ' + e.message); process.exit(1); });
