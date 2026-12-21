// Settings → Storage and "This device", on the real page (index.html).
//   A  the Storage section has a "Purge other branches" and a "Purge all history" button
//   B  "Purge other branches" shows its confirm card (a count and a size in MB), Cancel has focus, and Cancel keeps every detail
//   C  "Purge all history" shows its confirm card, and Cancel keeps every saved copy (parallel) and take
//   D  the "This device" name keeps a new label after a reload
//   E  no page errors
// Run from the project folder:  node tests/browser-storage-settings.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip. Nothing is written to the project.
// The test seeds its own records (a branch, a take, saved copies and an orphan take) in its own browser context, so the
// purge cards have something to count. Nothing is deleted: every purge is cancelled.
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the storage settings test did not run.');
  process.exit(0);
}

var page_ = path.resolve(path.join(__dirname, '..', 'index.html'));
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

(async function () {
  var browser = await playwright.chromium.launch();
  var context = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  var page = await context.newPage();
  var errors = [];
  page.on('pageerror', function (e) { errors.push('pageerror: ' + e.message); });
  page.on('console', function (m) {
    if (m.type() === 'error' && !/supabase|ERR_|net::|Failed to load resource/i.test(m.text())) errors.push('console: ' + m.text());
  });
  page.on('dialog', function (d) { d.accept(); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });   // no network
  await page.goto('file://' + page_);
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 15000 });

  // Seed: a branch of the open detail (with a take and a saved copy), a saved copy of the open detail, and an orphan take.
  var seeded = await page.evaluate(async function () {
    var d0 = window.__sketch.state().detail.id;
    var now = Date.now();
    var branch = { id: 'sbt-branch', name: 'Branch A', scale: detail.scale, tags: [], items: [], parentId: d0,
      schema: 'quick-detail/detail-1', created: now - 2000, modified: now - 2000, rating: 1 };
    await SK.DB.put('details', branch);
    await SK.DB.put('sessions', { id: 'sbt-take', detailId: 'sbt-branch', name: 'take', events: [], commands: [], speech: [], scenes: [], created: now - 2000 });
    await SK.DB.put('sessions', { id: 'sbt-orphan', detailId: 'sbt-gone', name: 'orphan', events: [], commands: [], speech: [], scenes: [], created: now - 3000 });
    await SK.DB.put('parallels', { detailId: 'sbt-branch', items: [], commands: [] }, 'sbt-branch');
    await SK.DB.put('parallels', { detailId: d0, items: [], commands: [] }, d0);
    return d0;
  });

  await page.reload();
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 15000 });
  var openId = await page.evaluate(function () { return window.__sketch.state().detail.id; });
  check('seeded: the seeded detail is the one open after reload', openId === seeded, openId);

  async function openSettings() {
    // The rail starts minimized, so its Settings button is hidden: open the panel directly, as browser-phase4-export does.
    await page.evaluate(function () { openPanel('settings'); });
    await page.waitForFunction(function () {
      return document.getElementById('panelTitle') && document.getElementById('panelTitle').textContent === 'Settings' &&
        document.querySelectorAll('#panelBody button').length > 0;
    }, null, { timeout: 10000 });
  }
  function storageState() {
    return page.evaluate(async function () {
      var details = await SK.DB.all('details');
      var sessions = await SK.DB.all('sessions');
      var parallels = await SK.DB.all('parallels');
      return {
        details: details.map(function (d) { return d.id; }).sort().join(','),
        sessions: sessions.map(function (s) { return s.id; }).sort().join(','),
        parallelCount: parallels.length
      };
    });
  }
  async function cancelCard() {
    await page.evaluate(function () {
      var c = Array.prototype.filter.call(document.querySelectorAll('.pop-card .row .btn'), function (b) { return b.textContent.trim() === 'Cancel'; })[0];
      c.click();
    });
    await page.waitForFunction(function () { return !document.querySelector('.pop-card'); }, null, { timeout: 10000 });
  }

  await openSettings();

  // A. the Storage section and its buttons
  var storage = await page.evaluate(function () {
    var h = Array.prototype.filter.call(document.querySelectorAll('#panelBody h3'), function (x) { return x.textContent.trim() === 'Storage'; })[0];
    if (!h) return null;
    var btns = Array.prototype.map.call(h.parentNode.querySelectorAll('button'), function (b) { return b.textContent.trim(); });
    return btns;
  });
  check('A: the Storage section exists', !!storage, storage ? '' : 'no Storage heading in Settings');
  var branchBtn = storage && storage.filter(function (t) { return /^Purge other branches/.test(t); })[0];
  var historyBtn = storage && storage.filter(function (t) { return /^Purge all history/.test(t); })[0];
  check('A: the Storage section has "Purge other branches"', !!branchBtn, branchBtn || JSON.stringify(storage));
  check('A: the Storage section has "Purge all history"', !!historyBtn, historyBtn || JSON.stringify(storage));

  // Clicks a Storage purge button. The page either opens the confirm card or says why it could not (a toast).
  async function clickPurge(label) {
    await page.evaluate(function (re) {
      var b = Array.prototype.filter.call(document.querySelectorAll('#panelBody button'), function (x) { return new RegExp(re).test(x.textContent.trim()); })[0];
      b.click();
    }, label);
    await page.waitForFunction(function () {
      var t = document.getElementById('toast');
      return !!document.querySelector('.pop-card') || (!!t && !t.hidden && t.textContent.length > 0);
    }, null, { timeout: 10000 });
    return page.evaluate(function () {
      var c = document.querySelector('.pop-card'), t = document.getElementById('toast');
      return { card: c ? c.innerText : null, toast: t && !t.hidden ? t.textContent : '' };
    });
  }
  function said(r) { return r.card ? '' : 'no confirm card; the page said: "' + r.toast + '"'; }

  // B. Purge other branches: confirm card, Cancel focused, nothing removed
  var beforeB = await storageState();
  var rB = await clickPurge('^Purge other branches');
  check('B: the branch confirm card names the count', !!rB.card && /Removes 1 branch\b/.test(rB.card) && /Branch A/.test(rB.card),
    rB.card ? rB.card.replace(/\n+/g, ' | ').slice(0, 200) : said(rB));
  check('B: the branch confirm card gives a size in MB', !!rB.card && /about \d+\.\d MB/.test(rB.card), said(rB));
  if (rB.card) {
    var focused = await page.evaluate(function () {
      var a = document.activeElement;
      return { text: a && a.textContent.trim(), inCard: !!(a && a.closest && a.closest('.pop-card')) };
    });
    check('B: the Cancel button has focus', focused.text === 'Cancel' && focused.inCard, JSON.stringify(focused));
    await cancelCard();
  }
  var afterB = await storageState();
  check('B: Cancel keeps every stored detail', !!rB.card && beforeB.details === afterB.details && beforeB.details.indexOf('sbt-branch') >= 0,
    'before ' + beforeB.details + ' / after ' + afterB.details + (rB.card ? '' : ' (no card was opened)'));
  check('B: Cancel keeps the takes', !!rB.card && beforeB.sessions === afterB.sessions);

  // C. Purge all history: confirm card, Cancel keeps the saved copies and takes
  var beforeC = await storageState();
  var rC = await clickPurge('^Purge all history');
  check('C: the history confirm card shows its saved copies and size', !!rC.card && /Removes 2 saved copies of history/.test(rC.card) && /\d+\.\d MB/.test(rC.card),
    rC.card ? rC.card.replace(/\n+/g, ' | ').slice(0, 200) : said(rC));
  if (rC.card) await cancelCard();
  var afterC = await storageState();
  check('C: Cancel keeps every saved copy (parallel)', !!rC.card && beforeC.parallelCount === afterC.parallelCount && beforeC.parallelCount === 2,
    'before ' + beforeC.parallelCount + ' / after ' + afterC.parallelCount + (rC.card ? '' : ' (no card was opened)'));
  check('C: Cancel keeps every take', !!rC.card && beforeC.sessions === afterC.sessions);

  // D. This device: a new name is kept after a reload
  var deviceInput = page.locator('#panelBody input[aria-label="This device name"]');
  await deviceInput.fill('Test bench');
  await deviceInput.press('Tab');   // leaving the field fires change
  await page.waitForFunction(function () { return window.localStorage.getItem('qd.deviceLabel') === 'Test bench'; }, null, { timeout: 10000 });
  await page.reload();
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 15000 });
  await openSettings();
  var shown = await page.locator('#panelBody input[aria-label="This device name"]').inputValue();
  check('D: the This device name field shows the new label after a reload', shown === 'Test bench', JSON.stringify(shown));

  // E. no page errors at any point
  check('E: no page errors or console errors', errors.length === 0, errors.slice(0, 3).join(' | '));

  await browser.close();
  console.log(failures ? failures + ' failed' : 'all passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.log('FAIL browser-storage-settings: ' + e.message); process.exit(1); });
