// QD-TEST-004: a detail's unknown fields and item keys are kept, not discarded.
//   A  a detail with unknown top-level fields and unknown item keys is stored with all of them,
//   B  it reopens in the app with them,
//   C  one ordinary edit (the text of one note) is saved, and after a reload every unknown field and key is unchanged,
//   D  the JSON parallel written after the edit exists, names the edited text and keeps the unknown item keys (the save is not stopped),
//   E  a detail opened and saved again with no change keeps them,
//   F  no page errors.
// The JSON parallel's top level only copies the fields the app knows (sketch/parallel.js), so the top-level unknown
// fields are reported as info lines, not counted as checks. Their outcome is a roadmap decision (see the ticket).
// The page is reloaded between steps, so nothing is read from memory.
// Each run uses a new browser profile, so no real user document is touched.
// Run from the project folder:  node tests/unknown-fields.js
// Needs Playwright. When it is not installed, the test says so and exits with a skip (the runner counts that as a failure).
'use strict';
var path = require('path');
var playwright;
try { playwright = require('playwright'); } catch (e) {
  console.log('skip: Playwright is not installed, so the unknown fields test did not run.');
  process.exit(0);
}

var page_ = path.resolve(path.join(__dirname, '..', 'index.html'));
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function info(text) { console.log('info ' + text); }

// Wait until the app has started and a detail is open.
async function ready(page) {
  await page.waitForFunction(function () { return window.__started && window.__sketch && window.__sketch.state().detail; }, null, { timeout: 10000 });
}

// The unknown fields this test plants, read back from a stored or opened detail, as plain JSON.
function unknownsOf(d) {
  if (!d) return null;
  var note = (d.items || []).filter(function (i) { return i.kind === 'note'; })[0] || {};
  var stroke = (d.items || []).filter(function (i) { return i.kind === 'stroke'; })[0] || {};
  return {
    futureField: d.futureField === undefined ? 'missing' : d.futureField,
    futureNumber: d.futureNumber === undefined ? 'missing' : d.futureNumber,
    strokeExtra: stroke.extra === undefined ? 'missing' : stroke.extra,
    noteExtra: note.extra === undefined ? 'missing' : note.extra
  };
}

var EXPECTED_UNKNOWNS = { futureField: { note: 'kept' }, futureNumber: 7, strokeExtra: [1, 2, 3], noteExtra: [1, 2, 3] };
var NEW_TEXT = 'Sill checked on site, 2 May';

