// Node tests for units and scales (sketch/units.js). Run from the project folder:  node tests/units-scale.js
// Every expected value is written out by hand from the scale table and the rules in the comments; none is copied
// from the app's output. Browser-only parts (the Settings dropdown, the calibration prompt) are not run here; the
// rounding list is read from its source text instead (see section 6).
'use strict';
var fs = require('fs');
var path = require('path');
require('../sketch/units.js');
var SK = globalThis.SK;
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || info === undefined ? '' : '  got ' + JSON.stringify(info)));
  if (!ok) failures++;
}
// Exact comparison that prints what it got when it fails.
function eq(name, got, want) { check(name, got === want, got); }

// ---------------- 1. The scale list ----------------
// Each row: key, label, paper inches that the scale names, factor (real inches per paper inch).
var SCALES = [
  ['6"=1\'-0"', '6" = 1\'-0"', 6, 2],
  ['3"=1\'-0"', '3" = 1\'-0"', 3, 4],
  ['1 1/2"=1\'-0"', '1 1/2" = 1\'-0"', 1.5, 8],
  ['1"=1\'-0"', '1" = 1\'-0"', 1, 12],
  ['3/4"=1\'-0"', '3/4" = 1\'-0"', 0.75, 16],
  ['1/2"=1\'-0"', '1/2" = 1\'-0"', 0.5, 24],
  ['1/4"=1\'-0"', '1/4" = 1\'-0"', 0.25, 48],
  ['1/16"=1\'-0"', '1/16" = 1\'-0"', 0.0625, 192],
  ['Full size', 'Full size', null, 1],
  ['NTS', 'Not to scale', null, 4]
];

eq('the scale list has ten entries', SK.SCALES.length, 10);
SCALES.forEach(function (row, i) {
  var s = SK.SCALES[i];
  check('scale ' + (i + 1) + ' key is ' + row[0], s && s.key === row[0], s && s.key);
  check('scale ' + row[0] + ' label is ' + row[1], s && s.label === row[1], s && s.label);
  check('scale ' + row[0] + ' factor is ' + row[3], s && s.factor === row[3], s && s.factor);
});
check('default scale is 3"=1\'-0"', SK.DEFAULT_SCALE === '3"=1\'-0"', SK.DEFAULT_SCALE);

// ---------------- 2. The factor of each scale ----------------
// A scale that names P paper inches for 12 real inches (1'-0") has factor 12 / P.
SCALES.forEach(function (row) {
  if (row[2] === null) return;
  check('factor of ' + row[0] + ' is 12 / ' + row[2], row[2] * row[3] === 12, row[2] * row[3]);
  eq('scaleOf(' + row[0] + ') returns factor ' + row[3], SK.scaleOf(row[0]).factor, row[3]);
});
eq('Full size factor is 1 (paper inch = real inch)', SK.scaleOf('Full size').factor, 1);
eq('NTS factor is 4 (keeps the 3"=1\' graphics)', SK.scaleOf('NTS').factor, 4);
eq('an unknown key falls back to the default scale factor', SK.scaleOf('5"=1\'-0"').factor, 4);
eq('an unknown key falls back to the default scale key', SK.scaleOf('5"=1\'-0"').key, '3"=1\'-0"');
eq('a missing key falls back to the default scale', SK.scaleOf(undefined).factor, 4);
eq('grid step is the scale factor (1/16 scale: 192 real inches a square)', SK.gridStep(192), 192);

// ---------------- 3. Paper length to real length, and back ----------------
// Real = paper x factor. Paper = real / factor. These helpers are written here, because the app does this
// arithmetic inline (factorOf in sketch/app/base.js, calibration in sketch/app/selection.js).
function toReal(paper, key) { return paper * SK.scaleOf(key).factor; }
function toPaper(real, key) { return real / SK.scaleOf(key).factor; }

