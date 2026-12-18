// QD-TEST-029: copying and duplicating keep everything, and do not change the original.
//   A  duplicating a detail from the library makes a new detail with the same items: count, kinds, geometry, text and scale
//   B  every item id in the copy is new (none is an id of the original)
//   C  the copy has its own name; after a save and a reload the original's name and items are unchanged, and the copy keeps its items
//   D  duplicating a selection of two strokes (marquee, then Duplicate) adds two strokes with new ids, and the original strokes are unchanged
//   E  duplicating one selected stroke (its Duplicate chip) adds one stroke with a new id, and the original is unchanged
//   F  no page errors
// Drawings are read from the app's data (SK.DB and window.__sketch.state()), never from pixels.
// The browser profile is new for each run, and outside network requests are blocked.
// Run from the project folder:  node tests/browser-duplicate.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip.
// A WAIT line means a control or workflow is not reachable in the page, with the reason. It is not a failure.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the browser duplicate test did not run.');
  process.exit(0);
}

var page_ = path.resolve(path.join(__dirname, '..', 'index.html'));
var failures = 0, waits = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function wait(name, reason) {
  console.log('WAIT ' + name + '  ' + reason);
  waits++;
}
function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
// Waits until a condition holds in the page, checking every 50 ms for up to 2 s. It never throws:
// the check after it still decides ok or FAIL, so a condition that never holds still fails that check.
async function until(page, fn, arg) {
  await page.waitForFunction(fn, arg === undefined ? null : arg, { timeout: 2000, polling: 50 }).catch(function () {});
}
// The same, for a condition that reads the database (a promise). waitForFunction awaits a promise only once, so this
// runs the condition again every 50 ms, each time awaited, until it is true or 2 s have passed. It never throws.
async function untilDb(page, fn, arg) {
  var end = Date.now() + 2000;
  while (Date.now() < end) {
    var ok = await page.evaluate(fn, arg === undefined ? null : arg).catch(function () { return false; });
    if (ok) return;
    await page.waitForTimeout(50);
  }
}
// An item without its id, at any depth (a note's leaders carry ids too). Geometry and text are compared this way.
function withoutIds(v) {
  if (Array.isArray(v)) return v.map(withoutIds);
  if (v && typeof v === 'object') {
    var o = {};
    Object.keys(v).forEach(function (k) { if (k !== 'id') o[k] = withoutIds(v[k]); });
    return o;
  }
  return v;
}

// Mouse drags with the pen (the default tool). Each drag makes one stroke.
var S1_FROM = [420, 260], S1_TO = [640, 300];
var S2_FROM = [420, 400], S2_TO = [640, 440];
var S3_FROM = [420, 540], S3_TO = [640, 580];

