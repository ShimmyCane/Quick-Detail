// QD-DOC-002: the schema versioning rules in docs/format/versioning.md agree with the code.
// Checks: the three schema values appear exactly in the source files named for them; the migration tool has a step
// for the current detail schema; every test file the rules name exists; the R-02 reference exists. A rule the owner
// must decide is printed as WAIT (it does not fail the run). Exit 1 on any FAIL.
// Run from the project folder:  node tests/versioning-doc.js
'use strict';
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var DOC = path.join(ROOT, 'docs', 'format', 'versioning.md');
var failures = 0;
function ok(name, info) { console.log('ok   ' + name + (info ? '  ' + info : '')); }
function fail(name, info) { console.log('FAIL ' + name + (info ? '  ' + info : '')); failures++; }
function check(name, pass, info) { if (pass) ok(name, info); else fail(name, info); }
function wait(name, info) { console.log('WAIT ' + name + (info ? '  ' + info : '')); }
function read(rel) { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(ROOT, rel)); }

var doc = read('docs/format/versioning.md');
var docLines = doc.split('\n');

// ---- 1. the three schema values: named in the doc table, and exact in the source file ----
var expected = [
  { schema: 'quick-detail/detail-1', file: 'sketch/store.js' },
  { schema: 'quick-detail/parallel-1', file: 'sketch/parallel.js' },
  { schema: 'quick-detail/version-1', file: 'sketch/versions.js' }
];
expected.forEach(function (e) {
  var row = docLines.filter(function (l) { return l.indexOf('`' + e.schema + '`') >= 0 && l.indexOf('`' + e.file + '`') >= 0; });
  check('doc names ' + e.schema + ' with ' + e.file, row.length === 1, row.length ? '' : 'no table row');
  var src = exists(e.file) ? read(e.file) : '';
  check(e.schema + ' appears exactly in ' + e.file, src.indexOf("'" + e.schema + "'") >= 0, exists(e.file) ? '' : 'file missing');
});

// ---- 2. the migration tool has a step for the current detail schema ----
var migrate = null, migrateErr = null;
try { migrate = require(path.join(ROOT, 'tools', 'migrate-details.js')); } catch (e) { migrateErr = e.message; }
check('tools/migrate-details.js loads', !!migrate, migrateErr || '');
if (migrate) {
  var current = 'quick-detail/detail-1';
  check('migration CURRENT is ' + current, migrate.CURRENT === current, 'got ' + migrate.CURRENT);
  var hasStep = (migrate.STEPS || []).some(function (s) { return s.to === current; });
  check('STEPS has a step to ' + current, hasStep);
  var docHasCurrent = docLines.some(function (l) { return l.indexOf('`' + current + '`') >= 0 && /migrat|STEPS/i.test(l); }) ||
    doc.indexOf('`' + current + '`') >= 0;
  check('doc names the current detail schema', docHasCurrent);
}

// ---- 3. every test file the rules name exists ----
var testRefs = {};
(doc.match(/tests\/[A-Za-z0-9_-]+\.js/g) || []).forEach(function (t) { testRefs[t] = true; });
var testNames = Object.keys(testRefs).sort();
check('the doc names at least one test file', testNames.length > 0, testNames.length + ' named');
testNames.forEach(function (t) { check(t + ' exists', exists(t)); });

// ---- 4. the R-02 reference (unknown fields) exists in the regression index ----
var regression = read('docs/regression-index.md');
check('docs/regression-index.md has R-02 (unknown fields)', /\|\s*R-02\s*\|/.test(regression));

// ---- 5. the future-migration rules are written down ----
check('doc says a migration keeps every field it does not change', /Keep every field it does not change/.test(doc));
check('doc says a migration is safe to run twice', /safe to run twice/.test(doc));

// ---- 6. owner decisions: printed as WAIT, never FAIL ----
docLines.forEach(function (l) {
  var m = l.match(/Owner decision needed \((WAIT-\d+)\):\s*(.*)$/);
  if (m) wait(m[1], m[2]);
});

console.log(failures ? failures + ' FAIL' : 'all checks pass (WAIT lines need the owner)');
process.exit(failures ? 1 : 0);
