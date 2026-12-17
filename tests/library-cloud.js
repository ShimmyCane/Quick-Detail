// Library and cloud in headless Chromium, with the cloud stubbed (no network):
//   - a press on a card opens it, even when the press is slow, unless the press really flipped the card,
//   - the Cloud button's dot: green signed in, orange a problem, grey signed out,
//   - a local card shows a green mark once uploaded, and an orange one once changed since.
// Run from the project folder:  node tests/library-cloud.js
// Needs Playwright. When it is not installed, the test says so and exits without failing.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the library and cloud test did not run.');
  process.exit(0);
}

var page_ = path.resolve(path.join(__dirname, '..', 'index.html'));
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

// Waits until a condition in the page holds, checking every 50 ms for up to 2 s. It never throws:
// the check after it still decides ok or FAIL, so a condition that never holds still fails that check.
async function until(page, fn, arg) {
  await page.waitForFunction(fn, arg === undefined ? null : arg, { timeout: 2000, polling: 50 }).catch(function () {});
}

(async function () {
  var browser = await playwright.chromium.launch();
  var page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  page.on('dialog', function (d) { d.accept(); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });
  await page.goto('file://' + page_);
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
  await page.evaluate(function () { if (window.setCollapsed) setCollapsed(false); });   // the toolbars start minimized; these checks need them open

  // A cloud with one signed-in user and one detail that has three strokes, so its card can flip.
  await page.evaluate(function () {
    var items = [
      { id: 'a1', kind: 'stroke', c: 'ink', w: 'w2', pts: [[0, 0], [4, 0], [4, 3]] },
      { id: 'a2', kind: 'stroke', c: 'ink', w: 'w2', pts: [[0, 5], [4, 5]] },
      { id: 'a3', kind: 'stroke', c: 'ink', w: 'w2', pts: [[0, 9], [4, 9]] }
    ];
    window.__rows = [{ id: 'cloud-1', local_id: 'cd1', name: 'Cloud wall', scale: SK.DEFAULT_SCALE, tags: ['wall'], items: items, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), metadata: {} }];
    SK.Cloud.ready = function () { return true; };
    SK.Cloud.session = function () { return Promise.resolve({ user: { email: 'stub' } }); };
    SK.Cloud.details = function () { return Promise.resolve(window.__rows); };
    SK.Cloud.init = function () { return {}; };
  });
  await page.evaluate(function () { checkCloudLink(); });
  await until(page, function () { var d = document.querySelector('#libViews .cloud-dot'); return !!d && d.className.indexOf('ok') >= 0; });
  check('signed in: the Cloud dot is green', (await page.$eval('#libViews .cloud-dot', function (d) { return d.className; })).indexOf('ok') >= 0);

  function cardShown(name) {
    return [].some.call(document.querySelectorAll('#libBody .lib-card b'), function (b) { return b.textContent.indexOf(name) >= 0; });
  }
  // mode 'slow': release once the card has started to flip (past the flip threshold, before a frame change).
  // mode 'hold': release once the flip has moved on to a second frame (the label changes).
  async function pressCard(name, mode) {
    if (!(await page.isVisible('#libPage'))) {
      await page.click('#rail [data-act="library"]');
      await until(page, function () { return !document.getElementById('libPage').hidden; });
    }
    await page.click('#libPage [data-view="cloud"]');
    await until(page, cardShown, name);
    var card = await page.$('#libBody .lib-card:has(b:has-text("' + name + '"))');
    var bb = await card.boundingBox();
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.evaluate(function () { window.__firstFlipLabel = undefined; });
    await page.mouse.down();
    if (mode === 'hold') {
      await until(page, function () {
        var l = document.querySelector('.lib-card.flipping .flip-label');
        if (!l) return false;
        if (window.__firstFlipLabel === undefined) window.__firstFlipLabel = l.textContent;
        return l.textContent !== window.__firstFlipLabel;
      });
    } else {
      await until(page, function () { return !!document.querySelector('.lib-card.flipping'); });
    }
    await page.mouse.up();
    await until(page, function () { return !document.querySelector('.lib-card.flipping'); });   // the release has ended any flip
    return page.$('.info-title');
  }

  // A plain, slower press (300 ms, past the flip threshold) still opens the card.
  var popupSlow = await pressCard('Cloud wall', 'slow');
  check('a slow press on a card opens it', !!popupSlow);
  await page.evaluate(function () { document.querySelectorAll('.pop-back').forEach(function (e) { e.remove(); }); });
  await until(page, function () { return !document.querySelector('.pop-back'); });

  // A long hold does flip the card, and the release does not open it.
  var popupHold = await pressCard('Cloud wall', 'hold');
  check('a long hold flips the card and does not open it', !popupHold);
  await page.evaluate(function () { document.querySelectorAll('.pop-back').forEach(function (e) { e.remove(); }); });
  await until(page, function () { return !document.querySelector('.pop-back'); });

  // Signed out: grey. Library unavailable: orange.
  await page.evaluate(function () { SK.Cloud.session = function () { return Promise.resolve(null); }; checkCloudLink(); });
  await until(page, function () { var d = document.querySelector('#libViews .cloud-dot'); return !!d && d.className.indexOf('off') >= 0; });
  check('signed out: the Cloud dot is grey', (await page.$eval('#libViews .cloud-dot', function (d) { return d.className; })).indexOf('off') >= 0);
  await page.evaluate(function () { SK.Cloud.ready = function () { return false; }; checkCloudLink(); });
  await until(page, function () { var d = document.querySelector('#libViews .cloud-dot'); return !!d && d.className.indexOf('warn') >= 0; });
  check('library unavailable: the Cloud dot is orange', (await page.$eval('#libViews .cloud-dot', function (d) { return d.className; })).indexOf('warn') >= 0);

  // Upload marks on the local card: green once uploaded, orange once changed since.
  await page.evaluate(function () { SK.Cloud.ready = function () { return true; }; SK.Cloud.session = function () { return Promise.resolve({ user: { email: 'stub' } }); }; });
  await page.evaluate(function () { markUploaded(detail); });
  if (!(await page.isVisible('#libPage'))) {
    await page.click('#rail [data-act="library"]');
    await until(page, function () { return !document.getElementById('libPage').hidden; });
  }
  await page.click('#libPage [data-view="local"]');
  await until(page, function () { return !!document.querySelector('#libBody .lib-card .up-dot'); });
  var greenMark = await page.evaluate(function () { var d = document.querySelector('#libBody .lib-card .up-dot'); return d ? d.className : ''; });
  check('an uploaded local card shows a green mark', greenMark.indexOf('ok') >= 0, greenMark);
  await page.evaluate(function () { return SK.DB.put('details', Object.assign({}, detail, { modified: Date.now() + 5000 })); });
  await page.click('#libPage [data-view="cloud"]');
  await page.click('#libPage [data-view="local"]');
  await until(page, function () { var d = document.querySelector('#libBody .lib-card .up-dot'); return !!d && d.className.indexOf('changed') >= 0; });
  var orangeMark = await page.evaluate(function () { var d = document.querySelector('#libBody .lib-card .up-dot'); return d ? d.className : ''; });
  check('a card changed since upload shows an orange mark', orangeMark.indexOf('changed') >= 0, orangeMark);

  check('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failures ? failures + ' library and cloud check(s) FAILED' : 'all library and cloud checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
