// Node checks for the two-device rule (DEC-006, owner answer Q6: the newer copy wins; the copy that loses is kept
// as a saved version). Run from the project folder:  node tests/cloud-conflict.js
// No network: the rule is SK.decideSync (pure), and the cloud calls are checked against a fake client.
// The real cloud is tested by hand (docs/checklists/cloud-sync.md). See docs/tickets/DEC-006.md.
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

// ---- what the planner does (unchanged by DEC-006: the comparison is made before the plan, in decideSync) ----
check('the planner takes three arguments, so no cloud copy can reach it', SK.cloudPlan.length === 3, 'arguments: ' + SK.cloudPlan.length);
check('a local copy newer than the cloud copy is planned to upload', planNewer.detail.local_id === 'd-conflict-1' && planNewer.files.some(function (f) { return f.kind === 'metadata'; }));
check('a local copy older than the cloud copy is planned to upload too (no comparison in the planner)', planOlder.detail.local_id === 'd-conflict-1' && planOlder.files.some(function (f) { return f.kind === 'metadata'; }));
check('the row time comes from this device\'s edit time, not the cloud\'s', planOlder.detail.updated_at === new Date(1000).toISOString() && planNewer.detail.updated_at === new Date(2000).toISOString(),
  planOlder.detail.updated_at + ' / ' + planNewer.detail.updated_at);
check('a detail with no edit time gets the current time as its row time', (function () {
  var d = makeDetail(undefined);
  var p = SK.cloudPlan(d, sessions, SK.analyze(d, sessions, ac));
  return Math.abs(Date.parse(p.detail.updated_at) - Date.now()) < 60000;
})());

// ---- the rule: SK.decideSync(local, cloud, lastSeen), exact results ----
check('the rule takes three arguments: this copy, the cloud copy, the last cloud time seen', SK.decideSync.length === 3, 'arguments: ' + SK.decideSync.length);
var cases = [
  ['no cloud copy: upload', 1000, null, null, 'upload'],
  ['no cloud copy, a time seen before: upload', 1000, null, 500, 'upload'],
  ['same edit time, seen: same', 2000, 2000, 2000, 'same'],
  ['same edit time, never seen: same', 2000, 2000, null, 'same'],
  ['cloud not changed since seen, this copy newer: upload', 3000, 2000, 2000, 'upload'],
  ['cloud not changed since seen, this copy older: upload (as before)', 1000, 2000, 2000, 'upload'],
  ['cloud changed since seen, this copy newer: upload (newer wins)', 3000, 2500, 2000, 'upload'],
  ['cloud changed since seen, this copy older: load the cloud copy', 1000, 2500, 2000, 'load-cloud'],
  ['cloud changed since seen, this copy equal to the seen time: load the cloud copy', 2000, 2500, 2000, 'load-cloud'],
  ['boundary: this copy 1 ms newer than the cloud copy: upload', 2501, 2500, 2000, 'upload'],
  ['boundary: this copy 1 ms older than the cloud copy: load the cloud copy', 2499, 2500, 2000, 'load-cloud'],
  ['never seen, this copy newer: upload', 3000, 2500, null, 'upload'],
  ['never seen, this copy older: load the cloud copy', 1000, 2500, null, 'load-cloud']
];
cases.forEach(function (c) {
  var got = SK.decideSync(c[1], c[2], c[3]);
  check('rule: ' + c[0], got === c[4], 'decideSync(' + c[1] + ', ' + c[2] + ', ' + c[3] + ') = ' + got);
});

// ---- the cloud calls, against a fake client (no network) ----
var src = fs.readFileSync(path.join(__dirname, '..', 'sketch', 'cloud.js'), 'utf8');
var uploadSrc = src.slice(src.indexOf('upload: function'), src.indexOf('// The cloud row of one detail'));
check('SK.Cloud.upload writes the detail with an upsert keyed by local_id', uploadSrc.indexOf('.upsert(') >= 0 && uploadSrc.indexOf("onConflict: 'local_id'") >= 0);
var beforeWrite = uploadSrc.slice(0, uploadSrc.indexOf('.upsert('));
check('SK.Cloud.upload reads only the row metadata before its write (the merge), never the edit time (the compare is made by uploadToCloud)',
  beforeWrite.indexOf("select('metadata')") >= 0 && beforeWrite.indexOf('updated_at') < 0 && beforeWrite.indexOf('.single(') < 0,
  'the reads before the upsert: ' + (beforeWrite.match(/select\([^)]*\)/g) || []).join(' '));
check('SK.Cloud.upload does not compare updated_at, and cloud.js filters by no time (no .gt/.lt/.gte/.lte)', uploadSrc.indexOf('updated_at') < 0 && src.indexOf('.gt(') < 0 && src.indexOf('.lt(') < 0 && src.indexOf('.gte(') < 0 && src.indexOf('.lte(') < 0);

