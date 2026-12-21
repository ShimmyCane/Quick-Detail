// Node tests for the sketch logic (no browser needed). Run from the project folder:  node tests/sketch.js
'use strict';
require('../sketch/core.js');
require('../sketch/units.js');
require('../sketch/annot.js');
var SK = globalThis.SK;
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function near(a, b, eps) { return Math.abs(a - b) <= (eps || 1e-6); }

// A stroke that starts at t0 and lasts `len` ms, with points every 100 ms.
function stroke(id, t0, len) {
  var pts = [];
  for (var dt = 0; dt <= len; dt += 100) pts.push([dt / 100, 0, 0.5, dt]);
  return { id: id, kind: 'stroke', t0: t0, w: 0.1, pts: pts };
}
function draw(s) { return { t: s.t0, type: 'put', item: s, anim: true }; }

// ---------------- replay ----------------
var old = { id: 'old', kind: 'stroke', t0: 0, w: 0.1, pts: [[5, 5, 0.5, 0]] };
var s1 = stroke('a', 1000, 500);
var note = { id: 'n1', kind: 'note', text: 'X' };
var session = {
  base: [old],
  events: [
    draw(s1),
    { t: 1600, type: 'del', id: 'a' },
    { t: 2000, type: 'put', item: note },
    { t: 2500, type: 'put', item: { id: 'n1', kind: 'note', text: 'Y' } },
    { t: 5000, type: 'replace', items: [] }
  ]
};
check('before recording: base only', SK.stateAt(session, 0).length === 1);
check('mid-stroke: stroke is cut short', (function () {
  var st = SK.stateAt(session, 1250);
  return st.length === 2 && st[1].id === 'a' && st[1].pts.length === 3 && s1.pts.length === 6;
})());
check('del removes the stroke', !SK.stateAt(session, 1700).some(function (s) { return s.id === 'a'; }));
check('put adds a note', SK.stateAt(session, 2100).some(function (s) { return s.id === 'n1' && s.text === 'X'; }));
check('put with the same id replaces', SK.stateAt(session, 2600).filter(function (s) { return s.id === 'n1'; })[0].text === 'Y');
check('replace swaps the sheet', SK.stateAt(session, 5100).length === 0);
check('stateAt leaves base alone', session.base.length === 1);
check('restored old stroke (not live) is not cut', (function () {
  var restored = { id: 'r', kind: 'stroke', t0: 90000, w: 0.1, pts: [[0, 0, 0.5, 0], [1, 1, 0.5, 300]] };
  var s = { base: [], events: [{ t: 100, type: 'put', item: restored }] };
  return SK.stateAt(s, 200).length === 1 && SK.stateAt(s, 200)[0].pts.length === 2;
})());

// ---------------- scenes ----------------
function gap(ms) { return { base: [], speech: [], events: [draw(stroke('a', 0, 500)), draw(stroke('b', 500 + ms, 500))] }; }
check('gap of 2 s stays one scene', SK.segment(gap(2000)).length === 1);
check('gap of 3 s starts a new scene', SK.segment(gap(3000)).length === 2);

var talk = {
  base: [],
  events: [draw(stroke('a', 0, 500))],
  speech: [{ t: 800, text: 'Membrane laps shed water.' }, { t: 1200, text: 'Then the flashing.' }]
};
var m = SK.segment(talk);
check('speech joins the scene of the stroke', m.length === 1 && m[0].text === 'Membrane laps shed water. Then the flashing.' && m[0].ids.join() === 'a');

var marked = {
  base: [],
  events: [draw(stroke('a', 0, 500)), { t: 700, type: 'mark' }],
  speech: [{ t: 1500, text: 'Now the sill.' }]
};
var mm = SK.segment(marked);
check('a mark starts a new scene even mid-activity', mm.length === 2 && mm[1].marked && mm[1].text === 'Now the sill.', JSON.stringify(mm));

var voiced = { base: [], events: [draw(stroke('a', 0, 500))], voice: [[2000, 6000]], speech: [] };
check('voice activity keeps the scene going', SK.segment(voiced).length === 1 && SK.segment(voiced)[0].end === 6000);

check('edits count as activity', SK.segment({ base: [], events: [draw(stroke('a', 0, 500)), { t: 900, type: 'del', id: 'a' }] })[0].end === 900);
check('no activity gives no scenes', SK.segment({ base: [], events: [] }).length === 0);
check('firstWords', SK.firstWords('one two three four five', 3) === 'one two three…' && SK.firstWords('a b', 8) === 'a b');
check('formatTime', SK.formatTime(65400) === '01:05' && SK.formatTime(-5) === '00:00');

