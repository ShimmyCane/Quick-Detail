// QD-TEST-030: the recycle bin keeps a detail's content. On the real page (index.html) in headless Chromium:
//   A  a detail with every item kind (line, rect, hatch, note, dim, block, image) is saved
//   B  moved to the bin with the library's × and "Move to bin": it leaves the library list and is in the bin
//   C  restored from the bin: its stored items are exactly the same as before (compared as JSON), and its name,
//      tags and rating are kept, and it is back in the library list
//   D  moved to the bin again and emptied: the bin is empty, and SK.DB has no record with its id
//   E  a detail that is in the bin is not offered on the sheet (the Blocks section of Info), and one that is not in the bin is
//   F  no page errors
// Every step waits for a condition in the page (no fixed sleeps). A wait that times out does not throw; the check
// after it still runs and reports FAIL. The browser profile is a new temporary folder for each run, removed at the end.
// Outside network requests are blocked. Nothing is written to the project.
// Run from the project folder:  node tests/browser-bin.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip.
'use strict';
var path = require('path');
var fs = require('fs');
var os = require('os');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the recycle bin test did not run.');
  process.exit(0);
}

var page_ = path.resolve(path.join(__dirname, '..', 'index.html'));
var PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

// The detail with every item kind. The line, rect, hatch, note and dim are drawn from a JSON spec, as the app's own
// JSON import does. The block and the image are added with the app's own functions (addBlock, commitPut).
var BLOCK_SPEC = { name: 'Block_bin check door', tags: ['door'], items: [
  { kind: 'line', pts: [[0, 0], [0, 10]], weight: 'w3' }
] };
var TARGET_SPEC = { name: 'Bin check wall', tags: ['wall', 'bin test'], items: [
  { kind: 'line', pts: [[0, 0], [12, 0]], weight: 'w3' },
  { kind: 'rect', x: 0, y: 2, w: 4, h: 8, weight: 'w2' },
  { kind: 'hatch', pattern: 'concrete', pts: [[6, 0], [10, 0], [10, 4], [6, 4]], outline: true },
  { kind: 'note', text: 'WOOD SILL', at: [13, 1], width: 12, tip: [12, 0], arrow: 'filled' },
  { kind: 'dim', mode: 'ortho', p1: [0, 0], p2: [12, 0], at: [6, -2] }
] };
var SPARE_SPEC = { name: 'Spare sheet', items: [{ kind: 'line', pts: [[0, 0], [1, 0]], weight: 'w2' }] };
var TARGET = 'Bin check wall', BLOCK = 'Block_bin check door';

