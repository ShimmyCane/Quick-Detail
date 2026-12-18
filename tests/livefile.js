// Node tests for the live JSON file (sketch/livefile.js): a write replaces the whole file, writes land in order,
// failures are reported, browsers without the File System Access API are handled, and each detail has its own file.
// The browser's file handle and IndexedDB (SK.DB) are stood in with small in-memory objects.
// Run from the project folder:  node tests/livefile.js
'use strict';
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

function delay(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }

// Stand-in for a FileSystemFileHandle. As in the browser, a writable changes the file only when it is closed,
// and a writable opened with keepExistingData keeps the old bytes after the new text.
// fail.create / fail.write / fail.close count how many of the next calls of that kind should fail.
// latency(text) gives the milliseconds a close() takes to land, by the text it writes.
function fakeHandle(name) {
  var h = {
    name: name,
    text: '',          // what the file holds on disk
    commits: [],       // what the file held after each close, in the order they landed
    options: [],       // the options each createWritable() call was given
    fail: { create: 0, write: 0, close: 0 },
    latency: function () { return 0; },
    queryPermission: function () { return Promise.resolve('granted'); },
    requestPermission: function () { return Promise.resolve('granted'); },
    createWritable: function (opts) {
      h.options.push(opts);
      if (takeFail('create')) return Promise.reject(new Error('create refused'));
      var pending = '';
      var base = h.text;
      var writable = {
        write: function (text) {
          pending = text;
          return takeFail('write') ? Promise.reject(new Error('disk full')) : Promise.resolve();
        },
        close: function () {
          if (takeFail('close')) return Promise.reject(new Error('close failed'));
          var keep = !!(opts && opts.keepExistingData);
          return delay(h.latency(pending)).then(function () {
            h.text = keep ? pending + base.slice(pending.length) : pending;
            h.commits.push(h.text);
          });
        }
      };
      return Promise.resolve(writable);
    }
  };
  function takeFail(kind) {
    if (h.fail[kind] > 0) { h.fail[kind]--; return true; }
    return false;
  }
  return h;
}

// Stand-in for SK.DB: rows keyed 'store/key', with the same put(store, value, key) order the app uses.
function memoryDB() {
  var rows = {};
  return {
    rows: rows,
    get: function (store, key) { return Promise.resolve(rows[store + '/' + key]); },
    put: function (store, value, key) { rows[store + '/' + key] = value; return Promise.resolve(key); },
    del: function (store, key) { delete rows[store + '/' + key]; return Promise.resolve(); }
  };
}

// Loads sketch/livefile.js into a fresh vm context whose window is a plain root object, with a stand-in SK.DB.
function load() {
  var root = {};
  var ctx = vm.createContext({ window: root });
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'sketch', 'livefile.js'), 'utf8'), ctx);
  root.SK.DB = memoryDB();
  return { SK: root.SK, root: root, db: root.SK.DB.rows };
}

// Makes the picker hand out the given handles in turn, as if the user chose each file.
function pickInOrder(root, handles) {
  root.showSaveFilePicker = function () { return Promise.resolve(handles.shift()); };
}

function outcome(p) {
  return p.then(function () { return 'resolved'; }, function (e) { return 'rejected: ' + (e && e.message); });
}