// ---------------- units ----------------
check('formatLength 22"', SK.formatLength(22) === '1\'-10"', SK.formatLength(22));
check('formatLength 10.5"', SK.formatLength(10.5) === '10 1/2"');
check('formatLength 1/16', SK.formatLength(0.0625) === '1/16"');
check('formatLength rounds to 1/4', SK.formatLength(3.3, 1 / 4) === '3 1/4"', SK.formatLength(3.3, 1 / 4));
check('formatLength 12"', SK.formatLength(12) === '1\'-0"');
check('formatAngle', SK.formatAngle(45.1) === '45°' && SK.formatAngle(22.4) === '22.5°');
check('scale lookup', SK.scaleOf('1"=1\'-0"').factor === 12 && SK.scaleOf('nonsense').factor === 4);

// ---------------- annotations ----------------
var ac = { factor: 4, caps: true, roundTo: 1 / 16, measure: function (t, size) { return t.length * size * 0.6; } };

check('ortho orient: dragged above -> horizontal', SK.orthoOrient([0, 0], [10, 2], [5, -6]) === 'h');
check('ortho orient: dragged right -> vertical', SK.orthoOrient([0, 0], [2, 10], [8, 5]) === 'v');

var hd = { id: 'd1', kind: 'dim', mode: 'ortho', orient: 'h', p1: [0, 0], p2: [22, 5], at: [11, -4] };
check('ortho measure ignores the off-axis part', near(SK.dimMeasure(hd), 22) && SK.dimText(hd, ac) === '1\'-10"');
check('override with <> keeps the measured value', SK.dimText(Object.assign({}, hd, { text: '<> CLR.' }), ac) === '1\'-10" CLR.');
var al = { id: 'd2', kind: 'dim', mode: 'aligned', p1: [0, 0], p2: [3, 4], at: [0, 10] };
check('aligned measures true length', near(SK.dimMeasure(al), 5) && SK.dimText(al, ac) === '5"');
var lay = SK.dimLayout(hd, ac);
check('dimension line sits at the dragged height', near(lay.A[1], -4) && near(lay.B[1], -4) && near(lay.A[0], 0) && near(lay.B[0], 22));
check('dimension text is upright and above the line', lay.prims.some(function (p) { return p.k === 'text' && near(p.rot, 0) && p.at[1] < -4; }));
var vd = { id: 'd3', kind: 'dim', mode: 'ortho', orient: 'v', p1: [0, 0], p2: [0, 10], at: [6, 5] };
check('vertical dimension text reads from the right', SK.dimLayout(vd, ac).prims.some(function (p) { return p.k === 'text' && near(Math.abs(p.rot), Math.PI / 2); }));
var ang = { id: 'd4', kind: 'dim', mode: 'angular', vertex: [0, 0], p1: [10, 0], p2: [0, 10], at: [5, 5] };
check('angular measures the inside angle', near(SK.dimMeasure(ang), 90) && SK.dimText(ang, ac) === '90°');
check('angular outside angle when dragged outside', near(SK.dimMeasure(Object.assign({}, ang, { at: [-5, -5] })), 270));

var nt = { id: 'n1', kind: 'note', text: 'self-adhered membrane lapped 4 in', at: [10, 0], width: 6, height: null, leaders: [{ id: 'l1', tip: [0, 5], bends: [], arrow: 'filled' }] };
var nl = SK.noteLayout(nt, ac);
var texts = nl.prims.filter(function (p) { return p.k === 'text'; });
check('note text wraps to its width', texts.length > 1 && texts.every(function (p) { return ac.measure(p.text, p.size) <= 6 + 1e-9 || p.text.indexOf(' ') < 0; }), texts.length + ' lines');
check('note text in capitals', texts[0].text === texts[0].text.toUpperCase());
check('leader from the left: text left-justified, leader ends at the left side', nl.align === 'left' && nl.leaderPaths[0][nl.leaderPaths[0].length - 1][0] < 10);
check('leader has a horizontal landing', near(nl.leaderPaths[0][1][1], nl.leaderPaths[0][2][1]));
check('filled arrowhead at the tip', nl.prims.some(function (p) { return p.k === 'path' && p.fill && p.pts[0][0] === 0 && p.pts[0][1] === 5; }));
var nr = SK.noteLayout(Object.assign({}, nt, { leaders: [{ id: 'l1', tip: [30, 5], bends: [], arrow: 'dot' }] }), ac);
check('leader from the right: text right-justified', nr.align === 'right' && nr.prims.some(function (p) { return p.k === 'dot'; }));
var fixed = SK.noteLayout(Object.assign({}, nt, { height: nl.lineH }), ac);
check('manual height clips with an ellipsis', fixed.prims.filter(function (p) { return p.k === 'text'; }).length === 1 && /…$/.test(fixed.prims[0].text));
check('hit a note inside its box', SK.hitItem(nt, [12, 1], 0.1, ac) && !SK.hitItem(nt, [40, 40], 0.1, ac));
check('hit a dimension on its line', SK.hitItem(hd, [11, -4], 0.1, ac));
check('bounds include the leader tip', SK.itemBounds(nt, ac).minx <= 0);

