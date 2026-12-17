// QD-TEST-031: a malformed or incomplete saved detail opens safely, with defaults and a clear message.
// Each case writes one damaged detail record straight into IndexedDB (SK.DB.put('details', record)), reloads the real
// index.html, and checks what the app does with it:
//   (a) no items field          (b) no tags field          (c) a scale not in the scale list
//   (d) a stroke with no pts    (e) no name
// For each case:
//   - the page throws no error;
//   - the detail opens (its id is the open detail), or the app says clearly why not;
//   - the defaults the app uses are in place (items [], tags [], the default scale, a stroke with no points, an Untitled name)
//     and the Info panel shows them;
//   - the app says which fields it filled in, and that the saved record is unchanged until the person edits it;
//   - the stored record is still the same JSON after the open as it was after it was seeded.
// The seeded JSON is read back from IndexedDB after SK.DB.put, so the schema stamp that put adds is part of the baseline.
// Each case uses a new browser profile (a new context), so no real user document is touched. Outside network is blocked.
// Waits are on conditions (settle, waitForFunction), never fixed sleeps.
// Run from the project folder:  node tests/browser-malformed.js [path/to/index.html]
// Needs Playwright. When it is not installed, the test says so and exits with a skip.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the browser malformed-detail test did not run.');
  process.exit(0);
}

var page_ = path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

var DEFAULT_SCALE = '3"=1\'-0"';
var STROKE = { id: 's1', kind: 'stroke', t0: 0, w: 0.02, c: 'ink', pts: [[0, 0, 0.5, 0], [4, 0, 0.5, 16]] };

// Each case: a record as an older or damaged save might hold it, the words the app's message must name, and the
// defaults that must be in place once the detail is open (checked in the page).
var CASES = [
  {
    key: 'a', title: 'no items field', word: 'items',
    rec: { id: 'qd31-a', name: 'QD-TEST-031 a', scale: DEFAULT_SCALE, tags: ['wall'], created: 1, modified: 2, rating: 1 },
    defaults: function (d) { return Array.isArray(d.items) && d.items.length === 0; },
    defaultsText: 'items is []'
  },
  {
    key: 'b', title: 'no tags field', word: 'tags',
    rec: { id: 'qd31-b', name: 'QD-TEST-031 b', scale: DEFAULT_SCALE, items: [STROKE], created: 1, modified: 2, rating: 1 },
    defaults: function (d) { return Array.isArray(d.tags) && d.tags.length === 0 && d.items.length === 1; },
    defaultsText: 'tags is [], the stroke is kept'
  },
  {
    key: 'c', title: 'a scale not in the scale list', word: 'scale',
    rec: { id: 'qd31-c', name: 'QD-TEST-031 c', scale: '9"=1\'-0"', tags: [], items: [STROKE], created: 1, modified: 2, rating: 1 },
    defaults: function (d, SK) { return d.scale === SK.DEFAULT_SCALE; },
    defaultsText: 'scale is the default scale'
  },
  {
    key: 'd', title: 'an item with a missing field (a stroke with no pts)', word: 'stroke',
    rec: { id: 'qd31-d', name: 'QD-TEST-031 d', scale: DEFAULT_SCALE, tags: [], items: [{ id: 's1', kind: 'stroke', t0: 0, w: 0.02, c: 'ink' }], created: 1, modified: 2, rating: 1 },
    defaults: function (d) { return d.items.length === 1 && d.items[0].kind === 'stroke' && Array.isArray(d.items[0].pts) && d.items[0].pts.length === 0; },
    defaultsText: 'the stroke is kept with pts []'
  },
  {
    key: 'e', title: 'no name', word: 'name',
    rec: { id: 'qd31-e', scale: DEFAULT_SCALE, tags: [], items: [STROKE], created: 1, modified: 2, rating: 1 },
    defaults: function (d) { return /^Untitled \d{4}$/.test(d.name || ''); },
    defaultsText: 'name is Untitled NNNN'
  }
];

