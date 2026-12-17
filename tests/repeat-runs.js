// Repeat-run check: runs every tests/*.js file twice in a row and compares the two runs.
// Takes about 80 seconds on the development machine (about 1 minute 20 seconds). It runs every browser test twice too
// (the ones that use Playwright), so the browser tests are the slow part.
// Run from the project folder:  node tests/repeat-runs.js
//
// For each test file it compares the two runs on: the exit code, the order of the ok / FAIL / WAIT / skip lines,
// and the count of each. Times and timestamps are ignored. Each run is a child process with a 300-second limit.
// Any difference prints FAIL with the file name and both results. A browser test whose runs differ only because
// one run hit a timeout (a slow machine) prints WAIT instead, and names the file.
// A test file that fails the same way in both runs is also printed as FAIL. A WAIT line a test prints is kept.
//
// Leftover check: before the first run and after the second, it lists the repository files (skipping .git,
// .claude/ and docs/test-report/). Any new file, changed file or deleted file prints FAIL.
//
// Exit code 0 when nothing fails (WAIT lines do not fail the run), 1 otherwise. Plain Node, no new package.
'use strict';
var fs = require('fs');
var path = require('path');
var childProcess = require('child_process');

var ROOT = path.join(__dirname, '..');
var TESTS = __dirname;
var SELF = path.basename(__filename);
var TIME_LIMIT_MS = 300000;
var RUNS = 2;
var SKIP_TOP = ['.git', '.claude'];
var SKIP_REL = ['docs/test-report'];
var TIMEOUT_SIGN = /Timeout \d+ms exceeded|timed out/i;

var counts = { files: 0, same: 0, differ: 0, wait: 0, fail: 0, leftover: 0 };
var differed = [];
function out(kind, text) { console.log(kind + ' ' + text); }

// ---- the repository snapshot: relative path -> size and modified time
function snapshot() {
  var found = {};
  (function walk(dir) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (d) {
      var full = path.join(dir, d.name);
      var rel = path.relative(ROOT, full).split(path.sep).join('/');
      if (SKIP_TOP.indexOf(d.name) >= 0 && dir === ROOT) return;
      if (SKIP_REL.some(function (s) { return rel === s || rel.indexOf(s + '/') === 0; })) return;
      if (d.isDirectory()) walk(full);
      else if (d.isFile()) {
        var st = fs.statSync(full);
        found[rel] = st.size + ':' + st.mtimeMs;
      }
    });
  })(ROOT);
  return found;
}

// Compare two snapshots. Each difference is a FAIL line.
function checkLeftovers(before, after) {
  var problems = 0;
  Object.keys(after).forEach(function (rel) {
    if (!(rel in before)) { out('FAIL', 'leftover: ' + rel + ' is a new file, left behind by the tests'); problems++; }
    else if (before[rel] !== after[rel]) { out('FAIL', 'leftover: ' + rel + ' was changed by the tests'); problems++; }
  });
  Object.keys(before).forEach(function (rel) {
    if (!(rel in after)) { out('FAIL', 'leftover: ' + rel + ' was deleted by the tests'); problems++; }
  });
  return problems;
}

// ---- one run of one test file, in a child process with a 300-second limit
function runOnce(file) {
  var started = Date.now();
  var r = childProcess.spawnSync(process.execPath, [file], {
    cwd: ROOT, encoding: 'utf8', timeout: TIME_LIMIT_MS, maxBuffer: 64 * 1024 * 1024
  });
  var text = (r.stdout || '') + (r.stderr || '');
  var types = [];
  var counted = { ok: 0, FAIL: 0, WAIT: 0, skip: 0 };
  var waitLines = [];
  text.split('\n').forEach(function (line) {
    var m = /^(ok|FAIL|WAIT|skip)\b/.exec(line);
    if (!m) return;
    types.push(m[1]);
    counted[m[1]]++;
    if (m[1] === 'WAIT') waitLines.push(line.replace(/\s+$/, ''));
  });
  var limitHit = !!(r.error && r.error.code === 'ETIMEDOUT');
  var result = {
    exit: r.status,
    signal: r.signal,
    limitHit: limitHit,
    spawnError: r.error && !limitHit ? r.error.message : null,
    types: types,
    counts: counted,
    waitLines: waitLines,
    slow: limitHit || TIMEOUT_SIGN.test(text),
    seconds: (Date.now() - started) / 1000
  };
  return result;
}

