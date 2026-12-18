#!/usr/bin/env node
// Quick Detail — migrate saved detail files to the current format.
//
// Each step moves a detail record from one schema to the next. Today there is one step: a record with no schema field
// gets schema 'quick-detail/detail-1'. Nothing else in the record changes. Future formats add a step to STEPS below.
//
// Run from the project folder:
//   node tools/migrate-details.js <folder>            dry run: says what would change, writes nothing
//   node tools/migrate-details.js <folder> --apply    backs the folder up to <folder>-backup-<time>, then migrates
//
// Only *.json files are read. A parallel file (schema quick-detail/parallel-*) is skipped: it is rebuilt on each save.
// The rules are in this file so the tests can load them; the command runs only when this file is run directly.
'use strict';
var fs = require('fs');
var path = require('path');

var CURRENT = 'quick-detail/detail-1';

// The steps, in order. A step applies when the record's schema is `from` (null: no schema field yet).
var STEPS = [
  { from: null, to: CURRENT, apply: function (rec) { rec.schema = CURRENT; return rec; } }
];

function isParallel(rec) { return typeof rec.schema === 'string' && /^quick-detail\/parallel-/.test(rec.schema); }
function isDetail(rec) { return rec && typeof rec === 'object' && Array.isArray(rec.items) && !isParallel(rec); }

// Migrates one parsed record. Returns { record, changed, skipped, from, to }. Pure: the input is not modified.
function migrateRecord(input) {
  if (!isDetail(input)) return { record: input, changed: false, skipped: true, reason: 'not a detail record' };
  var rec = JSON.parse(JSON.stringify(input));
  var changed = false;
  var from = rec.schema === undefined ? null : rec.schema;
  for (var i = 0; i < STEPS.length; i++) {
    var step = STEPS[i];
    if (from === step.to) continue;          // already at (or past) this step
    if (from !== step.from) continue;        // another step's job
    rec = step.apply(rec);
    from = step.to;
    changed = true;
  }
  // A format this tool does not know is not touched: say so, instead of reporting it as current.
  if (from !== CURRENT) return { record: input, changed: false, skipped: true, reason: 'unknown format: ' + from };
  return { record: rec, changed: changed, skipped: false, from: input.schema === undefined ? null : input.schema, to: from };
}

// Migrates every *.json file in a folder. Returns a list of { file, status, from, to, reason }.
function migrateFolder(folder, apply) {
  var files = fs.readdirSync(folder).filter(function (f) { return /\.json$/i.test(f); }).sort();
  var results = [];
  files.forEach(function (name) {
    var full = path.join(folder, name), parsed;
    try { parsed = JSON.parse(fs.readFileSync(full, 'utf8')); } catch (e) {
      results.push({ file: name, status: 'skipped', reason: 'not valid JSON' }); return;
    }
    var out = migrateRecord(parsed);
    if (out.skipped) { results.push({ file: name, status: 'skipped', reason: out.reason }); return; }
    if (!out.changed) { results.push({ file: name, status: 'already current', from: out.from, to: out.to }); return; }
    if (apply) fs.writeFileSync(full, JSON.stringify(out.record, null, 1));
    results.push({ file: name, status: apply ? 'migrated' : 'would migrate', from: out.from, to: out.to });
  });
  return results;
}

// Copies the folder (only its files, not sub-folders) into a sibling folder named <folder>-backup-<time>.
function backupFolder(folder) {
  var stamp = new Date().toISOString().replace(/[:.]/g, '-');
  var dest = folder.replace(/[\\/]+$/, '') + '-backup-' + stamp;
  fs.mkdirSync(dest);
  fs.readdirSync(folder).forEach(function (f) {
    var src = path.join(folder, f);
    if (fs.statSync(src).isFile()) fs.copyFileSync(src, path.join(dest, f));
  });
  return dest;
}

module.exports = { CURRENT: CURRENT, STEPS: STEPS, migrateRecord: migrateRecord, migrateFolder: migrateFolder, backupFolder: backupFolder };

if (require.main === module) {
  var args = process.argv.slice(2);
  var apply = args.indexOf('--apply') >= 0;
  var folder = args.filter(function (a) { return a !== '--apply'; })[0];
  if (!folder || !fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
    console.log('Usage: node tools/migrate-details.js <folder> [--apply]');
    process.exit(2);
  }
  var results = migrateFolder(folder, false);
  if (apply) {
    var backup = backupFolder(folder);
    results = migrateFolder(folder, true);
    console.log('Backup written to ' + backup);
  }
  results.forEach(function (r) {
    console.log(r.status.padEnd(15) + ' ' + r.file + (r.from !== undefined ? '  (' + (r.from || 'no schema') + ' → ' + r.to + ')' : '') + (r.reason ? '  ' + r.reason : ''));
  });
  var count = function (s) { return results.filter(function (r) { return r.status === s; }).length; };
  console.log('\n' + (apply ? count('migrated') + ' migrated' : count('would migrate') + ' would migrate (dry run: nothing written)') +
    ', ' + count('already current') + ' already current, ' + count('skipped') + ' skipped.');
}
