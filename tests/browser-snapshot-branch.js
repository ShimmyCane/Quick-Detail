// QD-TEST-024: snapshot and branch workflow, in the real page (index.html) in headless Chromium.
//   A  each press of the scene button (a snapshot) adds a scene, and the Log shows one card per scene
//      with the sheet of that moment
//   B  restoring an earlier snapshot brings back its drawing, and the other snapshots read the same as before
//   C  a branch made from a step starts with that step's drawing, as a new line
//   D  drawing on the branch does not change the main line
//   E  switching between the main line and the branch shows each one's own drawing
//   F  the branch keeps its parent and its fork step, in the data and in the Log's address
//   G  the lane view (viewer.html) shows the branch under the main line
//   H  no page errors
// Drawings are read from the app's data (detail.items, the saved records, the scenes from SK.segment and SK.stateAt),
// never from pixels. A snapshot is a scene: its sheet is SK.stateAt at the scene's end.
// The browser profile is new for each run, and outside network requests are blocked.
// Run from the project folder:  node tests/browser-snapshot-branch.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip.
// A WAIT line means a control or workflow is not reachable in the page, with the reason. It is not a failure.
// The delete-branch action is not used here: branches are never deleted (owner decision, 17 Dec).
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the browser snapshot and branch test did not run.');
  process.exit(0);
}

var page_ = path.resolve(path.join(__dirname, '..', 'index.html'));
var viewer_ = path.resolve(path.join(__dirname, '..', 'viewer.html'));
var failures = 0, waits = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function wait(name, reason) {
  console.log('WAIT ' + name + '  ' + reason);
  waits++;
}
function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
// Waits until a condition holds in the page, checking every 50 ms for up to 2 s. It never throws:
// the check after it still decides ok or FAIL, so a condition that never holds still fails that check.
async function until(page, fn, arg) {
  await page.waitForFunction(fn, arg === undefined ? null : arg, { timeout: 2000, polling: 50 }).catch(function () {});
}

// Mouse drags with the pen (the default tool). Each drag makes one stroke.
var S1_FROM = [420, 260], S1_TO = [640, 300];
var S2_FROM = [420, 400], S2_TO = [640, 440];
var S3_FROM = [420, 540], S3_TO = [640, 580];
var S4_FROM = [420, 660], S4_TO = [640, 700];

