// The Sketchy line shape: control points along each long stretch, offset by a small, bounded, repeatable wobble.
// Run from the project folder:  node tests/sketchy-line.js
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var failures = 0;
function check(name, ok, info) { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : '')); if (!ok) failures++; }
var stubCtx = { measureText: function () { return { width: 0 }; } };
var ctx = vm.createContext({ SK: {}, window: {}, document: { createElement: function () { return { getContext: function () { return stubCtx; } }; } } });
ctx.window = ctx;
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'sketch', 'paint.js'), 'utf8'), ctx);
var SK = ctx.SK, amp = SK.SKETCH.amp, gap = SK.SKETCH.gap;

// Distance of a point from the line through a and b.
function offsetFrom(p, a, b) {
  var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  return Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / len;
}

var long = [[100, 300], [900, 300]];          // a horizontal line drawn as two points, 800 px long
var out = SK.sketchPath(long, 'stroke-a');
check('the ends are kept exactly', out[0][0] === 100 && out[0][1] === 300 && out[out.length - 1][0] === 900 && out[out.length - 1][1] === 300);
check('a long line gets many control points', out.length > 40, 'points ' + out.length);
var maxOff = 0; out.forEach(function (p) { maxOff = Math.max(maxOff, offsetFrom(p, long[0], long[1])); });
check('the wobble stays within the set amplitude', maxOff <= amp + 1e-9, 'max ' + maxOff.toFixed(3) + ' px, limit ' + amp);
check('the wobble is not zero', maxOff > amp * 0.5, 'max ' + maxOff.toFixed(3) + ' px');

var longer = SK.sketchPath([[0, 0], [5000, 0]], 'stroke-a');
var maxLong = 0; longer.forEach(function (p) { maxLong = Math.max(maxLong, offsetFrom(p, [0, 0], [5000, 0])); });
check('a very long line is no more jittery than a short one', maxLong <= amp + 1e-9, 'max ' + maxLong.toFixed(3) + ' px');

var again = SK.sketchPath(long, 'stroke-a');
check('the same stroke gets the same wobble on every redraw', JSON.stringify(again) === JSON.stringify(out));
var other = SK.sketchPath(long, 'stroke-b');
check('another stroke gets a different wobble', JSON.stringify(other) !== JSON.stringify(out));

var short = SK.sketchPath([[10, 10], [10 + gap * 0.6, 10]], 'stroke-a');
check('a stretch shorter than one gap is left straight', short.length === 2, 'points ' + short.length);

var bent = SK.sketchPath([[0, 0], [200, 0], [200, 200]], 'stroke-a');
check('a bent stroke keeps its corner', bent.some(function (p) { return p[0] === 200 && p[1] === 0; }));

console.log(failures ? failures + ' failed' : 'all sketchy line checks passed');
process.exit(failures ? 1 : 0);
