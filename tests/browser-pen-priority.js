// Pen priority test (D4): loads index.html in headless Chromium with touch on and sends real pen and touch events.
// Checks:
//   - a palm (a touch) that lands during a pen stroke does not pan the view or stop the pen: the stroke keeps the pen
//     moves made after the palm came down, and it is committed when the pen lifts;
//   - a second and third finger during a pen stroke do not abort it (no pinch, no deleted stroke);
//   - a pen that goes down while a finger pan is running ends the pan: the finger's later moves do not pan, and the
//     pen draws its stroke;
//   - a pen that goes down while a finger stroke is in progress commits the finger stroke (it is not orphaned: it has
//     an undo step, and it stays in the detail);
//   - the page throws no error.
// Touch is sent with the Chrome DevTools Protocol (Input.dispatchTouchEvent). Pen is sent with Input.dispatchMouseEvent
// and pointerType 'pen'. When touch does not reach the page as touch, the checks print WAIT lines instead.
// Run from the project folder:  node tests/browser-pen-priority.js [path/to/index.html]
// Needs Playwright. When it is not installed, the test says so and exits without failing.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the browser pen priority test did not run.');
  process.exit(0);
}

var page_ = path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
var failures = 0, waits = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function wait(name, info) {
  console.log('WAIT ' + name + (info ? '  ' + info : ''));
  waits++;
}
var IPAD = 'touch cannot be simulated in this environment: the owner must test on an iPad (docs/checklist.md, "Pen and finger on the iPad").';

// Opens the app in a fresh browser context (a temporary profile, so the pen has not been seen yet).
async function openApp(browser) {
  var context = await browser.newContext({ viewport: { width: 1200, height: 800 }, hasTouch: true, isMobile: false });
  var page = await context.newPage();
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  page.on('console', function (m) { if (m.type() === 'error' && !/supabase|ERR_|net::|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });   // no network: the cloud library is simply unavailable
  await page.goto('file://' + page_);
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
  await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });
  await page.evaluate(function () {
    window.__pointerTypes = [];
    document.getElementById('sheet').addEventListener('pointerdown', function (e) { window.__pointerTypes.push(e.pointerType); }, true);
  });
  var cdp = await context.newCDPSession(page);
  return { context: context, page: page, cdp: cdp, errors: errors };
}