eq('2.5" on paper at 3"=1\'-0" is 10" real', toReal(2.5, '3"=1\'-0"'), 10);
eq('10" real at 3"=1\'-0" is 2.5" on paper', toPaper(10, '3"=1\'-0"'), 2.5);
eq('0.5" on paper at 1/4"=1\'-0" is 24" real', toReal(0.5, '1/4"=1\'-0"'), 24);
eq('24" real at 1/4"=1\'-0" is 0.5" on paper', toPaper(24, '1/4"=1\'-0"'), 0.5);
eq('1/16" on paper at 1/16"=1\'-0" is 12" real', toReal(0.0625, '1/16"=1\'-0"'), 12);
eq('6" on paper at 6"=1\'-0" is 12" real (1\'-0")', toReal(6, '6"=1\'-0"'), 12);
eq('7" on paper at full size is 7" real', toReal(7, 'Full size'), 7);
eq('2\'-0" real at 3"=1\'-0" is 6" on paper', toPaper(24, '3"=1\'-0"'), 6);
eq('a real 2\'-0" at 3"=1\'-0" reads back as 24"', SK.formatLength(toReal(6, '3"=1\'-0"')), '2\'-0"');

// Every scale: paper lengths survive the trip there and back unchanged (all these values are exact in binary).
var papers = [0.25, 1.5, 3.75];
SK.SCALES.forEach(function (s) {
  var ok = papers.every(function (p) { return toPaper(toReal(p, s.key), s.key) === p; });
  check('round trip paper -> real -> paper is exact at ' + s.key, ok);
});

// ---------------- 4. Formatting feet and inches (default rounding 1/16) ----------------
eq('zero prints as 0"', SK.formatLength(0), '0"');
eq('1/16 prints as 1/16"', SK.formatLength(0.0625), '1/16"');
eq('1/8 prints as 1/8"', SK.formatLength(0.125), '1/8"');
eq('1/4 prints as 1/4"', SK.formatLength(0.25), '1/4"');
eq('1/2 prints as 1/2"', SK.formatLength(0.5), '1/2"');
eq('3/4 prints as 3/4"', SK.formatLength(0.75), '3/4"');
eq('a whole inch prints as 1"', SK.formatLength(1), '1"');
eq('1 1/16 prints as 1 1/16"', SK.formatLength(1.0625), '1 1/16"');
eq('1 1/2 prints as 1 1/2"', SK.formatLength(1.5), '1 1/2"');
eq('2 3/8 prints as 2 3/8"', SK.formatLength(2.375), '2 3/8"');
eq('6 1/2 prints as 6 1/2"', SK.formatLength(6.5), '6 1/2"');
eq('11 15/16 prints as 11 15/16" (no foot yet)', SK.formatLength(11.9375), '11 15/16"');
eq('12 prints as 1\'-0"', SK.formatLength(12), '1\'-0"');
eq('12 1/2 prints as 1\'-0 1/2"', SK.formatLength(12.5), '1\'-0 1/2"');
eq('18 prints as 1\'-6"', SK.formatLength(18), '1\'-6"');
eq('18 1/2 prints as 1\'-6 1/2" (the calibration example)', SK.formatLength(18.5), '1\'-6 1/2"');
eq('18 1/4 prints as 1\'-6 1/4"', SK.formatLength(18.25), '1\'-6 1/4"');
eq('22 prints as 1\'-10"', SK.formatLength(22), '1\'-10"');
eq('24 prints as 2\'-0"', SK.formatLength(24), '2\'-0"');
eq('a default call rounds to 1/16 (3.3 is 3 5/16")', SK.formatLength(3.3), '3 5/16"');

// Very small values: anything under half a 1/16" rounds to zero.
eq('0.001" prints as 0" (too small to show)', SK.formatLength(0.001), '0"');
eq('0.03" prints as 0" (under half of 1/16")', SK.formatLength(0.03), '0"');
eq('0.04" prints as 1/16" (over half of 1/16")', SK.formatLength(0.04), '1/16"');

