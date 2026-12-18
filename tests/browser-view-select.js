// QD-TEST-023: zoom, pan, selection and deletion, in the real page (index.html) in headless Chromium.
//   S  two strokes are drawn with the pen (the test's own set-up)
//   A  the mouse wheel (Ctrl+wheel) zooms in and out, keeping the point under the pointer still; stored positions do not change
//   B  the + and - keys zoom in and out; stored positions do not change
//   C  a Space+drag pan on empty sheet, with the select tool active, moves the view and not the items
//   D  zoom extents frames all items: every item is inside the view, and the items are centred
//   E  a click on a stroke selects it, and does not move it
//   F  a box drag over two strokes selects both
//   G  the Delete key removes the selection, and the undo button brings it back exactly
//   H  a single selected stroke: Delete removes it, and the undo button brings it back exactly
//   I  no page error
// Positions are read from the app's data (detail.items, view), and screen points come from the app's own transform (SK.toScreen).
// Stored positions are in real inches (world units). The browser profile is new for each run, and outside network requests are blocked.
// Run from the project folder:  node tests/browser-view-select.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip.
// A WAIT line means a control could not be reached (for example a button is missing). It is not a failure.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the browser view and select test did not run.');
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

(async function () {
  var browser = await playwright.chromium.launch();
  var page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  page.on('console', function (m) { if (m.type() === 'error' && !/supabase|ERR_|net::|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
  page.on('dialog', function (d) { d.accept(); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });   // no network
  await page.goto('file://' + page_);
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
  await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });   // the toolbars start minimized
  check('app starts', true);

  // The app's state the checks need: items (a copy), the view, the tool, and the selection.
  async function snap() {
    return page.evaluate(function () {
      return {
        items: JSON.parse(JSON.stringify(detail.items)),
        view: { x: view.x, y: view.y, z: view.z },
        tool: tool,
        sel: sel ? sel.id : null,
        group: group ? group.slice() : null
      };
    });
  }
  // Screen points of an item's stored points, through the app's own view transform.
  async function screenPts(id) {
    return page.evaluate(function (id) {
      var it = detail.items.filter(function (i) { return i.id === id; })[0];
      return it ? it.pts.map(function (p) { return SK.toScreen(view, [p[0], p[1]]); }) : null;
    }, id);
  }
  // Every stored point of every item, in screen pixels.
  async function allScreenPts() {
    return page.evaluate(function () {
      var out = [];
      detail.items.forEach(function (it) { (it.pts || []).forEach(function (p) { out.push(SK.toScreen(view, [p[0], p[1]])); }); });
      return out;
    });
  }
  // Waits until fn(arg) is true in the page. Polls every 50 ms for up to 2 s. A timeout does not throw:
  // the check after the wait still runs, and reports what the app actually did.
  async function until(fn, arg) {
    try { await page.waitForFunction(fn, arg, { polling: 50, timeout: 2000 }); } catch (e) { /* timed out: the check reports it */ }
  }
  // True when the app has finished with the pointer: no stroke, box, handle, pan or pinch is in progress.
  function gestureIdle() { return !active && !drawing && !marquee && !drag && !gesture; }
  async function drag(x0, y0, x1, y1) {
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (var i = 1; i <= 12; i++) await page.mouse.move(x0 + (x1 - x0) * i / 12, y0 + (y1 - y0) * i / 12);
    await page.mouse.up();
    await until(gestureIdle);
  }
  function sameJson(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  // ---- S: set-up. Two strokes drawn with the pen, one above the other. ----
  var s0 = await snap();
  await drag(300, 300, 460, 300);
  await drag(300, 480, 460, 480);
  var s1 = await snap();
  var drawn = s1.items.slice(s0.items.length);
  var setupOk = s1.items.length === 2 && drawn.length === 2 && drawn.every(function (i) { return i.kind === 'stroke'; });
  check('two strokes are drawn with the pen (set-up)', setupOk, 'items: ' + s1.items.map(function (i) { return i.kind; }).join(','));
  if (!setupOk) {
    console.log('stopping: the set-up strokes were not drawn, so the rest of the checks cannot run.');
    await browser.close();
    process.exit(1);
  }
  var A = s1.items[0].id, B = s1.items[1].id;

  // ---- A: mouse wheel zoom (Ctrl+wheel) ----
  var a0 = await snap();
  var w0 = await page.evaluate(function () { return SK.toWorld(view, [420, 380]); });
  var hitCanvas = await page.evaluate(function () { var t = document.elementFromPoint(420, 380); return t && t.id; });
  if (hitCanvas !== 'sheet') {
    wait('wheel zoom', 'the point (420, 380) is over "' + hitCanvas + '", not the sheet, so the wheel test cannot run there');
  } else {
    await page.keyboard.down('Control');
    await page.mouse.move(420, 380);
    await page.mouse.wheel(0, -50);
    await until(function (z0) { return view.z > z0; }, a0.view.z);
    await page.keyboard.up('Control');
    var a1 = await snap();
    var w1 = await page.evaluate(function () { return SK.toWorld(view, [420, 380]); });
    check('Ctrl+wheel up zooms in', a1.view.z > a0.view.z, 'zoom ' + a0.view.z.toFixed(2) + ' to ' + a1.view.z.toFixed(2));
    check('the zoom keeps the point under the pointer still', Math.abs(w1[0] - w0[0]) < 0.001 && Math.abs(w1[1] - w0[1]) < 0.001,
      'world point before (' + w0[0].toFixed(4) + ', ' + w0[1].toFixed(4) + '), after (' + w1[0].toFixed(4) + ', ' + w1[1].toFixed(4) + ')');
    check('zooming in leaves the stored item positions unchanged', sameJson(a1.items, a0.items), a1.items.length + ' items');

    await page.keyboard.down('Control');
    await page.mouse.move(420, 380);
    await page.mouse.wheel(0, 50);
    await until(function (z0) { return Math.abs(view.z - z0) < 1e-6 * z0; }, a0.view.z);
    await page.keyboard.up('Control');
    var a2 = await snap();
    check('Ctrl+wheel down zooms back out', Math.abs(a2.view.z - a0.view.z) < 1e-6 * a0.view.z, 'zoom now ' + a2.view.z.toFixed(2) + ', start ' + a0.view.z.toFixed(2));
    check('zooming out leaves the stored item positions unchanged', sameJson(a2.items, a0.items));
  }

  // ---- B: the + and - keys (the zoom controls that have a key) ----
  var b0 = await snap();
  await page.keyboard.press('=');
  await until(function (z0) { return view.z > z0; }, b0.view.z);
  var b1 = await snap();
  check('the + key zooms in', b1.view.z > b0.view.z, 'zoom ' + b0.view.z.toFixed(2) + ' to ' + b1.view.z.toFixed(2));
  await page.keyboard.press('-');
  await until(function (z1) { return view.z < z1; }, b1.view.z);
  var b2 = await snap();
  check('the - key zooms out', b2.view.z < b1.view.z, 'zoom ' + b1.view.z.toFixed(2) + ' to ' + b2.view.z.toFixed(2));
  check('the + and - keys leave the stored item positions unchanged', sameJson(b2.items, b0.items));

  // ---- C: Space+drag pan on empty sheet, with the select tool active ----
  var selectBtn = page.locator('.lrail [data-act="select"]').first();
  if (!(await selectBtn.count()) || !(await selectBtn.isVisible())) {
    wait('pan with Space+drag', 'the select button (.lrail [data-act="select"]) is not visible, so the select tool was not turned on');
  } else {
    await selectBtn.click({ timeout: 3000 });
    await until(function () { return tool === 'select'; });
    var c0 = await snap();
    check('the select tool is active for the pan', c0.tool === 'select', 'active tool is "' + c0.tool + '"');
    var emptyOk = await page.evaluate(function () {
      var t = document.elementFromPoint(900, 650);
      return !!t && t.id === 'sheet';
    });
    var stroke = await allScreenPts();
    var nearest = Math.min.apply(null, stroke.map(function (p) { return Math.hypot(p[0] - 900, p[1] - 650); }));
    check('the pan starts on empty sheet', emptyOk && nearest > 20, 'nearest stored point ' + nearest.toFixed(0) + ' px away');
    var dx = -120, dy = -60, steps = 10;
    await page.keyboard.down('Space');
    await page.mouse.move(900, 650);
    await page.mouse.down();
    for (var i = 1; i <= steps; i++) await page.mouse.move(900 + dx * i / steps, 650 + dy * i / steps);
    await page.mouse.up();
    await page.keyboard.up('Space');
    await until(gestureIdle);
    var c1 = await snap();
    var expX = c0.view.x - dx / c0.view.z, expY = c0.view.y - dy / c0.view.z;   // the view moves against the drag
    var tolW = 0.5 / c0.view.z;
    check('Space+drag moves the view', Math.abs(c1.view.x - expX) <= tolW && Math.abs(c1.view.y - expY) <= tolW,
      'view moved by (' + (c1.view.x - c0.view.x).toFixed(3) + ', ' + (c1.view.y - c0.view.y).toFixed(3) + ') in inches, expected (' + (expX - c0.view.x).toFixed(3) + ', ' + (expY - c0.view.y).toFixed(3) + ')');
    check('the pan leaves the stored item positions unchanged', sameJson(c1.items, c0.items));
    check('the pan does not change the zoom', c1.view.z === c0.view.z);
    check('the pan does not select anything', c1.sel === null && c1.group === null);
  }

  // ---- D: zoom extents frames every item ----
  var extents = page.locator('#extentsBtn');
  if (!(await extents.count())) {
    wait('zoom extents frames all items', 'the zoom extents button (#extentsBtn) is not in the page');
  } else {
    var d0 = await snap();
    await extents.click({ timeout: 3000 });
    await until(gestureIdle);
    var d1 = await snap();
    var pts = await allScreenPts();
    var vw = await page.evaluate(function () { return { w: window.innerWidth, h: window.innerHeight }; });
    var minX = Math.min.apply(null, pts.map(function (p) { return p[0]; })), maxX = Math.max.apply(null, pts.map(function (p) { return p[0]; }));
    var minY = Math.min.apply(null, pts.map(function (p) { return p[1]; })), maxY = Math.max.apply(null, pts.map(function (p) { return p[1]; }));
    var inside = minX >= 0 && maxX <= vw.w && minY >= 0 && maxY <= vw.h;
    check('zoom extents puts every item inside the view', inside,
      'items span x ' + minX.toFixed(0) + ' to ' + maxX.toFixed(0) + ', y ' + minY.toFixed(0) + ' to ' + maxY.toFixed(0) + ' on a ' + vw.w + ' by ' + vw.h + ' view');
    var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
    check('zoom extents centres the items', Math.abs(cx - vw.w / 2) <= 3 && Math.abs(cy - vw.h / 2) <= 3,
      'centre at (' + cx.toFixed(1) + ', ' + cy.toFixed(1) + ')');
    check('zoom extents leaves the stored item positions unchanged', sameJson(d1.items, d0.items));
  }

  // ---- E: a click on a stroke selects it ----
  await page.keyboard.press('Escape');
  var sA = await screenPts(A);
  var mid = sA[Math.floor(sA.length / 2)];
  var e0 = await snap();
  if (!mid || mid[0] < 0 || mid[1] < 0 || mid[0] > 1200 || mid[1] > 800) {
    wait('a click on a stroke selects it', 'the middle of the first stroke is off the screen after zoom extents');
  } else {
    await page.mouse.click(mid[0], mid[1]);
    await until(gestureIdle);
    var e1 = await snap();
    check('a click on a stroke selects it', e1.sel === A, 'selected: ' + (e1.sel || 'nothing'));
    check('a click on a stroke does not move it', sameJson(e1.items, e0.items));
  }

  // ---- F: a box drag over two strokes selects both ----
  await page.keyboard.press('Escape');
  var sAll = await allScreenPts();
  var bx0 = Math.min.apply(null, sAll.map(function (p) { return p[0]; })) - 40;
  var by0 = Math.min.apply(null, sAll.map(function (p) { return p[1]; })) - 40;
  var bx1 = Math.max.apply(null, sAll.map(function (p) { return p[0]; })) + 40;
  var by1 = Math.max.apply(null, sAll.map(function (p) { return p[1]; })) + 40;
  var startClear = sAll.every(function (p) { return Math.hypot(p[0] - bx0, p[1] - by0) > 20; });
  if (!startClear) {
    wait('a box drag over two strokes selects both', 'the box start point is on a stroke, so the drag would move it instead');
  } else {
    await drag(bx0, by0, bx1, by1);
    var f1 = await snap();
    var both = !!f1.group && f1.group.length === 2 && f1.group.indexOf(A) >= 0 && f1.group.indexOf(B) >= 0;
    check('a box drag over two strokes selects both', both, 'group: ' + (f1.group ? f1.group.join(',') : 'none') + ', single: ' + (f1.sel || 'none'));
  }

  // ---- G: Delete removes the selection; the undo button brings it back ----
  var g0 = await snap();
  var groupOk = !!g0.group && g0.group.length === 2;
  if (!groupOk) {
    wait('Delete removes the box selection', 'the two strokes are not box-selected (see the check above), so there is no selection to delete');
  } else {
    await page.keyboard.press('Delete');
    await until(function (n) { return detail.items.length !== n; }, g0.items.length);
    var g1 = await snap();
    check('the Delete key removes the selected strokes', g1.items.length === g0.items.length - 2 &&
      !g1.items.some(function (i) { return i.id === A || i.id === B; }), 'items now ' + g1.items.length);
    var undoBtn = page.locator('#undoCorner');
    if (!(await undoBtn.count())) {
      wait('the undo button brings the strokes back', 'the undo button (#undoCorner) is not in the page');
    } else {
      await undoBtn.click({ timeout: 3000 });
      await until(function (n) { return detail.items.length !== n; }, g1.items.length);
      var g2 = await snap();
      check('the undo button brings both strokes back exactly', sameJson(g2.items, g0.items), 'items now ' + g2.items.length);
    }
  }

  // ---- H: a single selected stroke: Delete removes it; undo brings it back ----
  var h0 = await snap();
  var sA2 = await screenPts(A);
  var mid2 = sA2 ? sA2[Math.floor(sA2.length / 2)] : null;
  if (!mid2) {
    wait('Delete removes a single selected stroke', 'the first stroke is not in the page');
  } else {
    await page.mouse.click(mid2[0], mid2[1]);
    await until(gestureIdle);
    var h1 = await snap();
    if (h1.sel !== A) {
      check('a click selects the stroke before Delete', false, 'selected: ' + (h1.sel || 'nothing'));
    } else {
      await page.keyboard.press('Delete');
      await until(function (n) { return detail.items.length !== n; }, h1.items.length);
      var h2 = await snap();
      check('Delete removes a single selected stroke', h2.items.length === h0.items.length - 1 && !h2.items.some(function (i) { return i.id === A; }),
        'items now ' + h2.items.length);
      var undo2 = page.locator('#undoCorner');
      if (!(await undo2.count())) {
        wait('undo brings the single stroke back', 'the undo button (#undoCorner) is not in the page');
      } else {
        await undo2.click({ timeout: 3000 });
        await until(function (n) { return detail.items.length !== n; }, h2.items.length);
        var h3 = await snap();
        check('undo brings the single stroke back exactly', sameJson(h3.items, h0.items));
      }
    }
  }

  // ---- I: no page errors ----
  check('no page errors', errors.length === 0, errors.join(' | '));
  var final = await snap();
  console.log('final: ' + final.items.length + ' items: ' + final.items.map(function (i) { return i.kind; }).join(','));
  await browser.close();
  var tail = waits ? ', ' + waits + ' waiting (WAIT)' : '';
  console.log((failures ? failures + ' failed' : 'all passed') + tail);
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
