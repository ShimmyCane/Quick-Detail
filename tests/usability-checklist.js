// Checks the usability checklist (docs/checklists/usability.md). Plain Node, no packages.
// It checks the shape of the file, and that every button name it writes is in the app source.
// It cannot check that the app behaves as the checklist says: a person runs the checklist for that.
// Run: node tests/usability-checklist.js   (prints ok or FAIL lines, exits 1 on any FAIL)
'use strict';

var fs = require('fs');
var path = require('path');

var root = path.join(__dirname, '..');
var listPath = path.join(root, 'docs', 'checklists', 'usability.md');
var fails = 0;

function ok(msg) { console.log('ok   ' + msg); }
function fail(msg) { fails++; console.log('FAIL ' + msg); }

// ---- 1. the file exists ----
if (!fs.existsSync(listPath)) {
  fail('docs/checklists/usability.md does not exist');
  console.log('WAIT a person must run docs/checklists/usability.md on a computer and on a tablet and record the date and the result in the checklist; the owner decides the review cadence.');
  process.exit(1);
}
ok('docs/checklists/usability.md exists');

var text = fs.readFileSync(listPath, 'utf8');
var lines = text.split('\n');

// ---- 2. every section (a) to (h) is present ----
var found = {};
lines.forEach(function (l) {
  var m = /^## \(([a-h])\) /.exec(l);
  if (m) found[m[1]] = true;
});
'abcdefgh'.split('').forEach(function (letter) {
  if (found[letter]) ok('section (' + letter + ') is present');
  else fail('section (' + letter + ') is missing');
});

// ---- 3. every numbered step has a tick box and a notes box ----
// A step starts with "N. " at the start of a line. Its lines run to the next step, the next heading, or the end.
var steps = 0;
lines.forEach(function (l, i) {
  if (!/^\d+\. /.test(l)) return;
  steps++;
  var hasTick = false, hasNotes = false;
  for (var j = i + 1; j < lines.length; j++) {
    var n = lines[j];
    if (/^\d+\. /.test(n) || /^#/.test(n)) break;
    if (/\[ \]/.test(n)) hasTick = true;
    if (/Notes:/.test(n)) hasNotes = true;
  }
  if (!hasTick) fail('step at line ' + (i + 1) + ' has no tick box');
  if (!hasNotes) fail('step at line ' + (i + 1) + ' has no notes box');
});
if (steps === 0) fail('no numbered steps found');
else ok(steps + ' numbered steps each have a tick box and a notes box');

// ---- 4. every button name written in the checklist is in the app source ----
// A button name is written in bold with quotes, for example **"Info"**.
var source = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
var appDir = path.join(root, 'sketch', 'app');
fs.readdirSync(appDir).filter(function (f) { return /\.js$/.test(f); }).sort().forEach(function (f) {
  source += '\n' + fs.readFileSync(path.join(appDir, f), 'utf8');
});

var names = [];
var re = /\*\*"([^"]+)"\*\*/g, m;
while ((m = re.exec(text)) !== null) {
  if (names.indexOf(m[1]) < 0) names.push(m[1]);
}
if (names.length === 0) fail('no button names found in the checklist');
names.forEach(function (name) {
  if (source.indexOf(name) >= 0) ok('button "' + name + '" is in the app source');
  else fail('button "' + name + '" is not in index.html or sketch/app/*.js');
});

// ---- 5. the checklist ends with the notes line ----
var last = '';
for (var k = lines.length - 1; k >= 0; k--) {
  if (lines[k].trim() !== '') { last = lines[k]; break; }
}
if (/Notes/.test(last) && /slow or confusing/.test(last)) ok('the checklist ends with the notes line');
else fail('the checklist does not end with the notes line about anything slow or confusing');

// ---- the WAIT line (exactly one) ----
console.log('WAIT a person must run docs/checklists/usability.md on a computer and on a tablet and record the date and the result in the checklist; the owner decides the review cadence.');

process.exit(fails > 0 ? 1 : 0);
