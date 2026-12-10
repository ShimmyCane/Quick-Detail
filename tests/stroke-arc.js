// Stroke smoothing: a round stroke is fitted as an arc, a wobbly one or a straight one is not.
// Run from the project folder:  node tests/stroke-arc.js
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var failures = 0;
function check(name, ok, info) { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : '')); if (!ok) failures++; }
var stubCtx = { measureText: function () { return { width: 0 }; } };
var ctx = vm.createContext({ SK: {}, window: {}, document: { createElement: function () { return { getContext: function () { return stubCtx; } }; } } });
ctx.window = ctx;
// paint.js expects SK to exist and may touch the DOM only when drawing, so loading it is enough here.
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'sketch', 'paint.js'), 'utf8'), ctx);
var SK = ctx.SK;

function ring(cx, cy, r, a0, a1, n) { var out = []; for (var i = 0; i <= n; i++) { var a = a0 + (a1 - a0) * i / n; out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return out; }
var round = ring(300, 200, 120, -Math.PI / 2, Math.PI / 2, 40);
var fit = SK.strokeArc(round);
check('a round stroke is fitted as an arc', !!fit, fit ? 'r ' + fit.r.toFixed(1) + ', sweep ' + (fit.sweep * 180 / Math.PI).toFixed(0) + ' deg' : '');
check('the fitted radius matches the stroke', fit && Math.abs(fit.r - 120) < 1);
check('the fitted centre matches the stroke', fit && Math.hypot(fit.cx - 300, fit.cy - 200) < 1);
var wobbly = round.map(function (q, i) { return [q[0] + (i % 2 ? 9 : -9), q[1] + (i % 3 ? 7 : -7)]; });
check('a wobbly stroke is not an arc', SK.strokeArc(wobbly) === null);
var straight = []; for (var i = 0; i <= 30; i++) straight.push([100 + i * 10, 100 + i * 4]);
check('a straight stroke is not an arc', SK.strokeArc(straight) === null);
var short = ring(300, 200, 120, 0, 0.2, 20);
check('a short bend is not an arc', SK.strokeArc(short) === null);
console.log(failures ? failures + ' failed' : 'all stroke arc checks passed');
process.exit(failures ? 1 : 0);
