// Finger rule test: a finger draws only while no pen has been seen in this page session.
// Loads index.html in headless Chromium with touch on, and sends real touch (Chrome DevTools Protocol) and pen events.
// Checks:
//   - with only touch (no pen seen), a finger drag draws a stroke and does not pan;
//   - once a pen has been seen, a finger drag pans and never draws, even after the pen lifts and the tool changes;
//   - the pen rule is not kept in localStorage: after a reload, a finger draws again;
//   - a pen tap that only closes an open note editor still counts as a pen seen;
//   - the page throws no error.
// When touch does not reach the page as touch, the checks print WAIT lines instead.
// Run from the project folder:  node tests/browser-finger-rule.js [path/to/index.html]
// Needs Playwright. When it is not installed, the test says so and exits without failing.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the browser finger rule test did not run.');
  process.exit(0);
}

var page_ = path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
var failures = 0, waits = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function wait(name, info) { console.log('WAIT ' + name + (info ? '  ' + info : '')); waits++; }
var IPAD = 'touch cannot be simulated in this environment: the owner must test on an iPad (docs/checklist.md, "Pen and finger on the iPad").';

// Opens the app in a context. A new context is a fresh profile, so no pen has been seen yet.
async function openApp(browser, context) {
  var ctxt = context || await browser.newContext({ viewport: { width: 1200, height: 800 }, hasTouch: true, isMobile: false });
  var page = await ctxt.newPage();
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  page.on('console', function (m) { if (m.type() === 'error' && !/supabase|ERR_|net::|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });
  await page.goto('file://' + page_);
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
  await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });
  var cdp = await ctxt.newCDPSession(page);
  return { context: ctxt, page: page, cdp: cdp, errors: errors };
}

function helpers(app) {
  var page = app.page, cdp = app.cdp;
  async function snap() {
    return page.evaluate(function () {
      var s = window.__sketch.state();
      return { items: s.detail.items.length, view: { x: s.view.x, y: s.view.y, z: s.view.z }, tool: tool };
    });
  }
  async function touchDrag(x0, y0, dx, dy, id) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: id }] });
    for (var k = 1; k <= 8; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + dx * k / 8, y: y0 + dy * k / 8, id: id }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(150);
  }
  async function penStroke(x0, y0) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', buttons: 1, clickCount: 1, pointerType: 'pen' });
    for (var k = 1; k <= 5; k++) await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + 12 * k, y: y0, button: 'left', buttons: 1, pointerType: 'pen' });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x0 + 60, y: y0, button: 'left', buttons: 0, clickCount: 1, pointerType: 'pen' });
    await page.waitForTimeout(150);
  }
  async function penTap(x, y) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x, y: y, button: 'left', buttons: 1, clickCount: 1, pointerType: 'pen' });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x, y: y, button: 'left', buttons: 0, clickCount: 1, pointerType: 'pen' });
    await page.waitForTimeout(150);
  }
  return { snap: snap, touchDrag: touchDrag, penStroke: penStroke, penTap: penTap };
}

