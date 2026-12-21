// Phase 4: the File panel's PDF, SVG, DXF, Portable and Import JSON entries, on the real page (index.html).
//   A  the Export row has PDF, SVG, DXF and Portable; the JSON section has Import JSON and a hidden file input
//   B  each export makes a file of the right kind (PDF starts %PDF-, SVG is an svg root, DXF ends with EOF, Portable has its schema)
//   C  the Portable file imports back as a new detail with the same name, scale and drawing
//   D  no page errors
// Run from the project folder:  node tests/browser-phase4-export.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip. Nothing is written to the project.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the Phase 4 export test did not run.');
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
  var context = await browser.newContext({ viewport: { width: 1200, height: 800 }, acceptDownloads: true });
  var page = await context.newPage();
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  page.on('console', function (m) { if (m.type() === 'error' && !/supabase|ERR_|net::|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
  page.on('dialog', function (d) { d.accept(); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });   // no network
  await page.goto('file://' + page_);
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });

  // A. the buttons and the input
  await page.evaluate(function () {
    detail.name = 'Sill at door';
    detail.scale = '3"=1\'-0"';
    detail.items = [{ id: 'w1', kind: 'stroke', t0: 0, w: 0.1, pts: [[0, 0, 0.5, 0], [0, 10, 0.5, 100]] }];
    window.__captured = [];
    window.open = function () { return null; };          // a blocked tab: each file downloads, which the test records
    window.download = function (blob, name) { window.__captured.push({ name: name, blob: blob }); };
  });
  await page.evaluate(function () { openPanel('project'); });
  var labels = await page.evaluate(function () {
    return Array.prototype.map.call(document.querySelectorAll('#panelBody button'), function (b) { return b.textContent.trim(); });
  });
  ['PDF', 'SVG', 'DXF', 'Portable', 'Import JSON'].forEach(function (t) {
    check('File panel has the ' + t + ' button', labels.indexOf(t) >= 0);
  });
  check('the hidden JSON file input exists', await page.evaluate(function () {
    var i = document.getElementById('jsonFile');
    return !!i && i.type === 'file' && i.hidden === true;
  }));

  // B. each export makes the right file
  var clicks = ['PDF', 'SVG', 'DXF', 'Portable'];
  for (var i = 0; i < clicks.length; i++) {
    await page.evaluate(function (label) {
      var b = Array.prototype.filter.call(document.querySelectorAll('#panelBody button'), function (x) { return x.textContent.trim() === label; })[0];
      b.click();
    }, clicks[i]);
  }
  await page.waitForFunction(function () { return window.__captured.length >= 4; }, null, { timeout: 10000 });
  var files = await page.evaluate(async function () {
    var out = {};
    for (var k = 0; k < window.__captured.length; k++) {
      var c = window.__captured[k];
      var text = await c.blob.text();
      out[c.name] = { head: text.slice(0, 40), tail: text.slice(-20), text: text, type: c.blob.type };
    }
    return out;
  });
  var names = Object.keys(files);
  var pdf = names.filter(function (n) { return /\.pdf$/.test(n); })[0];
  var svg = names.filter(function (n) { return /\.svg$/.test(n); })[0];
  var dxf = names.filter(function (n) { return /\.dxf$/.test(n); })[0];
  var port = names.filter(function (n) { return /\.portable\.json$/.test(n); })[0];
  check('PDF export makes a PDF file', !!pdf && files[pdf].head.indexOf('%PDF-') === 0, pdf);
  check('SVG export makes an svg file', !!svg && /<svg[\s>]/.test(files[svg].text), svg);
  check('DXF export ends with EOF and has AC1009', !!dxf && /EOF/.test(files[dxf].tail) && files[dxf].text.indexOf('AC1009') >= 0, dxf);
  check('Portable export has its schema and the drawing', !!port && JSON.parse(files[port].text).schema === 'quick-detail/portable-1', port);

  // C. the portable file imports back
  var portText = port ? files[port].text : '{}';
  var before = await page.evaluate(function () { return detail.id; });
  await page.setInputFiles('#jsonFile', { name: 'back.portable.json', mimeType: 'application/json', buffer: Buffer.from(portText, 'utf8') });
  await page.waitForFunction(function (id) { return detail.id !== id; }, before, { timeout: 10000 });
  var back = await page.evaluate(function () {
    return { name: detail.name, scale: detail.scale, items: detail.items.length, pts: detail.items[0] && detail.items[0].pts };
  });
  check('Import JSON opens the detail under its name', back.name === 'Sill at door', back.name);
  check('Import JSON keeps the scale and drawing', back.scale === '3"=1\'-0"' && back.items === 1 &&
    JSON.stringify(back.pts) === JSON.stringify([[0, 0, 0.5, 0], [0, 10, 0.5, 100]]));

  // D. no page errors
  check('no page errors', errors.length === 0, errors.slice(0, 2).join(' | '));

  await browser.close();
  console.log(failures ? failures + ' failed' : 'all passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.log('FAIL browser-phase4-export: ' + e.message); process.exit(1); });
