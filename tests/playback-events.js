// Node tests for playback and event recording: the sheet at any moment, scene splits, scene numbers, and the take
// that records the events. Browser-only parts (the playback bar, audio, the microphone, speech) are not run here.
// Run from the project folder:  node tests/playback-events.js
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var perf = require('perf_hooks').performance;
var failures = 0, waits = 0;

// ok or FAIL. A check whose failure needs an owner's decision (a change to the saved format or a product rule)
// passes a decision text: it then prints WAIT, not FAIL. The check itself is never weakened.
function check(name, ok, info, decision) {
  if (ok) { console.log('ok   ' + name + (info ? '  ' + info : '')); return; }
  if (decision) { console.log('WAIT ' + name + '  ' + decision + (info ? '  (' + info + ')' : '')); waits++; return; }
  console.log('FAIL ' + name + (info ? '  ' + info : ''));
  failures++;
}

// Load the three pure files the way the page does, in one context, with the browser's window replaced by the context.
var ctx = vm.createContext({
  console: console, performance: perf, setTimeout: setTimeout, clearTimeout: clearTimeout,
  setInterval: setInterval, clearInterval: clearInterval, navigator: { language: 'en-US' }
});
ctx.window = ctx;
['core.js', 'lanes.js', 'record.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'sketch', f), 'utf8'), ctx, { filename: f });
});
var SK = ctx.SK;

// ---- fixtures: items and events in the shapes the app writes (see the comment at the top of sketch/core.js) ----
function stroke(id, t0, dts) {
  return { id: id, kind: 'stroke', t0: t0, w: 1, pts: dts.map(function (dt, i) { return [i, 0, 0.5, dt]; }) };
}
function note(id, text) { return { id: id, kind: 'note', x: 1, y: 2, text: text }; }
function drawn(item) { return { t: item.t0, type: 'put', item: item, anim: true }; }   // a stroke drawn live
function placed(t, item) { return { t: t, type: 'put', item: item }; }                 // a note placed at t
function gone(t, id) { return { t: t, type: 'del', id: id }; }
function mark(t) { return { t: t, type: 'mark' }; }
function ids(sheet) { return sheet.map(function (it) { return it.id; }).join(','); }
function ptsOf(sheet, id) {
  var it = sheet.filter(function (s) { return s.id === id; })[0];
  return it ? it.pts.length : -1;
}
function json(x) { return JSON.stringify(x); }
// An entry of an array, or an empty object when there is none, so a failing check reports instead of throwing.
function nth(arr, i) { return arr[i] || {}; }

// Sample: s1 drawn 0 to 1500, n1 placed at 2000, s2 drawn 3000 to 4000, s1 deleted at 5000, s3 drawn 6000 to 6400.
var s1 = stroke('s1', 0, [0, 500, 1000, 1500]);
var n1 = note('n1', 'pick up the flashing');
var s2 = stroke('s2', 3000, [0, 1000]);
var s3 = stroke('s3', 6000, [0, 200, 400]);
function sample() {
  return { id: 'sample', base: [], events: [drawn(s1), placed(2000, n1), drawn(s2), gone(5000, 's1'), drawn(s3)],
    speech: [], voice: [], duration: 7000 };
}

// Gaps: A ends at 1000, B starts 2999 later (no split), B ends at 4499, C starts 3000 later (split), C ends at 7599,
// D starts 3001 later (split).
var gA = stroke('A', 0, [0, 1000]);
var gB = stroke('B', 3999, [0, 500]);
var gC = stroke('C', 7499, [0, 100]);
var gD = stroke('D', 10600, [0, 300]);
function gaps() {
  return { id: 'gaps', base: [], events: [drawn(gA), drawn(gB), drawn(gC), drawn(gD)], speech: [], voice: [],
    duration: 11200 };
}
// The same strokes with speech at 500 and a voice span from 4500 to 7200: the voice keeps the scene going through
// C, so only the gap before D splits it.
function talk() {
  return { id: 'talk', base: [], events: [drawn(gA), drawn(gB), drawn(gC), drawn(gD)],
    speech: [{ t: 500, text: 'hello' }], voice: [[4500, 7200]], duration: 11200 };
}
// A scene button press at 1500 starts a new scene even though the pen is only 500 ms quiet.
function marks() {
  return { id: 'marks', base: [], events: [drawn(gA), mark(1500), drawn(stroke('B', 1600, [0, 500]))], speech: [],
    voice: [], duration: 3000 };
}
// A replace event: the whole sheet is swapped for one note at 2000.
function restore() {
  return { id: 'restore', base: [], events: [drawn(gA), { t: 2000, type: 'replace', items: [note('R', 'restored')] }],
    speech: [], voice: [], duration: 3000 };
}
function empty() { return { id: 'none', base: [], events: [], speech: [], voice: [], duration: 0 }; }

