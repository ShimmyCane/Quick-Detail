// Checks the Phase 4 placement plan: the plan file exists and names each of the five new entries.
// Run from the project folder:  node tests/phase4-ui-plan.js
'use strict';
var fs = require('fs');
var path = require('path');

var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

var planPath = path.join(__dirname, '..', 'docs', 'planning', 'phase-4-ui-plan.md');
var exists = fs.existsSync(planPath);
check('plan file exists', exists, 'docs/planning/phase-4-ui-plan.md');

var text = exists ? fs.readFileSync(planPath, 'utf8') : '';
var entries = ['Export PDF', 'Export SVG', 'Export DXF', 'Export JSON (portable)', 'Import JSON'];
entries.forEach(function (e) {
  check('plan names "' + e + '"', text.indexOf(e) >= 0);
});

if (failures) {
  console.log(failures + ' check(s) failed.');
  process.exit(1);
}
console.log('All checks passed.');
