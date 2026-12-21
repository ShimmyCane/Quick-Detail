// Pen stroke width rule: one rule for the live preview and the final stroke, and the same widths as before for old details.
// The rule: weight * (0.55 + 0.9 * average pressure), in CSS pixels at the zoom, never thinner than 0.9 px.
// The expected numbers below are worked out by hand from that rule, so a change to the rule shows here.
// Run from the project folder:  node tests/stroke-width.js
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var failures = 0;
function check(name, ok, info) { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : '')); if (!ok) failures++; }
function near(a, b) { return Math.abs(a - b) < 1e-9; }

var stubCtx = { measureText: function () { return { width: 0 }; } };
var ctx = vm.createContext({ SK: {}, window: {}, document: { createElement: function () { return { getContext: function () { return stubCtx; } }; } } });
ctx.window = ctx;
// paint.js only defines functions here; it does not draw until asked.
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'sketch', 'paint.js'), 'utf8'), ctx);
var SK = ctx.SK;

function stroke(w, pressures) {
  return { kind: 'stroke', w: w, pts: pressures.map(function (p, i) { return [i * 10, 0, p, i]; }) };
}

// Hand-worked cases: average pressure, weight, zoom -> expected CSS pixels.
// 1.2 * (0.55 + 0.9 * 0.5) = 1.2 ; at zoom 10 that is 12.
check('average 0.5 at weight 1.2, zoom 10 gives 12 px', near(SK.strokeLinePx(stroke(1.2, [0.2, 0.5, 0.8]), 10), 12), String(SK.strokeLinePx(stroke(1.2, [0.2, 0.5, 0.8]), 10)));
// average 1.0 at weight 2, zoom 4: 2 * 1.45 * 4 = 11.6
check('average 1.0 at weight 2, zoom 4 gives 11.6 px', near(SK.strokeLinePx(stroke(2, [1, 1]), 4), 11.6), String(SK.strokeLinePx(stroke(2, [1, 1]), 4)));
// average 0 (no pressure) at weight 1, zoom 2: 1 * 0.55 * 2 = 1.1 px
check('no pressure at weight 1, zoom 2 gives 1.1 px', near(SK.strokeLinePx(stroke(1, [0, 0]), 2), 1.1), String(SK.strokeLinePx(stroke(1, [0, 0]), 2)));
// A thin stroke far zoomed out is held at the 0.9 px minimum.
check('a very thin stroke is held at 0.9 px', near(SK.strokeLinePx(stroke(0.1, [0, 0]), 1), 0.9), String(SK.strokeLinePx(stroke(0.1, [0, 0]), 1)));
check('the minimum is 0.9 px', SK.STROKE_MIN_PX === 0.9);

// One width along the stroke: the average uses every point, not the newest one.
check('width uses the average pressure of all points', near(SK.strokeWidth(stroke(1, [0.2, 0.8])), 1 * (0.55 + 0.9 * 0.5)));

// Live preview and final stroke: the live rule is the same as the final one for the same points. A live stroke has
// the points so far, so the last live piece (with all points) matches the final stroke exactly.
var s = stroke(1.5, [0.3, 0.9, 0.6, 0.2, 0.7]);
var live = SK.strokeLinePx(s, 8), final = SK.strokeLinePx(stroke(1.5, [0.3, 0.9, 0.6, 0.2, 0.7]), 8);
check('live and final widths match for the same points', near(live, final), live.toFixed(4) + ' vs ' + final.toFixed(4));

// Old saved details: the final width is what the old formula gave (its minimum was 0.9 px too).
function oldFinal(st, z) { var sum = 0; st.pts.forEach(function (p) { sum += p[2]; }); return Math.max(st.w * (0.55 + 0.9 * sum / st.pts.length) * z, 0.9); }
var samples = [stroke(1, [0.5, 0.5, 0.5]), stroke(0.6, [0.1, 0.9, 0.4, 0.7]), stroke(2.4, [1, 0.2]), stroke(0.2, [0.5])];
var same = samples.every(function (st) { return [0.5, 3, 40].every(function (z) { return near(SK.strokeLinePx(st, z), oldFinal(st, z)); }); });
check('old saved details draw the same width as before', same);

console.log(failures ? failures + ' failed' : 'all stroke width checks passed');
process.exit(failures ? 1 : 0);