// ---- replay: the sheet at a moment ----
var S = sample();
check('before the first event the sheet is empty', SK.stateAt(S, -1).length === 0);

var at750 = SK.stateAt(S, 750);
check('a stroke shows the points drawn by then, and no more',
  ids(at750) === 's1' && ptsOf(at750, 's1') === 2 && json(nth(at750, 0).pts) === json(s1.pts.slice(0, 2)),
  'got ' + ids(at750) + ' with ' + ptsOf(at750, 's1') + ' points');

var at1500 = SK.stateAt(S, 1500);
check('a finished stroke shows in full', ptsOf(at1500, 's1') === 4 && json(nth(at1500, 0)) === json(s1));

check('a note appears at its time, not before',
  ids(SK.stateAt(S, 1999)) === 's1' && ids(SK.stateAt(S, 2000)) === 's1,n1');

check('a stroke not yet started is not shown', ids(SK.stateAt(S, 2999)) === 's1,n1');
var at3500 = SK.stateAt(S, 3500);
check('a stroke started but not finished shows only its drawn points',
  ids(at3500) === 's1,n1,s2' && ptsOf(at3500, 's2') === 1, 'points ' + ptsOf(at3500, 's2'));
check('the stroke is complete at its last point', ptsOf(SK.stateAt(S, 4000), 's2') === 2);

check('an item deleted at t is still shown just before t', ids(SK.stateAt(S, 4999)) === 's1,n1,s2');
check('an item deleted before t is not shown', ids(SK.stateAt(S, 5000)) === 'n1,s2',
  'got ' + ids(SK.stateAt(S, 5000)));

var at6200 = SK.stateAt(S, 6200);
check('mid-stroke at 6200 shows the items drawn by then',
  ids(at6200) === 'n1,s2,s3' && ptsOf(at6200, 's3') === 2, 'points ' + ptsOf(at6200, 's3'));

check('a later event does not change the sheet at an earlier time', (function () {
  var late = sample();
  late.events.unshift(gone(9000, 'n1'));   // placed first in the list but dated after 6200
  return json(SK.stateAt(late, 6200)) === json(at6200);
})());

check('playback does not change the recording or its items', (function () {
  var before = json(S);
  SK.stateAt(S, 3500); SK.stateAt(S, 6200); SK.stateAt(S, Infinity);
  return json(S) === before;
})());

// ---- an empty recording ----
var E = empty();
check('a recording with no events gives an empty sheet at every time',
  SK.stateAt(E, 0).length === 0 && SK.stateAt(E, 1000).length === 0 && SK.stateAt(E, Infinity).length === 0);
check('a recording with no events has no scenes and no steps',
  SK.segment(E).length === 0 && SK.laneSteps([E]).length === 0);

// ---- event times kept in order ----
[sample(), gaps(), talk(), marks(), restore()].forEach(function (s) {
  var inOrder = s.events.every(function (ev, i) { return i === 0 || s.events[i - 1].t <= ev.t; });
  check('the events of "' + s.id + '" are in time order', inOrder);
});

// ---- scene split: a quiet gap of IDLE_MS or more ----
check('the quiet gap that splits a scene is 3000 ms', SK.IDLE_MS === 3000);

var G = SK.segment(gaps());
check('a pen gap of 2999 ms does not split the scene', G.length >= 1 && nth(G, 0).ids.join(',') === 'A,B',
  'first scene ' + (G[0] ? G[0].ids.join(',') : 'none'));
check('a pen gap of exactly 3000 ms splits the scene', G.length >= 2 && nth(G, 1).start === 7499 && nth(G, 1).ids.join(',') === 'C',
  'second scene starts ' + (G[1] ? G[1].start : 'none'));