var st = { id: 's', kind: 'stroke', t0: 0, w: 0.1, pts: [[0, 0, 0.5, 0], [10, 0, 0.5, 0]] };
check('snap to a stroke end first', SK.snap([st], [10.2, 0.1], 0.5).kind === 'point');
check('snap onto a stroke', (function () { var s = SK.snap([st], [5, 0.3], 0.5); return s.kind === 'line' && near(s.p[1], 0); })());
check('no snap when far', SK.snap([st], [5, 5], 0.5).kind === null);

// ---------------- colour, weight and grid ----------------
check('default gray background: black ink', SK.inkFor('ink', '#bdbdbd') === '#111111');
check('black ink turns white on black', SK.inkFor('ink', '#000000') === '#f4f4f2');
check('black ink turns white on slate', SK.inkFor('ink', '#2b3a4a') === '#f4f4f2');
check('black ink stays black on white and cream', SK.inkFor('ink', '#ffffff') === '#111111' && SK.inkFor('ink', '#f3ead7') === '#111111');
check('a named pen keeps its colour on any background', SK.inkFor('red', '#000000') === SK.PENS.red && SK.inkFor('blue', '#ffffff') === SK.PENS.blue);
check('an unknown colour falls back to black', SK.inkFor('chartreuse', '#ffffff') === '#111111');
check('a custom #rrggbb pen is drawn as itself', SK.inkFor('#12AB34', '#000000') === '#12ab34' && SK.inkFor('#12ab3', '#fff') === '#111111');
check('luma runs from black to white', near(SK.luma('#000000'), 0) && near(SK.luma('#ffffff'), 1, 1e-9));
check('four line weights, heaviest last', Object.keys(SK.WEIGHTS).length === 4 && SK.WEIGHTS.w4 > SK.WEIGHTS.w3 && SK.WEIGHTS.w3 > SK.WEIGHTS.w2 && SK.WEIGHTS.w2 > SK.WEIGHTS.w1);
check('grid follows the scale: a minor square is one printed inch, and the steps run 1/8" to 8 feet', near(SK.gridStep(4), 4) && near(SK.gridStep(48), 48) && SK.GRID_STEPS[0] === 0.125 && SK.GRID_STEPS[SK.GRID_STEPS.length - 1] === 96);

// Grid shades: 80% white (#cccccc) gives minor 70% (179) and major 55% (140); a dark background gets lighter lines.
check('grid shades on 80% white: minor 70%, major 55%', SK.gridShades('#cccccc').minor === 'rgb(179,179,179)' && SK.gridShades('#cccccc').major === 'rgb(140,140,140)');
check('grid shades stay a shade of a coloured background', SK.gridShades('#ccaa88').minor.indexOf('rgb(') === 0 && SK.gridShades('#000000').minor === 'rgb(26,26,26)');

