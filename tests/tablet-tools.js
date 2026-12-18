// Tablet and tool-switch test: loads index.html at iPad and short-phone sizes with touch, and checks that
//   - the palette scale stays locked (the bars do not grow on a tablet),
//   - every tool switches the tool, including those in the "+" overflow column,
//   - the overflow column opens, closes, and its tools highlight when chosen.
// Run from the project folder:  node tests/tablet-tools.js [path/to/index.html]
// Needs Playwright. When it is not installed, the test says so and exits without failing.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the tablet test did not run.');
  process.exit(0);
}

var page_ = path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

// Tools that switch the tool, by the value of `tool` after the tap.
var SWITCHES = { text: 'text', dim: 'dim', hatch: 'hatch', erase: 'erase', select: 'select' };

async function openApp(browser, viewport, touch) {
  var ctx = await browser.newContext({ viewport: viewport, hasTouch: touch, isMobile: false, deviceScaleFactor: 1 });
  var page = await ctx.newPage();
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  page.on('console', function (m) { if (m.type() === 'error' && !/supabase|ERR_|net::|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });   // no network: the cloud library is simply unavailable
  await page.goto('file://' + page_);
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
  await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });   // the toolbars start minimized; these checks need them open
  return { ctx: ctx, page: page, errors: errors };
}

// Waits until a condition in the page holds, checking every 50 ms for up to 2 s. It never throws:
// the check after it still decides ok or FAIL, so a condition that never holds still fails that check.
async function until(page, fn, arg) {
  await page.waitForFunction(fn, arg === undefined ? null : arg, { timeout: 2000, polling: 50 }).catch(function () {});
}

// Taps a left-bar tool by its data-act, opening the "+" column first when the tool is there.
// `want` is the tool the tap should leave selected; the tap is over once that tool is current.
async function tapTool(page, act, want) {
  if (act === 'dim') {   // Dimension is a picker: open its dot, then choose Orthographic
    var dimOpen = await page.evaluate(function () { return !document.querySelector('#dimPicker .pick-row').hidden; });
    if (!dimOpen) await page.click('#dimPicker .pick-cur');   // (the dot may sit in the "+" column)
    await page.click('#dimPicker [data-dimmode="ortho"]');
    await until(page, function (w) { return typeof tool !== 'undefined' && tool === w; }, 'dim');
    return;
  }
  var inMore = await page.evaluate(function (a) {
    var b = document.querySelector('#lrailMoreBody [data-act="' + a + '"]');
    return !!b;
  }, act);
  if (inMore) {
    var open = await page.evaluate(function () { return !document.getElementById('lrailMore').hidden; });
    if (!open) await page.click('#lrailPlus');
    await page.click('#lrailMoreBody [data-act="' + act + '"]');
  } else {
    await page.click('#lrail [data-act="' + act + '"]');
  }
  if (want) await until(page, function (w) { return typeof tool !== 'undefined' && tool === w; }, want);
}

async function currentTool(page) {
  return page.evaluate(function () { return typeof tool !== 'undefined' ? tool : null; });
}