// Very large values: whole feet keep counting.
eq('1000" prints as 83\'-4"', SK.formatLength(1000), '83\'-4"');
eq('10000" prints as 833\'-4"', SK.formatLength(10000), '833\'-4"');

// Negative values: a sign in front, and no sign on zero.
eq('-1 1/2" prints as -1 1/2"', SK.formatLength(-1.5), '-1 1/2"');
eq('-12" prints as -1\'-0"', SK.formatLength(-12), '-1\'-0"');
eq('-18.5" prints as -1\'-6 1/2"', SK.formatLength(-18.5), '-1\'-6 1/2"');
eq('-0 prints as 0" (no sign)', SK.formatLength(-0), '0"');
eq('-0.001" prints as 0" (no sign)', SK.formatLength(-0.001), '0"');
eq('-0.5" prints as -1/2"', SK.formatLength(-0.5), '-1/2"');

// ---------------- 5. Rounding choices ----------------
// Rounding 1/16 (default and Settings choice 1).
eq('1/16 rounding: 3.06" is 3 1/16"', SK.formatLength(3.06, 1 / 16), '3 1/16"');
eq('1/16 rounding: 3.03" is 3"', SK.formatLength(3.03, 1 / 16), '3"');
eq('1/16 rounding: 11.97" is 1\'-0" (rounds up to a foot)', SK.formatLength(11.97, 1 / 16), '1\'-0"');

// Rounding 1/8 (Settings choice 2).
eq('1/8 rounding: 3.3" is 3 1/4"', SK.formatLength(3.3, 1 / 8), '3 1/4"');
eq('1/8 rounding: 3.1" is 3 1/8"', SK.formatLength(3.1, 1 / 8), '3 1/8"');
eq('1/8 rounding: 3.06" is 3"', SK.formatLength(3.06, 1 / 8), '3"');
eq('1/8 rounding: 3.07" is 3 1/8"', SK.formatLength(3.07, 1 / 8), '3 1/8"');
eq('1/8 rounding: 0.05" is 0"', SK.formatLength(0.05, 1 / 8), '0"');
eq('1/8 rounding: 0.1" is 1/8" (nearer 1/8 than 0)', SK.formatLength(0.1, 1 / 8), '1/8"');

// Rounding 1/4 (Settings choice 3).
eq('1/4 rounding: 3.3" is 3 1/4"', SK.formatLength(3.3, 1 / 4), '3 1/4"');
eq('1/4 rounding: 3.1" is 3"', SK.formatLength(3.1, 1 / 4), '3"');
eq('1/4 rounding: 3.2" is 3 1/4"', SK.formatLength(3.2, 1 / 4), '3 1/4"');
eq('1/4 rounding: 3.4" is 3 1/2" (nearer 3 1/2 than 3 1/4)', SK.formatLength(3.4, 1 / 4), '3 1/2"');
eq('1/4 rounding: 3.6" is 3 1/2"', SK.formatLength(3.6, 1 / 4), '3 1/2"');
eq('1/4 rounding: 11.9" is 1\'-0"', SK.formatLength(11.9, 1 / 4), '1\'-0"');

// Rounding 1/2 (Settings choice 4).
eq('1/2 rounding: 3.2" is 3"', SK.formatLength(3.2, 1 / 2), '3"');
eq('1/2 rounding: 3.3" is 3 1/2"', SK.formatLength(3.3, 1 / 2), '3 1/2"');
eq('1/2 rounding: 3.7" is 3 1/2"', SK.formatLength(3.7, 1 / 2), '3 1/2"');
eq('1/2 rounding: 3.8" is 4"', SK.formatLength(3.8, 1 / 2), '4"');
eq('1/2 rounding: 0.2" is 0"', SK.formatLength(0.2, 1 / 2), '0"');
eq('1/2 rounding: 0.3" is 1/2"', SK.formatLength(0.3, 1 / 2), '1/2"');
eq('1/2 rounding: 11.8" is 1\'-0"', SK.formatLength(11.8, 1 / 2), '1\'-0"');
eq('1/2 rounding: -3.3" is -3 1/2"', SK.formatLength(-3.3, 1 / 2), '-3 1/2"');

