// Tool steps and underlay test: runs the real page (index.html) in headless Chromium and reads the page's own state.
// Checks:
//   - hiding the underlays hides every picture, a print picture included (SK.paint with hideUnderlay), and shows them
//     again when they are shown; a no-print picture is still left out of a print;
//   - the placeholder boxes for missing blocks follow the underlay toggle, like the blocks do;
//   - hiding the underlays drops a selected picture, so no hidden picture stays selected;
//   - "+ Arrow" on a selected note, while the select tool is on, switches to the draw tool, and the next tap adds the
//     arrow (the hint goes away and the note gets a second arrow);
//   - with auto-collapse on, changing the tool keeps the bars as they were (it does not reopen them);
//   - no page errors.
// Run from the project folder:  node tests/browser-tool-steps.js
// Needs Playwright. When it is not installed, the test says so and exits without failing.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the browser tool steps test did not run.');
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
  check('app starts', true);

  // Two pictures (one printed, one no-print) and a block whose source is not on this device.
  await page.evaluate(function () {
    var c = document.createElement('canvas'); c.width = 8; c.height = 8;
    var g = c.getContext('2d'); g.fillStyle = '#336699'; g.fillRect(0, 0, 8, 8);
    var src = c.toDataURL('image/png');
    detail.items.push({ id: 'imgP', kind: 'image', src: src, at: [1, 1], w: 2, h: 2, noPrint: false });
    detail.items.push({ id: 'imgN', kind: 'image', src: src, at: [4, 1], w: 2, h: 2, noPrint: true });
    detail.items.push({ id: 'blkM', kind: 'block', sourceId: 'no-such-detail', at: [8, 1], k: 1 });
    detail.items.push({ id: 'noteA', kind: 'note', text: 'NOTE', c: 'ink', at: [1, 6], width: 3, height: null, size: 3 / 32, justify: 'auto',
      leaders: [{ id: 'lA', tip: [0, 9], bends: [], arrow: 'filled' }] });
    redraw();
  });

  // Counts the pictures SK.paint would draw, with a stand-in canvas that records drawImage calls only.
  async function picturesDrawn(opts) {
    return page.evaluate(function (o) {
      var n = 0;
      var fake = new Proxy({}, {
        get: function (t, k) { return k === 'drawImage' ? function () { n++; } : function () { }; },
        set: function () { return true; }
      });
      var imgs = detail.items.filter(function (it) { return it.kind === 'image'; });
      SK.paint(fake, imgs, view, Object.assign({ ac: ac(), ratio: 1, w: 100, h: 100, fill: false }, o));
      return n;
    }, opts);
  }
  // A picture is drawn only once it has loaded: poll until both can be drawn (up to 5 s).
  for (var t = 0; t < 50 && (await picturesDrawn({ hideUnderlay: false })) < 2; t++) await page.waitForTimeout(100);

  // Underlays shown: both pictures show on screen.
  var shown = await picturesDrawn({ hideUnderlay: false });
  check('with underlays shown, both pictures are drawn on screen', shown === 2, 'drawn ' + shown);
  // Underlays hidden by hand: neither picture is drawn, the printed one included.
  var hidden = await picturesDrawn({ hideUnderlay: true });
  check('with underlays hidden, no picture is drawn (a print picture too)', hidden === 0, 'drawn ' + hidden);
  // Printing: the printed picture is drawn; the no-print one is left out.
  var printed = await picturesDrawn({ print: true, hideUnderlay: false });
  check('a print leaves out the no-print picture and keeps the printed one', printed === 1, 'drawn ' + printed);

  // The missing-block placeholder follows the underlay toggle.
  async function placeholdersDrawn() {
    return page.evaluate(function () {
      window.__ph = 0;
      var real = window.drawPlaceholder;
      drawPlaceholder = function () { window.__ph++; };
      try { redraw(); } finally { drawPlaceholder = real; }
      return window.__ph;
    });
  }
  check('a missing block shows a placeholder box while underlays are shown', (await placeholdersDrawn()) === 1);
  await page.evaluate(function () { toggleUnderlay(); });   // hide underlays
  check('a missing block shows no placeholder box while underlays are hidden', (await placeholdersDrawn()) === 0);
  await page.evaluate(function () { toggleUnderlay(); });   // show them again
  check('underlays shown again: the placeholder is back', (await placeholdersDrawn()) === 1);

  // A selected picture is dropped when the underlays are hidden.
  await page.evaluate(function () { select('imgN'); });
  await page.evaluate(function () { toggleUnderlay(); });
  var selAfter = await page.evaluate(function () { return sel; });
  check('hiding the underlays drops a selected no-print picture', selAfter === null, JSON.stringify(selAfter));
  await page.evaluate(function () { toggleUnderlay(); });   // shown again
  await page.evaluate(function () { select('imgP'); toggleUnderlay(); });   // hidden again, with a printed picture selected
  var selAfter2 = await page.evaluate(function () { return sel; });
  check('hiding the underlays also drops a selected printed picture', selAfter2 === null, JSON.stringify(selAfter2));
  await page.evaluate(function () { toggleUnderlay(); });   // back on

  // "+ Arrow" from the select tool: the draw tool takes over, the hint shows, and a tap adds the arrow.
  await page.evaluate(function () { setTool('select'); select('noteA'); });
  check('the select tool is on with the note selected', await page.evaluate(function () { return tool === 'select' && sel && sel.id === 'noteA'; }));
  await page.evaluate(function () {
    var b = Array.prototype.find.call(document.querySelectorAll('#chips button'), function (x) { return x.textContent === '+ Arrow'; });
    b.click();
  });
  var arrowState = await page.evaluate(function () {
    return { tool: tool, draft: draft && draft.tool, hintHidden: $('hint').hidden };
  });
  check('+ Arrow switches to the draw tool and starts the arrow step', arrowState.tool === 'draw' && arrowState.draft === 'addLeader' && !arrowState.hintHidden,
    JSON.stringify(arrowState));
  var tap = await page.evaluate(function () {
    // Frame the note, then tap the middle of the sheet: away from the note's handles at its corners.
    fitAll();
    var r = canvas.getBoundingClientRect();
    return [r.left + r.width / 2 + 80, r.top + r.height / 2];
  });
  await page.mouse.click(tap[0], tap[1]);
  var leaders = await page.evaluate(function () {
    var n = detail.items.filter(function (i) { return i.id === 'noteA'; })[0];
    return n ? n.leaders.length : -1;
  });
  check('a tap after + Arrow adds a second arrow to the note', leaders === 2, 'arrows ' + leaders);
  check('the arrow step ends after the tap', await page.evaluate(function () { return draft === null; }));

  // Auto-collapse: a tool change keeps the bars as they were.
  await page.evaluate(function () { settings.autoCollapse = true; setTool('draw'); select('noteA'); });
  var collapsedWhileSelected = await page.evaluate(function () { return document.body.classList.contains('collapsed'); });
  check('auto-collapse hides the bars when an item is selected', collapsedWhileSelected === true);
  await page.evaluate(function () { setTool('dim'); });
  var collapsedAfterTool = await page.evaluate(function () { return document.body.classList.contains('collapsed'); });
  check('a tool change keeps the bars collapsed (it does not reopen them)', collapsedAfterTool === true, 'collapsed ' + collapsedAfterTool);
  await page.evaluate(function () { endDraft(); settings.autoCollapse = false; setCollapsed(false); });

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failures ? failures + ' tool step check(s) FAILED' : 'all tool step checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
