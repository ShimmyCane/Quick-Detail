// Screen layout test: loads index.html in headless Chromium at three screen sizes (phone, tablet, desktop) and checks
// that nothing is off screen and that the panels a person needs can be reached.
// Checks, per viewport (each prints one ok or FAIL line):
//   (a) the page loads with no page error;
//   (b) every visible toolbar button (the left bar, the right rail and the overflow column, read from the DOM,
//       hidden ones skipped) has a box inside the window (1 px allowed);
//   (c) the Info, Settings and Library panels open, and their close control is inside the window;
//   (d) nothing is wider than the window: body.scrollWidth fits the window, and no visible element (other than the
//       sheet canvas) is wider than the window;
//   (e) the title block and the lower-right playback button do not overlap the drawing toolbar (their boxes do not intersect).
// The toolbars start minimized (Settings: startMinimized), so the test opens them first, as tests/browser-smoke.js does.
// Run from the project folder:  node tests/browser-screens.js [path/to/index.html]
// Needs Playwright. When it is not installed, the test says so and exits without failing.
'use strict';
var path = require('path');
var childProcess = require('child_process');

function loadPlaywright() {
  try { return require('playwright'); } catch (e) { /* not on the normal path: try the global install below */ }
  try {
    var globalRoot = childProcess.execSync('npm root -g', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return require(path.join(globalRoot, 'playwright'));
  } catch (e2) { return null; }
}
var playwright = loadPlaywright();
if (!playwright) {
  console.log('skip: Playwright is not installed, so the browser screen test did not run.');
  process.exit(0);
}

var page_ = path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
var VIEWPORTS = [
  { name: 'phone 390x844', width: 390, height: 844, isMobile: true, hasTouch: true },
  { name: 'tablet 1194x834', width: 1194, height: 834, isMobile: false, hasTouch: true },
  { name: 'desktop 1440x900', width: 1440, height: 900, isMobile: false, hasTouch: false }
];
var PANELS = [
  { name: 'Info', open: 'project', panel: '#panel', close: '#panelClose' },
  { name: 'Settings', open: 'settings', panel: '#panel', close: '#panelClose' },
  { name: 'Library', open: 'library', panel: '#libPage', close: '#libClose' }
];

var total = 0, failures = 0;
function report(vp, id, name, ok, info) {
  total++;
  if (!ok) failures++;
  console.log((ok ? 'ok   ' : 'FAIL ') + vp.name + '  ' + id + ' ' + name + (info ? '  ' + info : ''));
}

// Runs inside the page. Returns true when the element is shown: it has a box, is not hidden, and no ancestor is hidden.
function pageVisible(el) {
  var r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return false;
  if (getComputedStyle(el).visibility === 'hidden') return false;
  for (var n = el; n; n = n.parentElement) {
    if (n.hidden || getComputedStyle(n).display === 'none') return false;
  }
  return true;
}

var VISIBLE_SRC = pageVisible.toString();   // sent into the page, where the checks run

// Resolves after two animation frames, so layout has settled before the boxes are read.
function settled(page) {
  return page.evaluate(function () {
    return new Promise(function (resolve) { requestAnimationFrame(function () { requestAnimationFrame(resolve); }); });
  });
}

function insideWindow(r, vw, vh) {
  return r.left >= -1 && r.top >= -1 && r.right <= vw + 1 && r.bottom <= vh + 1;
}

function fmt(r) { return '[' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.right) + ',' + Math.round(r.bottom) + ']'; }

