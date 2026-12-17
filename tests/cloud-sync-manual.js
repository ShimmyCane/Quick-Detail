// Checks that support the by-hand cloud round trip. Run from the project folder:  node tests/cloud-sync-manual.js
//
// This test never talks to Supabase and never uploads anything. It checks two things:
//   1. The written checklist, docs/checklists/cloud-sync.md, exists and has every step with tick boxes.
//   2. The upload planner (SK.cloudPlan), with fixed inputs: what is uploaded, and what is skipped.
// The round trip itself (sign in, upload, reload, download, second device, failed upload) is run by hand.
// Its last line is a WAIT line, which is a reminder and not a failure.
'use strict';
var fs = require('fs');
var path = require('path');
require('../sketch/core.js');
require('../sketch/units.js');
require('../sketch/annot.js');
require('../sketch/analyze.js');
require('../sketch/cloud.js');
var SK = globalThis.SK;

var CHECKLIST = path.join(__dirname, '..', 'docs', 'checklists', 'cloud-sync.md');
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

// ---------------------------------------------------------------
// 1. The checklist file
// ---------------------------------------------------------------
var exists = fs.existsSync(CHECKLIST);
check('checklist file exists at docs/checklists/cloud-sync.md', exists);

var text = exists ? fs.readFileSync(CHECKLIST, 'utf8') : '';
var lines = text.split(/\r?\n/);

// Steps are the level-2 headings "## Step N: title", numbered 1, 2, 3 ... with no gaps.
var steps = [];
lines.forEach(function (line, i) {
  var m = /^## Step (\d+): (.+)$/.exec(line);
  if (m) steps.push({ n: Number(m[1]), title: m[2], start: i });
});
check('checklist has steps numbered from 1 with no gaps', steps.length > 0 && steps.every(function (s, i) { return s.n === i + 1; }),
  steps.map(function (s) { return s.n; }).join(','));