// Graphic scale bar: whole increments only, drawn at its true length for the zoom.
// On a 1000 px screen the bar must sit between 330 px and 500 px.
check('scale bar at 24 px per inch is 18" (1\'-6") at 432 px', (function () { var b = SK.scaleBarChoice(24, 1000); return b.inches === 18 && b.label === "1'-6\"" && near(b.px, 432); })());
check('scale bar at 10 px per inch is 36" (3\') at 360 px', (function () { var b = SK.scaleBarChoice(10, 1000); return b.inches === 36 && b.label === "3'" && near(b.px, 360); })());
check('scale bar at 1.2 px per inch is 32\' (384 in.) at 460.8 px', (function () { var b = SK.scaleBarChoice(1.2, 1000); return b.inches === 384 && b.label === "32'" && near(b.px, 460.8); })());
check('scale bar marks: 1", 12", 2\', 1\'-6"', SK.formatScaleLabel(1) === '1"' && SK.formatScaleLabel(24) === "2'" && SK.formatScaleLabel(12) === '12"' && SK.formatScaleLabel(18) === "1'-6\"");
check('scale bar at 250 px per inch is 1½" (375 px), not 1" or 2"', (function () { var b = SK.scaleBarChoice(250, 1000); return b.inches === 1.5 && b.label === '1½"' && near(b.px, 375); })());
check('scale bar at 200 px per inch is 2" (400 px)', (function () { var b = SK.scaleBarChoice(200, 1000); return b.inches === 2 && b.label === '2"'; })());
check('scale bar stays between a third and half of the screen at every zoom it can', (function () {
  for (var z = 0.25; z <= 500; z *= 1.01) {   // reachable range: 1 inch is at most half the screen, and 1,536 inches at least a third
    var b = SK.scaleBarChoice(z, 1000);
    if (b.px < 330 - 1e-6 || b.px > 500 + 1e-6) return false;
  }
  return true;
})());
check('scale bar labels are whole numbers at every zoom', (function () {
  for (var z = 1; z <= 400; z += 0.7) {
    var b = SK.scaleBarChoice(z, 1000);
    if (!b || !/^\d+(½)?("|'(-\d+")?)$/.test(b.label) || SK.SCALE_BAR_STEPS.indexOf(b.inches) < 0) return false;
  }
  return true;
})());
check('scale bar grows and shrinks with zoom while its label holds (the right edge moves)', (function () { var a = SK.scaleBarChoice(20, 1000), b = SK.scaleBarChoice(22, 1000); return a.inches === 18 && b.inches === 18 && b.px > a.px; })());
check('scale bar refuses a zoom of zero', SK.scaleBarChoice(0, 1000) === null);

// Scale change: annotations keep their paper size. The note box and a dimension's offset follow the factor; anchors stay.
(function () {
  var fake = function (text, size) { return text.length * size * 0.6; };
  var note = { kind: 'note', text: 'WOOD SILL FLASHING', at: [14, -4], width: 6, height: null, size: 3 / 32, leaders: [{ tip: [6, 0] }] };
  var ac4 = { factor: 4, caps: false, roundTo: 1 / 16, measure: fake };
  var ac8 = { factor: 8, caps: false, roundTo: 1 / 16, measure: fake };
  var scaled = SK.rescaleAnnotations([note], 2)[0];
  check('scale change doubles a note box when the factor doubles', near(scaled.width, 12) && near(scaled.at[0], 14) && near(scaled.leaders[0].tip[0], 6));
  check('a note wraps to the same number of lines after the scale change', SK.noteLayout(note, ac4).prims.filter(function (p) { return p.k === 'text'; }).length === SK.noteLayout(scaled, ac8).prims.filter(function (p) { return p.k === 'text'; }).length);
  var dim = { kind: 'dim', mode: 'ortho', orient: 'h', p1: [0, 0], p2: [12, 0], at: [6, 3] };
  var dimScaled = SK.rescaleAnnotations([dim], 2)[0];
  check('an ortho dimension offset doubles with the factor; its points stay', near(dimScaled.at[1], 6) && dimScaled.p1[0] === 0 && dimScaled.p2[0] === 12);
  var al = { kind: 'dim', mode: 'aligned', p1: [0, 0], p2: [10, 10], at: [0, 10] };
  var alScaled = SK.rescaleAnnotations([al], 3)[0];
  check('an aligned dimension offset scales across its line: (0,10) at ratio 3 goes to (-10,20)', near(alScaled.at[0], -10, 1e-6) && near(alScaled.at[1], 20, 1e-6));
  check('ratio 1 leaves items as they are', SK.rescaleAnnotations([note], 1)[0] === note);
  var pen = { kind: 'stroke', id: 'ps', w: 0.05, pts: [[0, 0, 0.5, 0], [4, 0, 0.5, 1]], keep: 60 };
  var penScaled = SK.rescaleAnnotations([pen], 2)[0];
  check('a pen line doubles its width with the factor, so it keeps its paper thickness', near(penScaled.w, 0.1, 1e-9) && penScaled.pts[1][0] === 4 && penScaled.keep === 60);
  check('the pen line in the source is not changed by the rescale', pen.w === 0.05);
  var legacy = { kind: 'stroke', id: 'old', pts: [[0, 0, 0.5, 0], [1, 0, 0.5, 1]] };
  check('a line with no stored width is left as it is', SK.rescaleAnnotations([legacy], 2)[0].w === undefined);
})();

console.log(failures ? failures + ' failed' : 'all passed');
process.exit(failures ? 1 : 0);
