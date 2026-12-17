// Node tests for the Version panel: the version list in sketch/app/changelog.js, and which entries the panel shows.
// Run from the project folder:  node tests/version-log.js
'use strict';
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

// Load the data and the one pure function from the app file, in a sandbox of their own.
var src = fs.readFileSync(path.join(__dirname, '..', 'sketch', 'app', 'changelog.js'), 'utf8');
var ctx = {};
vm.createContext(ctx);
vm.runInContext(src + '\n;this.VERSIONS = VERSIONS; this.visibleVersions = visibleVersions;', ctx);
var VERSIONS = ctx.VERSIONS;
var visibleVersions = ctx.visibleVersions;

// The number a label starts with: "v6.1 · current" gives { major: 6, minor: 1 }; "v5 · archived" gives minor null.
function numberOf(label) {
  var m = /^v(\d+)(?:\.(\d+))?/.exec(label);
  return m ? { major: +m[1], minor: m[2] === undefined ? null : +m[2] } : null;
}

// ---- the list itself
var currents = VERSIONS.filter(function (v) { return /· current$/.test(v.label); });
check('exactly one entry is current', currents.length === 1, currents.map(function (v) { return v.label; }).join(', '));
check('the current entry is the first (newest) one', currents.length === 1 && VERSIONS[0] === currents[0]);
check('every label starts with a version number', VERSIONS.every(function (v) { return numberOf(v.label) !== null; }));
check('every entry without a small number is a major milestone', VERSIONS.every(function (v) {
  return numberOf(v.label).minor !== null || v.major === true;
}));

// A small bump sits under the milestone that starts its major number, so its major number matches the next major
// entry below it. Within one major, small bumps count down, newest first.
var ok = true, info = '';
VERSIONS.forEach(function (v, i) {
  if (v.major) return;
  var n = numberOf(v.label);
  var below = VERSIONS.slice(i + 1).filter(function (w) { return w.major; })[0];
  if (below && numberOf(below.label).major !== n.major) { ok = false; info = v.label + ' is not under its major'; }
});
check('each small bump belongs to the major milestone below it', ok, info);

ok = true; info = '';
var lastMinor = null;
VERSIONS.forEach(function (v) {
  var n = numberOf(v.label);
  if (v.major) { lastMinor = null; return; }
  if (lastMinor !== null && n.minor >= lastMinor) { ok = false; info = v.label + ' does not count down from the one above'; }
  lastMinor = n.minor;
});
check('small bumps count down, newest first, within a major', ok, info);

// ---- what the panel shows
var shown = visibleVersions(VERSIONS, 5);
var majorsAll = VERSIONS.filter(function (v) { return v.major; });
var majorsShown = shown.filter(function (v) { return v.major; });
check('the panel shows every major milestone', majorsShown.length === majorsAll.length, majorsShown.length + ' of ' + majorsAll.length);
var positions = shown.map(function (v) { return VERSIONS.indexOf(v); });
check('the panel keeps the order of the list', positions.every(function (p, i) { return i === 0 || p > positions[i - 1]; }));

// A list with more than five small bumps: only the five newest of them appear, and no major is dropped.
var synthetic = [
  { label: 'v7.1 · current', major: true },
  { label: 'v6.7 · archived' }, { label: 'v6.6 · archived' }, { label: 'v6.5 · archived' },
  { label: 'v6.4 · archived' }, { label: 'v6.3 · archived' }, { label: 'v6.2 · archived' },
  { label: 'v6 · archived', major: true },
  { label: 'v5.1 · archived' }
];
var cut = visibleVersions(synthetic, 5).map(function (v) { return v.label; });
var expected = ['v7.1 · current', 'v6.7 · archived', 'v6.6 · archived', 'v6.5 · archived', 'v6.4 · archived', 'v6.3 · archived', 'v6 · archived'];
check('with seven small bumps, exactly the five newest are shown, with both majors', cut.join('|') === expected.join('|'), cut.join(' | '));

var few = visibleVersions(synthetic.slice(0, 3), 5).length;
check('with fewer small bumps than the limit, every entry is shown', few === 3, 'shown ' + few);
var byDefault = visibleVersions(synthetic).length;
check('the limit defaults to five (2 majors + 5 small = 7)', byDefault === 7, 'shown ' + byDefault);
check('a limit of zero keeps only the majors', visibleVersions(synthetic, 0).length === 2);

// The Settings panel uses the same selection.
var settingsSrc = fs.readFileSync(path.join(__dirname, '..', 'sketch', 'app', 'settings.js'), 'utf8');
check('the Settings panel draws the Version list through visibleVersions', /visibleVersions\(VERSIONS,\s*5\)/.test(settingsSrc));

console.log(failures ? failures + ' check(s) failed' : 'all version log checks passed');
process.exit(failures ? 1 : 0);
