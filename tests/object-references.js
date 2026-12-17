// Node tests for object references: a block is a copy of another detail (its source), and the copy stays correct.
// Covers: a block drawn on the sheet at its place, a source embedded once in a saved version, a source inside a
// source, a missing source left out and reported, a cycle that stops and is reported, changed and missing sources
// flagged, and the references kept through a save and a read back.
// Run from the project folder:  node tests/object-references.js
// A line starting with WAIT is a result the owner must decide (the app is not wrong by a small fix). It is not a failure.
// Browser-only parts (not run here): the sheet's placeholder box and underlay drawing (sketch/app/canvas.js), the
// saved-version list and "Restore the copy here" button (sketch/viewer.js), the cloud upload of a version
// (sketch/viewer.js), and the IndexedDB records of details (SK.DB). The reasons are in docs/tickets/QD-TEST-017.md.
'use strict';
require('../sketch/core.js');
require('../sketch/units.js');
require('../sketch/annot.js');
require('../sketch/blocks.js');
require('../sketch/versions.js');
var fs = require('fs');
var path = require('path');
var SK = globalThis.SK;
var failures = 0;
var waits = 0;
var passes = 0;

// ok: the check passed. Otherwise it is a WAIT when a reason is given (the owner decides), else a FAIL.
function check(name, ok, info, waitReason) {
  if (ok) { passes++; console.log('ok   ' + name + (info ? '  ' + info : '')); return; }
  if (waitReason) { waits++; console.log('WAIT ' + name + '  ' + waitReason); return; }
  failures++;
  console.log('FAIL ' + name + (info ? '  ' + info : ''));
}
function near(a, b) { return Math.abs(a - b) < 1e-9; }

// Fixtures. A line is a stroke; a block points at a source detail, at a place on the sheet.
function line(id, x0, y0, x1, y1) { return { id: id, kind: 'stroke', w: 0.1, pts: [[x0, y0, 0.5, 0], [x1, y1, 0.5, 100]] }; }
function block(id, sourceId, x, y, extra) { return Object.assign({ id: id, kind: 'block', sourceId: sourceId, at: [x, y] }, extra || {}); }
function detail(id, items, extra) { return Object.assign({ id: id, name: 'Detail ' + id, items: items, created: 10, modified: 10 }, extra || {}); }

// A lookup over a set of details. It counts its calls and throws past a limit, so a loop fails the test instead of hanging it.
var LOOKUP_LIMIT = 10000;
function library(byId) {
  var calls = 0;
  var f = function (id) {
    calls++;
    if (calls > LOOKUP_LIMIT) throw new Error('more than ' + LOOKUP_LIMIT + ' lookups: a loop');
    return byId[id] || null;
  };
  f.count = function () { return calls; };
  return f;
}
// Runs fn; returns { ok, value } or { ok: false, error } so a thrown loop guard becomes a failed check.
function runs(fn) {
  try { return { ok: true, value: fn() }; } catch (e) { return { ok: false, error: e.message }; }
}
function keysOf(obj) { return Object.keys(obj).sort().join(','); }
function json(v) { return JSON.stringify(v); }

// ---------------- A. a block shows its source on the sheet, moved by the block's position ----------------
var frame = detail('frame', [line('f1', 0, 0, 2, 0), line('f2', 0, 0, 0, 1)]);
var libA = library({ frame: frame });

var shown = SK.flattenItems([block('x', 'frame', 5, 3)], libA);
check('A1 a block shows the source lines, moved by the block position',
  shown.length === 2 && near(shown[0].pts[0][0], 5) && near(shown[0].pts[0][1], 3) && near(shown[0].pts[1][0], 7) && near(shown[0].pts[1][1], 3) &&
  near(shown[1].pts[1][0], 5) && near(shown[1].pts[1][1], 4), json(shown.map(function (s) { return s.pts; })));
check('A2 showing a block does not move the source itself', frame.items[0].pts[0][0] === 0 && frame.items[0].pts[0][1] === 0);
var twice = SK.flattenItems([block('x', 'frame', 5, 3), block('y', 'frame', 20, 3)], libA);
check('A3 two blocks of one source show it twice, each at its own place',
  twice.length === 4 && near(twice[2].pts[0][0], 20) && near(twice[2].pts[0][1], 3) && near(twice[0].pts[0][0], 5));

