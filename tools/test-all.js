#!/usr/bin/env node
// Quick Detail — the high-level test run. It runs every file in tests/, grouped into sectors (the parts of the app
// that must keep working), prints a summary, and writes a static report:
//   docs/test-report/index.html   the page to open in a browser
//   docs/test-report/errors.md    the failures, for handing to a coding session
//
// Run from the project folder:
//   node tools/test-all.js                  every sector (writes the report)
//   node tools/test-all.js --sector pen     only sectors whose name contains "pen" (console only)
//   node tools/test-all.js --only cloud     only the test file tests/cloud.js (console only)
//
// Exit code 0 when everything passes, 1 otherwise. A skipped test is NOT a pass: a test that did not run has to be
// fixed (install Playwright) or the run fails. Every file in tests/ must belong to a sector, or the run fails.
'use strict';
var fs = require('fs');
var path = require('path');
var childProcess = require('child_process');

var ROOT = path.join(__dirname, '..');
var TESTS = path.join(ROOT, 'tests');
var REPORT_DIR = path.join(ROOT, 'docs', 'test-report');

// Each sector is one part of the app. Every test file belongs to exactly one sector.
var SECTORS = [
  { name: 'Sheet and drawing', files: ['stroke-arc', 'stroke-width', 'sketchy-line', 'line-readout', 'box-select', 'group-select', 'hatch', 'blocks', 'image', 'drawing-settings', 'units-scale', 'dimension-math', 'coordinates', 'object-creation', 'geometry'] },
  { name: 'Pen and tablet', files: ['pen-calibration', 'pen-calibration-ui', 'tablet-tools'] },
  { name: 'Recording, scenes and history', files: ['sketch', 'lanes', 'playback-bar', 'undo-redo', 'snapshots-branches', 'playback-events'] },
  { name: 'Saving, versions and cloud', files: ['versions', 'serialization', 'version-old-format', 'versioning-doc', 'format-doc', 'fire-rating', 'usability-checklist', 'cloud-conflict', 'device-conflict', 'cloud', 'library-cloud', 'detail-reopen', 'detail-schema', 'unknown-fields', 'livefile', 'save-recovery', 'save-marks', 'cloud-upload', 'cloud-write', 'migrate-details', 'cloud-sync-manual', 'json-import', 'object-references', 'purge-history'] },
  { name: 'Export and GIF', files: ['parallel', 'gif', 'export-files', 'export-png-jpeg', 'pdf-export', 'portable-export', 'portable-import', 'portable-fixtures', 'svg-export', 'dxf-export', 'roundtrip-compare'] },
  { name: 'Notes, analysis and author', files: ['analyze', 'author', 'annotation'] },
  { name: 'Interface and help', files: ['app-parts', 'help-toggle', 'version-log', 'testing-guide', 'repeat-runs', 'regression-index', 'width-log', 'phase4-ui-plan'] },
  { name: 'Browser (real page)', files: ['browser-phase4-export', 'browser-storage-settings', 'browser-finger-rule', 'browser-live-pen-width', 'browser-ids', 'browser-readonly', 'browser-unsaved', 'browser-fire-rating', 'browser-smoke', 'browser-touch', 'browser-pen-priority', 'browser-tools-mouse', 'browser-text-dims', 'browser-view-select', 'browser-offline', 'browser-bin', 'browser-malformed', 'browser-perf', 'visual-regression', 'browser-screens', 'browser-refresh', 'browser-duplicate', 'leader-copy', 'browser-tool-steps', 'browser-playback-export', 'browser-snapshot-branch', 'browser-export-png-jpeg'] }
];

var args = process.argv.slice(2);
function argValue(flag) { var i = args.indexOf(flag); return i >= 0 ? args[i + 1] : null; }
var sectorFilter = argValue('--sector');
var onlyFile = argValue('--only');
var filtered = !!(sectorFilter || onlyFile);

