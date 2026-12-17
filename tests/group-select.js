// Selection in headless Chromium: a left-to-right box picks what is wholly inside, a right-to-left box picks what it touches,
// Group and Ungroup make the grouping persist (picking one member picks the group), Redo is a button beside Undo,
// the microphone shows a dot or a slash, and the eye on the chips row explains the buttons.
// Run from the project folder:  node tests/group-select.js
// Needs Playwright. When it is not installed, the test says so and exits without failing.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the group and select test did not run.');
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
  await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });   // the toolbars start minimized; these checks need them open

  // Waits for a condition in the page: polled every 50 ms, for up to 2 seconds. A wait that times out does not throw;
  // the check after it still runs and reports the failure.
  async function waitFor(fn, arg) {
    try { await page.waitForFunction(fn, arg === undefined ? null : arg, { timeout: 2000, polling: 50 }); } catch (e) { /* the check after this reports it */ }
  }
  // The conditions the page is waited on for. Each runs in the page.
  function gestureIdle() { return !window.active && !window.drawing && !window.marquee && !window.drag && !window.gesture; }
  function allGrouped() { var it = window.__sketch.state().detail.items; return it.length > 0 && it.every(function (i) { return !!i.grp && i.grp === it[0].grp; }); }
  function allUngrouped() { return window.__sketch.state().detail.items.every(function (i) { return !i.grp; }); }
  function groupOfThreePicked() { var g = window.__sketch.state().group; return !!g && g.length === 3; }
  function sixItems() { return window.__sketch.state().detail.items.length === 6; }
  function groupRowShown() { return !!document.querySelector('#chips .chip.eye'); }
  function helpOpen() { var h = document.querySelector('.help-pop'); return !!h && !h.hidden; }
  function undoPanelOpen() { return !document.getElementById('undoMenu').hidden; }

  async function stroke(x0, y0, x1, y1) {
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (var i = 1; i <= 10; i++) await page.mouse.move(x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * i / 10);
    await page.mouse.up();
    await waitFor(gestureIdle);
  }
  async function drag(x0, y0, x1, y1) { await stroke(x0, y0, x1, y1); }
  async function state() {
    return page.evaluate(function () {
      var s = window.__sketch.state();
      return {
        n: s.detail.items.length,
        sel: s.sel && s.sel.id,
        group: s.group ? s.group.slice() : null,
        grps: s.detail.items.map(function (i) { return i.grp || ''; })
      };
    });
  }
  async function chipNamed(text) {
    return page.$('#chips button.chip:not(.eye)[data-t="' + text + '"]');
  }
  async function clickChip(text, done) {
    var ok = await page.evaluate(function (t) {
      var b = [].slice.call(document.querySelectorAll('#chips button')).find(function (x) { return x.textContent.trim() === t; });
      if (b) b.click();
      return !!b;
    }, text);
    if (done) await waitFor(done);
    return ok;
  }

  // Three strokes: A and B on the left, C on the right.
  await stroke(300, 300, 400, 300);   // A
  await stroke(300, 500, 400, 500);   // B
  await stroke(600, 300, 700, 300);   // C
  check('three strokes drawn', (await state()).n === 3);

  await page.keyboard.press('v');   // select mode

  // Left to right: only what is wholly inside. Box 250..450 x 250..350 holds A alone.
  await drag(250, 250, 450, 350);
  var s1 = await state();
  check('left-to-right box picks what is wholly inside', s1.sel !== null && (s1.group === null), 'sel=' + s1.sel);
  await page.keyboard.press('Escape');

  // Left to right over everything: a group of three.
  await drag(250, 250, 750, 550);
  var s2 = await state();
  check('box round all three makes a group of three', s2.group && s2.group.length === 3, 'group=' + (s2.group && s2.group.length));

  // Window that does not wholly contain C: nothing from the right side.
  await page.keyboard.press('Escape');
  await drag(650, 250, 720, 350);   // left to right, C runs 600..700: not wholly inside
  check('left-to-right box does not pick a partly covered item', (await state()).sel === null && (await state()).group === null);

  // Right to left: the same box now picks C, which it only touches.
  await drag(720, 350, 650, 250);
  var s3 = await state();
  check('right-to-left box picks what it touches', s3.sel !== null, 'sel=' + s3.sel);
  await page.keyboard.press('Escape');

  // Group the three, check the group persists, then pick one member and get the whole group.
  await drag(250, 250, 750, 550);
  check('group chip offered for an unlinked group', await clickChip('Group', allGrouped));
  var g1 = await state();
  var gid = g1.grps.filter(Boolean);
  check('grouping gives every member one shared group id', gid.length === 3 && gid.every(function (x) { return x === gid[0]; }), gid.join(','));
  await page.keyboard.press('Escape');
  await page.mouse.click(350, 300);   // tap A
  await waitFor(groupOfThreePicked);
  var g2 = await state();
  check('tapping one member picks the whole group', g2.group && g2.group.length === 3 && g2.sel === null, 'group=' + (g2.group && g2.group.length));

  // Ungroup: the shared id goes away.
  check('ungroup chip offered for a group', await clickChip('Ungroup', allUngrouped));
  var g3 = await state();
  check('ungroup removes the group id from every member', g3.grps.every(function (x) { return !x; }));

  // Redo: holding Undo opens a two-column panel (Undo left, Redo right). After an undo, dragging onto Redo and letting go redoes the ungroup.
  async function holdUndo() {
    var box = await page.$('#undoCorner');
    var r = await box.boundingBox();
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await page.mouse.down();
    await waitFor(undoPanelOpen);   // the panel opens after the hold
  }
  await holdUndo();
  var panel = await page.evaluate(function () {
    var m = document.getElementById('undoMenu'), u = document.getElementById('undoItem'), rd = document.getElementById('redoItem');
    return { open: !m.hidden, undoLeft: u.getBoundingClientRect().left < rd.getBoundingClientRect().left, redoOff: rd.disabled };
  });
  check('holding Undo opens the panel with Undo on the left', panel.open && panel.undoLeft, JSON.stringify(panel));
  check('Redo is off with nothing to redo', panel.redoOff);
  await page.mouse.up();
  await page.keyboard.press('Control+z');
  await waitFor(allGrouped);   // the undo puts the group back
  await holdUndo();
  var target = await page.evaluate(function () { var b = document.getElementById('redoItem').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, off: document.getElementById('redoItem').disabled }; });
  check('Redo is on after an undo', !target.off);
  await page.mouse.move(target.x, target.y, { steps: 5 });
  await page.mouse.up();
  await waitFor(allUngrouped);   // the redo takes the group apart again
  check('dragging onto Redo and letting go redoes the ungroup', (await state()).grps.every(function (x) { return !x; }));

  // Duplicating a group makes its copies a new group, not part of the original.
  await drag(250, 250, 750, 550);
  await clickChip('Group', allGrouped);
  await page.keyboard.press('Escape');
  await page.mouse.click(350, 300);
  await clickChip('Duplicate', sixItems);
  var g4 = await state();
  var uniq = {};
  g4.grps.forEach(function (x) { if (x) uniq[x] = (uniq[x] || 0) + 1; });
  var counts = Object.keys(uniq).map(function (k) { return uniq[k]; }).sort();
  check('a duplicated group makes its own group of three', counts.join(',') === '3,3', 'counts=' + counts.join(','));
  await page.keyboard.press('Escape');

  // The eye: its descriptions show on hover and stay open after a tap.
  await page.mouse.click(350, 300);   // tap a member, the group row appears
  await waitFor(groupRowShown);
  var eyeOpen = await page.evaluate(function () { var h = document.querySelector('.help-pop'); return !!h && !h.hidden; });
  check('the eye is closed to start', !eyeOpen);
  await page.hover('#chips .chip.eye');
  await waitFor(helpOpen);
  var hoverOpen = await page.evaluate(function () { var h = document.querySelector('.help-pop'); return !!h && !h.hidden && /Duplicate/.test(h.textContent) && /Ungroup/.test(h.textContent); });
  check('hovering the eye lists what each button does', hoverOpen);
  await page.mouse.move(5, 790);
  await page.click('#chips .chip.eye');
  await page.mouse.move(5, 790);
  await waitFor(helpOpen);
  var tapOpen = await page.evaluate(function () { var h = document.querySelector('.help-pop'); return !!h && !h.hidden; });
  check('tapping the eye keeps the descriptions open', tapOpen);

  // The microphone: muted shows a slash, on shows a green dot.
  var micMuted = await page.evaluate(function () { var b = document.getElementById('micBtn'); return !!b.querySelector('.slash') && !b.querySelector('.dot'); });
  check('muted microphone shows a slash', micMuted);

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failures ? failures + ' group and select check(s) FAILED' : 'all group and select checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
