// Regression index check (ticket QD-TEST-028, roadmap rule 1.5).
// Reads docs/regression-index.md and checks every row:
//   - the test file exists, and the check name appears in that file's source text;
//   - a fixed row names fix files that exist, and records that its test fails on the old code;
//   - no row is missing its test, and every status is one of the three allowed ones.
// Prints one line per row: ok (fixed), WAIT (waiting on the owner), retired, or FAIL for any broken link.
// Exit code 1 if any row has a FAIL. A WAIT or a retired row is not a failure.
// Run from anywhere: node tests/regression-index.js
'use strict';
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var INDEX = path.join(ROOT, 'docs', 'regression-index.md');
var STATUSES = ['fixed', 'waiting on the owner', 'retired by owner decision'];
var COLUMNS = 8;

var failures = 0;
var counts = { fixed: 0, waiting: 0, retired: 0 };
var seen = {};
var sourceCache = {};

function fail(id, why) {
  failures++;
  console.log('FAIL  ' + id + '  ' + why);
}

// The text of a test file, with the escapes for quotes removed, so a name written in a test's source matches.
function sourceOf(rel) {
  if (!(rel in sourceCache)) {
    var raw = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    sourceCache[rel] = raw.replace(/\\(['"])/g, '$1');
  }
  return sourceCache[rel];
}

function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}

// The text inside each pair of backticks in a cell.
function ticks(cell) {
  var out = [], re = /`([^`]+)`/g, m;
  while ((m = re.exec(cell)) !== null) out.push(m[1]);
  return out;
}

function isPath(s) {
  return /^(sketch|tools|tests|docs)\/[\w\/.-]+\.(js|html|md)$/.test(s);
}

var text = fs.readFileSync(INDEX, 'utf8');
var rows = [];
text.split('\n').forEach(function (line, i) {
  if (line.charAt(0) !== '|') return;
  var cells = line.split('|').slice(1, -1).map(function (c) { return c.trim(); });
  if (!/^[RW]-\d+$/.test(cells[0] || '')) return;
  rows.push({ line: i + 1, cells: cells });
});

if (!rows.length) fail('index', 'no rows found in docs/regression-index.md');

rows.forEach(function (row) {
  var c = row.cells;
  var id = c[0];
  var where = id + ' (line ' + row.line + ')';

  if (seen[id]) return fail(where, 'duplicate row id');
  seen[id] = true;

  if (c.length !== COLUMNS) return fail(where, 'expected ' + COLUMNS + ' columns, found ' + c.length);
  if (!c[1]) return fail(where, 'bug or question is empty');

  var status = c[6];
  if (STATUSES.indexOf(status) < 0) return fail(where, 'unknown status "' + status + '"');

  // The test file: exactly one, and it must exist.
  var tests = ticks(c[3]).filter(function (s) { return /^tests\/[\w.-]+\.js$/.test(s); });
  if (!tests.length) return fail(where, 'missing test: no test file named');
  if (tests.length > 1) return fail(where, 'more than one test file named');
  var test = tests[0];
  if (!exists(test)) return fail(where, 'test file does not exist: ' + test);

  // The check name(s): each must appear in the test file's source.
  var checks = ticks(c[4]);
  if (!checks.length) return fail(where, 'missing check name');
  var src = sourceOf(test);
  for (var k = 0; k < checks.length; k++) {
    if (src.indexOf(checks[k]) < 0) return fail(where, 'check name not in ' + test + ': "' + checks[k] + '"');
  }

  // The fix files: a fixed row needs at least one, and each must exist.
  var fixes = ticks(c[5]).filter(isPath);
  for (var f = 0; f < fixes.length; f++) {
    if (!exists(fixes[f])) return fail(where, 'fix file does not exist: ' + fixes[f]);
  }

  if (status === 'fixed') {
    if (!fixes.length) return fail(where, 'fixed row names no fix file');
    // The old-code run is recorded in the row. It must say the test failed there.
    if (!/^yes\b/.test(c[7])) return fail(where, 'test did not fail on the old code (' + c[7] + ')');
    counts.fixed++;
    console.log('ok    ' + id + '  ' + checks[0] + '  [' + test + ' -> ' + fixes.join(', ') + ']');
    return;
  }

  if (status === 'waiting on the owner') {
    if (src.indexOf('WAIT') < 0) return fail(where, 'test does not print a WAIT line');
    counts.waiting++;
    console.log('WAIT  ' + id + '  ' + checks.join(' / ') + '  [' + test + ', waiting on the owner]');
    return;
  }

  // retired by owner decision
  if (src.indexOf('retired') < 0) return fail(where, 'test does not print a retired note');
  counts.retired++;
  console.log('retired ' + id + '  ' + checks[0] + '  [' + test + ', retired by owner decision]');
});

var total = counts.fixed + counts.waiting + counts.retired;
console.log('');
console.log(total + ' rows: ' + counts.fixed + ' fixed, ' + counts.waiting + ' waiting on the owner, ' +
  counts.retired + ' retired. ' + (failures ? failures + ' FAIL' : 'no broken links'));
process.exitCode = failures ? 1 : 0;
