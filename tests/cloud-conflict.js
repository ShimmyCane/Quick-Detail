// Node checks for what the cloud planner does when two devices changed the same detail.
// Run from the project folder:  node tests/cloud-conflict.js
// Records today's behaviour (last save wins). It does not build a conflict rule: that is the owner's decision,
// printed as one WAIT line, which is not a failure (see docs/conflicts.md and docs/tickets/QD-TEST-033.md).
'use strict';
var fs = require('fs');
var path = require('path');
require('../sketch/core.js');
require('../sketch/units.js');
require('../sketch/annot.js');
require('../sketch/analyze.js');
require('../sketch/cloud.js');
var SK = globalThis.SK;
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
var ac = { factor: 4, caps: true, roundTo: 1 / 16, measure: function (t, s) { return t.length * s * 0.6; } };

// One detail, as this device has it. The planner gets only this, the sessions and the analysis: it never sees the cloud copy.
function makeDetail(modified) {
  var wall = { id: 'w1', kind: 'stroke', t0: 0, w: 0.1, pts: [[0, 0, 0.5, 0], [0, 10, 0.5, 1000]] };
  return { id: 'd-conflict-1', name: 'Sill at door', scale: '3"=1\'-0"', tags: ['door'], items: [wall], parentId: null, modified: modified };
}
var localNewer = makeDetail(2000);   // this device saved at 2000
var localOlder = makeDetail(1000);   // this device saved at 1000; the cloud copy is notionally newer (2000)
var sessions = [];
var planNewer = SK.cloudPlan(localNewer, sessions, SK.analyze(localNewer, sessions, ac));
var planOlder = SK.cloudPlan(localOlder, sessions, SK.analyze(localOlder, sessions, ac));

// ---- what the planner does ----
check('the planner takes three arguments, so no cloud copy can reach it', SK.cloudPlan.length === 3, 'arguments: ' + SK.cloudPlan.length);
check('a local copy newer than the cloud copy is planned to upload', planNewer.detail.local_id === 'd-conflict-1' && planNewer.files.some(function (f) { return f.kind === 'metadata'; }));
check('a local copy older than the cloud copy is planned to upload too (no comparison)', planOlder.detail.local_id === 'd-conflict-1' && planOlder.files.some(function (f) { return f.kind === 'metadata'; }));
check('the row time comes from this device\'s edit time, not the cloud\'s', planOlder.detail.updated_at === new Date(1000).toISOString() && planNewer.detail.updated_at === new Date(2000).toISOString(),
  planOlder.detail.updated_at + ' / ' + planNewer.detail.updated_at);
check('a detail with no edit time gets the current time as its row time', (function () {
  var d = makeDetail(undefined);
  var p = SK.cloudPlan(d, sessions, SK.analyze(d, sessions, ac));
  return Math.abs(Date.parse(p.detail.updated_at) - Date.now()) < 60000;
})());

// ---- what the upload does (source text of sketch/cloud.js) ----
var src = fs.readFileSync(path.join(__dirname, '..', 'sketch', 'cloud.js'), 'utf8');
var uploadSrc = src.slice(src.indexOf('upload: function'), src.indexOf('// Read side'));
check('the upload writes the detail with an upsert keyed by local_id', uploadSrc.indexOf(".upsert(") >= 0 && uploadSrc.indexOf("onConflict: 'local_id'") >= 0);
var beforeWrite = uploadSrc.slice(0, uploadSrc.indexOf('.upsert('));
check('the upload reads nothing from the cloud before it writes (no compare step)', beforeWrite.indexOf('.eq(') < 0 && beforeWrite.indexOf('.maybeSingle(') < 0 && beforeWrite.indexOf('.single(') < 0,
  'the first call on the table is the upsert');
check('the upload never compares updated_at, and nothing in cloud.js filters by it', uploadSrc.indexOf('updated_at') < 0 && src.indexOf('.gt(') < 0 && src.indexOf('.lt(') < 0 && src.indexOf('.gte(') < 0 && src.indexOf('.lte(') < 0);

// The one thing the owner must decide.
console.log('WAIT two devices changed the same detail: today the last save wins; the owner decides the rule (keep both, ask, or prefer the newer).');

if (failures) { console.log(failures + ' FAIL'); process.exitCode = 1; }
else console.log('all passed (conflict rule waiting on the owner)');
