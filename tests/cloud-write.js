// Node checks for the cloud writes in sketch/cloud.js, against a fake client that records every call: what an upload
// writes to each table, the branch link (parent and fork step), the metadata merge, and the rating. No network.
// Run from the project folder:  node tests/cloud-write.js
'use strict';
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var ROOT = path.join(__dirname, '..');
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

var ctx = { console: console, Promise: Promise, JSON: JSON, Object: Object, Array: Array, Date: Date, Math: Math, Set: Set,
  String: String, Number: Number, Error: Error, Blob: Blob, Uint8Array: Uint8Array, TextEncoder: TextEncoder, TextDecoder: TextDecoder,
  RegExp: RegExp, Symbol: Symbol, setTimeout: setTimeout, clearTimeout: clearTimeout, SK: {} };
ctx.window = ctx;
vm.createContext(ctx);
['sketch/core.js', 'sketch/units.js', 'sketch/annot.js', 'sketch/analyze.js', 'sketch/cloud.js'].forEach(function (rel) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });
});
var SK = ctx.SK;
var ac = { factor: 4, caps: true, roundTo: 1 / 16, measure: function (t, s) { return t.length * s * 0.6; } };

// ---- the fake client ----
// Every query is recorded as one line. respond(q) gives its answer: { data, error }. Tests set respond.
var calls = [];
var respond = function () { return { data: null, error: null }; };
function query(table) {
  var q = { table: table, method: 'select', cols: null, filters: [], row: null, opts: null, patch: null, single: false, maybe: false };
  var api = {
    select: function (cols) { if (q.method === 'select') q.cols = cols; else q.returning = cols; return api; },
    eq: function (col, val) { q.filters.push(col + '=' + val); return api; },
    upsert: function (row, opts) { q.method = 'upsert'; q.row = row; q.opts = opts; return api; },
    update: function (patch) { q.method = 'update'; q.patch = patch; return api; },
    delete: function () { q.method = 'delete'; return api; },
    single: function () { q.single = true; return api; },
    maybeSingle: function () { q.maybe = true; return api; },
    then: function (ok, err) {
      var line = q.table + ' ' + q.method + (q.filters.length ? ' where ' + q.filters.join(',') : '');
      calls.push({ line: line, q: q });
      return Promise.resolve(respond(q)).then(ok, err);
    }
  };
  return api;
}
var storageFail = false;   // when set, every file upload fails (a stopped upload)
var fakeClient = {
  from: query,
  storage: { from: function (bucket) {
    return { upload: function (p, blob, opts) {
      calls.push({ line: 'storage ' + bucket + ' upload ' + p, q: { path: p, opts: opts } });
      return storageFail ? Promise.reject(new Error('connection lost')) : Promise.resolve({ error: null });
    } };
  } }
};
// The real client (cloud.js) is used as it is; only its connection is the fake.
ctx.SK.Cloud.client = fakeClient;

// ---- fixtures ----
function detailOf(id) {
  var wall = { id: 'w1', kind: 'stroke', t0: 0, w: 0.1, pts: [[0, 0, 0.5, 0], [0, 10, 0.5, 1000]] };
  return { id: id, name: 'Sill', scale: '3"=1\'-0"', tags: ['door'], items: [wall], parentId: null, modified: 1000, rating: 2 };
}
function planFor(d) {
  var an = SK.analyze(d, [], ac);
  var plan = SK.cloudPlan(d, [], an);
  var media = {};
  plan.files.forEach(function (f) { media[f.path] = new Blob(['x'], { type: 'application/json' }); });
  return { plan: plan, media: media };
}
function uploadOf(d, responder) {
  calls = [];
  respond = responder || function () { return { data: null, error: null }; };
  var u = planFor(d);
  return SK.Cloud.upload(u.plan, u.media).then(function () { return calls; });
}
// The answer for the first write of sketch_details: the row with the cloud's id.
function detailsAnswer(q) {
  if (q.table === 'sketch_details' && q.method === 'upsert') return { data: { id: 'uuid-self', local_id: q.row.local_id }, error: null };
  return null;
}
function answer(q) {
  var d = detailsAnswer(q);
  if (d) return d;
  if (q.table === 'sketch_recordings') return { data: [], error: null };
  return { data: null, error: null };
}