(async function () {
  var browser = await playwright.chromium.launch();
  var page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  var errors = [];
  page.on('pageerror', function (e) { errors.push(e.message); });
  page.on('dialog', function (d) { d.accept(); });
  await page.route(/^https?:\/\//, function (r) { r.abort(); });
  await page.goto('file://' + page_);
  await ready(page);

  // Write a detail with unknown fields the app does not know, and save it through the app.
  var id = await page.evaluate(async function () {
    var d = newDetail('QD-TEST-004 unknown fields');
    d.tags = ['test'];
    d.rating = 3;
    d.futureField = { note: 'kept' };
    d.futureNumber = 7;
    d.items = [
      { id: 's1', kind: 'stroke', t0: 0, w: 0.02, c: 'ink', pts: [[0, 0, 0.5, 0], [4, 0, 0.5, 16]], extra: [1, 2, 3] },
      { id: 'n1', kind: 'note', text: 'Sill to be checked on site', c: 'ink', at: [1, 2], width: 3, height: null, size: 0.125, justify: 'left',
        leaders: [], extra: [1, 2, 3] }
    ];
    openDetail(d);
    await saveNow();
    return d.id;
  });

  // Reload: read the stored record back from IndexedDB.
  await page.reload();
  await ready(page);
  var stored = await page.evaluate(async function (id) {
    return { d: await SK.DB.get('details', id) };
  }, id);
  var planted = unknownsOf(stored.d);
  var storedOk = JSON.stringify(planted) === JSON.stringify(EXPECTED_UNKNOWNS);
  check('A: the stored record keeps every unknown field and item key', storedOk, JSON.stringify(planted));

  // B: reopen through the app, as a person would, and read the unknowns from the open detail.
  var reopened = await page.evaluate(async function (id) {
    await loadDetails();
    var d = allDetails.filter(function (x) { return x.id === id; })[0];
    if (!d) return null;
    openDetail(d);
    await new Promise(function (r) { setTimeout(r, 200); });
    return JSON.parse(JSON.stringify(detail));
  }, id);
  var openedUnknowns = unknownsOf(reopened);
  check('B: opened in the app, the unknown fields and keys are there', JSON.stringify(openedUnknowns) === JSON.stringify(EXPECTED_UNKNOWNS), JSON.stringify(openedUnknowns));

  // C: one ordinary edit, made through the app: select the note and change its text (selection.js edit()).
  await page.evaluate(function (args) {
    select(args.note);
    edit(function (n) { n.text = args.text; });
  }, { note: 'n1', text: NEW_TEXT });
  await new Promise(function (r) { setTimeout(r, 800); });   // the app saves 400 ms after a change
  await page.reload();
  await ready(page);
  var afterEdit = await page.evaluate(async function (id) {
    return { d: await SK.DB.get('details', id), parallel: await SK.DB.get('parallels', id) };
  }, id);
  var editedNote = (afterEdit.d && afterEdit.d.items || []).filter(function (i) { return i.id === 'n1'; })[0];
  check('C: the edit to the note text is saved', !!editedNote && editedNote.text === NEW_TEXT, editedNote ? editedNote.text : 'no note');
  var editedUnknowns = unknownsOf(afterEdit.d);
  check('C: after the edit and a reload, the unknown fields and keys are unchanged', JSON.stringify(editedUnknowns) === JSON.stringify(EXPECTED_UNKNOWNS), JSON.stringify(editedUnknowns));
  var untouchedOk = !!(afterEdit.d && afterEdit.d.items.length === 2 && afterEdit.d.futureNumber === 7 &&
    JSON.stringify(afterEdit.d.items[0]) === JSON.stringify(stored.d.items[0]));
  check('C: the item that was not edited is unchanged', untouchedOk);

  // D: the JSON parallel written after the edit does not stop the save, names the new text, and keeps the item keys.
  var par = afterEdit.parallel;
  check('D: the JSON parallel is written after the edit', !!(par && par.detailId === id && par.schema));
  var parText = par ? JSON.stringify(par) : '';
  check('D: the parallel names the edited note text', parText.indexOf(NEW_TEXT) >= 0);
  var parItems = par && par.items || [];
  var parKeysOk = parItems.length === 2 && JSON.stringify(parItems[0].extra) === JSON.stringify([1, 2, 3]) &&
    JSON.stringify(parItems[1].extra) === JSON.stringify([1, 2, 3]);
  check('D: the parallel keeps the unknown item keys', parKeysOk);
  info('D: the parallel top level holds: ' + (par ? Object.keys(par).join(', ') : 'nothing') +
    '; its detail block holds: ' + (par && par.detail ? Object.keys(par.detail).join(', ') : 'nothing') +
    '; futureField in parallel: ' + (par && (par.futureField !== undefined || (par.detail && par.detail.futureField !== undefined)) ? 'yes' : 'no') +
    '; futureNumber in parallel: ' + (par && (par.futureNumber !== undefined || (par.detail && par.detail.futureNumber !== undefined)) ? 'yes' : 'no'));

  // E: open the detail again and save it with no change at all; the unknowns must still be there after a reload.
  var afterEditUnknownsJSON = JSON.stringify(editedUnknowns);
  var afterEditItemsJSON = JSON.stringify(afterEdit.d.items);
  await page.evaluate(async function (id) {
    await loadDetails();
    var d = allDetails.filter(function (x) { return x.id === id; })[0];
    openDetail(d);
    await new Promise(function (r) { setTimeout(r, 200); });
    await saveNow();
  }, id);
  await page.reload();
  await ready(page);
  var noEdit = await page.evaluate(async function (id) {
    return { d: await SK.DB.get('details', id) };
  }, id);
  check('E: a save with no change keeps the unknown fields and keys',
    JSON.stringify(unknownsOf(noEdit.d)) === afterEditUnknownsJSON, JSON.stringify(unknownsOf(noEdit.d)));
  check('E: a save with no change keeps the items unchanged', JSON.stringify(noEdit.d.items) === afterEditItemsJSON);

  check('F: no page errors during the run', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(failures ? failures + ' check(s) failed' : 'all unknown fields checks passed');
  process.exit(failures ? 1 : 0);
})().catch(function (e) { console.log('FAIL unknown fields test stopped: ' + (e && e.message)); process.exit(1); });