(async function () {
  var browser = await playwright.chromium.launch();

  // A: only touch. A finger drag draws a stroke and leaves the view alone.
  var a = await openApp(browser), ha = helpers(a);
  var a0 = await ha.snap();
  await a.page.evaluate(function () {
    window.__touches = 0;
    document.getElementById('sheet').addEventListener('pointerdown', function (e) { if (e.pointerType === 'touch') window.__touches++; }, true);
  });
  await ha.touchDrag(300, 300, 200, 40, 1);
  var a1 = await ha.snap();
  var touchArrived = await a.page.evaluate(function () { return window.__touches > 0; });
  if (!touchArrived) wait('touch only', IPAD);
  check('with no pen seen, a finger draws a stroke', a1.items === a0.items + 1, 'items ' + a0.items + ' -> ' + a1.items);
  check('with no pen seen, a finger does not pan', a1.view.x === a0.view.x && a1.view.y === a0.view.y && a1.view.z === a0.view.z);
  check('no page errors (A)', a.errors.length === 0, a.errors.join(' | '));
  await a.context.close();

  // B: a pen is seen first, then a finger. The finger pans, does not draw, and keeps that rule after the pen lifts
  // and after the tool changes.
  var b = await openApp(browser), hb = helpers(b);
  await hb.penStroke(300, 420);
  var b0 = await hb.snap();
  await hb.touchDrag(400, 300, 150, 60, 2);
  var b1 = await hb.snap();
  check('after a pen, a finger pans the view', b1.view.x !== b0.view.x || b1.view.y !== b0.view.y, 'view ' + b0.view.x.toFixed(1) + ',' + b0.view.y.toFixed(1) + ' -> ' + b1.view.x.toFixed(1) + ',' + b1.view.y.toFixed(1));
  check('after a pen, a finger does not draw', b1.items === b0.items, 'items ' + b0.items + ' -> ' + b1.items);
  await b.page.evaluate(function () { setTool('select'); });
  await hb.touchDrag(400, 300, 100, 0, 3);
  var b2 = await hb.snap();
  await b.page.evaluate(function () { setTool('draw'); });
  await hb.touchDrag(400, 300, 100, 0, 4);
  var b3 = await hb.snap();
  check('the rule survives a tool change and still pans', b3.items === b1.items && b3.view.x !== b2.view.x, 'items ' + b1.items + ' -> ' + b3.items);
  check('no page errors (B)', b.errors.length === 0, b.errors.join(' | '));

  // C: the rule is not stored. After a reload in the same profile, a finger draws again.
  await b.page.reload();
  await b.page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
  var hc = helpers({ page: b.page, cdp: await b.context.newCDPSession(b.page), errors: [] });
  var c0 = await hc.snap();
  await hc.touchDrag(300, 300, 200, 40, 5);
  var c1 = await hc.snap();
  check('after a reload the finger draws again (no pen seen this session)', c1.items === c0.items + 1, 'items ' + c0.items + ' -> ' + c1.items);
  await b.context.close();

  // D: a pen tap that only closes an open note editor still counts as a pen seen, and so does a pen hovering.
  var d = await openApp(browser), hd = helpers(d);
  await d.page.evaluate(function () { openEditor({ at: [0, 0], text: '', kind: 'note', size: 1 }, true); });
  var opened = await d.page.evaluate(function () { return !!editing; });
  if (!opened) wait('pen tap closes the note editor', 'the note editor did not open from the test');
  else await hd.penTap(600, 400);   // clear sheet: the editor's text box sits lower right, at about 900,700
  var seenD = await d.page.evaluate(function () { return penSeen; });
  check('a pen tap that closes the note editor sets penSeen', seenD === true);
  await d.context.close();

  // E: a pen hovering over the sheet (no contact) counts as a pen seen.
  var e = await openApp(browser), he = helpers(e);
  await e.cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 600, y: 500, button: 'none', buttons: 0, pointerType: 'pen' });
  await e.page.waitForTimeout(150);
  var seenE = await e.page.evaluate(function () { return penSeen; });
  check('a pen hovering sets penSeen', seenE === true);
  var e0 = await he.snap();
  await he.touchDrag(300, 300, 150, 60, 7);
  var e1 = await he.snap();
  check('after a pen hover, a finger pans and does not draw', e1.items === e0.items && (e1.view.x !== e0.view.x || e1.view.y !== e0.view.y));
  check('no page errors (E)', e.errors.length === 0, e.errors.join(' | '));
  await e.context.close();

  await browser.close();
  console.log(failures ? failures + ' failed' + (waits ? ', ' + waits + ' waiting' : '') : 'all finger rule checks passed' + (waits ? ' (' + waits + ' WAIT)' : ''));
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.log('FAIL browser finger rule test crashed: ' + e.message); process.exit(1); });
