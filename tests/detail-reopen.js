// QD-TEST-002: a whole detail saves and reopens unchanged, in the real page with real IndexedDB.
//   A  a detail with every item kind (stroke, note, dimension, hatch, image) comes back exactly as it was made,
//   B  its name, scale, tags and rating are kept,
//   C  its JSON parallel is written and names the note text and the image,
//   D  a second detail saved after it does not change the first,
//   E  an edit made after reopening is kept by the next reopen.
// The page is reloaded between save and reopen, so nothing is read from memory.
// Each run uses a new browser profile, so no real user document is touched.
// Run from the project folder:  node tests/detail-reopen.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip (the runner counts that as a failure).
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the detail reopen test did not run.');
  process.exit(0);
}

var page_ = path.resolve(path.join(__dirname, '..', 'index.html'));
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

// Wait until the app has started and a detail is open.
async function ready(page) {
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
}

(async function () {
  var browser = await playwright.chromium.launch();
  var page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  page.on('dialog', function (d) { d.accept(); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });
  await page.goto('file://' + page_);
  await ready(page);

  // Build the detail inside the page with fixed values, save it, and keep what was stored.
  // Shapes are as the app writes them (sketch/core.js, sketch/annot.js, sketch/hatch.js). The image is a flat grey JPEG.
  var made = await page.evaluate(async function () {
    var c = document.createElement('canvas');
    c.width = 8; c.height = 8;
    var g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 8, 8);
    var d = newDetail('QD-TEST-002 whole detail');
    d.tags = ['test', 'wall'];
    d.rating = 4;
    d.items = [
      { id: 's1', kind: 'stroke', t0: 0, w: 0.02, c: 'ink', pts: [[0, 0, 0.5, 0], [4, 0, 0.5, 16], [4, 3, 0.5, 16]] },
      { id: 'n1', kind: 'note', text: 'Sill to be checked on site', c: 'ink', at: [1, 2], width: 3, height: null, size: 0.125, justify: 'left',
        leaders: [{ id: 'l1', tip: [0, 0], bends: [], arrow: true }] },
      { id: 'm1', kind: 'dim', mode: 'ortho', c: 'ink', p1: [0, 0], p2: [6, 0], vertex: null, at: [3, -1], orient: 'h', text: null, size: 0.125, end: 'tick', roundTo: null },
      { id: 'h1', kind: 'hatch', pattern: 'wood1', pts: [[0, 5], [4, 5], [4, 8], [0, 8]], outline: true, c: 'ink' },
      { id: 'i1', kind: 'image', src: c.toDataURL('image/jpeg', 0.85), at: [0, 10], w: 2, h: 2, noPrint: false, name: 'site-photo' }
    ];
    openDetail(d);
    await saveNow();
    return { id: d.id, name: d.name, scale: d.scale, tags: d.tags, rating: d.rating, items: JSON.parse(JSON.stringify(d.items)) };
  });
  check('the test created and saved the detail', !!(made && made.id), made ? made.id : '');

  // Reload: nothing from memory survives. Read the stored record and its parallel back.
  await page.reload();
  await ready(page);
  var stored = await page.evaluate(async function (id) {
    return { d: await SK.DB.get('details', id), parallel: await SK.DB.get('parallels', id) };
  }, made.id);

  // A: every item comes back exactly as it was made.
  var same = !!(stored.d && JSON.stringify(stored.d.items) === JSON.stringify(made.items));
  check('A: all five item kinds come back exactly as saved', same, stored.d ? stored.d.items.map(function (i) { return i.kind; }).join(',') : 'no record');
  var kinds = {};
  (stored.d ? stored.d.items : []).forEach(function (i) { kinds[i.kind] = (kinds[i.kind] || 0) + 1; });
  check('A: each kind is present exactly once', ['stroke', 'note', 'dim', 'hatch', 'image'].every(function (k) { return kinds[k] === 1; }), JSON.stringify(kinds));

  // B: the detail's own fields.
  var fieldsOk = !!(stored.d && stored.d.name === made.name && stored.d.scale === made.scale &&
    JSON.stringify(stored.d.tags) === JSON.stringify(made.tags) && stored.d.rating === made.rating);
  check('B: name, scale, tags and rating are kept', fieldsOk, stored.d ? stored.d.name + ', rating ' + stored.d.rating : '');

  // C: the parallel was written, and names the note text and the image.
  var parallelText = stored.parallel ? JSON.stringify(stored.parallel) : '';
  check('C: the JSON parallel is written and names the note and the image',
    parallelText.indexOf('Sill to be checked on site') >= 0 && parallelText.indexOf('site-photo') >= 0);

  // Reopen through the app, as a person would: read the library again and open the detail.
  var reopened = await page.evaluate(async function (id) {
    await loadDetails();
    var d = allDetails.filter(function (x) { return x.id === id; })[0];
    if (!d) return null;
    openDetail(d);
    await new Promise(function (r) { setTimeout(r, 200); });
    return JSON.stringify(detail.items);
  }, made.id);
  check('A: opened in the app, the items are the same', reopened === JSON.stringify(made.items));

  // D: a second detail, saved after the first, leaves the first unchanged.
  await page.evaluate(async function () {
    var other = newDetail('QD-TEST-002 other detail');
    other.items = [{ id: 'x1', kind: 'stroke', t0: 0, w: 0.02, c: 'ink', pts: [[0, 0, 0.5, 0], [1, 1, 0.5, 16]] }];
    openDetail(other);
    await saveNow();
  });
  await page.reload();
  await ready(page);
  var firstAgain = await page.evaluate(async function (id) {
    var d = await SK.DB.get('details', id);
    return d ? JSON.stringify(d.items) : null;
  }, made.id);
  check('D: the first detail is unchanged by a later save', firstAgain === JSON.stringify(made.items));

  // E: an edit after reopening is kept by the next reopen.
  var editedId = await page.evaluate(async function (id) {
    await loadDetails();
    var d = allDetails.filter(function (x) { return x.id === id; })[0];
    openDetail(d);
    await new Promise(function (r) { setTimeout(r, 200); });
    var note = detail.items.filter(function (i) { return i.kind === 'note'; })[0];
    note.text = 'Edited after reopening';
    await saveNow();
    return note.id;
  }, made.id);
  await page.reload();
  await ready(page);
  var afterEdit = await page.evaluate(async function (args) {
    var d = await SK.DB.get('details', args.id);
    var n = d.items.filter(function (i) { return i.id === args.note; })[0];
    return n ? n.text : null;
  }, { id: made.id, note: editedId });
  check('E: an edit made after reopening is kept', afterEdit === 'Edited after reopening', String(afterEdit));

  check('no page errors during the run', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failures ? failures + ' check(s) failed' : 'all detail reopen checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.log('FAIL detail reopen test stopped: ' + (e && e.message)); process.exit(1); });
