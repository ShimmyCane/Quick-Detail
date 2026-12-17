// Node tests for undo and redo. Two parts:
//   1. sketch/history.js, the record stack behind the lane log and the viewer (undo only, with a 100-step limit).
//   2. sketch/app/changes.js, the drawing's undo and redo (the functions run in a Node vm with page stand-ins).
// Run from the project folder:  node tests/undo-redo.js
'use strict';
require('../sketch/history.js');
var fs = require('fs');
var path = require('path');
var vm = require('vm');
var SK = globalThis.SK;
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function note(text) { console.log('note ' + text); }

// Deep copy and deep equality, so "exactly" means every key and every array item.
function copy(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
function same(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  var ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every(function (k) { return Object.prototype.hasOwnProperty.call(b, k) && same(a[k], b[k]); });
}
function indexById(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return i; return -1; }

// ---- part 1: sketch/history.js ----

// A small in-memory stand-in for the database. put and del change the rows at once, so reads after a write are exact.
function makeDb(details, sessions) {
  var db = { data: { details: copy(details), sessions: copy(sessions) } };
  db.put = function (store, v) {
    var list = db.data[store], i = indexById(list, v.id);
    if (i >= 0) list[i] = copy(v); else list.push(copy(v));
    return Promise.resolve();
  };
  db.del = function (store, id) {
    var list = db.data[store], i = indexById(list, id);
    if (i >= 0) list.splice(i, 1);
    return Promise.resolve();
  };
  return db;
}

// A fresh lane: one detail with one drawing record, and one scene session, each on its own.
function freshLane() {
  return {
    db: makeDb(
      [{ id: 'd1', name: 'Wall', items: [{ id: 'a', v: 0 }] }, { id: 'd2', name: 'Roof', items: [] }],
      [{ id: 's1', detailId: 'd1', v: 1, notes: [] }, { id: 's2', detailId: 'd2', v: 1, notes: [] }]
    ),
    h: SK.History()
  };
}

// Records one action the way log.js does: the old values of the ids it touches go on the stack, then the writes run.
function act(lane, ids, writes) {
  var entry = {
    details: SK.befores(lane.db.data.details, ids.details || []),
    sessions: SK.befores(lane.db.data.sessions, ids.sessions || [])
  };
  lane.h.push(entry);
  return SK.applyWrites(lane.db, writes);
}

// Takes back the last action the way logUndo in log.js does. Returns false when there was nothing to take back.
function undoLane(lane) {
  var entry = lane.h.pop();
  if (!entry) return false;
  SK.applyWrites(lane.db, SK.undoWrites(entry));
  return true;
}

// Rule: one action, then undo, restores the old values exactly.
(function () {
  var lane = freshLane(), before = copy(lane.db.data);
  act(lane, { details: ['d1'] }, [{ store: 'details', id: 'd1', value: { id: 'd1', name: 'Wall', items: [{ id: 'a', v: 0 }, { id: 'b', v: 2 }] } }]);
  check('an action changes the record', lane.db.data.details[0].items.length === 2);
  undoLane(lane);
  check('one action then undo restores the old values exactly', same(lane.db.data, before), JSON.stringify(lane.db.data.details[0]));
  check('the undo step is used up after one undo', lane.h.size() === 0);
})();

// Rule: undoing does not rewind other work. Undo takes back only the records the action changed.
(function () {
  var lane = freshLane();
  act(lane, { details: ['d1'] }, [{ store: 'details', id: 'd1', value: { id: 'd1', name: 'Wall', items: [{ id: 'a', v: 0 }, { id: 'x', v: 1 }] } }]);
  act(lane, { details: ['d1'] }, [{ store: 'details', id: 'd1', value: { id: 'd1', name: 'Wall', items: [{ id: 'a', v: 0 }, { id: 'x', v: 1 }, { id: 'y', v: 2 }] } }]);
  undoLane(lane);
  var items = lane.db.data.details[0].items;
  check('undo of the second action keeps the first action\'s work', items.length === 2 && items[1].id === 'x', JSON.stringify(items));
  var entry = (function () {
    var e = { details: SK.befores(lane.db.data.details, ['d2']), sessions: SK.befores(lane.db.data.sessions, ['s2']) };
    return e;
  })();
  check('an action records only the ids it names', entry.details.length === 1 && entry.sessions.length === 1 && entry.details[0].id === 'd2' && entry.sessions[0].id === 's2');
  var s2before = copy(lane.db.data.sessions[1]), d2before = copy(lane.db.data.details[1]);
  act(lane, { sessions: ['s2'] }, [{ store: 'sessions', id: 's2', value: { id: 's2', detailId: 'd2', v: 9, notes: [] } }]);
  act(lane, { details: ['d1'] }, [{ store: 'details', id: 'd1', value: { id: 'd1', name: 'Renamed', items: [{ id: 'a', v: 0 }, { id: 'x', v: 1 }] } }]);
  undoLane(lane);
  check('undo of a later action leaves an earlier change to another record in place', lane.db.data.sessions[1].v === 9 && lane.db.data.details[1].name === 'Roof' && same(d2before, lane.db.data.details[1]) === true);
  undoLane(lane);
  check('the next undo takes back the session change only', lane.db.data.sessions[1].v === 1 && same(lane.db.data.sessions[1], s2before) && lane.db.data.details[0].name === 'Wall');
})();

// Rule: the stack keeps the newest 100 steps and drops the oldest first.
(function () {
  check('the limit is 100 steps', SK.HISTORY_LIMIT === 100, String(SK.HISTORY_LIMIT));
  var h = SK.History();
  for (var i = 0; i < 100; i++) h.push({ n: i });
  check('exactly 100 steps are kept without dropping any', h.size() === 100);
  h.push({ n: 100 });
  check('step 101 keeps the stack at 100', h.size() === 100);
  check('the newest step is the first one taken back', h.pop().n === 100);

  // Through real actions: 105 actions on one record, then undo as far as the stack goes.
  var lane = freshLane();
  for (var k = 1; k <= 105; k++) {
    act(lane, { details: ['d1'] }, [{ store: 'details', id: 'd1', value: { id: 'd1', name: 'Wall', items: [{ id: 'a', v: k }] } }]);
  }
  check('after 105 actions the stack holds 100 steps', lane.h.size() === 100, 'size ' + lane.h.size());
  var undone = 0;
  while (undoLane(lane)) undone++;
  check('undo works for exactly 100 steps', undone === 100, 'undone ' + undone);
  check('the oldest 5 steps were dropped, so undo stops at the state after action 5', lane.db.data.details[0].items[0].v === 5, 'v ' + lane.db.data.details[0].items[0].v);
  check('an undo past the limit does nothing', undoLane(lane) === false && lane.db.data.details[0].items[0].v === 5);
})();

// Rule: undo on an empty stack does nothing and does not throw.
(function () {
  var h = SK.History();
  var popped;
  try { popped = h.pop(); } catch (e) { popped = 'threw: ' + e.message; }
  check('pop on an empty stack returns nothing and does not throw', popped === null, String(popped));
  check('the empty stack stays at size 0 after several pops', h.pop() === null && h.pop() === null && h.size() === 0);

  var lane = freshLane(), snap = copy(lane.db.data), ok;
  try { ok = undoLane(lane); } catch (e) { ok = 'threw: ' + e.message; }
  check('undo on an empty lane does nothing and does not throw', ok === false && same(lane.db.data, snap));
})();

// Rule: an action that creates a record, then undo, removes it.
(function () {
  var lane = freshLane(), snap = copy(lane.db.data);
  act(lane, { details: ['d9'], sessions: ['s9'] }, [
    { store: 'details', id: 'd9', value: { id: 'd9', name: 'New', items: [] } },
    { store: 'sessions', id: 's9', value: { id: 's9', detailId: 'd9', v: 1, notes: [] } }
  ]);
  check('the new records exist after the action', indexById(lane.db.data.details, 'd9') >= 0 && indexById(lane.db.data.sessions, 's9') >= 0);
  var entry = lane.h.pop();
  check('the entry stores "did not exist" as null', entry.details[0].before === null && entry.sessions[0].before === null);
  lane.h.push(entry);
  undoLane(lane);
  check('undo removes the records the action created', same(lane.db.data, snap) && indexById(lane.db.data.details, 'd9') < 0);
})();

// Rule: a detail record and a session record changed in one action are both restored by one undo.
(function () {
  var lane = freshLane(), snap = copy(lane.db.data);
  act(lane, { details: ['d1'], sessions: ['s1'] }, [
    { store: 'details', id: 'd1', value: { id: 'd1', name: 'Wall 2', items: [{ id: 'a', v: 0 }, { id: 'b', v: 3 }] } },
    { store: 'sessions', id: 's1', value: { id: 's1', detailId: 'd1', v: 5, notes: [{ key: 'k', text: 'note', at: 1 }] } }
  ]);
  check('both records changed by the action', lane.db.data.details[0].name === 'Wall 2' && lane.db.data.sessions[0].v === 5);
  var depth = lane.h.size();
  undoLane(lane);
  check('one undo restores both the detail and the session exactly', same(lane.db.data, snap), depth + ' step before undo');
  check('that one undo used the only step', lane.h.size() === 0);
})();

// ---- part 2: drawing undo and redo, sketch/app/changes.js ----

var root = path.join(__dirname, '..');
var changesSrc = fs.readFileSync(path.join(root, 'sketch', 'app', 'changes.js'), 'utf8');
var baseSrc = fs.readFileSync(path.join(root, 'sketch', 'app', 'base.js'), 'utf8');
// The three small helpers changes.js uses, taken as they are written in base.js (clone, indexOf, byId).
var helpers = baseSrc.split('\n').filter(function (l) { return /^function (clone|indexOf|byId)\(/.test(l); });
check('found the clone, indexOf and byId helpers in base.js', helpers.length === 3, 'found ' + helpers.length);

var toasts = [];
var ctx = {
  toast: function (m) { toasts.push(m); },
  // The read-only rule (details.js) is off here: this harness tests undo and redo. tests/browser-readonly.js tests the rule.
  refuseReadOnly: function () { return false; },
  redraw: function () {}, saveSoon: function () {}, scheduleLive: function () {}, renderChips: function () {},
  activity: function () {}, rel: function () { return 0; },
  performance: { now: function () { return 0; } },
  detail: null, ops: [], redos: [], take: null, pb: null, drawing: false, editing: false, sel: null, group: null
};
vm.createContext(ctx);
vm.runInContext(helpers.join('\n') + '\n' + changesSrc, ctx, { filename: 'changes.js' });

// A fresh open detail with one line in it, and empty undo and redo stacks.
function reset() {
  ctx.detail = { id: 'dd', name: 'Draw', scale: 1, items: [{ id: 'a', kind: 'line', x: 1 }] };
  ctx.ops = [];
  ctx.redos = [];
  ctx.drawing = false; ctx.editing = false; ctx.pb = null;
  toasts = [];
}
function items() { return ctx.detail.items; }
function lastToast() { return toasts[toasts.length - 1]; }

// Rule (drawing): one action, then undo, restores the old values. A new item goes away; an edited one comes back.
reset();
var base = copy(items());
ctx.commitPut({ id: 'b', kind: 'line', x: 2 }, null);
check('a new item is added by commitPut', items().length === 2);
ctx.undo();
check('undo removes a newly added item and restores the old items exactly', same(items(), base));

reset();
var orig = copy(items()[0]), edited = { id: 'a', kind: 'line', x: 9 };
ctx.commitPut(copy(edited), copy(orig));
ctx.undo();
check('undo restores an edited item to its old values exactly', same(items(), [orig]));

// Rule (drawing): undo then redo restores the new values exactly.
ctx.redo();
check('redo after undo puts the new item back exactly', same(items(), [edited]), JSON.stringify(items()));

reset();
var afterAdd = { id: 'b', kind: 'line', x: 2 };
ctx.commitPut(copy(afterAdd), null);
var withAdd = copy(items());
ctx.undo();
ctx.redo();
check('undo then redo restores a new item exactly', same(items(), withAdd));

reset();
var delBase = [{ id: 'a', kind: 'line', x: 1 }, { id: 'b', kind: 'line', x: 2 }];
ctx.detail.items = copy(delBase);
ctx.commitDel('a');
check('commitDel removes the item', items().length === 1 && items()[0].id === 'b');
ctx.undo();
check('undo puts a deleted item back at its old place, exactly', same(items(), delBase));
ctx.redo();
check('redo deletes it again', items().length === 1 && items()[0].id === 'b');

reset();
var replaced = [{ id: 'z', kind: 'text', x: 5 }];
var beforeReplace = copy(items());
ctx.commitReplace(copy(replaced));
ctx.undo();
check('undo of a replace restores every old item exactly', same(items(), beforeReplace));
ctx.redo();
check('redo of a replace restores every new item exactly', same(items(), replaced));

// Rule (drawing): a new action after an undo clears the redo steps.
reset();
ctx.commitPut({ id: 'b', kind: 'line', x: 2 }, null);
ctx.undo();
check('there is one redo step after an undo', ctx.redos.length === 1);
ctx.commitPut({ id: 'c', kind: 'line', x: 3 }, null);
check('a new action clears the redo steps', ctx.redos.length === 0);
ctx.redo();
check('redo after a new action does nothing (toast: Nothing to redo)', lastToast() === 'Nothing to redo.' && items().map(function (i) { return i.id; }).join() === 'a,c', items().map(function (i) { return i.id; }).join());

// Rule (drawing): an action only restores the records it changed. Undo takes back only the last step.
reset();
ctx.commitPut({ id: 'b', kind: 'line', x: 2 }, null);
ctx.commitPut({ id: 'c', kind: 'line', x: 3 }, null);
ctx.undo();
check('undo takes back only the last action, the earlier one stays', items().map(function (i) { return i.id; }).join() === 'a,b', items().map(function (i) { return i.id; }).join());

// Rule (drawing): undo and redo on empty stacks do nothing and do not throw.
reset();
var threw = null;
try { ctx.undo(); ctx.redo(); } catch (e) { threw = e.message; }
check('undo and redo on empty stacks do not throw', threw === null, String(threw));
check('redo on an empty stack says nothing to redo and leaves the drawing alone', lastToast() === 'Nothing to redo.' && same(items(), [{ id: 'a', kind: 'line', x: 1 }]), String(toasts));
reset();
ctx.undo();
check('undo on an empty drawing says nothing to undo and leaves the drawing alone', lastToast() === 'Nothing to undo.' && same(items(), [{ id: 'a', kind: 'line', x: 1 }]));

// Rule (drawing): undo and redo are off while something is in progress (drawing, editing or a replay).
reset();
ctx.commitPut({ id: 'b', kind: 'line', x: 2 }, null);
ctx.drawing = true;
ctx.undo();
check('undo does nothing while a stroke is being drawn', items().length === 2);
ctx.drawing = false;
ctx.undo();
check('undo works again once the stroke is done', items().length === 1);

// ---- not checked here: browser only, or not in these modules ----
note('no redo in sketch/history.js: the lane log and the viewer have undo only. Their redo rules are not built, so none are checked.');
note('browser only, not run here: holding Undo opens the Undo and Redo panel, and dragging onto one and letting go runs it (sketch/app/rail.js, pointer events and layout; browser-smoke.js and group-select.js cover it in a browser).');
note('browser only, not run here: the Undo and Redo buttons are greyed out when there is nothing to undo or redo (sketch/app/rail.js, DOM state).');
note('browser only, not run here: Ctrl+Z, Ctrl+Shift+Z and Ctrl+Y keyboard shortcuts (sketch/app/rail.js, key events).');
note('not limited: the drawing undo stack (ops in sketch/app/base.js) has no size limit. The 100-step limit applies to sketch/history.js only.');

console.log(failures ? failures + ' failed' : 'all undo and redo checks passed');
process.exitCode = failures ? 1 : 0;