(async function () {
  var browser = await playwright.chromium.launch();

  // Waits until fn (run in the page, with arg) is true. Checks every 50 ms, for up to 2 seconds. On timeout it returns
  // false instead of throwing, so the check after it still reports the real result.
  async function settle(page, fn, arg) {
    try { await page.waitForFunction(fn, arg === undefined ? null : arg, { polling: 50, timeout: 2000 }); return true; }
    catch (e) { if (e.name === 'TimeoutError') return false; throw e; }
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

    // Seed the damaged record, and make it the last open detail (kv currentDetail), which is what the app reopens.
    var seeded = await page.evaluate(async function (rec) {
      await SK.DB.put('details', rec);
      await SK.DB.put('kv', rec.id, 'currentDetail');
      return JSON.stringify(await SK.DB.get('details', rec.id));
    }, c.rec);
    var baseline = seeded;

    // Reload: the app starts from IndexedDB and opens the last open detail.
    await page.reload();
    await page.waitForFunction(function () { return window.__started && window.__sketch; }, null, { timeout: 10000 });
    var opened = await settle(page, function (id) {
      var s = window.__sketch.state();
      return !!(s.detail && s.detail.id === id);
    }, c.rec.id);
    // The app says what it filled in: the toast is shown.
    var said = await settle(page, function () {
      var t = document.getElementById('toast');
      return !!(t && !t.hidden && t.textContent.length > 0);
    });
    var toastText = await page.evaluate(function () { return document.getElementById('toast').textContent; });

    var shown = await page.evaluate(function (args) {
      var s = window.__sketch.state();
      var d = s.detail;
      if (!d) return { ok: false, name: null, scale: null, items: null, tags: null };
      var fn = new Function('d', 'SK', 'return (' + args.defaults + ')(d, SK);');
      return { ok: fn(d, SK), name: d.name, scale: d.scale, items: d.items && d.items.length, tags: d.tags };
    }, { defaults: c.defaults.toString() });

    // The Info panel shows the scale the app uses (the scale list selection).
    var panelScale = null, panelOk = false;
    if (opened) {
      await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });
      await page.click('#rail [data-act="project"]');
      await settle(page, function () { var b = document.getElementById('panelBody'); return !!(b && b.textContent.length > 20); });
      panelOk = await page.isVisible('#panel');
      panelScale = await page.evaluate(function () {
        var sel = document.querySelector('#panelBody select[aria-label="Scale"]');
        return sel ? sel.value : null;
      });
      await page.click('#panelClose');
    }

    // The stored record is the same after the open: wait for the open's own parallel write, the last async write it makes.
    await settle(page, async function (id) { return !!(await SK.DB.get('parallels', id)); }, c.rec.id);
    var after = await page.evaluate(async function (id) { return JSON.stringify(await SK.DB.get('details', id)); }, c.rec.id);

    // Leaving the sketch without an edit must not save it: the tab is hidden (the app's own visibility handler), then the
    // person opens another sketch. The other sketch's parallel is written last in that open, so once it is there the
    // stored record is final; the check reads it then.
    await page.evaluate(function () {
      Object.defineProperty(document, 'hidden', { configurable: true, get: function () { return true; } });
      document.dispatchEvent(new Event('visibilitychange'));
      delete document.hidden;
    });
    var otherId = await page.evaluate(function () { var o = newDetail('QD-TEST-031 other'); openDetail(o); return o.id; });
    await settle(page, function (oid) { var s = window.__sketch.state(); return !!(s.detail && s.detail.id === oid); }, otherId);
    await settle(page, async function (oid) { return !!(await SK.DB.get('parallels', oid)); }, otherId);
    var left = await page.evaluate(async function (id) { return JSON.stringify(await SK.DB.get('details', id)); }, c.rec.id);

    check(c.key + ' the page throws no error', errors.length === 0, errors.join(' | '));
    check(c.key + ' the detail opens', opened, opened ? 'open, name: ' + JSON.stringify(shown.name) : 'no detail is open (the app shows another sketch)');
    check(c.key + ' the defaults are in place (' + c.defaultsText + ')', opened && shown.ok,
      JSON.stringify({ name: shown.name, scale: shown.scale, items: shown.items, tags: shown.tags }));
    if (c.key === 'c') {
      check(c.key + ' the Info panel shows the default scale', opened && panelScale === DEFAULT_SCALE, 'select value: ' + panelScale);
    } else {
      check(c.key + ' the Info panel opens with the defaults', opened && panelOk, 'panel visible: ' + panelOk);
    }
    check(c.key + ' the app says what it filled in (names "' + c.word + '")',
      said && new RegExp(c.word, 'i').test(toastText), 'message: ' + toastText);
    check(c.key + ' the message says the saved record is unchanged until an edit',
      /unchanged until you edit/i.test(toastText), 'message: ' + toastText);
    check(c.key + ' the stored record is unchanged by the open', after === baseline,
      after === baseline ? '' : 'before: ' + baseline.slice(0, 160) + ' | after: ' + after.slice(0, 160));
    check(c.key + ' the stored record is unchanged when the tab is hidden and the sketch is left without an edit', left === baseline,
      left === baseline ? '' : 'before: ' + baseline.slice(0, 160) + ' | after: ' + left.slice(0, 160));

    await context.close();
  }

  await browser.close();
  console.log(failures ? failures + ' check(s) failed' : 'all malformed-detail checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.log('FAIL malformed-detail test stopped: ' + (e && e.message)); process.exit(1); });