var log = [];
var missing = false;
var cloudRow = { id: 'uuid-9', local_id: 'd-conflict-1', name: 'Sill at door', scale: '3"=1\'-0"', tags: ['door'], items: [], metadata: { rating: 3 }, version: 3, updated_at: new Date(2500).toISOString() };
SK.Cloud.client = {
  storage: { from: function (bucket) {
    return { upload: function (p, blob, opts) {
      log.push('upload ' + bucket + ' ' + p + ' ' + opts.contentType + ' upsert=' + opts.upsert);
      return Promise.resolve({ error: null });
    } };
  } },
  from: function (table) {
    return {
      select: function (cols) {
        log.push('select ' + table + ' ' + cols);
        return { eq: function (col, val) {
          log.push('eq ' + col + '=' + val);
          return { maybeSingle: function () { return Promise.resolve({ data: missing ? null : cloudRow, error: null }); } };
        } };
      },
      upsert: function (row, opts) { log.push('upsert ' + table + ' ' + JSON.stringify(row) + ' ' + JSON.stringify(opts)); return Promise.resolve({ error: null }); },
      update: function (patch) {
        log.push('update ' + table + ' ' + JSON.stringify(patch));
        return { eq: function (col, val) { log.push('eq ' + col + '=' + val); return Promise.resolve({ error: null }); } };
      }
    };
  }
};

SK.Cloud.cloudRowOf('d-conflict-1').then(function (row) {
  check('the cloud read asks for the row by local_id, with updated_at and version (no items)',
    log[0] === 'select sketch_details id, local_id, name, scale, tags, metadata, version, updated_at, parent_id, fork_step' && log[1] === 'eq local_id=d-conflict-1', log.join(' | '));
  check('the cloud read returns the cloud row, with its updated_at and version', !!row && row.version === 3 && row.updated_at === cloudRow.updated_at);
  missing = true;
  log = [];
  return SK.Cloud.cloudRowOf('d-none');
}).then(function (none) {
  check('a detail that is not in the cloud reads as null', none === null);
  log = [];
  return SK.Cloud.saveVersion('uuid-9', 'd-conflict-1', 4, new Blob(['zip'], { type: 'application/zip' }));
}).then(function (v) {
  check('saving a version resolves to its number', v === 4, 'resolved: ' + v);
  check('the ZIP goes under the detail folder, as the viewer names it',
    log[0] === 'upload sketch-media d-conflict-1/versions/v4.zip application/zip upsert=true', log[0]);
  check('the version row is upserted on detail and version, as the viewer does',
    log[1] === 'upsert sketch_versions {"detail_id":"uuid-9","version":4,"file_path":"d-conflict-1/versions/v4.zip","label":"v4"} {"onConflict":"detail_id,version"}', log[1]);
  check('the detail row moves on to that version', log[2] === 'update sketch_details {"version":4}' && log[3] === 'eq id=uuid-9', log.slice(2).join(' | '));
}).then(function () {
  // ---- the flow in the app (source text of sketch/app/cloud-ui.js) ----
  var app = fs.readFileSync(path.join(__dirname, '..', 'sketch', 'app', 'cloud-ui.js'), 'utf8');
  function fnText(name) {
    var i = app.indexOf('function ' + name + '(');
    var j = app.indexOf('\nfunction ', i + 1);
    return i < 0 ? '' : (j < 0 ? app.slice(i) : app.slice(i, j));
  }
  var up = fnText('uploadToCloud'), now = fnText('uploadNow'), load = fnText('loadCloudCopy');

  check('the upload reads the cloud copy before anything is written', up.indexOf('SK.Cloud.cloudRowOf(') >= 0 && up.indexOf('SK.decideSync(') >= 0
    && up.indexOf('SK.Cloud.cloudRowOf(') < up.indexOf('uploadNow(d, copy, list)'));
  check('uploadToCloud does not write the cloud itself: uploadNow does, after the rule', up.indexOf('SK.Cloud.upload(') < 0 && now.indexOf('SK.Cloud.upload(') >= 0);
  check('a load of the cloud copy saves this device\'s copy as a version before it replaces it',
    load.indexOf('saveCopyVersion(row, d)') >= 0 && load.indexOf('saveCopyVersion(row, d)') < load.indexOf('d.items = items'));
  check('an upload that replaces a changed cloud copy saves that copy as a version first',
    up.indexOf('saveCopyVersion(row') >= 0 && up.indexOf('saveCopyVersion(row') < up.indexOf('uploadNow(d, copy, list)'));
  check('the upload records the cloud edit time it wrote (cloudSeen)', now.indexOf("written = Date.parse(u.plan.detail.updated_at)") >= 0 && now.indexOf('d.cloudSeen = written') >= 0);
  check('the open of a cloud copy records the cloud edit time it came from (cloudSeen)', app.indexOf('cloudSeen: d.modified') >= 0);
  check('the person is told when a newer cloud copy was loaded, in this exact sentence',
    app.indexOf("'A newer copy from another device was loaded. Your copy is saved as a version.'") >= 0);
}).then(function () {
  if (failures) { console.log(failures + ' FAIL'); process.exitCode = 1; }
  else console.log('all passed');
}).catch(function (e) {
  console.log('FAIL the cloud checks threw: ' + e.message);
  process.exitCode = 1;
});