(async function () {
  if (!fs.existsSync(page_)) { console.log('FAIL index.html is missing'); process.exit(1); }
  var profile = fs.mkdtempSync(path.join(os.tmpdir(), 'qd-bin-'));
  var context = await playwright.chromium.launchPersistentContext(profile, { headless: true, viewport: { width: 1200, height: 800 } });
  var page = context.pages()[0] || await context.newPage();
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  page.on('dialog', function (d) { d.accept(); });   // the "Empty recycle bin" and "Delete for good" confirms
  await context.route(/^https?:\/\//, function (r) { r.abort(); });   // no network
  await page.goto('file://' + page_);
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
  await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });   // the toolbars start minimized; the rail is needed here

  // Waits until a condition holds in the page, checking every 50 ms for up to 2 s. A timeout does not throw.
  async function until(fn, arg) {
    await page.waitForFunction(fn, arg === undefined ? null : arg, { timeout: 2000, polling: 50 }).catch(function () {});
  }
  // The stored detail record, as plain JSON (null when there is none).
  function stored(id) {
    return page.evaluate(function (x) {
      return SK.DB.get('details', x).then(function (d) { return d ? JSON.parse(JSON.stringify(d)) : null; });
    }, id);
  }
  function libNames() { return page.evaluate(function () { return [].map.call(document.querySelectorAll('#libBody .lib-card > b'), function (b) { return b.textContent; }); }); }
  function binNames() { return page.evaluate(function () { return [].map.call(document.querySelectorAll('#libBody .bin-row > b'), function (b) { return b.textContent; }); }); }
  async function openLibraryPage(view) {
    await page.evaluate(function () { openLibrary(); });   // the rail's Library button does the same
    await until(function () { return !document.getElementById('libPage').hidden; });
    await page.click('#libPage [data-view="' + view + '"]');
    await until(function (v) { return document.querySelector('#libPage [data-view="' + v + '"]').classList.contains('on'); }, view);
  }
  // Moves a library card to the bin with its × and the confirm's "Move to bin".
  async function moveToBinFromLibrary(name) {
    await openLibraryPage('local');
    await until(function (n) { return [].some.call(document.querySelectorAll('#libBody .lib-card > b'), function (b) { return b.textContent === n; }); }, name);
    await page.locator('#libBody .lib-card', { has: page.locator(':scope > b', { hasText: name }) }).locator('.lib-del').click();
    await page.locator('.pop-card .btn.danger', { hasText: 'Move to bin' }).click();
    await until(function (n) { return ![].some.call(document.querySelectorAll('#libBody .lib-card > b'), function (b) { return b.textContent === n; }); }, name);
  }

  // ---- A: the detail, with every item kind, saved ----
  var srcId = await page.evaluate(function (spec) { return window.QuickDetail.draw(spec).then(function (d) { return d.id; }); }, BLOCK_SPEC);
  var targetId = await page.evaluate(function (spec) { return window.QuickDetail.draw(spec).then(function (d) { return d.id; }); }, TARGET_SPEC);
  await page.evaluate(function (src) { addBlock(sourceOf(src)); }, srcId);
  await page.evaluate(function (png) {
    commitPut({ id: 'img-bin', kind: 'image', src: png, at: [14, -4], w: 3, h: 3, name: 'photo' }, null);
  }, PNG);
  await page.evaluate(function () { return setRating(detail, 4); });   // the app's own rating path, saved with the detail
  await page.evaluate(function () { return saveNow(); });
  var before = await stored(targetId);
  var kinds = before ? before.items.map(function (i) { return i.kind; }) : [];
  var wanted = ['stroke', 'hatch', 'note', 'dim', 'block', 'image'];
  check('A: the detail is saved with every item kind', before && wanted.every(function (k) { return kinds.indexOf(k) >= 0; }), kinds.join(','));
  check('A: the saved detail has the rating, tags and name it was given', before && before.rating === 4 && before.tags.join() === 'wall,bin test' && before.name === TARGET, before && (before.name + ' ' + before.rating + ' ' + before.tags.join()));
  var itemsBefore = before ? JSON.stringify(before.items) : null;

  // The spare detail is opened, so the target is not the open detail when it goes to the bin.
  await page.evaluate(function (spec) { return window.QuickDetail.draw(spec); }, SPARE_SPEC);

  // ---- B: moved to the bin ----
  await moveToBinFromLibrary(TARGET);
  var afterBin = await stored(targetId);
  check('B: it is no longer in the library list', (await libNames()).indexOf(TARGET) < 0);
  check('B: it is marked as in the bin (deletedAt is set)', afterBin && typeof afterBin.deletedAt === 'number', afterBin && String(afterBin.deletedAt));
  await page.click('#libBin');
  await until(function () { return document.querySelector('#libBin').classList.contains('on'); });
  await until(function (n) { return [].some.call(document.querySelectorAll('#libBody .bin-row > b'), function (b) { return b.textContent === n; }); }, TARGET);
  check('B: it is listed in the recycle bin', (await binNames()).indexOf(TARGET) >= 0, (await binNames()).join(', '));

  // ---- C: restored: items identical, name, tags and rating kept ----
  await page.locator('#libBody .bin-row', { has: page.locator(':scope > b', { hasText: TARGET }) }).locator('button', { hasText: 'Restore' }).click();
  await until(function (n) { return ![].some.call(document.querySelectorAll('#libBody .bin-row > b'), function (b) { return b.textContent === n; }); }, TARGET);
  var restored = await stored(targetId);
  check('C: restored: it is no longer marked as in the bin', restored && !restored.deletedAt, restored && String(restored.deletedAt));
  check('C: restored: the stored items are exactly the same as before (JSON)', restored && JSON.stringify(restored.items) === itemsBefore,
    restored ? restored.items.length + ' items' : 'no record');
  check('C: restored: the name, tags and rating are kept', restored && restored.name === TARGET && restored.tags.join() === 'wall,bin test' && restored.rating === 4,
    restored && (restored.name + ' ' + restored.rating + ' ' + restored.tags.join()));
  await openLibraryPage('local');
  await until(function (n) { return [].some.call(document.querySelectorAll('#libBody .lib-card > b'), function (b) { return b.textContent === n; }); }, TARGET);
  check('C: restored: it is back in the library list', (await libNames()).indexOf(TARGET) >= 0);

  // ---- E (first half): a detail in the library is offered on the sheet's Blocks list ----
  // The Blocks section is in the Info panel. Opening it reads the cache of every detail on this device.
  async function blockOffers() {
    await page.evaluate(function () { if (panelKind !== 'project') openPanel('project'); });
    await until(function () { return document.querySelector('#panelBody .block-list, #panelBody select[aria-label="Finished detail to add as a block"]'); });
    return page.evaluate(function (n) {
      var list = [].map.call(document.querySelectorAll('#panelBody .block-list .check-row'), function (r) { return r.textContent.trim(); });
      var picker = [].map.call(document.querySelectorAll('#panelBody select[aria-label="Finished detail to add as a block"] option'), function (o) { return o.textContent; });
      return { inList: list.some(function (t) { return t.indexOf(n) >= 0; }), inPicker: picker.indexOf(n) >= 0 };
    }, BLOCK);
  }
  await page.evaluate(function () { if (panelKind === 'project') closePanel(); });
  var offeredBefore = await blockOffers();
  check('E: a detail that is not in the bin is on the sheet Blocks list', offeredBefore.inList && offeredBefore.inPicker,
    JSON.stringify(offeredBefore));

  // ---- E (second half): a block detail in the bin is not on the sheet list ----
  await page.evaluate(function () { if (panelKind === 'project') closePanel(); });
  await moveToBinFromLibrary(BLOCK);
  var offeredAfter = await blockOffers();
  check('E: a detail that is in the bin is not on the sheet Blocks list', !offeredAfter.inList && !offeredAfter.inPicker,
    JSON.stringify(offeredAfter));
  await page.evaluate(function () { if (panelKind === 'project') closePanel(); });

  // ---- D: moved to the bin again, emptied: gone for good ----
  await moveToBinFromLibrary(TARGET);
  await page.click('#libBin');
  await until(function (n) { return [].some.call(document.querySelectorAll('#libBody .bin-row > b'), function (b) { return b.textContent === n; }); }, TARGET);
  await page.locator('#libBody .bin-head button', { hasText: 'Empty recycle bin' }).click();   // the confirm is accepted by the dialog handler
  await until(function () { return /The bin is empty/.test(document.getElementById('libBody').textContent); });
  var gone = await stored(targetId);
  check('D: emptying the bin removes the detail for good (no record with its id)', gone === null || gone === undefined, gone ? 'record still there' : '');
  check('D: the emptied bin shows no details', (await binNames()).length === 0, (await binNames()).join(', '));

  // ---- F: no page errors ----
  check('F: no page errors', errors.length === 0, errors.join(' | '));

  await context.close();
  fs.rmSync(profile, { recursive: true, force: true });
  console.log(failures ? failures + ' check(s) failed.' : 'All checks passed.');
  process.exit(failures ? 1 : 0);
})().catch(function (e) {
  console.log('FAIL the test stopped with an error: ' + (e && e.message));
  process.exit(1);
});
