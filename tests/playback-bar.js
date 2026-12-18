// The Playback button (lower right) and its palette (upper left) in headless Chromium: the button plays the latest
// recording without opening the right panel, pan and zoom keep the replay going, Fit All frames it, Done ends it,
// and the next Playback resumes where it was left.
// Run from the project folder:  node tests/playback-bar.js
// Needs Playwright. When it is not installed, the test says so and exits without failing.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the playback bar test did not run.');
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

  // A recording of three seconds: one stroke drawn, then a second, so the replay has something to move through.
  await page.evaluate(function () {
    var s = {
      id: 'rec-test', created: Date.now(), duration: 3000, scale: detail.scale || 1, audio: null, audioOffset: 0,
      base: [], speech: [],
      events: [
        { t: 100, type: 'put', item: { id: 'a', kind: 'stroke', t0: 100, w: 0.1, pts: [[0, 0, 0.5, 0], [40, 30, 0.5, 900]] } },
        { t: 1800, type: 'put', item: { id: 'b', kind: 'stroke', t0: 1800, w: 0.1, pts: [[10, 60, 0.5, 0], [60, 10, 0.5, 900]] } }
      ]
    };
    sessions.push(s);
  });

  // Waits for a condition in the page, polling every 50 ms, for up to 2 seconds. If it never comes true the wait
  // gives up quietly, so the check after it runs and reports the real value.
  function waitUntil(fn, arg) {
    return page.waitForFunction(fn, arg, { timeout: 2000, polling: 50 }).catch(function () {});
  }
  // Waits for the browser to paint one frame, so a click or wheel event has been handled before the page is read.
  function nextFrame() {
    return page.evaluate(function () { return new Promise(function (r) { requestAnimationFrame(function () { r(); }); }); });
  }

  function state() {
    return page.evaluate(function () {
      return {
        replaying: document.body.classList.contains('replaying'),
        bar: !document.getElementById('playBar').hidden,
        panelOpen: !document.getElementById('panel').hidden,
        playing: !!(window.pb && pb.playing),
        T: window.pb ? pb.T : -1,
        view: { x: view.x, y: view.y, z: view.z }
      };
    });
  }

  // 1. The lower-right button starts the replay: the palette shows, the right panel does not open.
  await page.click('#rail [data-act="playback"]');
  var s1 = await state();
  check('playback button: the replay opens', s1.replaying && s1.bar, JSON.stringify(s1));
  check('playback button: the right panel stays shut', !s1.panelOpen);
  check('playback button: it plays straight away', s1.playing);

  // 2. Pan and zoom keep the replay going.
  await page.waitForFunction(function () { return pb.T > 200; }, null, { timeout: 4000 });
  var before = await state();
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, 120);
  await waitUntil(function (y) { return view.y !== y; }, before.view.y);
  var panned = await state();
  check('pan: wheel moves the view and the replay goes on', panned.view.y !== before.view.y && panned.replaying && panned.playing, 'y ' + before.view.y.toFixed(2) + ' -> ' + panned.view.y.toFixed(2));
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -120);
  await page.keyboard.up('Control');
  await waitUntil(function (z) { return view.z !== z; }, panned.view.z);
  var zoomed = await state();
  check('zoom: ctrl+wheel changes the zoom and the replay goes on', zoomed.view.z !== panned.view.z && zoomed.replaying && zoomed.bar, 'z ' + panned.view.z.toFixed(3) + ' -> ' + zoomed.view.z.toFixed(3));

  // 3. A tap on the sheet does not end it either.
  await page.mouse.click(600, 400);
  await nextFrame();
  check('tap on the sheet: still replaying', (await state()).replaying);

  // 4. Zoom extents frames the recording and stays in the replay.
  await page.evaluate(function () { setCollapsed(false); view.z = view.z * 4; redraw(); });   // the left bar shows when toolbars are open
  await page.click('.lrail [data-act="extents"]');
  var ext = await page.evaluate(function () { return { replaying: document.body.classList.contains('replaying'), z: view.z }; });
  check('fit all: frames the replay and stays in it', ext.replaying && ext.z < 4 * before.view.z, JSON.stringify(ext));

  // 5. Pause, then Done (the palette) ends the replay and puts the view back.
  await page.click('#playBarPlay');
  await waitUntil(function () { return !(window.pb && pb.playing); });
  await page.click('#playBarDone');
  var s5 = await state();
  check('done: the replay ends and the palette hides', !s5.replaying && !s5.bar);
  var resumeAt = await page.evaluate(function () { return replayPos['rec-test']; });
  check('done: remembers where it was left', typeof resumeAt === 'number' && resumeAt > 200, 'at ' + resumeAt);

  // 6. Playback again resumes from there, not from the start.
  await page.click('#rail [data-act="playback"]');
  var s6 = await state();
  check('resume: the next playback starts where it was left', s6.replaying && s6.T >= resumeAt - 5 && s6.T < resumeAt + 300, 'T ' + s6.T.toFixed(0) + ' vs ' + resumeAt.toFixed(0));
  await page.click('#rail [data-act="playback"]');   // a second tap ends it, as Done does
  check('second tap on playback ends it', !(await state()).replaying);

  // 7. Without any recording the button says so and does nothing.
  await page.evaluate(function () { sessions.length = 0; });
  await page.click('#rail [data-act="playback"]');
  check('no recording: nothing opens', !(await state()).replaying);

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failures ? failures + ' check(s) failed.' : 'All playback bar checks passed.');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
