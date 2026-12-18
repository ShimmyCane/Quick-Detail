// Node tests for tools/migrate-details.js: old detail files gain the current schema field and nothing else changes.
// Run from the project folder:  node tests/migrate-details.js
'use strict';
var fs = require('fs');
var os = require('os');
var path = require('path');
var childProcess = require('child_process');
var m = require('../tools/migrate-details.js');

var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
var same = function (a, b) { return JSON.stringify(a) === JSON.stringify(b); };

// An old record: no schema field, with items, tags and a field a later version might add.
function oldRecord() {
  return {
    id: 'd1', name: 'Wall at grade', scale: '3"=1\'-0"', tags: ['wall'], rating: 3, created: 1, modified: 2,
    items: [{ id: 's1', kind: 'stroke', pts: [[0, 0], [4, 0]] }],
    futureField: { note: 'kept' }
  };
}

// ---- rules
var r1 = m.migrateRecord(oldRecord());
check('an old record gains the current schema', r1.changed && r1.record.schema === m.CURRENT, 'schema ' + r1.record.schema);
var expected = oldRecord(); expected.schema = m.CURRENT;
check('nothing else in the old record changes', same(r1.record, expected));
var input = oldRecord(), inputCopy = oldRecord();
m.migrateRecord(input);
check('the input object is not modified', !('schema' in input) && same(input, inputCopy));

var current = oldRecord(); current.schema = m.CURRENT;
var r2 = m.migrateRecord(current);
check('a record already at the current schema is left alone', !r2.changed && same(r2.record, current));

var r3 = m.migrateRecord(r1.record);
check('running the migration twice changes nothing the second time', !r3.changed && same(r3.record, r1.record));

var parallel = { schema: 'quick-detail/parallel-1', detailId: 'd1', items: [] };
var r4 = m.migrateRecord(parallel);
check('a parallel file is skipped, not changed', r4.skipped && !r4.changed && same(r4.record, parallel));

var unknown = oldRecord(); unknown.schema = 'quick-detail/other-9';
check('a file with an unknown format is skipped, not reported as current', m.migrateRecord(unknown).skipped === true && /unknown format/.test(m.migrateRecord(unknown).reason));
var notDetail = { hello: 'world' };
check('a file that is not a detail is skipped', m.migrateRecord(notDetail).skipped === true);

// ---- the command, on a temporary folder
var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qd-migrate-'));
var script = path.join(__dirname, '..', 'tools', 'migrate-details.js');
fs.writeFileSync(path.join(tmp, 'old.json'), JSON.stringify(oldRecord(), null, 1));
fs.writeFileSync(path.join(tmp, 'parallel.json'), JSON.stringify(parallel, null, 1));
var before = fs.readFileSync(path.join(tmp, 'old.json'), 'utf8');

var dry = childProcess.spawnSync(process.execPath, [script, tmp], { encoding: 'utf8' });
check('dry run exits 0', dry.status === 0, 'exit ' + dry.status);
check('dry run says what would change', /would migrate\s+old\.json/.test(dry.stdout), dry.stdout.split('\n')[0]);
check('dry run writes nothing', fs.readFileSync(path.join(tmp, 'old.json'), 'utf8') === before);
check('dry run makes no backup folder', fs.readdirSync(path.dirname(tmp)).filter(function (f) { return f.indexOf(path.basename(tmp) + '-backup-') === 0; }).length === 0);

var apply = childProcess.spawnSync(process.execPath, [script, tmp, '--apply'], { encoding: 'utf8' });
check('apply exits 0', apply.status === 0, 'exit ' + apply.status);
var after = JSON.parse(fs.readFileSync(path.join(tmp, 'old.json'), 'utf8'));
check('apply writes the schema into the file', after.schema === m.CURRENT);
check('apply keeps every other field of the file', same(Object.assign({}, after, { schema: undefined }), Object.assign({}, oldRecord(), { schema: undefined })));
check('apply leaves the parallel file as it was', fs.readFileSync(path.join(tmp, 'parallel.json'), 'utf8') === JSON.stringify(parallel, null, 1));

var backups = fs.readdirSync(path.dirname(tmp)).filter(function (f) { return f.indexOf(path.basename(tmp) + '-backup-') === 0; });
check('apply makes a backup folder', backups.length === 1, backups.join(', '));
if (backups.length === 1) {
  var bdir = path.join(path.dirname(tmp), backups[0]);
  check('the backup holds the original file, unchanged', fs.readFileSync(path.join(bdir, 'old.json'), 'utf8') === before);
  fs.rmSync(bdir, { recursive: true, force: true });
}
fs.rmSync(tmp, { recursive: true, force: true });

check('the command with no folder prints usage and exits 2',
  childProcess.spawnSync(process.execPath, [script], { encoding: 'utf8' }).status === 2);

console.log(failures ? failures + ' check(s) failed' : 'all migration checks passed');
process.exit(failures ? 1 : 0);