(async function () {
  var browser;
  try {
    browser = await playwright.chromium.launch();
  } catch (e) {
    try { browser = await playwright.chromium.launch({ channel: 'chrome' }); } catch (e2) {
      console.log('FAIL browser: Playwright could not start Chromium (' + e2.message.split('\n')[0] + ').');
      process.exit(1);
    }
  }

  for (var v = 0; v < VIEWPORTS.length; v++) {
    var vp = VIEWPORTS[v];
    // A new browser context is a temporary profile: nothing is kept on disk.
    var context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, isMobile: vp.isMobile, hasTouch: vp.hasTouch });
    var page = await context.newPage();
    var errors = [];
    page.on('pageerror', function (e) { errors.push(e.message); });
    await page.route(/^https?:\/\//, function (r) { r.abort(); });   // outside network blocked: the cloud library is unavailable

    var started = true;
    await page.goto('file://' + page_);
    try {
      await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
    } catch (e) { started = false; }
    if (started) await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });   // open the toolbars
    if (started) await page.waitForFunction(function () { return !document.body.classList.contains('collapsed'); }, null, { timeout: 3000 }).catch(function () {});
    if (started) await settled(page);

    // (a) page loads with no page error
    var startedOk = started && errors.length === 0;
    report(vp, '(a)', 'page loads with no page error', startedOk,
      !started ? 'the app did not start' : (errors.length ? errors.slice(0, 3).join(' | ') : ''));

    if (started) {
      // (b) every visible toolbar button is inside the window
      var b = await page.evaluate(function (fns) {
        var visible = new Function('return (' + fns.visible + ')')();
        var vw = window.innerWidth, vh = window.innerHeight;
        var list = document.querySelectorAll('#lrail button, #lrailMore button, #rail button');
        var out = [], count = 0;
        list.forEach(function (el) {
          if (!visible(el)) return;
          count++;
          var r = el.getBoundingClientRect();
          var ok = r.left >= -1 && r.top >= -1 && r.right <= vw + 1 && r.bottom <= vh + 1;
          if (!ok) out.push({ id: el.id || el.getAttribute('data-act') || el.getAttribute('aria-label') || el.textContent.trim(), r: [r.left, r.top, r.right, r.bottom] });
        });
        return { count: count, out: out };
      }, { visible: VISIBLE_SRC });
      report(vp, '(b)', 'toolbar buttons inside the window (' + b.count + ' checked)', b.out.length === 0,
        b.out.slice(0, 4).map(function (o) { return o.id + ' ' + fmt({ left: o.r[0], top: o.r[1], right: o.r[2], bottom: o.r[3] }); }).join('; '));

      // (c) Info, Settings and Library open, and their close control is inside the window
      for (var p = 0; p < PANELS.length; p++) {
        var P = PANELS[p];
        await page.evaluate(function (act) { document.querySelector('#rail [data-act="' + act + '"]').click(); }, P.open);
        await page.waitForFunction(function (sel) { var el = document.querySelector(sel); return el && !el.hidden; }, P.panel, { timeout: 3000 }).catch(function () {});
        await settled(page);
        var c = await page.evaluate(function (args) {
          var visible = new Function('return (' + args.visible + ')')();
          var sel = args.sel;
          var el = document.querySelector(sel);
          var panelOpen = !!el && !el.hidden;
          var r = el.getBoundingClientRect();
          var close = document.querySelector(sel === '#panel' ? '#panelClose' : '#libClose');
          var cr = close && close.getBoundingClientRect();
          return { open: panelOpen, closeVisible: !!close && visible(close), box: cr ? [cr.left, cr.top, cr.right, cr.bottom] : null, vw: window.innerWidth, vh: window.innerHeight };
        }, { sel: P.panel, visible: VISIBLE_SRC });
        var closeOk = c.open && c.closeVisible && insideWindow({ left: c.box[0], top: c.box[1], right: c.box[2], bottom: c.box[3] }, c.vw, c.vh);
        report(vp, '(c)', P.name + ' panel opens and its Close is inside the window', closeOk,
          !c.open ? 'the panel did not open' : (!c.closeVisible ? 'the Close control is not shown' : (closeOk ? '' : 'Close at ' + fmt({ left: c.box[0], top: c.box[1], right: c.box[2], bottom: c.box[3] }))));
        // Close it again, so the next panel starts from the sheet.
        await page.evaluate(function (sel) { var btn = document.querySelector(sel === '#panel' ? '#panelClose' : '#libClose'); if (btn) btn.click(); }, P.panel);
        await page.waitForFunction(function (sel) { var el = document.querySelector(sel); return !el || el.hidden; }, P.panel, { timeout: 3000 }).catch(function () {});
        await settled(page);
      }

      // (d) nothing wider than the window
      var d = await page.evaluate(function (fn) {
        var visible = new Function('return (' + fn + ')')();
        var vw = window.innerWidth;
        var bodyW = document.body.scrollWidth;
        var wide = [];
        document.querySelectorAll('body *').forEach(function (el) {
          if (el.closest('#sheet') || el.id === 'sheet') return;
          if (!visible(el)) return;
          var r = el.getBoundingClientRect();
          if (r.width > vw + 1) wide.push((el.id ? '#' + el.id : el.tagName.toLowerCase()) + ' ' + Math.round(r.width) + 'px');
        });
        return { vw: vw, bodyW: bodyW, wide: wide };
      }, VISIBLE_SRC);
      var dOk = d.bodyW <= d.vw + 1 && d.wide.length === 0;
      report(vp, '(d)', 'nothing wider than the window', dOk,
        dOk ? '' : ('body scrollWidth ' + d.bodyW + ' for window ' + d.vw + (d.wide.length ? '; wider: ' + d.wide.slice(0, 4).join(', ') : '')));

      // (e) title block and playback button do not overlap the left bar
      var e = await page.evaluate(function (fn) {
        var visible = new Function('return (' + fn + ')')();
        function box(el) { var r = el.getBoundingClientRect(); return { name: el.id || el.getAttribute('data-act') || el.tagName, l: r.left, t: r.top, r: r.right, b: r.bottom }; }
        var bars = [];
        ['lrail', 'lrailMore'].forEach(function (id) { var el = document.getElementById(id); if (el && visible(el)) bars.push(box(el)); });
        var items = [];
        var title = document.getElementById('title');
        if (title && visible(title)) items.push(box(title));
        var play = document.querySelector('#rail [data-act="playback"]');
        if (play && visible(play)) items.push(box(play));
        var hits = [];
        items.forEach(function (it) {
          bars.forEach(function (bar) {
            if (it.l < bar.r && bar.l < it.r && it.t < bar.b && bar.t < it.b) hits.push(it.name + ' over ' + bar.name);
          });
        });
        return { hits: hits, items: items.length, bars: bars.length };
      }, VISIBLE_SRC);
      report(vp, '(e)', 'title and playback button do not overlap the drawing toolbar', e.hits.length === 0,
        e.hits.join('; '));
    } else {
      ['(b)', '(c)', '(d)', '(e)'].forEach(function (id, i) {
        report(vp, id, ['toolbar buttons inside the window', 'panels reachable', 'nothing wider than the window', 'title and playback clear of the toolbar'][i], false, 'skipped: the app did not start');
      });
    }

    await context.close();
  }

  await browser.close();
  console.log(failures === 0 ? 'ok   all ' + total + ' screen checks passed' : 'FAIL ' + failures + ' of ' + total + ' screen checks failed');
  process.exit(failures === 0 ? 0 : 1);
})().catch(function (err) {
  console.log('FAIL browser screen test crashed: ' + (err && err.message ? err.message.split('\n')[0] : err));
  process.exit(1);
});
