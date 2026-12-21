// Leader copy test: a copy (Duplicate) or a group copy moves every point of a note's arrows, the tip and the bends
// alike, so the arrow keeps its shape. Runs the real page (index.html) in headless Chromium and reads the page's own
// state. Checks:
//   - Duplicate on a selected note with a bent arrow: the copy's tip and bends are all shifted by the same offset;
//   - Duplicate on a group of two notes: every arrow point of both copies is shifted by the same offset;
//   - the original note is not changed;
//   - no page errors.
// Run from the project folder:  node tests/leader-copy.js
// Needs Playwright. When it is not installed, the test says so and exits without failing.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the leader copy test did not run.');
  process.exit(0);
}

var page_ = path.resolve(path.join(__dirname, '..', 'index.html'));
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

(async function () {
  var browser = await playwright.chromium.launch();
  var page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });
  await page.goto('file://' + page_);
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
  await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });

  // Two notes, each with one arrow that has a bend. The tip and the bend are not on the same line.
  await page.evaluate(function () {
    function note(id, x, y) {
      return { id: id, kind: 'note', text: id, c: 'ink', at: [x, y], width: 2, height: null, size: 3 / 32, justify: 'auto',
        leaders: [{ id: id + 'L', tip: [x + 3, y + 3], bends: [[x + 4, y + 1], [x + 5, y + 2]], arrow: 'filled' }] };
    }
    detail.items.push(note('nA', 1, 1));
    detail.items.push(note('nB', 10, 1));
    redraw();
  });

  function leaderOf(items, id) {
    var it = items.filter(function (i) { return i.id === id; })[0];
    return it ? it.leaders[0] : null;
  }

  // Duplicate one note.
  var before = await page.evaluate(function () { return JSON.parse(JSON.stringify(detail.items)); });
  await page.evaluate(function () { select('nA'); duplicateSelected(); });
  var copy = await page.evaluate(function () {
    var items = detail.items, a = items.filter(function (i) { return i.id === 'nA'; })[0];
    var c = items.filter(function (i) { return i.kind === 'note' && i.id !== 'nA' && i.id !== 'nB'; })[0];
    return c ? { items: JSON.parse(JSON.stringify(items)), copyId: c.id } : null;
  });
  if (!copy) {
    check('duplicating a note with an arrow makes a copy', false, 'no copy found');
  } else {
    var orig = leaderOf(copy.items, 'nA'), dup = leaderOf(copy.items, copy.copyId + 'L') || leaderOf(copy.items, copy.copyId);
    var cl = copy.items.filter(function (i) { return i.id === copy.copyId; })[0].leaders[0];
    var dx = cl.tip[0] - orig.tip[0], dy = cl.tip[1] - orig.tip[1];
    check('the copy has a tip shifted from the original', Math.abs(dx) + Math.abs(dy) > 0.01, 'offset ' + dx.toFixed(3) + ',' + dy.toFixed(3));
    var allMoved = cl.bends.length === orig.bends.length && orig.bends.every(function (b, i) {
      return Math.abs(cl.bends[i][0] - b[0] - dx) < 1e-6 && Math.abs(cl.bends[i][1] - b[1] - dy) < 1e-6;
    });
    check('the copy\'s bends are shifted by the same offset as its tip', allMoved, JSON.stringify(cl.bends));
    var origNow = copy.items.filter(function (i) { return i.id === 'nA'; })[0].leaders[0];
    check('the original arrow is not changed', JSON.stringify(origNow) === JSON.stringify(before.filter(function (i) { return i.id === 'nA'; })[0].leaders[0]));
  }

  // Group copy: both notes are picked as a group and copied together.
  await page.evaluate(function () { select(null); group = ['nA', 'nB']; renderChips(); redraw(); });
  var beforeG = await page.evaluate(function () { return JSON.parse(JSON.stringify(detail.items)); });
  await page.evaluate(function () { duplicateGroup(); });
  var afterG = await page.evaluate(function () { return JSON.parse(JSON.stringify(detail.items)); });
  var newNotes = afterG.filter(function (i) { return i.kind === 'note' && !beforeG.some(function (o) { return o.id === i.id; }); });
  var bad = [];
  newNotes.forEach(function (c) {
    var srcNote = beforeG.filter(function (o) { return o.kind === 'note' && o.text === c.text; })[0];
    var sl = srcNote.leaders[0], cl2 = c.leaders[0];
    var ddx = cl2.tip[0] - sl.tip[0], ddy = cl2.tip[1] - sl.tip[1];
    sl.bends.forEach(function (b, i) {
      if (Math.abs(cl2.bends[i][0] - b[0] - ddx) > 1e-6 || Math.abs(cl2.bends[i][1] - b[1] - ddy) > 1e-6) bad.push(c.text);
    });
  });
  check('a group copy of two noted arrows makes two new notes', newNotes.length === 2, 'new notes ' + newNotes.length);
  check('in a group copy every bend moves with its tip', newNotes.length === 2 && bad.length === 0, 'bad ' + bad.join(','));

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failures ? failures + ' leader copy check(s) FAILED' : 'all leader copy checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