// Run one test file. Returns { name, status, reason, seconds, output }.
function runFile(name) {
  var file = path.join(TESTS, name + '.js');
  var started = Date.now();
  var r = childProcess.spawnSync(process.execPath, [file], { cwd: ROOT, encoding: 'utf8', timeout: 300000, maxBuffer: 64 * 1024 * 1024 });
  var output = (r.stdout || '') + (r.stderr || '');
  var seconds = (Date.now() - started) / 1000;
  var status = 'PASSED', reason = '';
  if (r.error || r.signal) { status = 'FAILED'; reason = r.error ? 'could not run: ' + r.error.message : 'stopped by ' + r.signal + ' (timed out after 300 s?)'; }
  else if (r.status !== 0) { status = 'FAILED'; reason = 'exit code ' + r.status; }
  else if (/^FAIL/m.test(output)) { status = 'FAILED'; reason = 'a check printed FAIL'; }
  else if (/^skip/m.test(output)) { status = 'SKIPPED'; reason = 'the test did not run (a skip counts as a failure)'; }
  else if (/^WAIT/m.test(output)) { status = 'WAITING'; reason = output.split('\n').filter(function (l) { return /^WAIT/.test(l); })[0].replace(/^WAIT\s*/, ''); }
  return { name: name, status: status, reason: reason, seconds: seconds, output: output };
}

// Which tests/*.js files belong to no sector, or name a file that does not exist.
function coverageProblems() {
  var mapped = {};
  SECTORS.forEach(function (s) { s.files.forEach(function (f) { mapped[f] = true; }); });
  var onDisk = fs.readdirSync(TESTS).filter(function (f) { return /\.js$/.test(f); }).map(function (f) { return f.replace(/\.js$/, ''); });
  var problems = [];
  onDisk.forEach(function (f) { if (!mapped[f]) problems.push('tests/' + f + '.js is in no sector: add it to SECTORS in tools/test-all.js'); });
  Object.keys(mapped).forEach(function (f) { if (onDisk.indexOf(f) < 0) problems.push('sector lists tests/' + f + '.js, which does not exist'); });
  return problems;
}

function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

// The lines a person needs first: failed checks, skips and errors. Then the end of the output.
function keyLines(output) {
  return output.split('\n').filter(function (l) { return /^FAIL|^skip|Error|error|expected|at .*:\d+/.test(l); }).slice(0, 30);
}

var selected = SECTORS.filter(function (s) { return !sectorFilter || s.name.toLowerCase().indexOf(sectorFilter.toLowerCase()) >= 0; });
var problems = onlyFile ? [] : coverageProblems();
var results = [];
var sectorResults = [];

if (!onlyFile) {
  selected.forEach(function (sector) {
    var files = sector.files.map(runFile);
    files.forEach(function (r) { r.sector = sector.name; results.push(r); });
    var bad = files.filter(function (r) { return r.status === 'FAILED' || r.status === 'SKIPPED'; }).length;
    sectorResults.push({ name: sector.name, files: files, status: bad ? 'FAILED' : 'PASSED' });
  });
} else {
  var one = runFile(onlyFile);
  one.sector = '(single file)';
  results.push(one);
  sectorResults.push({ name: '(single file)', files: [one], status: (one.status === 'FAILED' || one.status === 'SKIPPED') ? 'FAILED' : 'PASSED' });
}

var anyFailed = problems.length > 0 || results.some(function (r) { return r.status === 'FAILED' || r.status === 'SKIPPED'; });
var waitingCount = results.filter(function (r) { return r.status === 'WAITING'; }).length;

// ---- console summary
sectorResults.forEach(function (s) {
  console.log((s.status === 'PASSED' ? 'PASS  ' : 'FAIL  ') + s.name + '  (' + s.files.length + ' files)');
  s.files.forEach(function (r) {
    if (r.status !== 'PASSED') console.log('        ' + r.status + ' ' + r.name + ': ' + r.reason);
  });
});
problems.forEach(function (p) { console.log('FAIL  coverage: ' + p); });
var passedCount = results.filter(function (r) { return r.status === 'PASSED'; }).length;
console.log('\n' + passedCount + ' of ' + results.length + ' test files passed' + (waitingCount ? ', ' + waitingCount + ' waiting on you' : '') + (anyFailed ? ' — RUN FAILED' : ' — no failures'));