(async function () {
  var browser = await playwright.chromium.launch();
  var context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  var page = await context.newPage();
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  page.on('console', function (m) { if (m.type() === 'error' && !/supabase|ERR_|net::|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
  page.on('dialog', function (d) { d.accept(); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });   // no network
  await page.goto('file://' + page_);
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
  await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });   // the toolbars start minimized
  check('app starts', true);

  // ---- helpers: read the app's data ----

  // The open detail's id.
  function openId() {
    return page.evaluate(function () { return window.__sketch.state().detail.id; });
  }
  // The open detail's sheet, as the app holds it now.
  function sheetNow() {
    return page.evaluate(function () {
      var d = window.__sketch.state().detail;
      return { detailId: d.id, ids: d.items.map(function (i) { return i.id; }), items: JSON.parse(JSON.stringify(d.items)) };
    });
  }
  // A detail as it is saved in the database (its whole record, items included).
  function storedDetail(id) {
    return page.evaluate(function (id) {
      return SK.DB.get('details', id).then(function (d) { return d ? JSON.parse(JSON.stringify(d)) : null; });
    }, id);
  }
  // The name and id of every detail saved in this browser.
  function allNames() {
    return page.evaluate(function () {
      return SK.DB.all('details').then(function (list) { return list.map(function (d) { return { id: d.id, name: d.name }; }); });
    });
  }
  // Mouse drag with the pen: one stroke. Waits until the stroke is on the sheet.
  async function drag(from, to) {
    var before = await page.evaluate(function () { return window.__sketch.state().detail.items.length; });
    await page.mouse.move(from[0], from[1]);
    await page.mouse.down();
    for (var i = 1; i <= 12; i++) await page.mouse.move(from[0] + (to[0] - from[0]) * i / 12, from[1] + (to[1] - from[1]) * i / 12);
    await page.mouse.up();
    await until(page, function (n) { return window.__sketch.state().detail.items.length > n; }, before);
  }
  // Waits until the open detail's saved copy matches the sheet on screen (the app saves 400 ms after a change).
  async function saveLanded() {
    var id = await openId();
    await untilDb(page, function (x) {
      var d = window.__sketch.state().detail;
      if (d.id !== x) return false;
      var live = JSON.stringify(d.items);
      return SK.DB.get('details', x).then(function (s) { return !!s && JSON.stringify(s.items) === live; }, function () { return false; });
    }, id);
  }
  // Waits until the number of items on the open sheet is n.
  async function sheetCountIs(n) {
    await until(page, function (k) { return window.__sketch.state().detail.items.length === k; }, n);
  }
  // Where each stroke is on the screen now, in drawing order: its id and its box in page pixels.
  function strokeBoxes() {
    return page.evaluate(function () {
      var s = window.__sketch.state(), v = s.view, r = document.getElementById('sheet').getBoundingClientRect();
      return s.detail.items.filter(function (i) { return i.kind === 'stroke'; }).map(function (it) {
        var xs = it.pts.map(function (p) { return (p[0] - v.x) * v.z + r.left; });
        var ys = it.pts.map(function (p) { return (p[1] - v.y) * v.z + r.top; });
        return { id: it.id, minx: Math.min.apply(null, xs), maxx: Math.max.apply(null, xs), miny: Math.min.apply(null, ys), maxy: Math.max.apply(null, ys) };
      });
    });
  }
  // The app's Zoom to fit button, then a wait until every stroke is on the screen. The view can move as things are
  // selected, so the screen positions are read after this.
  async function fitAll() {
    await page.click('#extentsBtn', { timeout: 3000 });
    await until(page, function () {
      var s = window.__sketch.state(), v = s.view, r = document.getElementById('sheet').getBoundingClientRect();
      return s.detail.items.every(function (it) {
        return !it.pts || it.pts.every(function (p) {
          var x = (p[0] - v.x) * v.z + r.left, y = (p[1] - v.y) * v.z + r.top;
          return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
        });
      });
    });
  }
  // A box drawn with the select tool, from a to b (page pixels). Dragging right to left selects whatever it touches.
  async function marqueeDrag(a, b) {
    await page.mouse.move(a[0], a[1]);
    await page.mouse.down();
    for (var i = 1; i <= 12; i++) await page.mouse.move(a[0] + (b[0] - a[0]) * i / 12, a[1] + (b[1] - a[1]) * i / 12);
    await page.mouse.up();
  }

  // ---- set up a detail with strokes and a note ----

  await drag(S1_FROM, S1_TO);
  await drag(S2_FROM, S2_TO);
  await drag(S3_FROM, S3_TO);
  // A note: the Text tool, a tap for the tip, a tap for the note, then its text in the editor.
  await page.click('[data-act="text"]', { timeout: 3000 });
  await page.mouse.click(800, 300);
  await page.mouse.click(900, 300);
  await page.waitForSelector('#editor:not([hidden])', { timeout: 3000 }).catch(function () {});
  await page.fill('#editor', 'Detail note text');
  await page.click('#chips .chip.on', { timeout: 3000 }).catch(function () {});   // the Done chip
  await until(page, function () { return window.__sketch.state().detail.items.some(function (i) { return i.kind === 'note' && i.text; }); });
  await saveLanded();

  var origId = await openId();
  var orig = await storedDetail(origId);
  check('the test detail has 3 strokes and a note', !!orig && orig.items.length === 4 &&
    orig.items.filter(function (i) { return i.kind === 'stroke'; }).length === 3 &&
    orig.items.some(function (i) { return i.kind === 'note' && i.text === 'Detail note text'; }),
    'items: ' + (orig ? orig.items.map(function (i) { return i.kind; }).join(', ') : 'none'));
  var origName = orig.name;
  var origBefore = JSON.stringify(orig.items);

  // ---- A and B: duplicate the detail from the library ----

  await page.click('.rail [data-act="library"]', { timeout: 3000 });
  await page.waitForSelector('#libPage:not([hidden])', { timeout: 3000 }).catch(function () {});
  var card = page.locator('#libPage .lib-card', { has: page.locator('b', { hasText: origName }) }).first();
  await card.waitFor({ timeout: 3000 }).catch(function () {});
  var haveCard = await card.count();
  if (!haveCard) {
    wait('duplicating a detail', 'the library shows no card for "' + origName + '"');
  } else {
    await card.click();
    await page.waitForSelector('.pop-card.info-card', { timeout: 3000 }).catch(function () {});
    await page.click('.info-actions button:has-text("Duplicate")', { timeout: 3000 });
  }
  var copyRec = null;
  await untilDb(page, function (name) {
    return SK.DB.all('details').then(function (list) { return list.some(function (d) { return d.name === name + ' copy'; }); });
  }, origName);
  var names = await allNames();
  var copyEntry = names.filter(function (d) { return d.name === origName + ' copy'; })[0];
  if (copyEntry) copyRec = await storedDetail(copyEntry.id);
  await page.click('#libClose', { timeout: 3000 }).catch(function () {});   // back to the sheet

  check('duplicating a detail makes a new detail', !!copyRec && copyRec.id !== origId, copyRec ? 'copy ' + copyRec.id : 'no copy saved');
  if (copyRec) {
    var o = JSON.parse(origBefore), c = copyRec.items;
    check('the copy has the same number of items (the original has some)', c.length === o.length && o.length > 0, 'original ' + o.length + ', copy ' + c.length);
    check('the copy has the same kinds, in the same order', same(c.map(function (i) { return i.kind; }), o.map(function (i) { return i.kind; })),
      c.map(function (i) { return i.kind; }).join(', '));
    check('the copy has the same geometry and text', same(withoutIds(c), withoutIds(o)));
    check('the copy has the same text in its notes', same(c.filter(function (i) { return i.kind === 'note'; }).map(function (i) { return i.text; }),
      o.filter(function (i) { return i.kind === 'note'; }).map(function (i) { return i.text; })));
    check('the copy has the same scale', copyRec.scale === orig.scale, 'scale ' + copyRec.scale);
    var origIds = o.map(function (i) { return i.id; });
    var copyIds = c.map(function (i) { return i.id; });
    check('every item id in the copy is new', copyIds.every(function (id) { return origIds.indexOf(id) < 0; }) && new Set(copyIds).size === copyIds.length,
      'shared ids: ' + copyIds.filter(function (id) { return origIds.indexOf(id) >= 0; }).length);
  } else {
    check('the copy has the same number of items', false, 'no copy to compare');
    check('the copy has the same kinds, in the same order', false, 'no copy to compare');
    check('the copy has the same geometry and text', false, 'no copy to compare');
    check('the copy has the same text in its notes', false, 'no copy to compare');
    check('the copy has the same scale', false, 'no copy to compare');
    check('every item id in the copy is new', false, 'no copy to compare');
  }

  // ---- C: names and originals after a save and a reload ----

  await saveLanded();
  await page.reload();
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
  var origAfter = await storedDetail(origId);
  var copyAfter = copyRec ? await storedDetail(copyRec.id) : null;
  check('the original name is unchanged after a save and a reload', !!origAfter && origAfter.name === origName, origAfter ? '"' + origAfter.name + '"' : 'missing');
  check('the original items are unchanged after a save and a reload', !!origAfter && JSON.stringify(origAfter.items) === origBefore);
  check('the copy has its own name', !!copyRec && !!copyAfter && copyAfter.name !== origName && copyAfter.name === origName + ' copy',
    copyAfter ? '"' + copyAfter.name + '"' : 'missing');
  check('the copy keeps its items after a save and a reload', !!copyRec && !!copyAfter && same(copyAfter.items, copyRec.items));

  // ---- D: duplicate a selection of two strokes ----

  // Back on the original, with the select tool. Dragging from the right to the left touches the two top strokes only.
  check('the original is the open detail after a reload', (await openId()) === origId);
  await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });   // a reload folds the toolbars again
  await page.click('[data-act="select"]', { timeout: 3000 });
  var beforeD = await sheetNow();
  var strokesBeforeD = beforeD.items.filter(function (i) { return i.kind === 'stroke'; });
  await fitAll();
  var boxes = await strokeBoxes();   // read where the strokes are now, after the fit
  var m1 = boxes[0], m2 = boxes[1];
  await marqueeDrag([m2.maxx + 30, m2.maxy + 30], [m1.minx - 30, m1.miny - 30]);
  await page.waitForFunction(function () { return window.__sketch.state().group && window.__sketch.state().group.length === 2; }, null, { timeout: 3000 }).catch(function () {});
  var grp = await page.evaluate(function () { return window.__sketch.state().group; });
  var selectedTwo = !!grp && grp.length === 2;
  if (!selectedTwo) {
    wait('duplicating a selection of two strokes', 'the marquee did not select two strokes (group: ' + (grp ? grp.length : 0) + ')');
  } else {
    await page.click('#chips button:has-text("Duplicate")', { timeout: 3000 });
    await sheetCountIs(beforeD.items.length + 2);
  }
  var afterD = await sheetNow();
  var newD = afterD.items.filter(function (i) { return beforeD.ids.indexOf(i.id) < 0; });
  check('duplicating two selected strokes adds two strokes with new ids',
    selectedTwo && newD.length === 2 && newD.every(function (i) { return i.kind === 'stroke'; }) && newD.every(function (i) { return beforeD.ids.indexOf(i.id) < 0; }),
    'new items: ' + newD.map(function (i) { return i.kind; }).join(', '));
  var origStrokesNow = afterD.items.filter(function (i) { return beforeD.ids.indexOf(i.id) >= 0; });
  check('the original items (the three strokes and the note) are unchanged', selectedTwo && same(origStrokesNow, beforeD.items) && strokesBeforeD.length === 3,
    'originals on the sheet: ' + origStrokesNow.length);
  await saveLanded();
  var storedD = await storedDetail(origId);
  check('the saved original holds the two new strokes and the old items', !!storedD && storedD.items.length === afterD.items.length &&
    same(storedD.items.map(function (i) { return i.id; }), afterD.ids), 'saved items: ' + (storedD ? storedD.items.length : 'none'));

  // ---- E: duplicate one selected stroke ----

  // The select tool is still on from section D (clicking it again would switch it back to the draw tool).
  check('the select tool is on', (await page.evaluate(function () { return tool; })) === 'select');
  await fitAll();
  var boxesE = await strokeBoxes();
  var s3 = boxesE[2];
  await page.mouse.click(s3.maxx + 60, s3.maxy + 60);   // empty space: clears the selection
  var beforeE = await sheetNow();
  await marqueeDrag([s3.maxx + 30, s3.maxy + 30], [s3.minx - 6, s3.miny - 6]);   // a box around S3 only (it starts clear of S3, so it does not pick S3 up and move it)
  var pickedOne = await page.evaluate(function () { return !!window.__sketch.state().sel; });
  if (!pickedOne) {
    wait('duplicating one selected stroke', 'the box did not select one stroke');
  } else {
    await page.click('#chips button:has-text("Duplicate")', { timeout: 3000 });
    await sheetCountIs(beforeE.items.length + 1);
  }
  var afterE = await sheetNow();
  var newE = afterE.items.filter(function (i) { return beforeE.ids.indexOf(i.id) < 0; });
  check('duplicating one selected stroke adds one stroke with a new id',
    pickedOne && newE.length === 1 && newE[0].kind === 'stroke' && afterE.items.length === beforeE.items.length + 1,
    'new items: ' + newE.length);
  var keptE = afterE.items.filter(function (i) { return beforeE.ids.indexOf(i.id) >= 0; });
  check('the original items are unchanged after duplicating one stroke', pickedOne && same(keptE, beforeE.items),
    'originals on the sheet: ' + keptE.length);

  // ---- F: no page errors ----

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  var tail = waits ? ', ' + waits + ' waiting (WAIT)' : '';
  console.log((failures ? failures + ' failed' : 'all passed') + tail);
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
