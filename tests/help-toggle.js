// The Settings → Help toggle in headless Chromium: with "Show helper icon" off, no eye is shown on any bar or card,
// and it comes back when the toggle is turned on again.
// Run from the project folder:  node tests/help-toggle.js
// Needs Playwright. When it is not installed, the test says so and exits without failing.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the help toggle test did not run.');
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

  function visibleEyes() {
    return page.evaluate(function () {
      return [].slice.call(document.querySelectorAll('.eye')).filter(function (e) { return e.getClientRects().length > 0; }).length;
    });
  }
  var on = await visibleEyes();
  check('helper icons are on by default: the bars show their eyes', on >= 2, 'eyes shown: ' + on);

  await page.click('#rail [data-act="settings"]');
  await page.waitForFunction(function () { return !document.getElementById('panel').hidden; });
  var box = await page.$('#panelBody label.check:has-text("Show helper icon") input');
  check('Settings has a "Show helper icon" toggle', !!box);
  await box.click();   // turn it off
  var off = await visibleEyes();
  check('with the toggle off, no eye is shown on any bar', off === 0, 'eyes shown: ' + off);
  var stored = await page.evaluate(function () { return settings.helpIcons; });
  check('the choice is kept in settings', stored === false);

  await box.click();   // turn it back on
  await page.evaluate(function () { closePanel(); });   // the rail's buttons, and their eyes, return when the panel closes
  var back = await visibleEyes();
  check('turning it back on shows the eyes again', back >= 2, 'eyes shown: ' + back);

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failures ? failures + ' failed' : 'all help toggle checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.log('FAIL ' + e.message); process.exit(1); });
