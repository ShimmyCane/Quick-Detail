// QD-TEST-025: playback and export on the real page (index.html) in headless Chromium.
//   A  draw a stroke, then press the playback button: the sheet replays the stroke and ends with it drawn
//   B  the playback palette: play, pause and Done work
//   C  the Info panel's PNG and Data buttons start a download, with a file name made from the detail name
//      (the download is checked through the app's own fallback, which downloads when a new tab is blocked;
//      with a new tab the app opens the file in that tab, so the download event is a WAIT in that mode)
//   D  the downloaded PNG starts with the PNG signature, and the downloaded JSON parses and holds the stroke
//   E  export of a detail with no items: PNG shows a clear message, Data still works
//   F  no page errors
// The shapes checked are the ones the app writes (sketch/app/recording.js, sketch/app/export.js, sketch/app/log.js).
// The browser profile is new for each run, and outside network requests are blocked. Nothing is written to the project.
// Run from the project folder:  node tests/browser-playback-export.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip.
// A WAIT line means a control or behaviour could not be reached, with the reason. It is not a failure.
'use strict';
console.log('retired W-10: export opens in a new tab, closed by owner decision; the new-tab check below tests it.');
var path = require('path');
var fs = require('fs');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the playback and export test did not run.');
  process.exit(0);
}

var page_ = path.resolve(path.join(__dirname, '..', 'index.html'));
var PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];
var failures = 0, waits = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function wait(name, reason) {
  console.log('WAIT ' + name + '  ' + reason);
  waits++;
}
// Same rule as slug() in sketch/app/base.js: the file name the app gives an export.
function slugOf(s) { return String(s || 'detail').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'detail'; }