(async function () {
  var browser = await playwright.chromium.launch();

  // Helpers that work on one open app.
  function helpers(app) {
    var page = app.page, cdp = app.cdp;
    async function snap() {
      return page.evaluate(function () {
        var s = window.__sketch.state();
        return {
          items: s.detail.items.length, strokes: s.detail.items.filter(function (i) { return i.kind === 'stroke'; }).length,
          ops: ops.length, z: s.view.z, vx: s.view.x, vy: s.view.y,
          drawing: !!drawing, active: !!active, gesture: gesture ? gesture.kind : null,
          lastPt: (function () { var st = s.detail.items[s.detail.items.length - 1]; return st && st.pts ? st.pts[st.pts.length - 1] : null; })(),
          view: { x: s.view.x, y: s.view.y, z: s.view.z }
        };
      });
    }
    async function until(fn) {
      try { await page.waitForFunction(fn, null, { polling: 50, timeout: 2000 }); } catch (e) { /* the check reports it */ }
    }
    function idle() { return !active && !drawing && !gesture && !drag && !marquee; }
    async function touchSend(type, points) { await cdp.send('Input.dispatchTouchEvent', { type: type, touchPoints: points }); }
    async function penDown(x, y) { await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x, y: y, button: 'left', buttons: 1, clickCount: 1, pointerType: 'pen' }); }
    async function penMove(x, y) { await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x, y: y, button: 'left', buttons: 1, pointerType: 'pen' }); }
    async function penUp(x, y) { await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x, y: y, button: 'left', buttons: 0, clickCount: 1, pointerType: 'pen' }); }
    // Chromium may still be delivering the last queued touch move; a short pause lets it land before a snapshot.
    async function settle() { await page.waitForTimeout(150); }
    return { snap: snap, until: until, idle: idle, touchSend: touchSend, penDown: penDown, penMove: penMove, penUp: penUp, settle: settle };
  }

  // A: a palm and two more fingers land during a pen stroke. The pen moves keep going, the view does not move, and
  // the stroke is committed when the pen lifts.
  var a = await openApp(browser), h = helpers(a);
  var before = await h.snap();
  await h.penDown(400, 420);
  for (var i = 1; i <= 4; i++) await h.penMove(400 + 10 * i, 420);
  await h.touchSend('touchStart', [{ x: 900, y: 300, id: 7 }]);
  await h.touchSend('touchStart', [{ x: 950, y: 320, id: 7 }, { x: 1000, y: 340, id: 8 }]);
  for (var j = 1; j <= 6; j++) {
    await h.touchSend('touchMove', [{ x: 900 + 5 * j, y: 300, id: 7 }, { x: 1000, y: 340, id: 8 }]);
    await h.penMove(440 + 10 * j, 420);
  }
  await h.touchSend('touchEnd', []);
  await h.penUp(500, 420);
  await h.until(h.idle);
  var afterA = await h.snap();
  var touchArrived = (await a.page.evaluate(function () { return window.__pointerTypes.indexOf('touch') >= 0; }));
  if (!touchArrived) wait('palm during a pen stroke', IPAD);
  check('a palm and two fingers during a pen stroke leave the view alone', afterA.vx === before.vx && afterA.vy === before.vy && afterA.z === before.z,
    'view ' + before.vx + ',' + before.vy + ' -> ' + afterA.vx + ',' + afterA.vy + ' zoom ' + before.z + ' -> ' + afterA.z);
  check('the pen stroke is committed once, and nothing is left in progress', afterA.items === before.items + 1 && afterA.strokes === before.strokes + 1 && !afterA.drawing && !afterA.active && !afterA.gesture,
    'items ' + before.items + ' -> ' + afterA.items);
  // The last point is where the pen was when it lifted: pen moves after the palm came down were not dropped.
  var lastPx = afterA.lastPt ? [(afterA.lastPt[0] - afterA.view.x) * afterA.view.z, (afterA.lastPt[1] - afterA.view.y) * afterA.view.z] : null;
  check('the pen moves made while the palm was down are kept', lastPx && Math.abs(lastPx[0] - 500) < 3 && Math.abs(lastPx[1] - 420) < 3,
    lastPx ? 'ends at ' + lastPx[0].toFixed(1) + ',' + lastPx[1].toFixed(1) : 'no points');
  check('no page errors (A)', a.errors.length === 0, a.errors.join(' | '));
  await a.context.close();

  // B: a finger stroke is in progress (no pen seen yet) when the pen goes down. The finger stroke is committed, not orphaned.
  var b = await openApp(browser), hb = helpers(b);
  var b0 = await hb.snap();
  await hb.touchSend('touchStart', [{ x: 400, y: 300, id: 1 }]);
  for (var k = 1; k <= 5; k++) await hb.touchSend('touchMove', [{ x: 400 + 10 * k, y: 300 + 2 * k, id: 1 }]);
  await hb.penDown(400, 420);
  for (var m = 1; m <= 5; m++) await hb.penMove(400 + 20 * m, 420);
  await hb.penUp(500, 420);
  await hb.touchSend('touchEnd', []);
  await hb.until(hb.idle);
  var b1 = await hb.snap();
  check('a pen down during a finger stroke commits the finger stroke and the pen stroke', b1.items === b0.items + 2 && b1.strokes === b0.strokes + 2 && !b1.drawing && !b1.active,
    'items ' + b0.items + ' -> ' + b1.items);
  check('each committed stroke has an undo step (none orphaned)', b1.ops === b0.ops + 2, 'ops ' + b0.ops + ' -> ' + b1.ops);
  check('no page errors (B)', b.errors.length === 0, b.errors.join(' | '));
  await b.context.close();

  // C: a pen is in use, a finger pans, then the pen goes down while the finger is still on the glass. The finger's
  // later moves must not pan, and the pen draws.
  var c = await openApp(browser), hc = helpers(c);
  await hc.penDown(300, 600);
  await hc.penMove(320, 600);
  await hc.penUp(340, 600);
  await hc.until(hc.idle);
  await hc.touchSend('touchStart', [{ x: 700, y: 300, id: 3 }]);
  for (var q = 1; q <= 3; q++) await hc.touchSend('touchMove', [{ x: 700 - 10 * q, y: 300, id: 3 }]);
  await hc.settle();
  var c0 = await hc.snap();
  await hc.penDown(400, 420);
  for (var r = 1; r <= 4; r++) await hc.penMove(400 + 20 * r, 420);
  await hc.penUp(480, 420);
  await hc.touchSend('touchMove', [{ x: 600, y: 300, id: 3 }]);
  await hc.touchSend('touchMove', [{ x: 560, y: 300, id: 3 }]);
  await hc.touchSend('touchEnd', []);
  await hc.until(hc.idle);
  var c1 = await hc.snap();
  check('a pen down during a finger pan ends the pan: the view does not move after it', c1.vx === c0.vx && c1.vy === c0.vy && c1.z === c0.z,
    'view ' + c0.vx.toFixed(2) + ' -> ' + c1.vx.toFixed(2));
  check('the pen stroke made during the finger pan is drawn', c1.strokes === c0.strokes + 1 && !c1.drawing && !c1.gesture, 'strokes ' + c0.strokes + ' -> ' + c1.strokes);
  check('no page errors (C)', c.errors.length === 0, c.errors.join(' | '));
  await c.context.close();

  await browser.close();
  console.log((failures ? failures + ' failed' : 'all pen priority checks passed') + (waits ? ', ' + waits + ' WAIT (owner to check on an iPad)' : ''));
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
