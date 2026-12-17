// DEC-005 (owner decision Q17): item ids are checked for uniqueness when a detail opens.
// Each case writes one stored detail whose items share an id straight into IndexedDB (SK.DB.put('details', record)),
// reloads the real index.html, and checks what the app does with it:
//   (a) two items share the id s1          (b) three items share the id s1
// For each case:
//   - the page throws no error;
//   - the detail opens (its id is the open detail);
//   - every item id in the open detail is different; the first item keeps its id, each later one with the same id is
//     given a new id, and its content is the same as the stored item's;
//   - the app says "Two parts had the same id; one was given a new id." and that the saved record is unchanged until
//     the person edits it;
//   - the stored record is the same JSON after the open, and after the tab is hidden and another sketch is opened;
//   - after one ordinary edit to a re-id'd item, the stored record holds the new id and the edit, and every id is unique.
// The seeded JSON is read back from IndexedDB after SK.DB.put, so the schema stamp that put adds is part of the baseline.
// Each case uses a new browser profile (a new context), so no real user document is touched. Outside network is blocked.
// Waits are on conditions (settle, waitForFunction), never fixed sleeps.
// Run from the project folder:  node tests/browser-ids.js [path/to/index.html]
// Needs Playwright. When it is not installed, the test says so and exits with a skip.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the browser item-id test did not run.');
  process.exit(0);
}

var page_ = path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

var DEFAULT_SCALE = '3"=1\'-0"';
var MESSAGE = 'Two parts had the same id; one was given a new id.';
function stroke(id, x) { return { id: id, kind: 'stroke', t0: 0, w: 0.02, c: 'ink', pts: [[x, 0, 0.5, 0], [x + 4, 0, 0.5, 16]] }; }

var CASES = [
  {
    key: 'a', title: 'two items share the id s1', rec: { id: 'qd-dec005-a', name: 'DEC-005 a', scale: DEFAULT_SCALE, tags: [], items: [stroke('s1', 0), stroke('s1', 10)], created: 1, modified: 2, rating: 1 }
  },
  {
    key: 'b', title: 'three items share the id s1', rec: { id: 'qd-dec005-b', name: 'DEC-005 b', scale: DEFAULT_SCALE, tags: [], items: [stroke('s1', 0), stroke('s1', 10), stroke('s1', 20)], created: 1, modified: 2, rating: 1 }
  }
];