(async function run() {
  // The fork step and parent of a branch: an upload of a copy with no fork step does not write the cloud's fork step as null.
  var upsertOf = function (cs) { return cs.filter(function (c) { return c.q && c.q.method === 'upsert' && c.q.table === 'sketch_details'; })[0]; };

  var plain = detailOf('dPlain');
  var cs = await uploadOf(plain, answer);
  var row = upsertOf(cs).q.row;
  check('an upload with no fork step does not send fork_step (the cloud keeps its own)', !('fork_step' in row), JSON.stringify(Object.keys(row)));
  check('an upload with no parent does not send parent_local_id or parent_id', !('parent_local_id' in row) && !cs.some(function (c) { return c.q && c.q.patch && 'parent_id' in c.q.patch; }));

  var branch = Object.assign(detailOf('dBranch'), { parentId: 'dParent', fork: { step: 3 } });
  cs = await uploadOf(branch, function (q) {
    if (q.table === 'sketch_details' && q.method === 'select') return { data: { id: 'uuid-parent' }, error: null };
    return answer(q);
  });
  row = upsertOf(cs).q.row;
  check('a branch sends its fork step', row.fork_step === 3, String(row.fork_step));
  check('a branch sends its parent by local id, and the parent row id is written to the copy', !('parent_local_id' in row) && cs.some(function (c) {
    return c.q && c.q.patch && c.q.patch.parent_id === 'uuid-parent' && c.q.filters && c.q.filters.indexOf('id=uuid-self') >= 0;
  }), cs.map(function (c) { return c.line; }).join(' | '));

  // #9: an upload merges the metadata the cloud holds (the detail-library source stays) and writes the keys it carries.
  var cloudMeta = { source: 'detail-library', preview: 'data:old', rating: 5 };
  cs = await uploadOf(detailOf('dMerge'), function (q) {
    if (q.table === 'sketch_details' && q.method === 'select' && q.filters.indexOf('local_id=dMerge') >= 0) return { data: { metadata: cloudMeta }, error: null };
    return answer(q);
  });
  row = upsertOf(cs).q.row;
  check('an upload keeps the metadata key it does not carry (source)', row.metadata.source === 'detail-library', JSON.stringify(row.metadata));
  check('an upload writes the rating and fire rating it carries', row.metadata.rating === 2 && 'fire_rating' in row.metadata, JSON.stringify(row.metadata));
  check('an upload reads the row before it writes it, so the merge uses what is there', cs.findIndex(function (c) { return c.q && c.q.method === 'select' && c.q.table === 'sketch_details'; }) <
    cs.findIndex(function (c) { return c.q && c.q.method === 'upsert'; }));

  // #8: a rating moves the row's edit time on with it, so another device's older copy does not overwrite it.
  calls = [];
  respond = function (q) {
    if (q.method === 'select') return { data: { metadata: { rating: 1, source: 'x' } }, error: null };
    return { data: null, error: null };
  };
  var at = Date.parse('2026-12-01T10:00:00Z');
  await SK.Cloud.setRating('uuid-r', 4, at);
  var upd = calls.filter(function (c) { return c.q && c.q.method === 'update'; })[0];
  check('a rating write moves the row edit time to the time of the rating', upd && upd.q.patch.updated_at === new Date(at).toISOString(), upd ? JSON.stringify(upd.q.patch) : 'no update');
  check('a rating write keeps the other metadata and sets the rating', upd && upd.q.patch.metadata.rating === 4 && upd.q.patch.metadata.source === 'x', upd ? JSON.stringify(upd.q.patch.metadata) : '');
  check('a rating write on the row it names', upd && upd.q.filters.indexOf('id=uuid-r') >= 0);

  // S4: the copy is marked incomplete from its first write, and is complete only when the last part has landed.
  var markOf = function (cs) { return cs.filter(function (c) { return c.q && c.q.patch && 'metadata' in c.q.patch && c.q.table === 'sketch_details'; }); };
  cs = await uploadOf(detailOf('dMark'), answer);
  var first = upsertOf(cs).q.row;
  var lastPatch = markOf(cs).slice(-1)[0];
  check('the first write of an upload marks the copy incomplete', first.metadata.incomplete === true, JSON.stringify(first.metadata.incomplete));
  check('the copy is marked complete at the end, after every part', lastPatch && lastPatch.q.patch.metadata.incomplete === false && cs.indexOf(lastPatch) === cs.length - 1,
    cs.map(function (c) { return c.line; }).join(' | '));

  storageFail = true;
  cs = [];
  var failed = false;
  try { cs = await uploadOf(detailOf('dStopped'), answer); } catch (e) { failed = true; }
  storageFail = false;
  var stopped = calls.filter(function (c) { return c.q && c.q.table === 'sketch_details' && c.q.method === 'upsert'; });
  check('a stopped upload reports the failure', failed === true);
  check('a stopped upload leaves the copy marked incomplete (no completing write after it)',
    stopped.length === 1 && stopped[0].q.row.metadata.incomplete === true && !calls.some(function (c) { return c.q && c.q.patch && c.q.patch.metadata && c.q.patch.metadata.incomplete === false; }),
    calls.map(function (c) { return c.line; }).join(' | '));

  console.log(failures ? failures + ' failed' : 'all cloud write checks passed');
  process.exitCode = failures ? 1 : 0;
})().catch(function (e) { console.log('FAIL cloud write checks threw: ' + (e && e.stack || e)); process.exitCode = 1; });
