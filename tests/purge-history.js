// Node tests for the two purge actions in Settings: purge other branches, and purge all history. Run from the project folder:
//   node tests/purge-history.js
// Only the pure rules are run here (sketch/lanes.js and sketch/versions.js). The Settings buttons and their confirm
// card are browser only and are not run here; the confirm step is checked by reading that planning writes nothing.
'use strict';
require('../sketch/core.js');
require('../sketch/lanes.js');
require('../sketch/versions.js');
var SK = globalThis.SK;
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function copy(v) { return JSON.parse(JSON.stringify(v)); }
function ids(list) { return list.map(function (x) { return x.id; }).sort().join(','); }

// A detail record. schema marks a record the app wrote; a legacy record has none (read-only).
function det(id, parentId, fork, schema) {
  var d = { id: id, name: id, parentId: parentId || null, fork: fork || null, items: [{ id: id + '-line', kind: 'stroke' }] };
  if (schema !== false) d.schema = 'quick-detail/detail-1';
  return d;
}

// ---- purge other branches: the rule ----

// main line R; branch A (open) with child A1; sibling branch B with child B1.
var tree = [det('R'), det('A', 'R', { step: 2 }), det('A1', 'A', { step: 1 }), det('B', 'R', { step: 3 }), det('B1', 'B', { step: 1 })];
var before = copy(tree);
var plan = SK.purgeBranchesPlan(tree, 'A');
check('branches: removes the other branches and their children', ids(plan.remove) === 'A1,B,B1', ids(plan.remove));
check('branches: keeps the open detail and its ancestors', ids(plan.kept) === 'A,R', ids(plan.kept));
check('branches: no read-only records here', plan.readOnly.length === 0);
check('branches: the open detail is never in the remove list', plan.remove.every(function (d) { return d.id !== 'A'; }));
check('branches: the planning changes nothing', JSON.stringify(tree) === JSON.stringify(before));

// Opening the main line: every branch goes, the main line stays.
var fromRoot = SK.purgeBranchesPlan(tree, 'R');
check('branches: opening the main line removes every branch', ids(fromRoot.remove) === 'A,A1,B,B1' && ids(fromRoot.kept) === 'R', ids(fromRoot.remove));

// A detail that is not in the list gives an empty plan, never a removal.
var none = SK.purgeBranchesPlan(tree, 'missing');
check('branches: an unknown open detail removes nothing', none.remove.length === 0 && none.kept.length === 0);

// Only a whole family is in play: a second tree is untouched.
var two = tree.concat([det('X'), det('X1', 'X', { step: 1 })]);
check('branches: another tree is never removed', ids(SK.purgeBranchesPlan(two, 'A').remove) === 'A1,B,B1');

// Read-only records: kept, with their ancestors, so no kept record points at a removed one.
var legacy = [det('R'), det('A', 'R', { step: 2 }), det('B', 'R', { step: 3 }), det('L', 'B', { step: 1 }, false)];
var lp = SK.purgeBranchesPlan(legacy, 'A');
check('branches: a read-only record is never removed', lp.remove.every(function (d) { return d.id !== 'L'; }));
check('branches: the ancestors of a kept read-only record are kept', ids(lp.kept) === 'A,B,L,R' && lp.remove.length === 0, ids(lp.remove));
check('branches: read-only records are reported', ids(lp.readOnly) === 'L');

// A read-only open detail: its own branches are removed, the open detail is not.
var legacyOpen = [det('R'), det('A', 'R', { step: 2 }, false), det('A1', 'A', { step: 1 })];
check('branches: a read-only open detail is kept and its children go', ids(SK.purgeBranchesPlan(legacyOpen, 'A').remove) === 'A1');

// ---- purge all history: the rule and the counts ----

// Current detail R (drawing, picture, take, notes) and branch A; a legacy record L; a deleted detail's leftovers.
var details = [det('R'), det('A', 'R', { step: 2 }), det('L', null, null, false)];
var take = function (id, detailId, audioBytes, text) {
  var s = { id: id, detailId: detailId, events: [{ t: 0, type: 'mark' }], speech: [{ t: 1, text: text || 'word' }], voice: [[0, 1]], notes: [{ key: 'k', text: 'a note' }] };
  if (audioBytes != null) s.audio = { size: audioBytes };
  return s;
};
var sessions = [take('t1', 'R', 5000), take('t2', 'A', 3000), take('t3', 'L', 2000), take('orphan', 'gone', 4000)];
var parallels = [
  { detailId: 'R', takes: [{ id: 't1' }], items: [] },
  { detailId: 'A', takes: [{ id: 't2' }], items: [] },
  { detailId: 'L', takes: [{ id: 't3' }], items: [] },
  { detailId: 'gone', takes: [{ id: 'orphan' }], items: [] }
];
var hBefore = JSON.stringify([details, sessions, parallels]);
var h = SK.purgeHistoryPlan(details, sessions, parallels);
check('history: removes the parallel of each current non-read-only detail', h.parallels.filter(function (p) { return p.detailId === 'R'; }).length === 1 && h.parallels.filter(function (p) { return p.detailId === 'A'; }).length === 1);
check('history: keeps the parallel of a read-only record', h.parallels.every(function (p) { return p.detailId !== 'L'; }));
check('history: removes the parallel of a detail that no longer exists', h.parallels.some(function (p) { return p.detailId === 'gone'; }));
check('history: removes only the orphaned take', h.takes.length === 1 && h.takes[0].id === 'orphan', h.takes.map(function (s) { return s.id; }).join(','));
check('history: the count of parallels is right', h.parallels.length === 3, String(h.parallels.length));
check('history: the bytes of the takes include their audio', h.takeBytes >= 4000 && h.takeBytes < 4000 + 1000);
check('history: the total is the parallels plus the takes', h.bytes === h.parallelBytes + h.takeBytes);
check('history: planning changes nothing', JSON.stringify([details, sessions, parallels]) === hBefore);
check('history: no detail, drawing, picture or take of a current detail is in the plan', h.takes.every(function (s) { return s.detailId === 'gone'; }));

// A parallel with no detail id is not counted (it cannot be matched to anything).
check('history: a parallel with no owner is not counted', SK.purgeHistoryPlan([], [], [{ takes: [] }]).parallels.length === 0);

// ---- sizes ----
var rec = { id: 'x', text: 'hello' };
var bytes = SK.recordBytes(rec);
check('sizes: a plain record counts its JSON bytes', bytes === new TextEncoder().encode(JSON.stringify(rec)).length, String(bytes));
check('sizes: audio counts at its Blob size', SK.recordBytes({ id: 'x', audio: { size: 1000 } }) === new TextEncoder().encode('{"id":"x"}').length + 1000);
check('sizes: a missing record counts zero', SK.recordBytes(null) === 0);
check('sizes: megabytes read for a person', SK.megabytes(1048576) === '1.0 MB' && SK.megabytes(0) === '0.0 MB');

console.log(failures === 0 ? 'PASS purge-history: all checks passed' : 'FAIL purge-history: ' + failures + ' check(s) failed');
process.exit(failures ? 1 : 0);