// ---------------- B. a source used by two blocks is embedded once ----------------
var libB = library({ S: detail('S', [line('s1', 0, 0, 1, 0)]), W: detail('W', [block('ws', 'S', 1, 1)]) });
var embedsB1 = SK.embedsOf([block('a', 'S', 0, 0), block('b', 'S', 3, 0), block('c', 'S', 6, 0)], libB);
check('B1 a source used by three blocks is embedded once', keysOf(embedsB1) === 'S', keysOf(embedsB1));
var embedsB2 = SK.embedsOf([block('a', 'S', 0, 0), block('w', 'W', 2, 2)], libB);
check('B2 a source used directly and through another source is embedded once', keysOf(embedsB2) === 'S,W' && embedsB2.S.items.length === 1, keysOf(embedsB2));
check('B3 the embedded copy holds the source items, as they were', json(embedsB2.S.items) === json(libB('S').items));

// ---------------- C. a source inside a source is embedded too ----------------
var libC = library({
  frame: detail('frame', [line('f1', 0, 0, 2, 0)]),
  wall: detail('wall', [line('w1', 0, 0, 0, 2), block('wb', 'frame', 2, 1)]),
  house: detail('house', [block('hb', 'wall', 10, 0)])
});
var embedsC = SK.embedsOf([block('h', 'house', 0, 0)], libC);
check('C1 a source inside a source is embedded', keysOf(embedsC) === 'frame,house,wall', keysOf(embedsC));
var libD = library({
  d0: detail('d0', [line('z', 0, 0, 1, 1)]),
  d1: detail('d1', [block('c1', 'd0', 0, 0)]),
  d2: detail('d2', [block('c2', 'd1', 0, 0)]),
  d3: detail('d3', [block('c3', 'd2', 0, 0)])
});
check('C2 a source four levels down is embedded', keysOf(SK.embedsOf([block('top', 'd3', 0, 0)], libD)) === 'd0,d1,d2,d3');
var copyC = SK.embedsOf([block('h', 'house', 0, 0)], libC).wall;
check('C3 the copy of the inner source keeps its block reference', copyC.items[1].kind === 'block' && copyC.items[1].sourceId === 'frame');

// ---------------- D. a block whose source is missing is left out and reported, never guessed ----------------
var libM = library({ frame: frame, wall: detail('wall', [line('w1', 0, 0, 0, 2), block('gb', 'gone', 1, 1)]) });
var orphan = block('o', 'gone', 0, 0);
var embedsD1 = runs(function () { return SK.embedsOf([orphan], libM); });
check('D1 a block with a missing source adds no embedded copy', embedsD1.ok && keysOf(embedsD1.value) === '', embedsD1.ok ? keysOf(embedsD1.value) : embedsD1.error);
var drawnD2 = SK.flattenItems([orphan], libM);
check('D2 a block with a missing source draws nothing, not a guessed copy', drawnD2.length === 0, 'items drawn: ' + drawnD2.length);
var reportedD3 = SK.missingBlocks([orphan, block('ok', 'frame', 0, 0)], libM);
check('D3 the missing block is reported (the sheet shows its placeholder)', reportedD3.length === 1 && reportedD3[0].id === 'o', 'reported: ' + reportedD3.length);
var embedsD4 = SK.embedsOf([block('wb', 'wall', 0, 0)], libM);
check('D4 a source that holds a missing source keeps its own copy and leaves the missing one out', keysOf(embedsD4) === 'wall', keysOf(embedsD4));
var drawnD5 = SK.flattenItems([block('wb', 'wall', 0, 0)], libM);
check('D5 a source with a missing inner block draws only its own lines', drawnD5.length === 1 && drawnD5[0].id === 'w1', 'items drawn: ' + drawnD5.length);

