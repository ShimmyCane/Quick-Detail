// Checks that docs/testing.md matches the repo:
//   1. every command in the guide that starts with "node " names a file that exists;
//   2. every sector named in the guide is a sector in tools/test-all.js, and every sector in the runner is in the guide;
//   3. every status named in the guide is a status the runner uses (PASSED, FAILED, SKIPPED, WAITING);
//   4. the runner exits 0 for --only on a file that passes on its own.
// Run from the project folder:  node tests/testing-guide.js
// Prints one "ok" or "FAIL" line per check. Exits 1 when any check fails.
'use strict';
var fs = require('fs');
var path = require('path');
var childProcess = require('child_process');

var ROOT = path.join(__dirname, '..');
var GUIDE = path.join(ROOT, 'docs', 'testing.md');
var RUNNER = path.join(ROOT, 'tools', 'test-all.js');
var KNOWN_PASSING = 'hatch';   // a test file that passes when run on its own (tests/hatch.js)
var STATUSES = ['PASSED', 'FAILED', 'SKIPPED', 'WAITING'];

var failures = 0;
function check(name, ok, reason) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || !reason ? '' : '  ' + reason));
  if (!ok) failures++;
}

if (!fs.existsSync(GUIDE)) {
  check('guide exists: docs/testing.md', false, 'the file is missing');
  console.log('\n1 check failed.');
  process.exitCode = 1;
  return;
}
var guide = fs.readFileSync(GUIDE, 'utf8');
var guideLines = guide.split('\n');

var runnerExists = fs.existsSync(RUNNER);
var runnerSource = runnerExists ? fs.readFileSync(RUNNER, 'utf8') : '';
var missingRunner = 'tools/test-all.js is not in this checkout';

// ---- 1. node commands in the guide
var commands = [];
var inFence = false;
guideLines.forEach(function (line) {
  if (/^\s*```/.test(line)) { inFence = !inFence; return; }
  if (inFence && /^\s*node\s/.test(line)) commands.push(line.trim());
});
var inlineRe = /`(node [^`\n]+)`/g, m;
while ((m = inlineRe.exec(guide))) commands.push(m[1].trim());

check('the guide has node commands to check', commands.length > 0, 'none found');
commands.forEach(function (cmd) {
  var jsToken = cmd.split(/\s+/).filter(function (t) { return /\.js$/.test(t); })[0];
  if (!jsToken) { check('command names a file: ' + cmd, false, 'no .js file in the command'); return; }
  var exists = fs.existsSync(path.join(ROOT, jsToken));
  check('command names a file that exists: ' + cmd, exists, jsToken + ' does not exist in the repo');
});

// ---- 2. sectors
var guideSectors = [];
var inSectors = false;
guideLines.forEach(function (line) {
  if (/^## /.test(line)) inSectors = /sectors/i.test(line);
  var b = inSectors && /^- \*\*([^*]+)\*\*/.exec(line);
  if (b) guideSectors.push(b[1]);
});
var runnerSectors = [];
var sectorBlock = /var SECTORS = \[([\s\S]*?)\n\];/.exec(runnerSource);
var sectorRe = /\{\s*name:\s*'([^']+)'\s*,\s*files:/g;
while (sectorBlock && (m = sectorRe.exec(sectorBlock[1]))) runnerSectors.push(m[1]);

check('the guide lists sectors', guideSectors.length > 0, 'no "- **Name**" lines under a sectors heading');
if (!runnerExists) {
  check('runner has sectors to compare with', false, missingRunner);
} else {
  check('the runner defines sectors', runnerSectors.length > 0, 'no SECTORS entries found in tools/test-all.js');
}
guideSectors.forEach(function (name) {
  check('guide sector matches the runner: ' + name, runnerSectors.indexOf(name) >= 0,
    runnerExists ? 'no sector with this name in tools/test-all.js' : missingRunner);
});
runnerSectors.forEach(function (name) {
  check('runner sector is in the guide: ' + name, guideSectors.indexOf(name) >= 0, 'the guide does not list it');
});
var sectorExample = /--sector\s+(\S+)/.exec(guide);
if (sectorExample) {
  var ex = sectorExample[1].toLowerCase();
  var hit = runnerSectors.some(function (s) { return s.toLowerCase().indexOf(ex) >= 0; });
  check('the --sector example matches a sector: ' + sectorExample[1], hit,
    runnerExists ? 'no sector name contains it' : missingRunner);
} else {
  check('the guide has a --sector example', false, 'no "--sector <text>" found');
}

// ---- 3. statuses
var runnerWords = {};
var wordRe = /\b(PASSED|FAILED|SKIPPED|WAITING)\b/g;
while ((m = wordRe.exec(runnerSource))) runnerWords[m[1]] = true;
var guideWords = {};
wordRe = /\b(PASSED|FAILED|SKIPPED|WAITING)\b/g;
while ((m = wordRe.exec(guide))) guideWords[m[1]] = true;

STATUSES.forEach(function (s) {
  check('the guide explains status ' + s, !!guideWords[s], 'not mentioned in docs/testing.md');
});
Object.keys(guideWords).forEach(function (s) {
  check('guide status exists in the runner output: ' + s, !!runnerWords[s],
    runnerExists ? 'tools/test-all.js never prints ' + s : missingRunner);
});

// ---- 4. the runner's exit code for --only on a known passing file
var knownFile = path.join(ROOT, 'tests', KNOWN_PASSING + '.js');
if (!fs.existsSync(knownFile)) {
  check('known passing file exists: tests/' + KNOWN_PASSING + '.js', false, 'the file is missing');
} else if (!runnerExists) {
  check('runner exits 0 for --only ' + KNOWN_PASSING, false, missingRunner);
} else {
  var r = childProcess.spawnSync(process.execPath, [RUNNER, '--only', KNOWN_PASSING], {
    cwd: ROOT, encoding: 'utf8', timeout: 300000, maxBuffer: 64 * 1024 * 1024
  });
  var lastLine = ((r.stdout || '') + (r.stderr || '')).trim().split('\n').pop();
  check('runner exits 0 for --only ' + KNOWN_PASSING, r.status === 0,
    'exit code ' + (r.status === null ? 'none (' + (r.signal || r.error) + ')' : r.status) + '; last line: ' + lastLine);
}

console.log('\n' + (failures ? failures + ' check(s) failed.' : 'all checks passed.'));
process.exitCode = failures ? 1 : 0;