(async function () {
  var browser = await playwright.chromium.launch();

  // Waits until fn (run in the page, with arg) is true. Checks every 50 ms, for up to 2 seconds. On timeout it returns
  // false instead of throwing, so the check after it still reports the real result. fn must be synchronous: Playwright
  // counts a Promise returned from waitForFunction as true at once, so reads from IndexedDB use waitStored instead.
  async function settle(page, fn, arg) {
    try { await page.waitForFunction(fn, arg === undefined ? null : arg, { polling: 50, timeout: 2000 }); return true; }
    catch (e) { if (e.name === 'TimeoutError') return false; throw e; }
  }
  // Polls IndexedDB inside the page, every 50 ms for up to 2 seconds, until the stored record of store/id satisfies test
  // (a function of the record, written out in the page). Returns true or false, as settle does.
  async function waitStored(page, store, id, test) {
    return page.evaluate(async function (args) {
      var end = Date.now() + 2000;
      while (Date.now() < end) {
        var rec = await SK.DB.get(args.store, args.id);
        if (args.test === 'parallel') { if (rec) return true; }
        else if (args.test === 'red' && rec && rec.items && rec.items[1] && rec.items[1].c === 'red') return true;
        await new Promise(function (r) { setTimeout(r, 50); });
      }
      return false;
    }, { store: store, id: id, test: test });
  }

  for (var c of CASES) {
    console.log('-- case ' + c.key + ': ' + c.title);
    // A new context is a temporary profile: nothing is kept on disk.
    var context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
    var page = await context.newPage();
    var errors = [];
    page.on('pageerror', function (e) { errors.push(e.message); });
    page.on('console', function (m) { if (m.type() === 'error' && !/supabase|ERR_|net::|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
    await page.route(/^https?:\/\//, function (r) { r.abort(); });   // no network
    await page.goto('file://' + page_);
    await page.waitForFunction(function () { return window.__started && window.__sketch; }, null, { timeout: 10000 });

    // Seed the record with shared ids, and make it the last open detail (kv currentDetail), which is what the app reopens.
    var baseline = await page.evaluate(async function (rec) {
      await SK.DB.put('details', rec);
      await SK.DB.put('kv', rec.id, 'currentDetail');
      return JSON.stringify(await SK.DB.get('details', rec.id));
    }, c.rec);

    // Reload: the app starts from IndexedDB and opens the last open detail.
    await page.reload();
    await page.waitForFunction(function () { return window.__started && window.__sketch; }, null, { timeout: 10000 });
    var opened = await settle(page, function (id) {
      var s = window.__sketch.state();
      return !!(s.detail && s.detail.id === id);
    }, c.rec.id);
    var said = await settle(page, function (msg) {
      var t = document.getElementById('toast');
      return !!(t && !t.hidden && t.textContent.indexOf(msg) >= 0);
    }, MESSAGE);
    var toastText = await page.evaluate(function () { return document.getElementById('toast').textContent; });

    var open = await page.evaluate(function () {
      var d = window.__sketch.state().detail;
      return { ids: d ? d.items.map(function (i) { return i.id; }) : [], items: d ? JSON.parse(JSON.stringify(d.items)) : [] };
    });
    var uniqueIds = new Set(open.ids).size === open.ids.length;
    var firstKept = open.ids[0] === 's1';
    var laterNew = open.ids.slice(1).every(function (id) { return id !== 's1'; });
    var sameContent = open.items.every(function (it, k) {
      var seeded = c.rec.items[k];
      return it.kind === seeded.kind && JSON.stringify(it.pts) === JSON.stringify(seeded.pts);
    });

    // The stored record is the same after the open: wait for the open's own parallel write, the last async write it makes.
    await waitStored(page, 'parallels', c.rec.id, 'parallel');
    var after = await page.evaluate(async function (id) { return JSON.stringify(await SK.DB.get('details', id)); }, c.rec.id);

    // Leaving the sketch without an edit must not save it: the tab is hidden (the app's own visibility handler), then the
    // person opens another sketch. The other sketch's parallel is written last in that open, so once it is there the
    // stored record is final; the check reads it then.
    await page.evaluate(function () {
      Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return true; } });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
    });
    var otherId = await page.evaluate(function () { var o = newDetail('DEC-005 other'); openDetail(o); return o.id; });
    await settle(page, function (oid) { var s = window.__sketch.state(); return !!(s.detail && s.detail.id === oid); }, otherId);
    await waitStored(page, 'parallels', otherId, 'parallel');
    var left = await page.evaluate(async function (id) { return JSON.stringify(await SK.DB.get('details', id)); }, c.rec.id);

    // One ordinary edit to the second item, made through the app (selection.js edit()). The stored record then changes.
    // Open the record again from the library, as a person would (the last step left another sketch open).
    await page.evaluate(async function (id) {
      await loadDetails();
      openDetail(allDetails.filter(function (x) { return x.id === id; })[0]);
    }, c.rec.id);
    await settle(page, function (id) { var s = window.__sketch.state(); return !!(s.detail && s.detail.id === id); }, c.rec.id);
    var secondId = await page.evaluate(function () { return window.__sketch.state().detail.items[1].id; });
    await page.evaluate(function (id) { select(id); edit(function (n) { n.c = 'red'; }); }, secondId);
    var edited = await waitStored(page, 'details', c.rec.id, 'red');
    var stored = await page.evaluate(async function (id) { return await SK.DB.get('details', id); }, c.rec.id);
    var storedIds = stored ? stored.items.map(function (i) { return i.id; }) : [];
    var storedUnique = new Set(storedIds).size === storedIds.length;
    var storedFirst = storedIds[0] === 's1';
    var storedEdit = !!(stored && stored.items[1] && stored.items[1].c === 'red' && stored.items[1].id === secondId);

    check(c.key + ' the page throws no error', errors.length === 0, errors.join(' | '));
    check(c.key + ' the detail opens', opened, opened ? '' : 'no detail is open');
    check(c.key + ' every item id in the open detail is different', opened && uniqueIds, JSON.stringify(open.ids));
    check(c.key + ' the first item keeps s1, each later one is given a new id', opened && firstKept && laterNew, JSON.stringify(open.ids));
    check(c.key + ' the re-id\'d items keep their content', opened && sameContent);
    check(c.key + ' the app says two parts had the same id', said && toastText.indexOf(MESSAGE) >= 0, 'message: ' + toastText);
    check(c.key + ' the message says the saved record is unchanged until an edit',
      /unchanged until you edit/i.test(toastText), 'message: ' + toastText);
    check(c.key + ' the stored record is unchanged by the open', after === baseline,
      after === baseline ? '' : 'before: ' + baseline.slice(0, 160) + ' | after: ' + after.slice(0, 160));
    check(c.key + ' the stored record is unchanged when the tab is hidden and the sketch is left without an edit', left === baseline,
      left === baseline ? '' : 'before: ' + baseline.slice(0, 160) + ' | after: ' + left.slice(0, 160));
    check(c.key + ' after one edit the stored record is saved with the new ids', edited && storedEdit, JSON.stringify(storedIds));
    check(c.key + ' after the edit every stored item id is unique, and s1 is still the first', storedUnique && storedFirst, JSON.stringify(storedIds));

    await context.close();
  }

  await browser.close();
  console.log(failures ? failures + ' check(s) failed' : 'all item-id checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.log('FAIL item-id test stopped: ' + (e && e.message)); process.exit(1); });
