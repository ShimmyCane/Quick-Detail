// Pen calibration math, on synthetic drift: a pencil that lands a few pixels off, more so towards one corner, is
// calibrated from followed lines and then checked on points it was not calibrated with.
// Run from the project folder:  node tests/pen-calibration.js
'use strict';
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

var ctx = vm.createContext({ SK: {} });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'sketch', 'pen-cal.js'), 'utf8'), ctx);
var SK = ctx.SK;

// The pencil's error at a point: a shift, a slow turn, and a wave, all a few pixels (the size of a real drift).
function drift(p) {
  var x = p[0], y = p[1];
  return [3 + 0.006 * y - 0.004 * x + 2.5 * Math.sin(x / 140), -2 + 0.005 * x + 2.5 * Math.cos(y / 110)];
}
// Where the pencil lands for a target point: the target plus its drift.
function landed(t) { var e = drift(t); return [t[0] + e[0], t[1] + e[1]]; }
// Deterministic jitter so the test is repeatable.
var seed = 7;
function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; }

var W = 1000, H = 700, segs = SK.penTargets(W, H);

// Drawn points: along each target, every 8 px, with the drift added and a little hand jitter.
function drawAlong(list) {
  var out = [];
  list.forEach(function (s) {
    var len = Math.hypot(s[2] - s[0], s[3] - s[1]), n = Math.ceil(len / 8);
    for (var i = 0; i <= n; i++) {
      var u = i / n, t = [s[0] + u * (s[2] - s[0]), s[1] + u * (s[3] - s[1])];
      var d = landed(t);
      out.push({ t: t, d: [d[0] + rnd() * 1.2, d[1] + rnd() * 1.2] });
    }
  });
  return out;
}

var drawn = drawAlong(segs);
var pairs = SK.penPairs(drawn.map(function (p) { return p.d; }), segs, SK.PEN_FOLLOW_PX);
// Points within a few pixels of a crossing are left out on purpose, so a fair share of points is kept, not all.
check('calibration: most followed points are paired with a line', pairs.length > drawn.length * 0.8, pairs.length + ' of ' + drawn.length);

var profile = SK.penBuildProfile(pairs, { tilt: 55, drawn: drawn.map(function (p) { return p.d; }), segs: segs });
check('a profile is built from the followed lines', !!profile);
check('the drift before calibration is a few pixels', profile.before > 2, profile.before.toFixed(2) + ' px');
check('the drift after calibration is under 1.5 px', profile.after < 1.5, profile.after.toFixed(2) + ' px');
check('the tilt is kept with the profile', profile.tilt === 55);
check('the saved profile stays small', JSON.stringify(profile).length < 4000, JSON.stringify(profile).length + ' bytes');

// Points the calibration did not see: other places on the screen, with the same drift.
var fresh = [];
for (var i = 0; i < 300; i++) {
  var x = 60 + ((i * 97) % (W - 120)), y = 60 + ((i * 53) % (H - 120));
  var t = [x + 0.5 * rnd() * 10, y + 0.5 * rnd() * 10];
  var d = landed(t);
  fresh.push({ t: t, d: [d[0] + rnd() * 1.2, d[1] + rnd() * 1.2] });
}
var before = SK.penError(fresh, null), after = SK.penError(fresh, profile);
check('on new points the drift drops by more than two thirds', after < before / 3, before.toFixed(2) + ' px -> ' + after.toFixed(2) + ' px');
check('on new points the error after correction is under 1.5 px', after < 1.5, after.toFixed(2) + ' px');

// The default profile (no profile) leaves every point where it is.
var p0 = [412.5, 233.25];
var same = SK.penCorrect(null, p0);
check('no profile leaves a point as it is', same[0] === p0[0] && same[1] === p0[1]);

// A pure stretch and shift is recovered exactly by the straight-line map.
var pure = segs.map(function (s) { return s; });
var pureDrawn = drawAlong(pure).map(function (p) { return { t: p.t, d: [1.01 * p.t[0] + 3, 0.99 * p.t[1] - 2] }; });
var pureRaw = pureDrawn.map(function (p) { return p.d; });
var pureProfile = SK.penBuildProfile(SK.penPairs(pureRaw, segs, SK.PEN_FOLLOW_PX), { drawn: pureRaw, segs: segs });
check('a stretch and shift alone is corrected almost exactly', pureProfile && pureProfile.after < 0.3, pureProfile ? pureProfile.after.toFixed(3) + ' px' : 'no profile');

// Nothing followed: no profile, rather than a wrong one.
check('no followed points gives no profile', SK.penBuildProfile([], null) === null);

// One profile per way of holding the pen. The drift grows as a tilt-free pen tilts, so a profile calibrated upright
// does not fix the same pen held at an angle, and a profile calibrated at that angle does.
function driftAt(k) { return function (t) { var e = drift(t); return [t[0] + k * e[0], t[1] + k * e[1]]; }; }
function calibrateAt(k) {
  var list = drawAlong(segs).map(function (p) { return { t: p.t, d: driftAt(k)(p.t) }; });
  var raw = list.map(function (p) { return [p.d[0] + rnd() * 1.2, p.d[1] + rnd() * 1.2]; });
  return SK.penBuildProfile(SK.penPairs(raw, segs, SK.PEN_FOLLOW_PX), { drawn: raw, segs: segs });
}
function errorAt(profile, k) {
  var pts = [];
  for (var i = 0; i < 200; i++) {
    var x = 60 + ((i * 97) % (W - 120)), y = 60 + ((i * 53) % (H - 120));
    var d = driftAt(k)([x, y]);
    pts.push({ t: [x, y], d: [d[0] + rnd() * 1.2, d[1] + rnd() * 1.2] });
  }
  return SK.penError(pts, profile);
}
var upright = calibrateAt(1), angled = calibrateAt(1.8);
var uprightOnUpright = errorAt(upright, 1), uprightOnAngled = errorAt(upright, 1.8), angledOnAngled = errorAt(angled, 1.8);
check('a profile calibrated upright corrects the pen held upright', uprightOnUpright < 1.5, uprightOnUpright.toFixed(2) + ' px');
check('the same profile does not correct the pen held at an angle', uprightOnAngled > 2 * uprightOnUpright, uprightOnAngled.toFixed(2) + ' px');
// The angled drift is 1.8 times larger, so the bar is 2 px here, not the 1.5 px used for the upright case.
check('a profile calibrated at the angle corrects the pen held at that angle', angledOnAngled < 2, angledOnAngled.toFixed(2) + ' px');

console.log(failures ? failures + ' failed' : 'all pen calibration checks passed');
process.exit(failures ? 1 : 0);