// ---------------- E. a cycle does not loop forever, and is reported ----------------
var cycleItems = { A: detail('A', [line('a1', 0, 0, 1, 0), block('ab', 'B', 1, 0)]), B: detail('B', [line('b1', 0, 0, 0, 1), block('ba', 'A', 2, 0)]) };
var libE = library(cycleItems);
var drawnE1 = runs(function () { return SK.flattenItems([block('host', 'A', 0, 0)], libE); });
check('E1 flattening a cycle stops', drawnE1.ok && libE.count() < LOOKUP_LIMIT, drawnE1.ok ? 'lookups: ' + libE.count() : drawnE1.error);
check('E1b flattening a cycle draws each line once, through the loop', drawnE1.ok && drawnE1.value.length === 2, drawnE1.ok ? 'items drawn: ' + drawnE1.value.length : '');
var libE2 = library(cycleItems);
var embedsE2 = runs(function () { return SK.embedsOf([block('host', 'A', 0, 0)], libE2); });
check('E2 saving a cycle stops and keeps each source once', embedsE2.ok && keysOf(embedsE2.value) === 'A,B' && libE2.count() < LOOKUP_LIMIT, embedsE2.ok ? keysOf(embedsE2.value) + ' lookups: ' + libE2.count() : embedsE2.error);
var depthE3 = runs(function () { return SK.nestingOf([block('host', 'A', 0, 0)], library(cycleItems)); });
check('E3 the depth of a cycle is a finite number', depthE3.ok && depthE3.value === 2, depthE3.ok ? 'depth ' + depthE3.value : depthE3.error);
var refuseE4 = SK.blockRefusal('B', cycleItems.B.items, 'A', library(cycleItems));
check('E4 adding a block that would close a loop is refused, with the reason', /loop/.test(refuseE4 || ''), refuseE4 || 'not refused');
// Nothing in the app reports a loop that is already in stored data: the functions above return quietly.
var quietLog = [];
var logSaved = { log: console.log, warn: console.warn, error: console.error };
console.log = console.warn = console.error = function () { quietLog.push([].join.call(arguments, ' ')); };
try { runs(function () { return SK.flattenItems([block('host', 'A', 0, 0)], library(cycleItems)); }); runs(function () { return SK.embedsOf([block('host', 'A', 0, 0)], library(cycleItems)); }); }
finally { console.log = logSaved.log; console.warn = logSaved.warn; console.error = logSaved.error; }
check('E5 a loop already in stored data is reported to the user', quietLog.length > 0, 'messages: ' + quietLog.length,
  'No code reports a loop found in stored data: flattenItems (sketch/blocks.js) and embedsOf (sketch/versions.js) drop it silently. Showing it needs a new message, which is a product choice for the owner.');