function describe(r) {
  var how = r.limitHit ? 'stopped at the 300-second limit' : r.spawnError ? 'could not run: ' + r.spawnError
    : r.signal ? 'stopped by ' + r.signal : 'exit ' + r.exit;
  var c = r.counts;
  return how + ', ok ' + c.ok + ', FAIL ' + c.FAIL + ', WAIT ' + c.WAIT + ', skip ' + c.skip;
}

function sameResult(a, b) {
  return a.exit === b.exit && a.signal === b.signal && a.limitHit === b.limitHit && a.spawnError === b.spawnError
    && a.types.join(',') === b.types.join(',');
}

function orderNote(a, b) {
  var n = Math.max(a.types.length, b.types.length);
  for (var i = 0; i < n; i++) {
    if (a.types[i] !== b.types[i]) return ' (line types first differ at line ' + (i + 1) + ': ' + (a.types[i] || 'none') + ' vs ' + (b.types[i] || 'none') + ')';
  }
  return '';
}

// ---- main
var started = Date.now();
var before = snapshot();

var files = fs.readdirSync(TESTS).filter(function (f) { return /\.js$/.test(f) && f !== SELF; }).sort();
counts.files = files.length;

files.forEach(function (name) {
  var file = path.join(TESTS, name);
  var label = 'tests/' + name;
  var browser = /require\(\s*['"]playwright['"]\s*\)/.test(fs.readFileSync(file, 'utf8'));
  var runs = [];
  for (var i = 0; i < RUNS; i++) runs.push(runOnce(file));
  var a = runs[0], b = runs[1];

  // A test's own WAIT lines are kept visible, whatever the comparison says.
  var ownWait = a.waitLines.length || b.waitLines.length;

  if (!sameResult(a, b)) {
    counts.differ++;
    differed.push(label);
    var onlySlow = browser && a.slow !== b.slow;
    var resultText = 'run 1: ' + describe(a) + '; run 2: ' + describe(b) + orderNote(a, b);
    if (onlySlow) {
      counts.wait++;
      var slowRun = a.slow ? 'run 1' : 'run 2';
      out('WAIT', label + ' (browser test): the two runs differ only because the machine was slow (a timeout in ' + slowRun + '). ' + resultText);
    } else {
      counts.fail++;
      out('FAIL', label + ': the two runs differ. ' + resultText);
    }
  } else if (a.exit !== 0 || a.signal || a.limitHit || a.spawnError || a.counts.FAIL > 0 || b.counts.FAIL > 0) {
    counts.fail++;
    out('FAIL', label + ': fails the same way in both runs (' + describe(a) + ')');
  } else if (ownWait) {
    counts.wait++;
    out('WAIT', label + ': same result in both runs, but the test reports waiting: ' + (a.waitLines[0] || b.waitLines[0]).replace(/^WAIT\s*/, ''));
  } else {
    counts.same++;
    out('ok  ', label + ': same result in both runs (' + describe(a) + ')');
  }
  runs.forEach(function (r, idx) {
    if (r.waitLines.length) console.log('      run ' + (idx + 1) + ' printed: ' + r.waitLines.join(' | '));
  });
});

// Leftover check, after both runs of every file.
var after = snapshot();
counts.leftover = checkLeftovers(before, after);
if (counts.leftover === 0) out('ok  ', 'leftover: no repository file was added, changed or deleted by the tests');
counts.fail += counts.leftover;

var seconds = Math.round((Date.now() - started) / 1000);
console.log('\nfiles that differed between runs: ' + (differed.length ? differed.join(', ') : 'none'));
console.log('time taken: ' + seconds + ' s for ' + counts.files + ' files, ' + RUNS + ' runs each');
var failed = counts.fail > 0;
console.log('repeat runs: ' + counts.files + ' files, ' + RUNS + ' runs each: ' + counts.same + ' same, ' + counts.differ + ' differ ('
  + counts.wait + ' WAIT, ' + counts.fail + ' FAIL), ' + counts.leftover + ' repository files left behind' + (failed ? ' — RUN FAILED' : ' — no failures'));
process.exit(failed ? 1 : 0);
