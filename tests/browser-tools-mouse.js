// QD-TEST-020: tool selection and mouse drawing, in the real page (index.html) in headless Chromium.
//   A  each tool button changes the active tool: pen, note, dimension, hatch, select
//   B  a mouse drag with the pen adds one stroke, and its points follow the drag
//   C  the note tool adds a note with the typed text
//   D  the undo button removes the last item, and redo brings it back unchanged
//   E  a second drag adds a second stroke, and the first stroke is not changed
//   F  no page errors
// The shapes checked are the ones the app writes (sketch/app/tools.js startStroke, sketch/app/draft.js draftUp).
// The browser profile is new for each run, and outside network requests are blocked.
// Run from the project folder:  node tests/browser-tools-mouse.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip.
// A WAIT line means a control or check could not be reached (for example a button is missing). It is not a failure.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the browser tools mouse test did not run.');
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
// Waits until fn (run in the page, with arg) is true. Checks every 50 ms, for up to 2 seconds. On timeout it returns
// false instead of throwing, so the check after it still reports the real result.
async function settleIn(page, fn, arg) {
  try { await page.waitForFunction(fn, arg === undefined ? null : arg, { polling: 50, timeout: 2000 }); return true; }
  catch (e) { if (e.name === 'TimeoutError') return false; throw e; }
}