// ---------------- F. a changed source is flagged, an unchanged one is not ----------------
var libF = library({ S: detail('S', [line('s1', 0, 0, 1, 0)], { modified: 100 }), T: detail('T', [line('t1', 0, 0, 0, 1)], { modified: 50 }) });
var embedsF = SK.embedsOf([block('a', 'S', 0, 0), block('b', 'T', 0, 0)], libF);
check('F1 nothing is flagged while the copies match their sources', SK.embedFlags(embedsF, libF).length === 0);
var libF2 = library({ S: detail('S', [line('s1', 0, 0, 1, 0)], { modified: 200 }), T: detail('T', [line('t1', 0, 0, 0, 1)], { modified: 50 }) });
var flagsF2 = SK.embedFlags(embedsF, libF2);
check('F2 a changed source is flagged, and only that one', flagsF2.length === 1 && flagsF2[0].sourceId === 'S' && flagsF2[0].status === 'changed' && flagsF2[0].embedded === 100 && flagsF2[0].current === 200, json(flagsF2));
var libF3 = library({ T: detail('T', [line('t1', 0, 0, 0, 1)], { modified: 50 }) });
var flagsF3 = SK.embedFlags(embedsF, libF3);
check('F3 a source gone from this device is flagged as missing', flagsF3.length === 1 && flagsF3[0].sourceId === 'S' && flagsF3[0].status === 'missing', json(flagsF3));
var appFiles = [];
['sketch', 'sketch/app'].forEach(function (dir) {
  fs.readdirSync(path.join(__dirname, '..', dir)).forEach(function (f) {
    if (/\.js$/.test(f) && f !== 'versions.js') appFiles.push(path.join(__dirname, '..', dir, f));
  });
});
var callers = appFiles.filter(function (f) { return /embedFlags\s*\(/.test(fs.readFileSync(f, 'utf8')); });
check('F4 the app shows the changed and missing flags to the user', callers.length > 0, 'callers: ' + callers.length,
  'SK.embedFlags has no caller in the app. The saved-version list (sketch/viewer.js, about line 627) shows only "on this device" or "not on this device". Showing changed copies is a product choice for the owner.');

// ---------------- G. references survive a save and a read back ----------------
var libG = library({
  frame: detail('frame', [line('f1', 0, 0, 2, 0)], { modified: 100 }),
  wall: detail('wall', [line('w1', 0, 0, 0, 2), block('wb', 'frame', 2, 1, { k: 2, rot: 0.5 })], { modified: 300 })
});
var pointItems = [block('b1', 'wall', 4, 2, { k: 1.5, rot: 0.25 }), block('b2', 'frame', 0, 9), line('l9', 1, 1, 2, 2)];
var embedsG = SK.embedsOf(pointItems, libG);
var lanesG = [{ id: 'd1', label: '0', parentId: null, fork: null, name: 'Sill', points: [{ step: 1, kind: 'end', file: 'points/0-1.png', scale: null, items: pointItems }] }];
var filesG = SK.versionFiles({ version: 1, now: 0, rootId: 'd1', lanes: lanesG, embeds: embedsG });
var zipG = SK.makeZip([{ name: 'state.json', data: filesG['state.json'] }, { name: 'manifest.json', data: filesG['manifest.json'] }]);
var readG = runs(function () { return SK.readZip(zipG); });
var stateG = readG.ok ? JSON.parse(new TextDecoder().decode(readG.value['state.json'])) : null;
check('G0 the saved version reads back as a zip with its state file', readG.ok && stateG && stateG.schema === SK.VERSION_SCHEMA, readG.ok ? '' : readG.error);
if (stateG) {
  var backItems = stateG.lanes[0].points[0].items;
  check('G1 the block references in the drawing keep their source id, place, scale and turn', json(backItems) === json(pointItems), json(backItems[0]));
  check('G2 every source used is kept in the version with its name and version', stateG.embeds.frame && stateG.embeds.wall && stateG.embeds.frame.name === 'Detail frame' && stateG.embeds.frame.version === 100 && stateG.embeds.wall.version === 300, keysOf(stateG.embeds));
  check('G3 a source inside a source keeps its own reference in the saved copy', stateG.embeds.wall.items[1].sourceId === 'frame' && stateG.embeds.wall.items[1].k === 2);
  // After the read back, the references resolve to the same drawing as before the save.
  var libBack = library(Object.keys(stateG.embeds).reduce(function (o, id) {
    var e = stateG.embeds[id];
    o[id] = { id: id, name: e.name, items: e.items, modified: e.version };
    return o;
  }, {}));
  var before = SK.flattenItems(pointItems, libG);
  var after = SK.flattenItems(backItems, libBack);
  check('G4 after the read back the drawing draws the same as before the save', json(after) === json(before), 'items: ' + before.length + ' and ' + after.length);
  var changedBack = library({ frame: { id: 'frame', modified: 150 }, wall: { id: 'wall', modified: 300 } });
  var flagsG5 = SK.embedFlags(stateG.embeds, changedBack);
  check('G5 after the read back a change to the source is still flagged', flagsG5.length === 1 && flagsG5[0].sourceId === 'frame' && flagsG5[0].status === 'changed', json(flagsG5));
}

console.log('');
console.log(failures ? failures + ' FAILED, ' + passes + ' passed, ' + waits + ' WAIT' : 'all ' + passes + ' object-reference checks passed' + (waits ? ', ' + waits + ' WAIT for the owner' : ''));
process.exitCode = failures ? 1 : 0;