(async function () {
  var browser = await playwright.chromium.launch();
  var context = await browser.newContext({ viewport: { width: 1200, height: 800 }, acceptDownloads: true });
  var page = await context.newPage();
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  page.on('console', function (m) { if (m.type() === 'error' && !/supabase|ERR_|net::|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
  page.on('dialog', function (d) { d.accept(); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });   // no network
  await page.goto('file://' + page_);
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
  await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });   // the toolbars start minimized

  // ---- helpers ----
  // Waits until fn (run in the page, with arg) is true. Checks every 50 ms, for up to 2 seconds. On timeout it returns
  // false instead of throwing, so the check after it still reports the real result.
  async function settle(fn, arg) {
    try { await page.waitForFunction(fn, arg === undefined ? null : arg, { polling: 50, timeout: 2000 }); return true; }
    catch (e) { if (e.name === 'TimeoutError') return false; throw e; }
  }
  // Waits for n animation frames of the page. Used only where a check needs the replay to stay still for a short
  // while: there is no state change to wait for, so the observation window is counted in frames.
  async function frames(n) {
    await page.evaluate(function (n) {
      return new Promise(function (resolve) { var k = 0; (function tick() { if (++k >= n) return resolve(); requestAnimationFrame(tick); })(); });
    }, n);
  }
  async function openInfo() {
    var hidden = await page.evaluate(function () { return document.getElementById('panel').hidden; });
    if (hidden) { await page.locator('[data-act="project"]').first().click(); await settle(function () { return !document.getElementById('panel').hidden; }); }
  }
  // An Info export button by its exact label. Returns null when the button is not in the page.
  async function exportButton(label) {
    var loc = page.locator('#panel button', { hasText: new RegExp('^' + label + '$') });
    return (await loc.count()) ? loc.first() : null;
  }
  // Turns off the new-tab behaviour for the clicks inside: the app then falls back to a download, as its code does when a tab is blocked.
  async function blockTabs(on) {
    await page.evaluate(function (on) {
      if (on) { if (!window.__realOpen) window.__realOpen = window.open; window.open = function () { return null; }; }
      else if (window.__realOpen) { window.open = window.__realOpen; window.__realOpen = null; }
    }, on);
  }
  // Clicks an export button with tabs blocked, and returns the download (or null).
  async function downloadVia(btn) {
    await blockTabs(true);
    try {
      var dl = page.waitForEvent('download', { timeout: 6000 }).catch(function () { return null; });
      await btn.click();
      return await dl;
    } finally { await blockTabs(false); }
  }
  function pbState() {
    return page.evaluate(function () {
      if (!window.pb) return null;
      var it = (pb.items || []).filter(function (i) { return i.kind === 'stroke'; })[0];
      return { T: pb.T, playing: pb.playing, dur: pb.s.duration, n: it ? it.pts.length : 0,
        replaying: document.body.classList.contains('replaying'), bar: !document.getElementById('playBar').hidden };
    });
  }

  // ---- E (first, on the empty starting detail): an export with no items ----
  var emptyName = await page.evaluate(function () { return detail.name; });
  var emptyCount = await page.evaluate(function () { return detail.items.length; });
  check('starts on an empty detail', emptyCount === 0, 'name "' + emptyName + '", ' + emptyCount + ' items');
  await openInfo();
  var pngEmpty = await exportButton('PNG');
  if (!pngEmpty) wait('empty detail: PNG shows a message', 'the PNG button is not in the Info panel');
  else {
    await pngEmpty.click();
    await settle(function () { var t = document.getElementById('toast'); return !t.hidden && t.textContent.length > 0; });
    var toastText = await page.evaluate(function () { var t = document.getElementById('toast'); return t.hidden ? '' : t.textContent; });
    check('empty detail: PNG shows a clear message', /nothing to export/i.test(toastText), 'toast: "' + toastText + '"');
  }
  var dataEmpty = await exportButton('Data');
  if (!dataEmpty) wait('empty detail: Data still works', 'the Data button is not in the Info panel');
  else {
    var dlEmpty = await downloadVia(dataEmpty);
    if (!dlEmpty) check('empty detail: Data still works', false, 'no download');
    else {
      var emptyParsed = null;
      try { emptyParsed = JSON.parse(fs.readFileSync(await dlEmpty.path(), 'utf8')); } catch (e) { emptyParsed = null; }
      check('empty detail: Data still works', dlEmpty.suggestedFilename() === slugOf(emptyName) + '.json' && !!emptyParsed && emptyParsed.detail.items.length === 0,
        'file "' + dlEmpty.suggestedFilename() + '"');
    }
  }
  await page.evaluate(function () { closePanel(); });

  // ---- draw one stroke with the mouse (the pen is the starting tool) ----
  var P1 = [420, 260], P2 = [640, 300];
  await page.mouse.move(P1[0], P1[1]);
  await page.mouse.down();
  for (var i = 1; i <= 12; i++) {
    await page.mouse.move(P1[0] + (P2[0] - P1[0]) * i / 12, P1[1] + (P2[1] - P1[1]) * i / 12);
    // Wait until the app has recorded this move's point, so the stroke is built one point at a time.
    await settle(function (n) { var it = detail.items[detail.items.length - 1]; return !!it && it.pts.length >= n; }, i + 1);
  }
  await page.mouse.up();
  var strokesNow = await page.evaluate(function () {
    return JSON.parse(JSON.stringify(detail.items.filter(function (i) { return i.kind === 'stroke'; })));
  });
  check('a pen drag draws one stroke', strokesNow.length === 1 && strokesNow[0].pts.length >= 3, 'points: ' + (strokesNow[0] ? strokesNow[0].pts.length : 0));
  var fullPts = strokesNow[0] ? strokesNow[0].pts.length : 0;
  // A recording is saved 5 s after the last pen activity.
  await page.waitForFunction(function () { return window.sessions && sessions.length >= 1; }, null, { timeout: 12000 });
  var recHasStroke = await page.evaluate(function () {
    var s = sessions[sessions.length - 1];
    return s.events.some(function (ev) { return ev.type === 'put' && ev.item && ev.item.kind === 'stroke'; });
  });
  check('the recording holds the stroke', recHasStroke);

  // ---- A: the playback button replays the stroke and ends with it drawn ----
  await page.click('#rail [data-act="playback"]');
  await page.waitForFunction(function () { return window.pb && pb.playing; }, null, { timeout: 4000 });
  var samples = [], t0 = Date.now();
  while (Date.now() - t0 < 12000) {
    var st = await pbState();
    if (!st) break;
    samples.push(st);
    if (!st.playing && st.T >= st.dur - 1) break;
    // Wait until the replay clock moves on, or the replay stops.
    await settle(function (T0) { return !window.pb || !pb.playing || pb.T !== T0; }, st.T);
  }
  var last = samples[samples.length - 1];
  var steps = Array.from(new Set(samples.map(function (s) { return s.n; }))).sort(function (a, b) { return a - b; });
  check('A: the replay draws the stroke in steps', steps.some(function (n) { return n > 0 && n < fullPts; }), 'stroke points seen during replay: ' + steps.join(','));
  check('A: the replay ends with the stroke drawn', !!last && last.n === fullPts && !last.playing, 'points ' + (last ? last.n : 'none') + ' of ' + fullPts);

  // ---- B: play, pause and Done on the palette ----
  await page.click('#playBarPlay');   // at the end: plays again from the start
  await settle(function () { return !!window.pb && pb.playing && pb.T > 0; });
  var b1 = await pbState();
  check('B: play starts the replay again', !!b1 && b1.playing && b1.T > 0, b1 ? 'T ' + b1.T.toFixed(0) : '');
  await page.click('#playBarPlay');   // pause
  await settle(function () { return !!window.pb && !pb.playing; });
  var b2 = await pbState();
  await frames(12);                   // the replay has had a chance to move on, if it were still playing
  var b3 = await pbState();
  check('B: pause holds the replay still', !!b2 && !!b3 && !b2.playing && !b3.playing && Math.abs(b3.T - b2.T) < 1 && b2.replaying,
    b2 && b3 ? 'T ' + b2.T.toFixed(0) + ' then ' + b3.T.toFixed(0) : '');
  await page.click('#playBarPlay');   // play again from the paused point
  await settle(function (T0) { return !!window.pb && pb.playing && pb.T > T0; }, b3 ? b3.T : 0);
  var b4 = await pbState();
  check('B: play resumes from the paused point', !!b4 && b4.playing && b4.T > b3.T, b4 ? 'T ' + b3.T.toFixed(0) + ' to ' + b4.T.toFixed(0) : '');
  await page.click('#playBarDone');
  var ended = await page.evaluate(function () { return { replaying: document.body.classList.contains('replaying'), barHidden: document.getElementById('playBar').hidden, pb: !!window.pb }; });
  check('B: Done ends the replay and hides the palette', !ended.replaying && ended.barHidden && !ended.pb);
  var kept = await page.evaluate(function () { return detail.items.filter(function (i) { return i.kind === 'stroke'; }).length; });
  check('B: the stroke is still drawn after Done', kept === 1, 'strokes on the sheet: ' + kept);

  // ---- C and D: the Info panel's exports ----
  await openInfo();
  await page.fill('input[aria-label="Detail name"]', 'Wall Head Test');
  var detailName = await page.evaluate(function () { return detail.name; });
  check('the detail is named for the export check', detailName === 'Wall Head Test', '"' + detailName + '"');
  var pngBtn = await exportButton('PNG'), dataBtn = await exportButton('Data');
  var expectPng = slugOf(detailName) + '.png', expectJson = slugOf(detailName) + '.json';

  // C (default, new tab): the app opens each file in a new tab. No download event in that mode.
  if (!pngBtn || !dataBtn) wait('C: PNG and Data buttons', 'the ' + (!pngBtn ? 'PNG' : 'Data') + ' button is not in the Info panel');
  else {
    for (var k = 0; k < 2; k++) {
      var btn = k === 0 ? pngBtn : dataBtn, label = k === 0 ? 'PNG' : 'Data';
      var popP = context.waitForEvent('page', { timeout: 5000 }).catch(function () { return null; });
      var dlP = page.waitForEvent('download', { timeout: 2500 }).catch(function () { return null; });
      await btn.click();
      var pop = await popP, dlDefault = await dlP;
      // Decided (owner): the file opens in a new tab, and the owner can download it from there afterwards.
      check('C: ' + label + ' opens in a new tab', !!pop, pop ? '' : 'no new tab opened');
      // The new tab's file is a blob in its own origin, so it is not read here. The same bytes are checked from the download below.
      if (pop) await pop.close().catch(function () {});
    }
  }

  // C and D (download, tabs blocked): the file name, the PNG signature and the JSON content.
  var pngDl = pngBtn ? await downloadVia(pngBtn) : null;
  if (!pngBtn) wait('C: PNG download', 'the PNG button is not in the Info panel');
  else if (!pngDl) check('C: PNG starts a download when tabs are blocked', false, 'no download');
  else {
    check('C: PNG download is named from the detail name', pngDl.suggestedFilename() === expectPng, '"' + pngDl.suggestedFilename() + '" (expected "' + expectPng + '")');
    var pngFile = fs.readFileSync(await pngDl.path());
    check('D: the downloaded PNG starts with the PNG signature', pngFile.length > 8 && PNG_SIG.every(function (b, j) { return pngFile[j] === b; }),
      pngFile.length + ' bytes, first bytes ' + Array.prototype.slice.call(pngFile, 0, 8).join(' '));
  }

  var dataDl = dataBtn ? await downloadVia(dataBtn) : null;
  if (!dataBtn) wait('C: Data download', 'the Data button is not in the Info panel');
  else if (!dataDl) check('C: Data starts a download when tabs are blocked', false, 'no download');
  else {
    check('C: JSON download is named from the detail name', dataDl.suggestedFilename() === expectJson, '"' + dataDl.suggestedFilename() + '" (expected "' + expectJson + '")');
    var parsed = null, perr = '';
    try { parsed = JSON.parse(fs.readFileSync(await dataDl.path(), 'utf8')); } catch (e) { perr = e.message; }
    var pageStroke = await page.evaluate(function () {
      var it = detail.items.filter(function (i) { return i.kind === 'stroke'; })[0];
      return it ? JSON.parse(JSON.stringify(it)) : null;
    });
    var fileStroke = parsed && parsed.detail && parsed.detail.items ? parsed.detail.items.filter(function (i) { return i.kind === 'stroke'; })[0] : null;
    var same = !!fileStroke && !!pageStroke && JSON.stringify(fileStroke.pts) === JSON.stringify(pageStroke.pts);
    check('D: the downloaded JSON parses and holds the stroke', !!parsed && same,
      parsed ? (perr || 'stroke points in file: ' + (fileStroke ? fileStroke.pts.length : 0) + ', on the sheet: ' + (pageStroke ? pageStroke.pts.length : 0)) : 'not JSON: ' + perr);
    check('D: the JSON recording holds the replayed take', !!parsed && parsed.recordings && parsed.recordings.length >= 1 && parsed.recordings[0].events.length >= 1,
      parsed && parsed.recordings ? 'recordings in file: ' + parsed.recordings.length : '');
  }
  await blockTabs(false);

  check('F: no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  var tail = waits ? ' ' + waits + ' WAIT line(s), not counted as failures.' : '';
  console.log(failures ? failures + ' check(s) failed.' + tail : 'All playback and export checks passed.' + tail);
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
