// QD-PORT-010: every sample portable file in tests/fixtures/portable/ gets the result its expected.json entry says.
//   For each file listed in expected.json: the file must parse as JSON, the loader must accept it (ok true) or reject it
//   (ok false), and a rejection must come with a plain reason (a non-empty string).
//   Every .json file in the folder (other than expected.json) must have an entry, and every entry must have a file.
// The loader is injected: runFixtures(loader) takes a function. It is called with the parsed file and may return a
// boolean, an object { ok, reason }, or a promise of either. A thrown error counts as a rejection, with its message as the reason.
// Run from the project folder:  node tests/portable-fixtures.js
// When run directly, the test loads sketch/units.js and sketch/portable-import.js itself, then uses SK.portable.fromJSON.
// Prints ok, FAIL and WAIT lines. Exit code 1 when any check FAILs.
'use strict';
var fs = require('fs');
var path = require('path');

var DIR = path.join(__dirname, 'fixtures', 'portable');

function ok(line) { console.log('ok ' + line); }
function fail(line) { console.log('FAIL ' + line); }
function wait(line) { console.log('WAIT ' + line); }

function normalize(result) {
  if (typeof result === 'boolean') return { ok: result, reason: result ? '' : 'rejected without a reason' };
  if (result && typeof result === 'object') {
    var reason = result.reason || result.error || result.message || '';
    // The import module reports a rejection as { ok: false, errors: [{ path, reason }] }.
    if (!reason && Array.isArray(result.errors) && result.errors.length) {
      reason = result.errors.map(function (e) { return e.path + ' ' + e.reason; }).join('; ');
    }
    if (typeof reason !== 'string') reason = String(reason);
    return { ok: result.ok === true, reason: reason };
  }
  return { ok: false, reason: 'loader returned something other than a result' };
}

// Runs every fixture through the injected loader. Resolves to { pass, fail } counts.
function runFixtures(loader, dir) {
  var folder = dir || DIR;
  var counts = { pass: 0, fail: 0 };
  function pass(line) { ok(line); counts.pass++; }
  function bad(line) { fail(line); counts.fail++; }

  if (typeof loader !== 'function') {
    bad('portable-fixtures: loader argument is not a function');
    return Promise.resolve(counts);
  }

  var expected;
  try {
    expected = JSON.parse(fs.readFileSync(path.join(folder, 'expected.json'), 'utf8'));
  } catch (e) {
    bad('portable-fixtures: expected.json does not parse: ' + e.message);
    return Promise.resolve(counts);
  }
  var files = expected.files || {};

  var onDisk = fs.readdirSync(folder).filter(function (n) { return /\.json$/.test(n) && n !== 'expected.json'; });
  onDisk.forEach(function (n) {
    if (!files[n]) bad('portable-fixtures: ' + n + ' has no entry in expected.json');
  });
  Object.keys(files).forEach(function (n) {
    if (onDisk.indexOf(n) < 0) bad('portable-fixtures: expected.json lists ' + n + ' but the file is missing');
  });

  var names = Object.keys(files).filter(function (n) { return onDisk.indexOf(n) >= 0; });
  return names.reduce(function (chain, name) {
    return chain.then(function () {
      var want = files[name];
      var raw;
      try {
        raw = fs.readFileSync(path.join(folder, name), 'utf8');
        JSON.parse(raw);
      } catch (e) {
        bad(name + ': does not parse as JSON: ' + e.message);
        return;
      }
      return Promise.resolve().then(function () { return loader(raw); }).then(
        function (res) { return normalize(res); },
        function (err) { return { ok: false, reason: (err && err.message) || String(err) }; }
      ).then(function (got) {
        if (typeof want.ok !== 'boolean') { bad(name + ': expected.json entry has no boolean ok'); return; }
        if (got.ok !== want.ok) {
          bad(name + ': expected ok ' + want.ok + ' but the loader said ok ' + got.ok + (got.reason ? ' (' + got.reason + ')' : ''));
          return;
        }
        if (!want.ok && !got.reason.trim()) { bad(name + ': rejected with no reason'); return; }
        pass(name + ': ok ' + want.ok + (want.ok ? '' : ' (rejected: ' + got.reason + ')'));
      });
    });
  }, Promise.resolve()).then(function () { return counts; });
}

module.exports = { runFixtures: runFixtures };

if (require.main === module) {
  // Load the modules in the same order the page does: units first (SK.SCALES), then the import module.
  require(path.join(__dirname, '..', 'sketch', 'units.js'));
  require(path.join(__dirname, '..', 'sketch', 'portable-import.js'));
  var g = typeof globalThis !== 'undefined' ? globalThis : global;
  var loader = g.SK && g.SK.portable && typeof g.SK.portable.fromJSON === 'function' ? g.SK.portable.fromJSON : null;
  if (!loader) {
    console.log('FAIL portable-fixtures: SK.portable.fromJSON did not load');
    process.exit(1);
  }
  runFixtures(loader).then(function (c) {
    console.log('portable-fixtures: ' + c.pass + ' passed, ' + c.fail + ' failed');
    process.exit(c.fail ? 1 : 0);
  });
}
