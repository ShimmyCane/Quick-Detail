// QD-TEST-022: note text and dimensions, in the real page (index.html) in headless Chromium.
//   A  typing a note's text shows that text on the sheet, and it is kept after undo and redo
//   B  a dimension drawn between two clicked points shows a number that matches the distance in inches at the current scale
//   C  changing the dimension rounding in Settings changes the number's text
//   D  no page errors
// The text on the sheet is read from the same primitives the sheet paints (SK.itemPrims, sketch/annot.js).
// The browser profile is new for each run, and outside network requests are blocked.
// Run from the project folder:  node tests/browser-text-dims.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip.
// A WAIT line means a control could not be reached (for example a button is missing). It is not a failure.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the browser text and dimensions test did not run.');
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
// Collapses runs of spaces, so wrapped lines compare with the typed text.
function oneLine(s) { return String(s).replace(/\s+/g, ' ').trim(); }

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
  // The text lines the sheet paints for one item.
  async function sheetLines(id) {
    return page.evaluate(function (id) {
      var it = detail.items.filter(function (i) { return i.id === id; })[0];
      if (!it) return null;
      return SK.itemPrims(it, ac()).filter(function (p) { return p.k === 'text'; }).map(function (p) { return p.text; });
    }, id);
  }
  // What a dimension shows and where it is, in screen pixels and inches at the current zoom.
  async function dimInfo(id) {
    return page.evaluate(function (id) {
      var it = detail.items.filter(function (i) { return i.id === id; })[0];
      if (!it) return null;
      var texts = SK.itemPrims(it, ac()).filter(function (p) { return p.k === 'text'; }).map(function (p) { return p.text; });
      return {
        measure: SK.dimMeasure(it),
        p1Screen: SK.toScreen(view, it.p1),
        p2Screen: SK.toScreen(view, it.p2),
        texts: texts,
        parsed: texts.length ? SK.parseLength(texts[0]) : null,
        roundTo: settings.roundTo,
        zoom: view.z,
        scale: detail.scale
      };
    }, id);
  }
  // Waits until fn (run in the page, with arg) is true. Checks every 50 ms, for up to 2 seconds. On timeout it returns
  // false instead of throwing, so the check after it still reports the real result.
  async function settle(fn, arg) {
    try { await page.waitForFunction(fn, arg === undefined ? null : arg, { polling: 50, timeout: 2000 }); return true; }
    catch (e) { if (e.name === 'TimeoutError') return false; throw e; }
  }
  // Presses a left-bar tool button, then waits for that tool to be active. Returns 'ok', 'missing' or 'hidden'.
  async function pressTool(act) {
    var loc = page.locator('.lrail [data-act="' + act + '"]').first();
    if (!(await loc.count())) return 'missing';
    if (!(await loc.isVisible())) return 'hidden';
    await loc.click({ timeout: 3000 });
    await settle(function (a) { return tool === a; }, act);
    return 'ok';
  }

  // ---- A: typed note text shows on the sheet, and is kept after undo and redo ----
  await page.keyboard.press('Escape');
  var caps = await page.evaluate(function () { return settings.caps; });
  var typed = 'Test note 22';
  var wantSheet = oneLine(caps ? typed.toUpperCase() : typed);
  var beforeNote = await items();
  var noteTool = await pressTool('text');
  var note = null;
  if (noteTool !== 'ok') {
    wait('typed note text shows on the sheet', 'the note (text) button is ' + (noteTool === 'missing' ? 'not in the page' : 'hidden'));
  } else {
    await page.mouse.click(700, 430);            // arrow point
    await settle(function () { return draft && draft.tool === 'text' && draft.step === 1; });
    await page.mouse.click(760, 470);           // where the text starts
    await page.waitForSelector('#editor:not([hidden])', { timeout: 3000 });
    await settle(function () { return document.activeElement === document.getElementById('editor'); });   // focus is set a moment after the editor shows
    await page.keyboard.type(typed);
    await page.keyboard.press('Control+Enter');
    await settle(function (n) { return detail.items.length === n; }, beforeNote.length + 1);
    var afterNote = await items();
    note = afterNote.slice(beforeNote.length).filter(function (i) { return i.kind === 'note'; })[0] || null;
    check('typing a note adds a note with that text', afterNote.length === beforeNote.length + 1 && !!note && note.text === typed,
      note ? 'stored text "' + note.text + '"' : 'no note added');

    if (note) {
      var shownNow = oneLine((await sheetLines(note.id)).join(' '));
      check('the note text shows on the sheet', shownNow === wantSheet, 'sheet reads "' + shownNow + '"');

      var undoLoc = page.locator('#undoCorner');
      if (!(await undoLoc.count())) {
        wait('note text is kept after undo and redo', 'the undo button (#undoCorner) is not in the page');
      } else {
        await undoLoc.click({ timeout: 3000 });
        await settle(function (id) { return !detail.items.some(function (i) { return i.id === id; }); }, note.id);
        var afterUndo = await items();
        check('undo removes the note from the sheet', !afterUndo.some(function (i) { return i.id === note.id; }), 'items now ' + afterUndo.length);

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
        await settle(function (a) { return detail.items.some(function (i) { return i.id === a.id && i.text === a.text; }); }, { id: note.id, text: typed });
        var afterRedo = await items();
        var back = afterRedo.filter(function (i) { return i.id === note.id; })[0];
        var backSheet = back ? oneLine((await sheetLines(back.id)).join(' ')) : '';
        check('redo brings the note back, and its text is on the sheet again',
          !!back && back.text === typed && backSheet === wantSheet,
          back ? 'stored text "' + back.text + '", sheet reads "' + backSheet + '"' : 'note not back');
      }
    }
  }

  // ---- B: a dimension between two clicked points shows the distance in inches ----
  await page.keyboard.press('Escape');
  if (!(await page.locator('#dimCur').count())) {
    wait('dimension between two clicks shows its distance', 'the dimension picker (#dimCur) is not in the page');
  } else {
    await page.click('#dimCur', { timeout: 3000 });
    await page.click('#dimPicker [data-dimmode="aligned"]', { timeout: 3000 });
    await settle(function () { return tool === 'dim'; });
    var dimNow = await activeTool();
    check('dimension picker makes the dimension tool active', dimNow === 'dim', 'active tool is "' + dimNow + '"');

    var z = await page.evaluate(function () { return view.z; });
    var P1 = [400, 330];
    var P2 = [P1[0] + Math.round(3.3 * z), P1[1]];          // about 3.3 inches at the current zoom
    var L = [(P1[0] + P2[0]) / 2, P1[1] - 50];             // where the dimension line goes
    var beforeDim = await items();
    await page.mouse.click(P1[0], P1[1]);
    await settle(function () { return draft && draft.tool === 'dim' && draft.pts.length === 1; });
    await page.mouse.click(P2[0], P2[1]);
    await settle(function () { return draft && draft.tool === 'dim' && draft.placing === true; });
    await page.mouse.click(L[0], L[1]);
    await settle(function (n) { return detail.items.length === n; }, beforeDim.length + 1);
    var afterDim = await items();
    var dim = afterDim.slice(beforeDim.length).filter(function (i) { return i.kind === 'dim'; })[0] || null;
    check('two clicks and a placing click add one dimension', afterDim.length === beforeDim.length + 1 && !!dim && dim.mode === 'aligned',
      'new kinds: ' + afterDim.slice(beforeDim.length).map(function (i) { return i.kind; }).join(','));

    if (dim) {
      var info = await dimInfo(dim.id);
      var clickInches = Math.hypot(P2[0] - P1[0], P2[1] - P1[1]) / info.zoom;
      var pointsOk = Math.hypot(info.p1Screen[0] - P1[0], info.p1Screen[1] - P1[1]) <= 1.5 && Math.hypot(info.p2Screen[0] - P2[0], info.p2Screen[1] - P2[1]) <= 1.5;
      check('the dimension points are the two clicked points', pointsOk,
        'first at ' + info.p1Screen.map(function (n) { return n.toFixed(1); }).join(',') + ', second at ' + info.p2Screen.map(function (n) { return n.toFixed(1); }).join(','));
      check('the dimension measures the clicked distance in inches', Math.abs(info.measure - clickInches) <= 1.5 / info.zoom + 1e-9,
        'measured ' + info.measure.toFixed(4) + ' in, clicked ' + clickInches.toFixed(4) + ' in, scale "' + info.scale + '", zoom ' + info.zoom.toFixed(2) + ' px per inch');
      var halfStep = info.roundTo / 2 + 1e-9;
      check('the number on the sheet matches the distance to the rounding step',
        info.texts.length === 1 && info.parsed != null && Math.abs(info.parsed - info.measure) <= halfStep,
        'sheet reads "' + (info.texts[0] || '') + '" (' + (info.parsed == null ? 'not read' : info.parsed.toFixed(4) + ' in') + '), rounded to ' + info.roundTo.toFixed(4) + ' in');

      // ---- C: changing the rounding in Settings changes the number's text ----
      var before = info.texts[0];
      if (!(await page.locator('.rail [data-act="settings"]').count())) {
        wait('changing the rounding changes the number', 'the Settings button (.rail [data-act="settings"]) is not in the page');
      } else {
        await page.click('.rail [data-act="settings"]', { timeout: 3000 });
        var roundSel = page.locator('#panelBody label', { hasText: 'Round to' }).locator('select');
        await roundSel.first().waitFor({ state: 'attached', timeout: 2000 }).catch(function () { /* not there: the count below reports it */ });
        if (!(await roundSel.count())) {
          wait('changing the rounding changes the number', 'the Round to control in Settings > Dimensions is not in the page');
        } else {
          await roundSel.selectOption('0.5');
          await settle(function (a) {
            var it = detail.items.filter(function (i) { return i.id === a.id; })[0];
            var t = it ? SK.itemPrims(it, ac()).filter(function (p) { return p.k === 'text'; }).map(function (p) { return p.text; }) : [];
            return settings.roundTo === 0.5 && t[0] !== a.before;
          }, { id: dim.id, before: before });
          var after = await dimInfo(dim.id);
          check('changing Round to 1/2" changes the number on the sheet', after.roundTo === 0.5 && after.texts[0] !== before,
            '"' + before + '" becomes "' + (after.texts[0] || '') + '"');
          check('the new number matches the distance to 1/2"', after.parsed != null && Math.abs(after.parsed - after.measure) <= 0.25 + 1e-9,
            after.parsed == null ? 'not read' : 'reads ' + after.parsed.toFixed(4) + ' in, measured ' + after.measure.toFixed(4) + ' in');
        }
      }
    }
  }

  // ---- D: no page errors ----
  check('no page errors', errors.length === 0, errors.join(' | '));
  var final = await items();
  console.log('final: ' + final.length + ' items: ' + final.map(function (i) { return i.kind; }).join(','));
  await browser.close();
  var tail = waits ? ', ' + waits + ' waiting (WAIT)' : '';
  console.log((failures ? failures + ' failed' : 'all passed') + tail);
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