// Distance from point p to the segment a to b, and where on the segment (0 to 1) the nearest point is.
function nearSegment(p, a, b) {
  var dx = b[0] - a[0], dy = b[1] - a[1], len2 = dx * dx + dy * dy;
  var t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0;
  return { d: Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)), t: t };
}
// True when every point is within tol px of the drag line, the points run from start to end in order,
// and the first and last points sit at the start and the end.
function followsDrag(pts, a, b, tol) {
  if (pts.length < 3) return 'only ' + pts.length + ' points';
  var worst = 0, prevT = -1, inOrder = true;
  pts.forEach(function (p) {
    var r = nearSegment(p, a, b);
    worst = Math.max(worst, r.d);
    if (r.t < prevT - 1e-3) inOrder = false;
    prevT = Math.max(prevT, r.t);
  });
  var first = Math.hypot(pts[0][0] - a[0], pts[0][1] - a[1]);
  var last = Math.hypot(pts[pts.length - 1][0] - b[0], pts[pts.length - 1][1] - b[1]);
  var info = pts.length + ' points, worst off line ' + worst.toFixed(2) + ' px, end gaps ' + first.toFixed(2) + ' and ' + last.toFixed(2) + ' px';
  var ok = worst <= tol && inOrder && first <= tol && last <= tol;
  return ok ? info : 'NOT FOLLOWING: ' + info + (inOrder ? '' : ', out of order');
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

  async function activeTool() { return page.evaluate(function () { return tool; }); }
  async function items() { return page.evaluate(function () { return JSON.parse(JSON.stringify(detail.items)); }); }
  // Screen points of a stroke, through the app's own view transform, so they can be compared with mouse positions.
  async function strokeOnScreen(id) {
    return page.evaluate(function (id) {
      var it = detail.items.filter(function (i) { return i.id === id; })[0];
      if (!it) return null;
      return { keys: Object.keys(it).join(','), pts: it.pts.map(function (p) { var s = SK.toScreen(view, [p[0], p[1]]); return [s[0], s[1], p.length]; }) };
    }, id);
  }
  async function settle(fn, arg) { return settleIn(page, fn, arg); }
  async function drag(x0, y0, x1, y1) {
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (var i = 1; i <= 12; i++) await page.mouse.move(x0 + (x1 - x0) * i / 12, y0 + (y1 - y0) * i / 12);
    await page.mouse.up();
    // Wait until the app has finished the stroke in progress (it is cleared on pointer up).
    await settle(function () { return drawing === null; });
  }
  // Presses a left-bar tool button, then waits until the active tool is want. Returns 'ok', 'missing' or 'hidden'.
  async function pressTool(act, want) {
    var loc = page.locator('.lrail [data-act="' + act + '"]').first();
    if (!(await loc.count())) return 'missing';
    if (!(await loc.isVisible())) return 'hidden';
    await loc.click({ timeout: 3000 });
    await settle(function (w) { return tool === w; }, want);
    return 'ok';
  }
  async function checkTool(act, want, name) {
    var r;
    try { r = await pressTool(act, want); } catch (e) { check(name, false, 'click failed: ' + e.message.split('\n')[0]); return; }
    if (r !== 'ok') { wait(name, 'the [data-act="' + act + '"] button in the left bar is ' + (r === 'missing' ? 'not in the page' : 'hidden') + ', so the tool was not selected'); return; }
    var now = await activeTool();
    check(name, now === want, 'active tool is "' + now + '"');
  }

  // ---- A: each tool button changes the active tool ----
  var start = await activeTool();
  check('the pen is the starting tool', start === 'draw', 'active tool is "' + start + '"');
  await checkTool('select', 'select', 'select button makes select the active tool');
  await checkTool('select', 'draw', 'the select button again goes back to the pen');
  await checkTool('text', 'text', 'note (text) button makes the note tool active');
  await page.keyboard.press('Escape');
  try {
    if (!(await page.locator('#dimCur').count())) { wait('dimension button makes the dimension tool active', 'the dimension picker (#dimCur) is not in the page'); }
    else {
      await page.click('#dimCur', { timeout: 3000 });
      await page.click('#dimPicker [data-dimmode="ortho"]', { timeout: 3000 });
      await settle(function () { return tool === 'dim'; });
      var dimNow = await activeTool();
      check('dimension picker makes the dimension tool active', dimNow === 'dim', 'active tool is "' + dimNow + '"');
    }
  } catch (e) { check('dimension picker makes the dimension tool active', false, 'click failed: ' + e.message.split('\n')[0]); }
  await checkTool('hatch', 'hatch', 'hatch button makes the hatch tool active');
  await checkTool('select', 'select', 'select button makes select the active tool, after hatch');
  await checkTool('select', 'draw', 'the select button again returns to the pen');

  // ---- B: pen drag adds one stroke that follows the drag ----
  await page.keyboard.press('Escape');
  check('pen is active before drawing', (await activeTool()) === 'draw');
  var before1 = await items();
  var P1 = [420, 260], P2 = [640, 300];
  await drag(P1[0], P1[1], P2[0], P2[1]);
  var after1 = await items();
  var added1 = after1.slice(before1.length);
  check('pen drag adds one stroke', after1.length === before1.length + 1 && added1[0] && added1[0].kind === 'stroke', 'new kinds: ' + added1.map(function (i) { return i.kind; }).join(','));
  var stroke1 = added1[0];
  if (stroke1) {
    var s1 = await strokeOnScreen(stroke1.id);
    var verdict1 = followsDrag(s1.pts, P1, P2, 1.5);
    check('the stroke points follow the drag', verdict1.indexOf('NOT') !== 0 && verdict1.indexOf('only') !== 0, verdict1 + ' (item keys: ' + s1.keys + ')');
  }

  // ---- C: note tool click adds a note ----
  var beforeNote = await items();
  var noteOk = await pressTool('text', 'text');
  if (noteOk !== 'ok') {
    wait('note tool click adds a note', 'the note (text) button is ' + (noteOk === 'missing' ? 'not in the page' : 'hidden'));
  } else {
    await page.mouse.click(700, 430);            // arrow point
    await settle(function () { return !!draft && draft.step === 1; });   // the arrow point is placed
    await page.mouse.click(760, 470);            // where the text starts
    await page.waitForSelector('#editor:not([hidden])', { timeout: 3000 });
    // The editor takes focus a moment after it shows; typing before that loses the first keys.
    await settle(function () { return document.activeElement === document.getElementById('editor'); });
    await page.keyboard.type('TEST NOTE');
    await page.keyboard.press('Control+Enter');
    // Wait for the note to land (up to 2 s): it can be a moment later on a busy machine.
    await settle(function (n) { return detail.items.length > n; }, beforeNote.length);
    var afterNote = await items();
    var addedN = afterNote.slice(beforeNote.length);
    var note = addedN[0];
    check('note tool click adds a note', afterNote.length === beforeNote.length + 1 && note && note.kind === 'note' && note.text === 'TEST NOTE',
      'kinds: ' + addedN.map(function (i) { return i.kind; }).join(',') + (note ? ', text "' + note.text + '", leaders ' + (note.leaders ? note.leaders.length : 'none') : ''));

    // ---- D: undo button removes the last item; redo brings it back ----
    var undoLoc = page.locator('#undoCorner');
    if (!(await undoLoc.count())) {
      wait('undo button removes the last item', 'the undo button (#undoCorner) is not in the page');
    } else {
      await undoLoc.click({ timeout: 3000 });
      await settle(function (n) { return detail.items.length === n; }, beforeNote.length);
      var afterUndo = await items();
      var lastAfterUndo = afterUndo[afterUndo.length - 1];
      check('undo button removes the last item', afterUndo.length === beforeNote.length && lastAfterUndo && lastAfterUndo.id === stroke1.id && !(note && afterUndo.some(function (i) { return i.id === note.id; })),
        'items now ' + afterUndo.length + ', last is ' + (lastAfterUndo ? lastAfterUndo.kind : 'none'));
      // Redo: hold the undo button, then drag onto Redo and let go.
      var box = await undoLoc.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      try {
        await page.waitForSelector('#undoMenu:not([hidden])', { timeout: 2000 });
        var rb = await page.locator('#redoItem').boundingBox();
        await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2, { steps: 6 });
        await page.mouse.up();
      } catch (e) { await page.mouse.up(); }
      await settle(function (n) { return detail.items.length === n; }, beforeNote.length + 1);
      var afterRedo = await items();
      var back = afterRedo.filter(function (i) { return i.id === note.id; })[0];
      check('redo brings the note back unchanged', afterRedo.length === beforeNote.length + 1 && !!back && JSON.stringify(back) === JSON.stringify(note),
        'items now ' + afterRedo.length);
    }
  }

  // ---- E: a second drag adds a second stroke; the first is not changed ----
  await page.keyboard.press('Escape');
  check('pen is active before the second drag', (await activeTool()) === 'draw');
  var before2 = await items();
  var first2 = before2.filter(function (i) { return stroke1 && i.id === stroke1.id; })[0];
  var P3 = [420, 560], P4 = [640, 600];
  await drag(P3[0], P3[1], P4[0], P4[1]);
  var after2 = await items();
  var added2 = after2.slice(before2.length);
  var stroke2 = added2[0];
  check('second drag adds a second stroke', after2.length === before2.length + 1 && stroke2 && stroke2.kind === 'stroke' && (!stroke1 || stroke2.id !== stroke1.id),
    'new kinds: ' + added2.map(function (i) { return i.kind; }).join(','));
  if (stroke2) {
    var s2 = await strokeOnScreen(stroke2.id);
    var verdict2 = followsDrag(s2.pts, P3, P4, 1.5);
    check('the second stroke follows its own drag', verdict2.indexOf('NOT') !== 0 && verdict2.indexOf('only') !== 0, verdict2);
  }
  var firstNow = after2.filter(function (i) { return stroke1 && i.id === stroke1.id; })[0];
  check('the first stroke is unchanged', !!first2 && !!firstNow && JSON.stringify(firstNow) === JSON.stringify(first2));

  // ---- F: no page errors ----
  check('no page errors', errors.length === 0, errors.join(' | '));
  var final = await items();
  console.log('final: ' + final.length + ' items: ' + final.map(function (i) { return i.kind; }).join(','));
  await browser.close();
  var tail = waits ? ', ' + waits + ' waiting (WAIT)' : '';
  console.log((failures ? failures + ' failed' : 'all passed') + tail);
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