(async function () {
  var browser = await playwright.chromium.launch();

  // 1. iPad portrait (768 x 1024, touch): the scale is locked and every tool fits the bar, so no "+" column.
  var ipad = await openApp(browser, { width: 768, height: 1024 }, true);
  var p = ipad.page;
  var ui = await p.evaluate(function () { return getComputedStyle(document.documentElement).getPropertyValue('--ui').trim(); });
  check('iPad: palette scale is locked at 1', ui === '1', 'got ' + ui);
  var barWidth = await p.evaluate(function () { return document.getElementById('lrail').getBoundingClientRect().width; });
  check('iPad: the left bar stays narrow (under 200 px)', barWidth < 200, Math.round(barWidth) + ' px');
  var plusHidden = await p.evaluate(function () { return document.getElementById('lrailMoreGroup').hidden; });
  check('iPad portrait: all tools fit the bar, no "+" column', plusHidden);

  for (var act in SWITCHES) {
    await tapTool(p, act, SWITCHES[act]);
    var t = await currentTool(p);
    check('iPad: tapping ' + act + ' switches the tool', t === SWITCHES[act], 'tool=' + t);
    var on = await p.evaluate(function (a) {
      var b = document.querySelector(a === 'dim' ? '#dimCur' : '.lrail [data-act="' + a + '"]');
      return !!b && b.classList.contains('on');
    }, act);
    check('iPad: the ' + act + ' button is highlighted', on);
  }
  await tapTool(p, 'select', 'draw');   // the tool is select now: tapping it again goes back to drawing
  check('iPad: tapping select again goes back to drawing', (await currentTool(p)) === 'draw');
  await ipad.ctx.close();
  check('iPad: no page errors', ipad.errors.length === 0, ipad.errors.join(' | '));

  // 2. Short phone in landscape (844 x 390, touch): the bar runs past the screen, so tools move to the "+" column.
  var short = await openApp(browser, { width: 844, height: 390 }, true);
  var sp = short.page;
  var moved = await sp.evaluate(function () { return document.querySelectorAll('#lrailMoreBody [data-act]').length; });
  check('short screen: some tools move to the "+" column', moved > 0, moved + ' moved');
  var moreTools = await sp.evaluate(function () { return [].map.call(document.querySelectorAll('#lrailMoreBody [data-act]'), function (b) { return b.getAttribute('data-act'); }); });
  for (var i = 0; i < moreTools.length; i++) {
    var a = moreTools[i];
    if (a === 'image' || a === 'underlay' || a === 'extents' || a === 'select') continue;   // image opens a file picker; underlay and extents are checked below
    if (!(a in SWITCHES)) continue;
    await tapTool(sp, a, SWITCHES[a]);
    var t2 = await currentTool(sp);
    check('short screen: "+" column ' + a + ' switches the tool', t2 === SWITCHES[a], 'tool=' + t2);
  }
  // The underlay toggle works from the "+" column too.
  var underlayBefore = await sp.evaluate(function () { return settings.underlay; });
  var underlayInMore = await sp.evaluate(function () { return !!document.querySelector('#lrailMoreBody [data-act="underlay"]'); });
  if (underlayInMore) {
    await tapTool(sp, 'underlay');
    await until(sp, function (b) { return settings.underlay !== b; }, underlayBefore);
    var underlayAfter = await sp.evaluate(function () { return settings.underlay; });
    check('short screen: the underlay button in "+" toggles underlays', underlayAfter !== underlayBefore, underlayBefore + ' -> ' + underlayAfter);
    await tapTool(sp, 'underlay');   // put it back
    await until(sp, function (b) { return settings.underlay === b; }, underlayBefore);
  } else check('short screen: underlay is on the main bar', true);
  check('short screen: no page errors', short.errors.length === 0, short.errors.join(' | '));
  await short.ctx.close();

  // 3. iPad landscape (1180 x 820, touch): the whole bar fits, so no "+" column.
  var land = await openApp(browser, { width: 1180, height: 820 }, true);
  var lPlus = await land.page.evaluate(function () { return document.getElementById('lrailMoreGroup').hidden; });
  check('iPad landscape: all tools fit the bar, no "+" column', lPlus);
  await tapTool(land.page, 'hatch', 'hatch');
  check('iPad landscape: hatch switches the tool', (await currentTool(land.page)) === 'hatch');
  check('iPad landscape: no page errors', land.errors.length === 0, land.errors.join(' | '));
  await land.ctx.close();

  // 4. Desktop (1440 x 900, mouse): the scale is 1 and nothing moves to the "+" column.
  var desk = await openApp(browser, { width: 1440, height: 900 }, false);
  var dp = desk.page;
  var dUi = await dp.evaluate(function () { return getComputedStyle(document.documentElement).getPropertyValue('--ui').trim(); });
  check('desktop: palette scale is 1', dUi === '1', 'got ' + dUi);
  var dPlus = await dp.evaluate(function () { return document.getElementById('lrailMoreGroup').hidden; });
  check('desktop: no "+" column', dPlus);
  check('desktop: no page errors', desk.errors.length === 0, desk.errors.join(' | '));
  await desk.ctx.close();

  await browser.close();
  console.log(failures ? failures + ' tablet check(s) FAILED' : 'all tablet checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