(async function () {
  var browser = await playwright.chromium.launch();
  var context = await browser.newContext({ viewport: { width: 1200, height: 800 } });   // one profile for both pages
  var page = await context.newPage();
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  page.on('console', function (m) { if (m.type() === 'error' && !/supabase|ERR_|net::|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
  page.on('dialog', function (d) { d.accept(); });   // the Restore confirmation
  await page.route(/^https?:\/\//, function (r) { r.abort(); });   // no network
  await page.goto('file://' + page_);
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
  await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });   // the toolbars start minimized
  check('app starts', true);

  // ---- helpers: read the app's data ----

  // The open detail and its sheet.
  function sheetNow() {
    return page.evaluate(function () {
      var d = window.__sketch.state().detail;
      return { detailId: d.id, parentId: d.parentId || null, fork: d.fork || null,
        ids: d.items.map(function (i) { return i.id; }), json: JSON.stringify(d.items) };
    });
  }
  // The open recording's snapshots: for each scene, the sheet at the scene's end, plus the recording's own counts.
  function snapshotsNow() {
    return page.evaluate(function () {
      var s = window.__sketch.state();
      var rec = s.sessions[0];
      if (!rec) return null;
      return {
        recordings: s.sessions.length,
        marks: rec.events.filter(function (ev) { return ev.type === 'mark'; }).length,
        events: JSON.stringify(rec.events),
        scenes: SK.segment(rec).map(function (m) {
          var items = SK.stateAt(rec, m.end);
          return { ids: items.map(function (i) { return i.id; }), json: JSON.stringify(items) };
        })
      };
    });
  }
  // A detail as it is saved in the database.
  function storedDetail(id) {
    return page.evaluate(function (id) {
      return SK.DB.get('details', id).then(function (d) {
        return d ? { parentId: d.parentId || null, fork: d.fork || null, ids: d.items.map(function (i) { return i.id; }), json: JSON.stringify(d.items) } : null;
      });
    }, id);
  }
  // The recordings of a detail as they are saved in the database.
  function storedRecordings(id) {
    return page.evaluate(function (id) {
      return SK.DB.sessionsOf(id).then(function (list) {
        return JSON.stringify(list.map(function (s) { return { id: s.id, events: s.events }; }));
      });
    }, id);
  }
  // Mouse drag with the pen: one stroke. Waits until the stroke is on the sheet.
  async function drag(from, to) {
    var before = await page.evaluate(function () { return window.__sketch.state().detail.items.length; });
    await page.mouse.move(from[0], from[1]);
    await page.mouse.down();
    for (var i = 1; i <= 12; i++) await page.mouse.move(from[0] + (to[0] - from[0]) * i / 12, from[1] + (to[1] - from[1]) * i / 12);
    await page.mouse.up();
    await until(page, function (n) { return window.__sketch.state().detail.items.length > n; }, before);
  }
  // A tap on the scene button: a new scene, which is a snapshot. Waits until the 400 ms flash is over.
  async function tapScene() {
    await page.click('#sceneBtn', { timeout: 3000 });
    await until(page, function () { return document.getElementById('flash').hidden; });
  }
  // Holding the scene button stops the recording at the app's hold time, then waits until it is saved.
  async function holdSceneToStop() {
    var box = await page.locator('#sceneBtn').boundingBox();
    var savedBefore = await page.evaluate(function () { return window.__sketch.state().sessions.length; });
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await until(page, function () { return !window.__sketch.state().take; });   // the app stops the take on its hold time
    await page.mouse.up();
    await page.waitForFunction(function () { return !window.__sketch.state().take; }, null, { timeout: 5000 });
    await until(page, function (n) { return window.__sketch.state().sessions.length > n; }, savedBefore);
  }
  async function openLog() {
    await page.click('[data-act="log"]', { timeout: 3000 });
    await page.waitForSelector('#log:not([hidden])', { timeout: 3000 });
    await page.waitForSelector('#logStrip .track.current', { timeout: 3000 });
  }
  // Waits until the open detail's saved copy matches the sheet on screen (the app saves 400 ms after a change).
  async function saveLanded() {
    var id = (await sheetNow()).detailId;
    await until(page, function (x) {
      var d = window.__sketch.state().detail;
      if (d.id !== x) return false;
      var live = JSON.stringify(d.items);
      return SK.DB.get('details', x).then(function (s) { return !!s && JSON.stringify(s.items) === live; }, function () { return false; });
    }, id);
  }
  function laneHead(id) { return '#logStrip section.track[data-lane="' + id + '"] header.track-head'; }
  function sceneCard(n) { return page.locator('#logStrip .track.current .card[data-step="' + n + '"]'); }

  // ---- A: snapshots (scene button) ----

  var mainId = (await sheetNow()).detailId;
  await drag(S1_FROM, S1_TO);
  var s1 = (await sheetNow()).ids.slice(-1)[0];
  await tapScene();   // snapshot 1
  var atSnap1 = (await sheetNow()).ids;
  await drag(S2_FROM, S2_TO);
  var s2 = (await sheetNow()).ids.slice(-1)[0];
  await tapScene();   // snapshot 2
  var atSnap2 = (await sheetNow()).ids;
  await drag(S3_FROM, S3_TO);
  var s3 = (await sheetNow()).ids.slice(-1)[0];
  await holdSceneToStop();   // the recording is saved with its three scenes
  await page.waitForFunction(function () { return window.__sketch.state().sessions.length === 1; }, null, { timeout: 5000 });

  var snaps = await snapshotsNow();
  check('three strokes, two scene presses: the recording has 2 marks and 3 scenes',
    snaps.marks === 2 && snaps.scenes.length === 3, 'marks ' + snaps.marks + ', scenes ' + snaps.scenes.length);
  check('each snapshot holds the sheet at its moment',
    same(snaps.scenes[0].ids, [s1]) && same(snaps.scenes[1].ids, [s1, s2]) && same(snaps.scenes[2].ids, [s1, s2, s3]),
    'scene ids: ' + snaps.scenes.map(function (s) { return s.ids.length; }).join(', ') + ' items');
  check('the scene counter shows 3 scenes', (await page.textContent('#sceneCount')).trim() === '3', 'counter reads "' + (await page.textContent('#sceneCount')).trim() + '"');

  await openLog();
  var cards = await page.locator('#logStrip .track.current .card').count();
  check('making a snapshot records a card in the Log: one card per scene', cards === 3, 'cards: ' + cards);
  var steps = await page.locator('#logStrip .track.current .card').evaluateAll(function (cs) { return cs.map(function (c) { return c.getAttribute('data-step'); }).join(','); });
  check('the cards are numbered 1, 2, 3', steps === '1,2,3', 'steps: ' + steps);

  // ---- B: restore an earlier snapshot ----

  var beforeRestore = snaps;
  var storedRecsBefore = await storedRecordings(mainId);
  if (!(await sceneCard(1).count())) {
    wait('restoring snapshot 1 brings back its drawing', 'no scene card 1 in the Log');
  } else {
    await sceneCard(1).click();
    await sceneCard(1).locator('button.chip', { hasText: 'Restore' }).click();
    await until(page, function (json) { return JSON.stringify(window.__sketch.state().detail.items) === json; }, beforeRestore.scenes[0].json);
    var restored = await sheetNow();
    check('restoring snapshot 1 brings back its drawing', same(restored.ids, beforeRestore.scenes[0].ids) && restored.json === beforeRestore.scenes[0].json,
      'sheet now has ' + restored.ids.length + ' item(s)');
    var afterRestore = await snapshotsNow();
    check('the other snapshots still read the same after a restore',
      same(afterRestore.scenes, beforeRestore.scenes) && afterRestore.recordings === beforeRestore.recordings && afterRestore.events === beforeRestore.events,
      'scenes ' + afterRestore.scenes.length + ', recordings ' + afterRestore.recordings);
    await saveLanded();
    check('the saved recording is unchanged after a restore', (await storedRecordings(mainId)) === storedRecsBefore);
    check('the Log still shows a card for every snapshot', (await page.locator('#logStrip .track.current .card').count()) === 3);
  }

  // ---- C: branch from a step ----

  var mainStoredAfterRestore = await storedDetail(mainId);
  if (!(await sceneCard(2).count())) {
    wait('a branch made from step 2 starts with that step drawing', 'no scene card 2 in the Log');
  } else {
    await sceneCard(2).click();
    await sceneCard(2).locator('button.chip', { hasText: 'Branch' }).click();
    await page.waitForFunction(function (id) { return window.__sketch.state().detail.id !== id; }, mainId, { timeout: 5000 });
  }
  var branch = await sheetNow();
  var branchId = branch.detailId;
  check('the branch is a new line, opened on its own detail', branchId !== mainId && !!branchId);
  check('a branch made from step 2 starts with that step drawing',
    same(branch.ids, beforeRestore.scenes[1].ids) && branch.json === beforeRestore.scenes[1].json,
    'branch items: ' + branch.ids.length);
  await saveLanded();
  var storedBranch = await storedDetail(branchId);
  check('the saved branch holds the same starting drawing', !!storedBranch && same(storedBranch.ids, beforeRestore.scenes[1].ids));

  // ---- D: drawing on the branch leaves the main line alone ----

  var mainBeforeD = await storedDetail(mainId);
  var mainRecsBeforeD = await storedRecordings(mainId);
  await drag(S4_FROM, S4_TO);
  var onBranch = await sheetNow();
  var s4 = onBranch.ids.slice(-1)[0];
  check('drawing on the branch adds a stroke to the branch', onBranch.detailId === branchId && onBranch.ids.length === 3 && same(onBranch.ids.slice(0, 2), beforeRestore.scenes[1].ids),
    'branch items: ' + onBranch.ids.length);
  await holdSceneToStop();
  await saveLanded();
  var mainAfterD = await storedDetail(mainId);
  check('drawing on the branch does not change the main line drawing', mainAfterD.json === mainBeforeD.json && mainAfterD.ids.indexOf(s4) < 0,
    'main items: ' + mainAfterD.ids.length);
  check('drawing on the branch does not change the main line recordings', (await storedRecordings(mainId)) === mainRecsBeforeD);

  // ---- E: switch between the main line and the branch ----

  await openLog();
  var bothLanes = await page.waitForFunction(function (ids) {
    return ids.every(function (id) { return document.querySelector('#logStrip section.track[data-lane="' + id + '"]'); });
  }, [mainId, branchId], { timeout: 5000 }).then(function () { return true; }, function () { return false; });
  check('the Log lists the main line and the branch as two tracks', bothLanes);
  // Opens a track by its header, and waits until that detail is the open one. False when it cannot be done.
  async function openTrack(id, name) {
    try {
      await page.click(laneHead(id), { timeout: 3000 });
      await page.waitForFunction(function (x) { return window.__sketch.state().detail.id === x; }, id, { timeout: 5000 });
      return true;
    } catch (e) {
      check(name, false, 'the track could not be opened: ' + String(e.message).split('\n')[0]);
      return false;
    }
  }
  if (bothLanes && await openTrack(mainId, 'switching to the main line shows its own drawing')) {
    var onMain = await sheetNow();
    check('switching to the main line shows its own drawing',
      onMain.detailId === mainId && onMain.json === mainAfterD.json && same(onMain.ids, mainBeforeD.ids),
      'main items: ' + onMain.ids.length);
    if (await openTrack(branchId, 'switching to the branch shows its own drawing, with the stroke drawn on it')) {
      var backOnBranch = await sheetNow();
      check('switching to the branch shows its own drawing, with the stroke drawn on it',
        backOnBranch.detailId === branchId && same(backOnBranch.ids, onBranch.ids) && backOnBranch.json === onBranch.json,
        'branch items: ' + backOnBranch.ids.length);
    }
    if (await openTrack(mainId, 'switching back to the main line still shows the main drawing')) {
      var againMain = await sheetNow();
      check('switching back to the main line still shows the main drawing', same(againMain.ids, onMain.ids) && againMain.json === onMain.json);
    }
  }

  // ---- F: the branch keeps its parent ----

  check('the branch keeps its parent (the main line)', !!storedBranch && storedBranch.parentId === mainId, 'parentId ' + (storedBranch && storedBranch.parentId));
  check('the branch keeps its fork step (scene 2)', !!storedBranch && !!storedBranch.fork && storedBranch.fork.step === 2,
    'fork ' + JSON.stringify(storedBranch && storedBranch.fork));
  var logLane = await page.locator('#logStrip section.track[data-lane="' + branchId + '"]').evaluate(function (s) {
    return { parent: s.getAttribute('data-parent'), fork: s.getAttribute('data-fork'), addr: s.querySelector('.addr') ? s.querySelector('.addr').textContent : '' };
  });
  check('the Log shows the branch under its parent, as 0.2', logLane.parent === mainId && logLane.fork === '2' && logLane.addr === '0.2',
    'parent ' + (logLane.parent === mainId ? 'main' : logLane.parent) + ', fork ' + logLane.fork + ', address ' + logLane.addr);

  // ---- G: the lane view in viewer.html ----

  var vp = await context.newPage();
  vp.on('pageerror', function (e) { errors.push('viewer: ' + e.message); });
  await vp.route(/^https?:\/\//, function (r) { r.abort(); });
  await vp.goto('file://' + viewer_ + '#' + encodeURIComponent(mainId));
  var viewerLoaded = await vp.waitForFunction(function () { return document.querySelectorAll('#vMain section.track').length >= 1; }, null, { timeout: 8000 }).then(function () { return true; }, function () { return false; });
  if (!viewerLoaded) {
    wait('the lane view shows the main line as 0 and the branch under it as 0.2', 'viewer.html listed no lanes for this detail, so it could not be read here');
  } else {
    var lanes = await vp.evaluate(function () {
      return Array.prototype.map.call(document.querySelectorAll('#vMain section.track'), function (s) {
        return { lane: s.getAttribute('data-lane'), parent: s.getAttribute('data-parent'), addr: (s.querySelector('.addr') || {}).textContent || '' };
      });
    });
    var mainLane = lanes.filter(function (l) { return l.lane === mainId; })[0];
    var branchLane = lanes.filter(function (l) { return l.lane === branchId; })[0];
    check('the lane view shows the main line as 0 and the branch under it as 0.2',
      !!mainLane && mainLane.addr === '0' && !!branchLane && branchLane.parent === mainId && branchLane.addr === '0.2',
      'lanes: ' + lanes.map(function (l) { return l.addr; }).join(', '));
  }
  await vp.close();

  // ---- H: no page errors ----

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  var tail = waits ? ', ' + waits + ' waiting (WAIT)' : '';
  console.log((failures ? failures + ' failed' : 'all passed') + tail);
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
