// QD-PERF-001: a performance baseline. Records how long common actions take on the real page (index.html) in headless Chromium.
// Numbers are recorded, not gated: a slow number does not fail the test. The test fails only when it cannot measure
// something, or when the app shows a page error.
// Three details are built from a fixed, seeded set of strokes, notes and dimensions:
//   small   20 strokes
//   medium  400 strokes, 5 notes
//   large   3000 strokes, 100 notes, 50 dimensions
// For each size it measures, in the page with performance.now():
//   - time to open the detail (openDetail, from the saved record)
//   - time for the save to land: from pointer up after one more stroke to the saved record (SK.DB read) holding the new item count
//   - time to export the PNG: from the Export PNG click to the exported file being set in the new tab
//   - time to export the JSON Data file: from the click to the file being set (the Data export opens a tab too)
// On the large detail it also measures the time to draw one more stroke: from the first pointer move to the redraw that follows.
// Memory: performance.memory.usedJSHeapSize, if the browser has it (otherwise it prints WAIT).
// The browser profile is a new temporary folder for each run, removed at the end. Outside network requests are blocked.
// Nothing is written to the project.
// Run from the project folder:  node tests/browser-perf.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip (exit 0).
'use strict';
var path = require('path');
var fs = require('fs');
var os = require('os');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the performance baseline did not run.');
  process.exit(0);
}

var page_ = path.resolve(path.join(__dirname, '..', 'index.html'));
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