// ---------------- 6. Rounding choices in Settings (browser only, read from source) ----------------
// The Settings dropdown is built in sketch/app/settings.js from ROUNDINGS in sketch/app/base.js. base.js needs the page
// to load, so it cannot run in Node. The check reads its source line and compares the four values.
var baseSrc = fs.readFileSync(path.join(__dirname, '..', 'sketch', 'app', 'base.js'), 'utf8');
var m = /var ROUNDINGS = \[(.*?)\];/.exec(baseSrc);
var denominators = m ? (m[1].match(/v: 1 \/ \d+/g) || []).map(function (s) { return s.replace(/^v: 1 \/ /, ''); }) : [];
check('Settings rounding list is 1/16, 1/8, 1/4, 1/2 in that order (read from base.js source)',
  denominators.join(',') === '16,8,4,2', denominators.join(','));

// ---------------- 7. Reading typed lengths (parseLength) ----------------
eq('2\'-0" reads as 24', SK.parseLength('2\'-0"'), 24);
eq('1\'-6 1/2" reads as 18.5', SK.parseLength('1\'-6 1/2"'), 18.5);
eq('1\'6" (no dash) reads as 18', SK.parseLength('1\'6"'), 18);
eq('10 ft reads as 120', SK.parseLength('10 ft'), 120);
eq('1.5 ft reads as 18', SK.parseLength('1.5 ft'), 18);
eq('3/4" reads as 0.75', SK.parseLength('3/4"'), 0.75);
eq('2 3/4 reads as 2.75', SK.parseLength('2 3/4'), 2.75);
eq('zero reads as null (not more than zero)', SK.parseLength('0'), null);
eq('0" reads as null', SK.parseLength('0"'), null);
eq('a negative length reads as null', SK.parseLength('-5"'), null);
eq('a negative length in feet reads as null', SK.parseLength('-2\'-0"'), null);
eq('words read as null', SK.parseLength('two feet'), null);
eq('a typed length reads back to its printed form', SK.formatLength(SK.parseLength('1\'-6 1/2"')), '1\'-6 1/2"');
eq('a fraction with 0 on the bottom reads as null, not Infinity', SK.parseLength('1/0'), null);
eq('a mixed number with 0 on the bottom reads as null', SK.parseLength('2 1/0"'), null);
eq('a fraction with 0 on the bottom in feet reads as null', SK.parseLength('1\'-0 3/0"'), null);
eq('a fraction with a 1 on the bottom still reads', SK.parseLength('3/1'), 3);

// ---------------- 8. Scale bar label text (formatScaleLabel) ----------------
eq('scale label for 1 1/2" is 1 1/2 with a half sign', SK.formatScaleLabel(1.5), '1\u00bd"');
eq('scale label for 1" is 1"', SK.formatScaleLabel(1), '1"');
eq('scale label for 12" is 12"', SK.formatScaleLabel(12), '12"');
eq('scale label for 18" is 1\'-6"', SK.formatScaleLabel(18), '1\'-6"');
eq('scale label for 24" is 2\'', SK.formatScaleLabel(24), '2\'');

// ---------------- 9. Small helpers ----------------
check('isHex accepts #rrggbb in any case', SK.isHex('#A1b2C3') === true && SK.isHex('#000000') === true);
check('isHex refuses short hex, no hash, names and ink', SK.isHex('#abc') === false && SK.isHex('ffffff') === false && SK.isHex('blue') === false && SK.isHex('ink') === false);

console.log(failures ? failures + ' failed' : 'all passed');
process.exit(failures ? 1 : 0);
