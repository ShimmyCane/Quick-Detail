// Node tests for dimension maths: the measured length (ortho, aligned, angular), the label text (rounding to the
// Settings choices), the placement of the line and text for a simple horizontal and vertical case, and the
// zero-length and same-point cases. Fixed inputs, exact expected outputs. Run from the project folder:
//   node tests/dimension-math.js
//
// Browser only, not run here (listed so nothing is skipped silently):
//   - The Settings rounding drop-down (sketch/app/settings.js, renderSettings). It needs the DOM. This test reads the
//     four choices from the ROUNDINGS line in sketch/app/base.js instead, so the list is checked against the source.
//   - The page's drawing context (sketch/app/base.js, acFor). It needs the open detail and the screen. The context
//     built here has the same fields by hand, with a fixed text measure that dimension maths does not use.
// No dimension function is browser only: sketch/annot.js dimension code is pure.
'use strict';
var fs = require('fs');
var path = require('path');
var vm = require('vm');
require('../sketch/core.js');
require('../sketch/units.js');
require('../sketch/annot.js');
var SK = globalThis.SK;
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function near(a, b) { return Math.abs(a - b) <= 1e-9; }
function samePt(a, b) { return near(a[0], b[0]) && near(a[1], b[1]); }
function mid(a, b) { return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
function finite(v) {
  if (typeof v === 'number') return isFinite(v);
  if (Array.isArray(v)) return v.every(finite);
  if (v && typeof v === 'object') return Object.keys(v).every(function (k) { return finite(v[k]); });
  return true;
}

// The Settings choices, read from the source so a change there is seen here.
var baseSrc = fs.readFileSync(path.join(__dirname, '..', 'sketch', 'app', 'base.js'), 'utf8');
var roundLine = /^var ROUNDINGS = .*;$/m.exec(baseSrc);
var ROUNDINGS = roundLine ? vm.runInNewContext(roundLine[0].replace(/^var /, '') + ' ROUNDINGS', {}) : [];
check('Settings offers the four roundings 1/16, 1/8, 1/4, 1/2', ROUNDINGS.map(function (r) { return r.l; }).join() === '1/16"' + ',1/8"' + ',1/4"' + ',1/2"'
  && ROUNDINGS.map(function (r) { return r.v; }).join() === [1 / 16, 1 / 8, 1 / 4, 1 / 2].join(), ROUNDINGS.map(function (r) { return r.l; }).join(' '));

// The context the page passes (the text measure is not used by dimension maths, so it is a stub here).
// factor 4 is 3" = 1'-0". The paper sizes then give: gap 0.25, over 0.5, text height 0.375 (in real inches).
function ctx(roundTo) { return { factor: 4, caps: true, roundTo: roundTo || 1 / 16, measure: function (t) { return t.length; } }; }
var AC = ctx();

// ---------------- 1. measured length ----------------
var ortho = { id: 'o1', kind: 'dim', mode: 'ortho', orient: 'h', p1: [0, 0], p2: [22, 5], at: [11, -4] };
check('ortho horizontal measures the x run only (22, not the diagonal)', near(SK.dimMeasure(ortho), 22), String(SK.dimMeasure(ortho)));
var orthoV = { id: 'o2', kind: 'dim', mode: 'ortho', orient: 'v', p1: [2, 1], p2: [5, 13], at: [9, 7] };
check('ortho vertical measures the y run only (12)', near(SK.dimMeasure(orthoV), 12), String(SK.dimMeasure(orthoV)));
var orthoBack = { id: 'o3', kind: 'dim', mode: 'ortho', orient: 'h', p1: [10, 0], p2: [4, 0], at: [7, -2] };
check('ortho measures a run drawn right to left as a positive length (6)', near(SK.dimMeasure(orthoBack), 6), String(SK.dimMeasure(orthoBack)));

var aligned = { id: 'a1', kind: 'dim', mode: 'aligned', p1: [0, 0], p2: [3, 4], at: [0, 10] };
check('aligned measures the true length of a 3-4-5 line (5)', near(SK.dimMeasure(aligned), 5), String(SK.dimMeasure(aligned)));
var alignedShift = { id: 'a2', kind: 'dim', mode: 'aligned', p1: [1, 1], p2: [4, 5], at: [9, 9] };
check('aligned length does not depend on where the line sits (5)', near(SK.dimMeasure(alignedShift), 5), String(SK.dimMeasure(alignedShift)));
var alignedDiag = { id: 'a3', kind: 'dim', mode: 'aligned', p1: [0, 0], p2: [1, 1], at: [0, 3] };
check('aligned diagonal of a unit square is sqrt(2)', near(SK.dimMeasure(alignedDiag), Math.SQRT2), String(SK.dimMeasure(alignedDiag)));

var V = [0, 0];
var angle90 = { id: 'g1', kind: 'dim', mode: 'angular', vertex: V, p1: [10, 0], p2: [0, 10], at: [5, 5] };
check('angular: right angle between the two legs (90)', near(SK.dimMeasure(angle90), 90), String(SK.dimMeasure(angle90)));
var angle45 = { id: 'g2', kind: 'dim', mode: 'angular', vertex: V, p1: [10, 0], p2: [10, 10], at: [8, 2] };
check('angular: 45 degrees', near(SK.dimMeasure(angle45), 45), String(SK.dimMeasure(angle45)));
var angle30 = { id: 'g3', kind: 'dim', mode: 'angular', vertex: V, p1: [10, 0], p2: [10 * Math.cos(Math.PI / 6), 10 * Math.sin(Math.PI / 6)], at: [6, 1] };
check('angular: 30 degrees', near(SK.dimMeasure(angle30), 30), String(SK.dimMeasure(angle30)));
var angleOut = { id: 'g4', kind: 'dim', mode: 'angular', vertex: V, p1: [10, 0], p2: [0, 10], at: [-5, -5] };
check('angular: arc dragged to the outside gives the reflex angle (270)', near(SK.dimMeasure(angleOut), 270), String(SK.dimMeasure(angleOut)));

// ---------------- 2. label text and rounding ----------------
check('label: 22 inches at 1/16 is 1\'-10"', SK.dimText(ortho, AC) === '1\'-10"', SK.dimText(ortho, AC));
check('label: 5 inches is 5"', SK.dimText(aligned, AC) === '5"', SK.dimText(aligned, AC));
check('label: 12 inches is 1\'-0"', SK.dimText({ id: 'l1', kind: 'dim', mode: 'ortho', orient: 'h', p1: [0, 0], p2: [12, 0], at: [6, -2] }, AC) === '1\'-0"');
check('label: 48 inches is 4\'-0"', SK.dimText({ id: 'l2', kind: 'dim', mode: 'ortho', orient: 'h', p1: [0, 0], p2: [48, 0], at: [24, -2] }, AC) === '4\'-0"');
check('label: 13.25 inches is 1\'-1 1/4"', SK.dimText({ id: 'l3', kind: 'dim', mode: 'ortho', orient: 'h', p1: [0, 0], p2: [13.25, 0], at: [6, -2] }, AC) === '1\'-1 1/4"');
check('label: 1.5 inches is 1 1/2"', SK.formatLength(1.5, 1 / 16) === '1 1/2"');

// Rounding to the nearest 1/16 (ties go up).
check('1/16 rounding: 1.02 (16.32 sixteenths) rounds down to 1"', SK.formatLength(1.02, 1 / 16) === '1"', SK.formatLength(1.02, 1 / 16));
check('1/16 rounding: 1.04 (16.64 sixteenths) rounds up to 1 1/16"', SK.formatLength(1.04, 1 / 16) === '1 1/16"', SK.formatLength(1.04, 1 / 16));
check('1/16 rounding: 1.03125 (exactly halfway) rounds up to 1 1/16"', SK.formatLength(1.03125, 1 / 16) === '1 1/16"', SK.formatLength(1.03125, 1 / 16));
check('1/16 rounding: 11.97 rounds up to a whole foot, 1\'-0"', SK.formatLength(11.97, 1 / 16) === '1\'-0"', SK.formatLength(11.97, 1 / 16));
check('1/16 rounding: 0.03 rounds to 0"', SK.formatLength(0.03, 1 / 16) === '0"', SK.formatLength(0.03, 1 / 16));

// Each Settings choice, on the same 1.3 inch and 1.45 inch values.
check('Settings 1/8": 1.3 -> 1 1/4"', SK.formatLength(1.3, 1 / 8) === '1 1/4"', SK.formatLength(1.3, 1 / 8));
check('Settings 1/8": 1.45 -> 1 1/2"', SK.formatLength(1.45, 1 / 8) === '1 1/2"', SK.formatLength(1.45, 1 / 8));
check('Settings 1/4": 1.3 -> 1 1/4"', SK.formatLength(1.3, 1 / 4) === '1 1/4"', SK.formatLength(1.3, 1 / 4));
check('Settings 1/4": 1.4 -> 1 1/2"', SK.formatLength(1.4, 1 / 4) === '1 1/2"', SK.formatLength(1.4, 1 / 4));
check('Settings 1/2": 1.2 -> 1"', SK.formatLength(1.2, 1 / 2) === '1"', SK.formatLength(1.2, 1 / 2));
check('Settings 1/2": 1.25 (halfway) -> 1 1/2"', SK.formatLength(1.25, 1 / 2) === '1 1/2"', SK.formatLength(1.25, 1 / 2));
check('Settings 1/2": 3.7 -> 3 1/2"', SK.formatLength(3.7, 1 / 2) === '3 1/2"', SK.formatLength(3.7, 1 / 2));

// The page's context carries the Settings value, so the label follows the choice.
ROUNDINGS.forEach(function (r) {
  var got = SK.dimText({ id: 'r', kind: 'dim', mode: 'aligned', p1: [0, 0], p2: [1.3, 0], at: [0, -1] }, ctx(r.v));
  var want = { '1/16"': '1 5/16"', '1/8"': '1 1/4"', '1/4"': '1 1/4"', '1/2"': '1 1/2"' }[r.l];
  check('label at Settings ' + r.l + ' for a 1.3 inch dimension is ' + want, got === want, got);
});
check('label: a dimension\'s own roundTo (1/4) beats the Settings value (1/16)',
  SK.dimText({ id: 'r2', kind: 'dim', mode: 'aligned', p1: [0, 0], p2: [1.3, 0], at: [0, -1], roundTo: 1 / 4 }, AC) === '1 1/4"');
check('label: a dimension with roundTo null uses the Settings value',
  SK.dimText({ id: 'r3', kind: 'dim', mode: 'aligned', p1: [0, 0], p2: [1.3, 0], at: [0, -1], roundTo: null }, ctx(1 / 2)) === '1 1/2"');

// Angular labels: degrees, half a degree, not the length rounding.
check('angular label: 90 is "90°"', SK.dimText(angle90, AC) === '90°', SK.dimText(angle90, AC));
check('angular label: 45.2 is "45°" (half-degree steps)', SK.formatAngle(45.2) === '45°', SK.formatAngle(45.2));
check('angular label: 45.25 is "45.5°"', SK.formatAngle(45.25) === '45.5°', SK.formatAngle(45.25));

// Text override: <> stands for the measured value.
check('override "<> TYP" shows the value then TYP', SK.dimText(Object.assign({}, ortho, { text: '<> TYP' }), AC) === '1\'-10" TYP');
check('override with no <> shows only its own text', SK.dimText(Object.assign({}, ortho, { text: 'CLR' }), AC) === 'CLR');
check('override "<> x <>" replaces every <>', SK.dimText(Object.assign({}, aligned, { text: '<> x <>' }), AC) === '5" x 5"');
check('an empty override shows the measured value', SK.dimText(Object.assign({}, aligned, { text: '' }), AC) === '5"');

// ---------------- 3. placement, horizontal and vertical ----------------
// Horizontal: from (0,0) to (10,0), dragged to y = -2. Factor 4 gives gap 0.25, over 0.5, text height 0.375.
var hd = { id: 'p1', kind: 'dim', mode: 'ortho', orient: 'h', p1: [0, 0], p2: [10, 0], at: [5, -2] };
var hl = SK.dimLayout(hd, AC);
check('horizontal: the dimension line runs from A (0,-2) to B (10,-2)', samePt(hl.A, [0, -2]) && samePt(hl.B, [10, -2]));
check('horizontal: left extension line runs from (0,-0.25) to (0,-2.5)',
  samePt(hl.prims[0].pts[0], [0, -0.25]) && samePt(hl.prims[0].pts[1], [0, -2.5]), JSON.stringify(hl.prims[0].pts));
check('horizontal: right extension line runs from (10,-0.25) to (10,-2.5)',
  samePt(hl.prims[1].pts[0], [10, -0.25]) && samePt(hl.prims[1].pts[1], [10, -2.5]), JSON.stringify(hl.prims[1].pts));
check('horizontal: dimension line runs past each end by the gap, (-0.25,-2) to (10.25,-2)',
  samePt(hl.prims[2].pts[0], [-0.25, -2]) && samePt(hl.prims[2].pts[1], [10.25, -2]), JSON.stringify(hl.prims[2].pts));
check('horizontal: a tick is centred on each end of the line',
  samePt(mid(hl.prims[3].pts[0], hl.prims[3].pts[1]), [0, -2]) && samePt(mid(hl.prims[4].pts[0], hl.prims[4].pts[1]), [10, -2]));
var hText = hl.prims.filter(function (p) { return p.k === 'text'; });
check('horizontal: one text, "10\"", upright, centred, above the line at (5,-2.25)',
  hText.length === 1 && hText[0].text === '10"' && near(hText[0].rot, 0) && hText[0].align === 'center'
  && samePt(hText[0].at, [5, -2.25]) && near(hText[0].size, 0.375), JSON.stringify(hText));

// Vertical: from (0,0) to (0,10), dragged to x = -2.
var vd = { id: 'p2', kind: 'dim', mode: 'ortho', orient: 'v', p1: [0, 0], p2: [0, 10], at: [-2, 5] };
var vl = SK.dimLayout(vd, AC);
check('vertical: the dimension line runs from A (-2,0) to B (-2,10)', samePt(vl.A, [-2, 0]) && samePt(vl.B, [-2, 10]));
check('vertical: top extension line runs from (-0.25,0) to (-2.5,0)',
  samePt(vl.prims[0].pts[0], [-0.25, 0]) && samePt(vl.prims[0].pts[1], [-2.5, 0]), JSON.stringify(vl.prims[0].pts));
check('vertical: bottom extension line runs from (-0.25,10) to (-2.5,10)',
  samePt(vl.prims[1].pts[0], [-0.25, 10]) && samePt(vl.prims[1].pts[1], [-2.5, 10]), JSON.stringify(vl.prims[1].pts));
check('vertical: dimension line runs past each end by the gap, (-2,-0.25) to (-2,10.25)',
  samePt(vl.prims[2].pts[0], [-2, -0.25]) && samePt(vl.prims[2].pts[1], [-2, 10.25]), JSON.stringify(vl.prims[2].pts));
var vText = vl.prims.filter(function (p) { return p.k === 'text'; });
check('vertical: one text, "10\"", turned a quarter turn, centred at (-1.75,5)',
  vText.length === 1 && vText[0].text === '10"' && near(vText[0].rot, Math.PI / 2) && vText[0].align === 'center'
  && samePt(vText[0].at, [-1.75, 5]), JSON.stringify(vText));

// ---------------- 4. zero length and same points ----------------
var zo = { id: 'z1', kind: 'dim', mode: 'ortho', orient: 'h', p1: [3, 3], p2: [3, 3], at: [3, 1] };
check('zero-length ortho measures 0', near(SK.dimMeasure(zo), 0), String(SK.dimMeasure(zo)));
check('zero-length ortho reads 0"', SK.dimText(zo, AC) === '0"', SK.dimText(zo, AC));
check('zero-length ortho layout has finite numbers only', finite(SK.dimLayout(zo, AC)));

var za = { id: 'z2', kind: 'dim', mode: 'aligned', p1: [3, 3], p2: [3, 3], at: [3, 1] };
check('zero-length aligned measures 0', near(SK.dimMeasure(za), 0), String(SK.dimMeasure(za)));
check('zero-length aligned reads 0"', SK.dimText(za, AC) === '0"', SK.dimText(za, AC));
check('zero-length aligned layout has finite numbers only', finite(SK.dimLayout(za, AC)));
check('zero-length aligned: both ends are the same point', samePt(SK.dimLayout(za, AC).A, SK.dimLayout(za, AC).B));

var tiny = { id: 'z3', kind: 'dim', mode: 'aligned', p1: [0, 0], p2: [0.01, 0], at: [0, -1] };
check('a length under 1/32 inch reads 0" at 1/16', SK.dimText(tiny, AC) === '0"', SK.dimText(tiny, AC));

var samePtAng = { id: 'z4', kind: 'dim', mode: 'angular', vertex: V, p1: [10, 0], p2: [10, 0], at: [5, 5] };
check('angular with both points the same measures 0 degrees', near(SK.dimMeasure(samePtAng), 0), String(SK.dimMeasure(samePtAng)));
check('angular with both points the same reads "0°"', SK.dimText(samePtAng, AC) === '0°', SK.dimText(samePtAng, AC));
var sameRay = { id: 'z5', kind: 'dim', mode: 'angular', vertex: V, p1: [10, 0], p2: [20, 0], at: [5, 5] };
check('angular with both points on one ray measures 0 degrees', near(SK.dimMeasure(sameRay), 0), String(SK.dimMeasure(sameRay)));
check('angular same-point layout has finite numbers only', finite(SK.dimLayout(samePtAng, AC)));

console.log(failures ? failures + ' failed' : 'all dimension math checks passed');
process.exit(failures ? 1 : 0);