// Fixed, seeded numbers: the same details every run.
function rng(seed) {
  var s = seed >>> 0;
  return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function r3(v) { return Math.round(v * 1000) / 1000; }
function makeSpec(name, strokes, notes, dims, seed) {
  var r = rng(seed), items = [], i;
  for (i = 0; i < strokes; i++) {
    var x = r() * 96, y = r() * 72;
    items.push({ kind: 'line', weight: 'w2', pts: [[r3(x), r3(y)], [r3(x + r() * 6 - 3), r3(y + r() * 6 - 3)], [r3(x + r() * 6), r3(y + r() * 6 - 1)]] });
  }
  for (i = 0; i < notes; i++) {
    var nx = r() * 96, ny = r() * 72;
    items.push({ kind: 'note', text: 'NOTE ' + (i + 1) + ' SILL PAN LAPS', at: [r3(nx + 8), r3(ny - 2)], width: 10, tip: [r3(nx), r3(ny)], arrow: 'filled' });
  }
  for (i = 0; i < dims; i++) {
    var dx = r() * 90, dy = r() * 70, len = 2 + r() * 6;
    items.push({ kind: 'dim', mode: 'ortho', p1: [r3(dx), r3(dy)], p2: [r3(dx + len), r3(dy)], at: [r3(dx), r3(dy - 1.5)] });
  }
  return { name: name, items: items };
}
var SIZES = [
  { key: 'small', label: 'small (20 strokes)', spec: makeSpec('Perf small', 20, 0, 0, 101) },
  { key: 'medium', label: 'medium (400 strokes, 5 notes)', spec: makeSpec('Perf medium', 400, 5, 0, 202) },
  { key: 'large', label: 'large (3000 strokes, 100 notes, 50 dimensions)', spec: makeSpec('Perf large', 3000, 100, 50, 303) }
];

(async function () {
  if (!fs.existsSync(page_)) { console.log('FAIL index.html is missing'); process.exit(1); }
  var profile = fs.mkdtempSync(path.join(os.tmpdir(), 'qd-perf-'));
  var context = null;
  var results = {};   // key -> number
  try {
    context = await playwright.chromium.launchPersistentContext(profile, { headless: true, viewport: { width: 1200, height: 800 } });
    var page = context.pages()[0] || await context.newPage();
    var errors = [];
    page.on('pageerror', function (e) { errors.push(e.message); });
    page.on('console', function (m) { if (m.type() === 'error' && !/supabase|ERR_|net::|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
    await context.route(/^https?:\/\//, function (r) { r.abort(); });   // no network
    await page.goto('file://' + page_);
    await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 15000 });
    await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });

    var env = await page.evaluate(function () {
      return { ua: navigator.userAgent, memory: !!(performance && performance.memory) };
    });
    var m = /Chrome\/(\S+)/.exec(env.ua);
    var browserVersion = m ? m[1] : 'unknown';
    console.log('machine: node ' + process.version + ', ' + os.cpus().length + ' CPUs, Chromium ' + browserVersion);

    // Hooks for the timings. They wrap app functions by name; the app calls them through the page's global scope.
    await page.evaluate(function () {
      window.__perf = { armed: false, moveAt: null, redrawAt: null, upAt: null, saveAt: null, exportStart: null, exportEnd: null };
      window.addEventListener('pointermove', function () {
        var p = window.__perf; if (p.armed && p.moveAt === null) p.moveAt = performance.now();
      }, true);
      window.addEventListener('pointerup', function () {
        var p = window.__perf; if (p.armed && p.upAt === null) {
          p.upAt = performance.now();
          var want = p.wantCount;
          (async function () {
            for (;;) {   // polls the saved record every 20 ms until it holds the new item count
              try {
                var rec = await SK.DB.get('details', p.detailId);
                if (rec && rec.items && rec.items.length === want) { p.saveAt = performance.now(); return; }
              } catch (e) { p.saveError = String(e && e.message || e); return; }
              await new Promise(function (res) { setTimeout(res, 20); });
            }
          })();
        }
      }, true);
      var origRedraw = window.redraw;
      window.redraw = function () {
        var out = origRedraw.apply(this, arguments);
        var p = window.__perf;
        if (p.armed && p.moveAt !== null && p.redrawAt === null) p.redrawAt = performance.now();
        return out;
      };
      var origTab = window.exportTab;
      window.exportTab = function () { window.__perf.exportStart = performance.now(); return origTab.apply(this, arguments); };
      var origShow = window.showExport;
      window.showExport = function () { window.__perf.exportEnd = performance.now(); return origShow.apply(this, arguments); };
    });

    // Build the three details in the page (QuickDetail.draw saves each one and opens it). The last one built is open.
    var ids = {};
    for (var b = 0; b < SIZES.length; b++) {
      ids[SIZES[b].key] = await page.evaluate(async function (spec) {
        var d = await window.QuickDetail.draw(spec);
        return d.id;
      }, SIZES[b].spec);
      check('built ' + SIZES[b].key + ' detail', !!ids[SIZES[b].key]);
    }

    function fixed(name, v) {
      if (typeof v === 'number' && isFinite(v)) { results[name] = v; return true; }
      check(name + ' measured', false, 'no number');
      return false;
    }

    // Mouse helpers: one stroke of ten moves, the way the smoke test draws.
    async function stroke(x0, y0, x1, y1) {
      await page.mouse.move(x0, y0);
      await page.mouse.down();
      for (var i = 1; i <= 10; i++) await page.mouse.move(x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * i / 10);
      await page.mouse.up();
    }
    // Waits for a flag set by the page, up to 20 seconds.
    async function waitFlag(expr) {
      try { await page.waitForFunction(expr, null, { polling: 20, timeout: 20000 }); return true; }
      catch (e) { if (e.name === 'TimeoutError') return false; throw e; }
    }
    // Clicks a button in the Project panel's Export section (opens the panel first if it is not open).
    async function clickExport(label, key) {
      var open = await page.isVisible('#panelBody button:text-is("' + label + '")');
      if (!open) {
        await page.click('#rail [data-act="project"]');
        await page.waitForSelector('#panelBody button:text-is("' + label + '")', { timeout: 10000 });
      }
      await page.evaluate(function () { window.__perf.exportStart = null; window.__perf.exportEnd = null; });
      // The export opens a tab. Wait for that tab (or up to 3 s, when the browser blocks it and the file downloads).
      var tabP = context.waitForEvent('page', { timeout: 3000 }).catch(function () { return null; });
      await page.click('#panelBody button:text-is("' + label + '")');
      var done = await waitFlag(function () { return window.__perf.exportEnd !== null; });
      var ms = done ? await page.evaluate(function () { return window.__perf.exportEnd - window.__perf.exportStart; }) : NaN;
      var tab = await tabP;
      if (tab) await tab.close().catch(function () {});
      fixed(key, ms);
      console.log('      ' + label + ' tab opened: ' + (tab ? 'yes' : 'no (file downloaded or blocked)'));
    }

    for (var s = 0; s < SIZES.length; s++) {
      var size = SIZES[s], id = ids[size.key];

      // Open the detail from its saved record and time it.
      var openMs = await page.evaluate(async function (detailId) {
        var rec = await SK.DB.get('details', detailId);
        var t0 = performance.now();
        await openDetail(rec);
        return performance.now() - t0;
      }, id);
      fixed('open ' + size.key, openMs);
      var count = await page.evaluate(function () { return window.__sketch.state().detail.items.length; });
      check('opened ' + size.key + ' with ' + count + ' items', count === SIZES[s].spec.items.length, 'expected ' + SIZES[s].spec.items.length);

      if (size.key === 'large') {
        var memMB = await page.evaluate(function () {
          return performance.memory ? performance.memory.usedJSHeapSize / (1024 * 1024) : null;
        });
        if (memMB === null) results.memory = null; else fixed('memory', memMB);
      }

      // One more stroke: arm the timers, draw, wait for the save to land.
      await page.evaluate(function (want) {
        var p = window.__perf;
        p.armed = true; p.moveAt = null; p.redrawAt = null; p.upAt = null; p.saveAt = null; p.saveError = null;
        p.wantCount = want; p.detailId = window.__sketch.state().detail.id;
      }, count + 1);
      await stroke(300, 250, 700, 262);
      var landed = await waitFlag(function () { return window.__perf.saveAt !== null || !!window.__perf.saveError; });
      var saveRes = await page.evaluate(function () {
        var p = window.__perf;
        return { save: p.saveAt !== null && p.upAt !== null ? p.saveAt - p.upAt : NaN, redraw: p.redrawAt !== null && p.moveAt !== null ? p.redrawAt - p.moveAt : NaN, err: p.saveError, stillArmed: p.armed };
      });
      check('save landed for ' + size.key, landed && !saveRes.err, saveRes.err || '');
      fixed('save ' + size.key, saveRes.save);
      if (size.key === 'large') {
        fixed('draw one stroke, large', saveRes.redraw);
      }
      await page.evaluate(function () { window.__perf.armed = false; });
      var after = await page.evaluate(function () { return window.__sketch.state().detail.items.length; });
      check('stroke added for ' + size.key, after === count + 1, 'items ' + after);

      await clickExport('PNG', 'png ' + size.key);
      await clickExport('Data', 'data ' + size.key);
    }

    if (results.memory === undefined) results.memory = null;
    var noPerfMemory = results.memory === null;
    check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));

    // The baseline lines. Numbers are printed with their units. Nothing here sets a pass or fail limit.
    console.log('');
    console.log('BASELINE');
    console.log('browser version: Chromium ' + browserVersion);
    function line(label, key, unit) { return label + ': ' + (typeof results[key] === 'number' ? results[key].toFixed(1) + ' ' + unit : 'WAIT'); }
    SIZES.forEach(function (z) {
      console.log(line('open detail, ' + z.label, 'open ' + z.key, 'ms'));
    });
    SIZES.forEach(function (z) {
      console.log(line('save lands, ' + z.label, 'save ' + z.key, 'ms'));
    });
    console.log(line('draw one more stroke, large (first pointer move to redraw)', 'draw one stroke, large', 'ms'));
    SIZES.forEach(function (z) {
      console.log(line('export PNG, ' + z.label + ' (click to file in new tab)', 'png ' + z.key, 'ms'));
    });
    SIZES.forEach(function (z) {
      console.log(line('export JSON Data, ' + z.label + ' (click to file in new tab)', 'data ' + z.key, 'ms'));
    });
    if (noPerfMemory) console.log('memory used (JS heap, large detail open): WAIT not available in this browser');
    else console.log(line('memory used (JS heap, large detail open)', 'memory', 'MB'));
  } catch (e) {
    console.log('FAIL the performance test could not finish: ' + (e && e.message || e));
    failures++;
  } finally {
    if (context) await context.close().catch(function () {});
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* the temporary profile is left if it cannot be removed */ }
  }
  console.log(failures ? 'Some checks failed.' : 'All checks passed. Numbers are a baseline, not a limit.');
  process.exit(failures ? 1 : 0);
})();