// ---- error report (markdown, for a coding session)
var failed = results.filter(function (r) { return r.status === 'FAILED' || r.status === 'SKIPPED'; });
var waiting = results.filter(function (r) { return r.status === 'WAITING'; });
var md = ['# Test errors', '', 'Run: ' + new Date().toISOString(), '', 'Result: ' + (anyFailed ? 'FAILED' : 'PASSED') + ', ' + passedCount + ' of ' + results.length + ' test files passed.', ''];
problems.forEach(function (p) { md.push('- Coverage: ' + p); });
if (problems.length) md.push('');
if (!failed.length && !problems.length) md.push('No failures.');
failed.forEach(function (r) {
  md.push('## ' + r.name + ' (' + r.sector + ')', '', '- Status: ' + r.status + ' — ' + r.reason, '- To run it alone: `node tests/' + r.name + '.js`', '- To see only this file through the runner: `node tools/test-all.js --only ' + r.name + '`', '');
  md.push('Key lines:', '', '```');
  md.push.apply(md, keyLines(r.output).length ? keyLines(r.output) : ['(no FAIL or error line; see the output below)']);
  md.push('```', '', 'Last lines of output:', '', '```');
  md.push.apply(md, r.output.trim().split('\n').slice(-40));
  md.push('```', '');
});

// ---- static HTML report
var html = [];
html.push('<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Quick Detail: test report</title>');
html.push('<style>body{font:15px/1.5 system-ui,sans-serif;margin:24px;color:#222;max-width:980px}h1{font-size:22px}');
html.push('.PASSED{color:#1b6b2a;font-weight:600}.FAILED{color:#a11b1b;font-weight:600}.SKIPPED{color:#8a5a00;font-weight:600}.WAITING{color:#5a2a9a;font-weight:600}');
html.push('table{border-collapse:collapse;width:100%;margin:8px 0 20px}td,th{border-bottom:1px solid #ddd;padding:6px 8px;text-align:left;vertical-align:top}');
html.push('pre{background:#f5f5f5;padding:10px;overflow:auto;font-size:12px;white-space:pre-wrap}</style></head><body>');
html.push('<h1>Quick Detail: test report</h1>');
html.push('<p>Run ' + esc(new Date().toISOString()) + '. Result: <span class="' + (anyFailed ? 'FAILED' : 'PASSED') + '">' + (anyFailed ? 'FAILED' : 'PASSED') + '</span>, ' + passedCount + ' of ' + results.length + ' test files passed.</p>');
if (problems.length) { html.push('<h2>Coverage</h2><ul>'); problems.forEach(function (p) { html.push('<li class="FAILED">' + esc(p) + '</li>'); }); html.push('</ul>'); }
html.push('<h2>Sectors</h2><table><tr><th>Sector</th><th>Result</th><th>Files</th></tr>');
sectorResults.forEach(function (s) {
  var ok = s.files.filter(function (r) { return r.status === 'PASSED'; }).length;
  html.push('<tr><td>' + esc(s.name) + '</td><td class="' + s.status + '">' + s.status + '</td><td>' + ok + ' of ' + s.files.length + ' passed</td></tr>');
});
html.push('</table>');
html.push('<h2>Test files</h2><table><tr><th>File</th><th>Sector</th><th>Result</th><th>Seconds</th></tr>');
results.forEach(function (r) {
  html.push('<tr><td>tests/' + esc(r.name) + '.js</td><td>' + esc(r.sector) + '</td><td class="' + r.status + '">' + r.status + (r.reason ? ' — ' + esc(r.reason) : '') + '</td><td>' + r.seconds.toFixed(1) + '</td></tr>');
});
html.push('</table>');
if (failed.length) {
  html.push('<h2>Failures</h2>');
  failed.forEach(function (r) {
    html.push('<h3>' + esc(r.name) + ' <span class="' + r.status + '">' + r.status + '</span></h3><p>' + esc(r.reason) + '</p>');
    html.push('<pre>' + esc(keyLines(r.output).join('\n') || '(no FAIL or error line)') + '</pre>');
    html.push('<details><summary>Full output</summary><pre>' + esc(r.output.trim()) + '</pre></details>');
  });
}
html.push('<p>Written by <code>tools/test-all.js</code>. Plain-text copy of the failures: <a href="errors.md">errors.md</a>.</p></body></html>');

if (!filtered) {
  fs.mkdirSync(REPORT_DIR, { recursive: true });
  fs.writeFileSync(path.join(REPORT_DIR, 'index.html'), html.join('\n'));
  fs.writeFileSync(path.join(REPORT_DIR, 'errors.md'), md.join('\n'));
  console.log('report: docs/test-report/index.html and docs/test-report/errors.md');
} else {
  console.log('(filtered run: the report in docs/test-report/ is not rewritten)');
}
process.exitCode = anyFailed ? 1 : 0;