// Each step's text runs to the next heading (or the Record section).
function sectionOf(step, idx) {
  var end = idx + 1 < steps.length ? steps[idx + 1].start : lines.findIndex(function (l) { return /^## Record$/.test(l); });
  if (end < 0) end = lines.length;
  return lines.slice(step.start + 1, end);
}

steps.forEach(function (s, idx) {
  var body = sectionOf(s, idx);
  var boxes = body.filter(function (l) { return /^- \[ \] \S/.test(l); }).length;
  var expects = body.some(function (l) { return /Expect/.test(l); });
  check('step ' + s.n + ' has tick boxes and says what to expect', boxes > 0 && expects, boxes + ' boxes');
});

// The steps the round trip must cover, by what the heading says.
var required = [
  ['sign in', /sign in/i],
  ['upload', /upload/i],
  ['reload', /reload/i],
  ['download', /download/i],
  ['compare name, tags and rating', /compare|name/i],
  ['recordings and the sketch-media bucket', /recordings and the bucket/i],
  ['second device', /second device/i],
  ['failed upload', /failed upload/i]
];
required.forEach(function (r) {
  var found = steps.some(function (s) { return r[1].test(s.title); });
  check('checklist covers: ' + r[0], found);
});

var bodyAll = lines.join('\n');
check('checklist compares items, name, tags and rating', /name/i.test(bodyAll) && /tags/i.test(bodyAll) && /rating/i.test(bodyAll));
check('checklist checks the sketch-media bucket entries', /sketch-media/.test(bodyAll) && /metadata\.json/.test(bodyAll));
check('checklist says a failed upload keeps the local copy', /Upload failed/.test(bodyAll) && /local copy/i.test(bodyAll));
check('checklist has a date line and a tick box for the date', /Recorded date:/.test(bodyAll) && lines.some(function (l) { return /^- \[ \] .*date/i.test(l); }));
check('checklist holds no key, password or sign-in link', !/sb_publishable_|sb_secret_|eyJ[A-Za-z0-9_-]{10,}|@[a-z0-9.-]+\.(com|org|net)\b/i.test(bodyAll));

// ---------------------------------------------------------------
// 2. The planner, with fixed inputs
// ---------------------------------------------------------------
var ac = { factor: 4, caps: true, roundTo: 1 / 16, measure: function (t, s) { return t.length * s * 0.6; } };

var wall = { id: 'w1', kind: 'stroke', t0: 0, w: 0.1, pts: [[0, 0, 0.5, 0], [0, 10, 0.5, 1000]] };
var sill = { id: 's1', kind: 'stroke', t0: 3000, w: 0.1, pts: [[0, 10, 0.5, 0], [5, 10, 0.5, 1000]] };
var detail = { id: 'd-check-1', name: 'Check detail', scale: '3"=1\'-0"', tags: ['door', 'sill'], items: [wall, sill],
  parentId: null, modified: 5000, rating: 3 };

// Three recordings: one with webm audio, one with no audio (skipped), one with mp4 audio (m4a).
var sessions = [
  { id: 'r-a', created: 1000, duration: 9000, base: [], scale: '3"=1\'-0"', events: [
      { t: 0, type: 'put', item: wall, anim: true },
      { t: 3000, type: 'put', item: sill, anim: true },
      { t: 6000, type: 'mark' }
    ], speech: [{ t: 500, text: 'Wall to the threshold' }, { t: 3500, text: 'Sill pan under the door' }],
    voice: [[0, 4000]], audioOffset: 120, audio: new Blob(['x'], { type: 'audio/webm;codecs=opus' }) },
  { id: 'r-b', created: 2000, duration: 2000, base: [], events: [], speech: [], voice: [], audio: null },
  { id: 'r-c', created: 3000, duration: 4000, base: [], events: [
      { t: 0, type: 'put', item: sill, anim: true },
      { t: 2000, type: 'mark' }
    ], speech: [{ t: 300, text: 'Sill only' }], voice: [], audio: new Blob(['y'], { type: 'audio/mp4' }) }
];
var an = SK.analyze(detail, sessions, ac);
var plan = SK.cloudPlan(detail, sessions, an);

var sceneCountOf = function (id) { return an.scenes.filter(function (sc) { return sc.sessionId === id; }).length; };
var pathsOf = function (kind) { return plan.files.filter(function (f) { return f.kind === kind; }).map(function (f) { return f.path; }); };

// Uploaded: metadata and parallel for the detail, audio for each recording that has audio, a JPEG per scene.
var nonScene = plan.files.filter(function (f) { return f.kind !== 'snapshot'; }).map(function (f) { return f.path; }).sort();
check('planner uploads exactly the detail files and the audio that exists',
  nonScene.join(' | ') === ['d-check-1/metadata.json', 'd-check-1/parallel.json', 'd-check-1/r-a/audio.webm', 'd-check-1/r-c/audio.m4a'].join(' | '),
  nonScene.join(' | '));
check('planner uploads one JPEG per scene, under its own recording', plan.snapshots.length === an.scenes.length && pathsOf('snapshot').length === an.scenes.length);
check('planner JPEG count per recording matches its scenes',
  ['r-a', 'r-b', 'r-c'].every(function (id) {
    return pathsOf('snapshot').filter(function (p) { return p.indexOf('d-check-1/' + id + '/') === 0; }).length === sceneCountOf(id);
  }));
check('planner names JPEGs scene-01, scene-02 ... within a recording', plan.snapshots.every(function (s) {
  var rec = s.recording_local_id;
  var n = plan.snapshots.filter(function (x) { return x.recording_local_id === rec && x.scene_index <= s.scene_index; }).length;
  return s.image_path === 'd-check-1/' + rec + '/scene-' + (n < 10 ? '0' : '') + n + '.jpg';
}));

// Skipped: a recording with no audio gets a row but no audio file and no audio path.
var rowB = plan.recordings.filter(function (r) { return r.local_id === 'r-b'; })[0];
check('a recording without audio is planned with no audio path (skipped)', rowB && rowB.audio_path === null && rowB.audio_type === null);
check('a recording without audio has no audio file in the plan', pathsOf('audio').every(function (p) { return p.indexOf('/r-b/') < 0; }));
check('audio path follows the recording type: webm and m4a', plan.recordings[0].audio_path === 'd-check-1/r-a/audio.webm' && plan.recordings.filter(function (r) { return r.local_id === 'r-c'; })[0].audio_path === 'd-check-1/r-c/audio.m4a');
check('one recording row per session, in input order', plan.recordings.map(function (r) { return r.local_id; }).join() === 'r-a,r-b,r-c');
check('every file path is unique', new Set(plan.files.map(function (f) { return f.path; })).size === plan.files.length);
check('the metadata path is under the detail', plan.metadataPath === 'd-check-1/metadata.json');

// Row values come straight from the detail and the sessions.
check('detail row keeps its local id, name, scale and tags', plan.detail.local_id === 'd-check-1' && plan.detail.name === 'Check detail' && plan.detail.scale === '3"=1\'-0"' && plan.detail.tags.join() === 'door,sill');
check('detail row rating is the set rating (3)', plan.detail.metadata.rating === 3);
check('detail row time is the modified time, in ISO form', plan.detail.updated_at === new Date(5000).toISOString(), plan.detail.updated_at);
check('recording time is the created time, in ISO form', plan.recordings[0].recorded_at === new Date(1000).toISOString());
check('recording keeps its audio offset and speech', plan.recordings[0].audio_offset_ms === 120 && plan.recordings[0].speech.length === 2);

// Rating edge cases: no rating means 1 star; 0 stars is kept as 0.
var noRating = SK.cloudPlan(Object.assign({}, detail, { rating: undefined }), sessions, an);
check('a detail with no rating is planned at 1 star', noRating.detail.metadata.rating === 1);
var zeroRating = SK.cloudPlan(Object.assign({}, detail, { rating: 0 }), sessions, an);
check('a detail rated 0 stars is planned at 0 stars', zeroRating.detail.metadata.rating === 0);

// An empty detail (no recordings) uploads only its two JSON files.
var emptyDetail = { id: 'd-check-2', name: 'Empty', scale: 'NTS', tags: [], items: [], parentId: 'd-check-1', modified: 7000 };
var emptyAn = SK.analyze(emptyDetail, [], ac);
var emptyPlan = SK.cloudPlan(emptyDetail, [], emptyAn);
check('an empty detail plans no recordings, no snapshots and no audio (skipped)',
  emptyPlan.recordings.length === 0 && emptyPlan.snapshots.length === 0 && emptyPlan.files.length === 2,
  emptyPlan.files.map(function (f) { return f.path; }).join(' | '));
check('a branch records its parent by local id', emptyPlan.detail.parent_local_id === 'd-check-1');

console.log('');
console.log(failures === 0 ? 'Planner and checklist checks: all passed.' : 'Planner and checklist checks: ' + failures + ' failed.');
console.log('WAIT: the owner must run docs/checklists/cloud-sync.md by hand and record the date in the checklist.');
process.exitCode = failures === 0 ? 0 : 1;