async function main() {
  // ---- (1) a write replaces the whole file ----
  {
    var t = load();
    var h = fakeHandle('a.json');
    pickInOrder(t.root, [h]);
    await t.SK.LiveFile.choose('A', 'a.json');
    await t.SK.LiveFile.write('A', 'a long first version of the detail, with more text than the next one');
    await t.SK.LiveFile.write('A', 'short');
    check('(1) a shorter write leaves only the new text', h.text === 'short', JSON.stringify(h.text));
    await t.SK.LiveFile.write('A', 'a longer third version of the detail text');
    check('(1) a longer write after a shorter one leaves only the new text', h.text === 'a longer third version of the detail text', JSON.stringify(h.text));
    check('(1) the writable is opened without keepExistingData', h.options.every(function (o) { return !(o && o.keepExistingData); }),
      JSON.stringify(h.options));
  }

  // ---- (2) writes for one detail land in the order they were requested ----
  {
    var t2 = load();
    var h2 = fakeHandle('a.json');
    h2.latency = function (text) { return text === 'first' ? 40 : 0; };   // the first write is slow, the second fast
    pickInOrder(t2.root, [h2]);
    await t2.SK.LiveFile.choose('A', 'a.json');
    await Promise.all([t2.SK.LiveFile.write('A', 'first'), t2.SK.LiveFile.write('A', 'second')]);
    check('(2) writes requested in order land in order', h2.commits.join(',') === 'first,second', h2.commits.join(','));
    check('(2) the file ends with the last text requested', h2.text === 'second', JSON.stringify(h2.text));
  }

  // ---- (3) a failed write is reported, and a later write still succeeds ----
  {
    var t3 = load();
    var h3 = fakeHandle('a.json');
    pickInOrder(t3.root, [h3]);
    await t3.SK.LiveFile.choose('A', 'a.json');
    await t3.SK.LiveFile.write('A', 'good one');

    h3.fail.write = 1;
    var w = await outcome(t3.SK.LiveFile.write('A', 'bad one'));
    check('(3) a failed write is reported to the caller', w.indexOf('rejected') === 0, w);
    check('(3) the file keeps its last good text after a failed write', h3.text === 'good one', JSON.stringify(h3.text));
    var after = await outcome(t3.SK.LiveFile.write('A', 'good two'));
    check('(3) a later write after a failed write succeeds', after === 'resolved' && h3.text === 'good two', after + ' ' + JSON.stringify(h3.text));

    h3.fail.create = 1;
    var c = await outcome(t3.SK.LiveFile.write('A', 'no writable'));
    check('(3) a failure to open the file is reported to the caller', c.indexOf('rejected') === 0, c);
    h3.fail.close = 1;
    var cl = await outcome(t3.SK.LiveFile.write('A', 'no close'));
    check('(3) a failure to close (save) the file is reported to the caller', cl.indexOf('rejected') === 0, cl);
    var recovered = await outcome(t3.SK.LiveFile.write('A', 'good three'));
    check('(3) writes succeed again after the open and close failures', recovered === 'resolved' && h3.text === 'good three', recovered + ' ' + JSON.stringify(h3.text));
  }

  // ---- (4) a browser with no File System Access API is reported, and nothing throws ----
  {
    var t4 = load();   // no showSaveFilePicker on this root
    check('(4) supported() is false without the File System Access API', t4.SK.LiveFile.supported() === false);
    var chooseErr = null, chooseP = null;
    try { chooseP = t4.SK.LiveFile.choose('A', 'a.json'); } catch (e) { chooseErr = e; }
    if (chooseP) await chooseP.then(function () {}, function () {});
    check('(4) choose() without the API does not throw', chooseErr === null,
      chooseErr ? 'threw synchronously: ' + chooseErr.message : '');
    var writeErr = null;
    try { await t4.SK.LiveFile.write('A', 'text'); } catch (e) { writeErr = e; }
    check('(4) write() for a detail with no file does not throw', writeErr === null, writeErr && writeErr.message);
    var restoreErr = null, restored;
    try { restored = await t4.SK.LiveFile.restore('A'); } catch (e) { restoreErr = e; }
    check('(4) restore() with nothing saved resolves to false', restoreErr === null && restored === false,
      restoreErr ? restoreErr.message : String(restored));
  }

  // ---- (5) linking and unlinking one detail does not affect another detail's file ----
  {
    var t5 = load();
    var hA = fakeHandle('a.json'), hB = fakeHandle('b.json');
    pickInOrder(t5.root, [hA, hB]);
    await t5.SK.LiveFile.choose('A', 'a.json');
    await t5.SK.LiveFile.choose('B', 'b.json');
    check('(5) each detail reports its own linked file name',
      t5.SK.LiveFile.linked('A') && t5.SK.LiveFile.linked('B') && t5.SK.LiveFile.name('A') === 'a.json' && t5.SK.LiveFile.name('B') === 'b.json');
    await t5.SK.LiveFile.write('A', 'A-1');
    await t5.SK.LiveFile.write('B', 'B-1');
    await t5.SK.LiveFile.write('A', 'A-2');
    check('(5) writes go to their own detail\'s file', hA.text === 'A-2' && hB.text === 'B-1', hA.text + ' / ' + hB.text);
    check('(5) each handle is saved under its own detail id', t5.db['kv/live:A'] === hA && t5.db['kv/live:B'] === hB);

    t5.SK.LiveFile.stop('A');
    check('(5) stopping one detail leaves the other linked', !t5.SK.LiveFile.linked('A') && t5.SK.LiveFile.linked('B'));
    check('(5) stopping one detail removes only its saved handle', !('kv/live:A' in t5.db) && t5.db['kv/live:B'] === hB);
    await t5.SK.LiveFile.write('B', 'B-2');
    await t5.SK.LiveFile.write('A', 'A-3');
    check('(5) after stop, the other detail still writes and the stopped one does not',
      hB.text === 'B-2' && hA.text === 'A-2', hA.text + ' / ' + hB.text);
  }
}

main().catch(function (e) {
  console.log('FAIL unexpected error  ' + (e && e.message));
  failures++;
}).then(function () {
  process.exitCode = failures ? 1 : 0;
});