check('a pen gap of 3001 ms splits the scene again', G.length === 3 && nth(G, 2).start === 10600 && nth(G, 2).ids.join(',') === 'D',
  'third scene starts ' + (G[2] ? G[2].start : 'none'));
var gEnds = G.map(function (m) { return m.end; });
check('the scene ends where its last activity ends', G.length === 3 && gEnds[0] === 4499 && gEnds[1] === 7599 &&
  gEnds[2] === 10900, 'ends ' + gEnds.join(','));

var T = SK.segment(talk());
check('speech and voice count as activity: the scene holds through a voice span',
  T.length === 2 && T[0].ids.join(',') === 'A,B,C' && T[0].end === 7599,
  'scenes ' + T.length + (T[0] ? ', first ' + T[0].ids.join(',') : ''));
check('the speech text is kept on its scene', nth(T, 0).text === 'hello');

// ---- scene button marks ----
var M = SK.segment(marks());
check('a scene mark starts a new scene inside a pen run',
  M.length === 2 && M[0].marked === false && M[1].marked === true && M[1].start === 1500,
  'scenes ' + M.length);

// ---- scene numbers and steps ----
check('the scene count is the number of scenes', SK.segment(gaps()).length === 3 && M.length === 2);
var steps = SK.laneSteps([gaps(), marks(), empty()]);
check('steps are numbered from 1 across recordings and match the scene count',
  steps.length === 5 && steps.map(function (s) { return s.n; }).join(',') === '1,2,3,4,5',
  'count ' + steps.length);
check('the last step number is the number of scenes in all recordings', nth(steps, steps.length - 1).n === 5);
check('each step names its recording and starts where its scene starts',
  nth(steps, 0).sessionId === 'gaps' && nth(steps, 0).start === 0 && nth(steps, 3).sessionId === 'marks' &&
  nth(steps, 4).start === 1500);
check('scene ids run m1, m2, m3 in order',SK.segment(gaps()).map(function (m) { return m.id; })
  .join(',') === 'm1,m2,m3');

// ---- playback to the end ----
var end = SK.stateAt(S, Infinity);
check('playback to the end shows the final sheet',
  ids(end) === 'n1,s2,s3' && json(nth(end, 1)) === json(s2) && json(nth(end, 2)) === json(s3), 'got ' + ids(end));
check('playback to the stored duration matches playback to the end',
  json(SK.stateAt(S, S.duration)) === json(end));
check('the final sheet equals the events applied in order', (function () {
  var ref = [];
  S.events.forEach(function (ev) { ref = SK.apply(ref, ev); });
  return json(ref) === json(end);
})());
check('a replace event sets the sheet to the restored items',
  ids(SK.stateAt(restore(), 1999)) === 'A' && ids(SK.stateAt(restore(), Infinity)) === 'R');

// ---- scene labels ----
check('a time shows as minutes and seconds', SK.formatTime(0) === '00:00' && SK.formatTime(2999) === '00:02' &&
  SK.formatTime(61000) === '01:01');
check('the first words of a scene are cut to the count given', SK.firstWords('one two three four', 2) === 'one two…' &&
  SK.firstWords('a b', 5) === 'a b');

// ---- the take that records the events (sketch/record.js) ----
var take = SK.startTake([], function () {});
check('a new take starts with no events, speech or voice',
  take.events.length === 0 && take.speech.length === 0 && take.voice.length === 0);
check('the take keeps the base it was started with', Array.isArray(take.base) && take.base.length === 0);
check('the microphone starts muted, so the take records no audio', SK.Mic.isMuted() === true);

SK.stopTake(take).then(function (res) {
  check('a stopped take with nothing captured gives a duration and no audio',
    res.audio === null && typeof res.duration === 'number' && res.duration >= 0, 'duration ' + res.duration);
  check('a stopped take is no longer live', take.live === false);
  finish();
});

function finish() {
  console.log('');
  console.log('playback and event checks: ' + failures + ' failed, ' + waits + ' waiting for an owner decision');
  if (failures) console.log('some playback and event checks failed');
  else console.log('all playback and event checks passed' + (waits ? ' (WAIT lines need an owner decision)' : ''));
  process.exitCode = failures ? 1 : 0;
}
