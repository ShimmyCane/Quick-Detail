// Node tests for snapshots (restore points) and branches (lanes) working together. Run from the project folder:
//   node tests/snapshots-branches.js
//
// A snapshot is a scene of a recording: its state is the sheet at the scene's end (sketch/core.js, SK.stateAt).
// A branch is a detail record with parentId and fork { step }, labelled by sketch/lanes.js.
// Only the pure rules are run here. Three steps of the app are browser only and are mirrored by hand below:
//   log.js  "Restore" chip:  commitReplace(clone(SK.stateAt(s, m.end)))   -> mirrored by restoreItems()
//   log.js  "Branch" chip:   branchFrom(SK.stateAt(s, m.end), ..., {step}) -> mirrored by branchRecord()
//   viewer.js deleteLane:    removes the record, then applies SK.promoteUpdates (called directly here)
// The mirrors copy two lines each. If those lines change in the app, these checks do not see it.
//
// Decision (owner, 17 Dec): no branch is ever deleted. So the rule about relettering after a delete is retired:
// it can no longer happen by design. The check is printed as a retired note, not counted (see QD-TEST-010, section 8).
'use strict';
require('../sketch/core.js');
require('../sketch/lanes.js');
var SK = globalThis.SK;
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function json(v) { return JSON.stringify(v); }
function copy(v) { return JSON.parse(JSON.stringify(v)); }
function note(id, text) { return { id: id, kind: 'note', text: text, at: [0, 0] }; }
function dim(id, value) { return { id: id, kind: 'dim', value: value }; }

// The app's restore: the sheet becomes a copy of the snapshot's state, as one replace step.
function restoreItems(current, snapshotItems) {
  return SK.apply(current, { type: 'replace', items: copy(snapshotItems) });
}

// The app's branch: a new detail whose items are a copy of the snapshot's state, linked to its parent and fork.
function branchRecord(id, parent, snapshotItems, step, created) {
  return { id: id, name: id, parentId: parent.id, fork: { step: step }, items: copy(snapshotItems), created: created };
}

// ---- the main line: one recording with three scenes (snapshots) ----
// Scene 1 ends at 1000 (A, B). Scene 2 starts at the mark at 2000 and ends at 4000 (B, C; A deleted).
// Scene 3 starts at the mark at 5000 and ends at 6000 (B, C, D).
var A = note('a', 'A'), B = note('b', 'B'), C = note('c', 'C'), D = note('d', 'D');
var main = {
  id: 'r1', base: [], speech: [], voice: [],
  events: [
    { t: 0, type: 'put', item: A, anim: false },
    { t: 1000, type: 'put', item: B, anim: false },
    { t: 2000, type: 'mark' },
    { t: 3000, type: 'put', item: C, anim: false },
    { t: 4000, type: 'del', id: 'a' },
    { t: 5000, type: 'mark' },
    { t: 6000, type: 'put', item: D, anim: false }
  ]
};
var scenes = SK.segment(main);
var snapOne = scenes[0], snapTwo = scenes[1], snapThree = scenes[2];

// ---- snapshots: creating and reading ----
check('a mark makes a new snapshot: three scenes, the 2nd and 3rd marked',
  scenes.length === 3 && scenes[1].marked && scenes[2].marked && scenes[1].start === 2000 && scenes[2].start === 5000,
  scenes.map(function (s) { return s.start + (s.marked ? 'm' : ''); }).join(' '));
check('a snapshot records the sheet at its mark', json(SK.stateAt(main, 2000)) === json([A, B]), json(SK.stateAt(main, 2000)));
check('snapshot 1 (end of scene 1) is A, B', json(SK.stateAt(main, snapOne.end)) === json([A, B]));
check('snapshot 2 (end of scene 2) is B, C after A was deleted', json(SK.stateAt(main, snapTwo.end)) === json([B, C]),
  json(SK.stateAt(main, snapTwo.end)));
check('snapshot 3 (end of scene 3) is B, C, D', json(SK.stateAt(main, snapThree.end)) === json([B, C, D]));
check('reading snapshots does not change the recording', main.events.length === 7 && SK.segment(main).length === 3 &&
  json(SK.stateAt(main, snapTwo.end)) === json([B, C]));

// ---- restore: brings back exactly the snapshot ----
var current = [note('x', 'X')];
var restored1 = restoreItems(current, SK.stateAt(main, snapOne.end));
check('restoring snapshot 1 gives exactly A, B', json(restored1) === json([A, B]), json(restored1));
check('restoring replaces the sheet, it does not add to it', restored1.every(function (it) { return it.id !== 'x'; }));
var restored2 = restoreItems(restored1, SK.stateAt(main, snapTwo.end));
check('restoring snapshot 2 after snapshot 1 gives exactly B, C', json(restored2) === json([B, C]), json(restored2));
check('restoring the last snapshot gives B, C, D', json(restoreItems([], SK.stateAt(main, snapThree.end))) === json([B, C, D]));
check('a restore does not change the snapshot it came from', json(SK.stateAt(main, snapTwo.end)) === json([B, C]));

// ---- restore: other snapshots are still there ----
var before = scenes.map(function (s) { return json(SK.stateAt(main, s.end)); });
var beforeEvents = json(main.events);
restoreItems(current, SK.stateAt(main, snapOne.end));   // a restore does not write to the recording
restoreItems(restored1, SK.stateAt(main, snapTwo.end));
var after = SK.segment(main).map(function (s) { return json(SK.stateAt(main, s.end)); });
check('after a restore, every snapshot still reads the same state', before.join('|') === after.join('|'));
check('after a restore, the recording has the same events', json(main.events) === beforeEvents);
check('after a restore, the scenes are the same three', SK.segment(main).length === 3 && SK.segment(main)[2].start === 5000);

// A restored sheet that is later edited must not reach back into a snapshot: stateAt returns copies.
var editable = restoreItems(current, SK.stateAt(main, snapOne.end));
editable.push(note('z', 'Z'));
editable[0].text = 'changed';
check('editing a restored sheet does not change snapshot 1', json(SK.stateAt(main, snapOne.end)) === json([A, B]) && A.text === 'A',
  json(SK.stateAt(main, snapOne.end)));

// ---- branches: two branches from the same point ----
var mainRec = { id: 'main', parentId: null, fork: null, items: copy(SK.stateAt(main, snapTwo.end)), created: 0 };
var branchA = branchRecord('A', mainRec, SK.stateAt(main, snapTwo.end), 2, 1);
var branchB = branchRecord('B', mainRec, SK.stateAt(main, snapTwo.end), 2, 2);
check('two branches from the same snapshot start with the same items', json(branchA.items) === json(branchB.items) && json(branchA.items) === json([B, C]));

// A different change in each: A adds a dimension, B adds a note.
branchA.items.push(dim('dA', 'A only'));
branchB.items.push(note('nB', 'B only'));
var aIds = branchA.items.map(function (it) { return it.id; });
var bIds = branchB.items.map(function (it) { return it.id; });
check('branch A keeps its own change and not B\'s', aIds.join() === 'b,c,dA', aIds.join());
check('branch B keeps its own change and not A\'s', bIds.join() === 'b,c,nB', bIds.join());
check('the main line is unchanged by branch edits', json(SK.stateAt(main, snapTwo.end)) === json([B, C]) && mainRec.items.length === 2);

// A branch is revisitable: its change is still there after saving and reading back, and the other branch too.
var saved = copy([mainRec, branchA, branchB]);
check('both branches read back with their own change', saved[1].items.length === 3 && saved[2].items.length === 3 &&
  saved[1].items[2].id === 'dA' && saved[2].items[2].id === 'nB');

// A branch keeps its parent and fork point.
check('a branch keeps its parent and fork step', branchA.parentId === 'main' && branchA.fork.step === 2 &&
  branchB.parentId === 'main' && branchB.fork.step === 2 && saved[1].parentId === 'main' && saved[1].fork.step === 2);
var all = [mainRec, branchA, branchB];
var labels = SK.laneLabels(all);
check('the two branches are labelled from the same point, 0.2 and 0.2B', labels.A === '0.2' && labels.B === '0.2B', labels.A + ' ' + labels.B);
check('a family holds the main line and both branches', SK.familyOf(all, 'B').map(function (d) { return d.id; }).join() === 'main,A,B');

// A branch of a branch keeps its own fork point, below its parent's.
var sub = branchRecord('sub', branchA, SK.stateAt(main, snapOne.end), 1, 3);
var subLabels = SK.laneLabels([mainRec, branchA, branchB, sub]);
check('a branch of branch A forks from A\'s scene 1, label 0.2.1', subLabels.sub === '0.2.1' && sub.parentId === 'A' && sub.fork.step === 1,
  subLabels.sub);

// ---- deleting a branch ----
var lanes = [
  { id: 'main', parentId: null, fork: null, created: 0 },
  { id: 'a', parentId: 'main', fork: { step: 2 }, created: 1 },
  { id: 'b', parentId: 'main', fork: { step: 2 }, created: 2 },
  { id: 'c', parentId: 'main', fork: { step: 3 }, created: 3 },
  { id: 'other', parentId: 'main', fork: { step: 5 }, created: 4 }
];
lanes[1].items = [note('a1', 'in a')];
lanes[2].items = [note('b1', 'in b')];
lanes[3].items = [note('c1', 'in c')];
lanes[4].items = [note('o1', 'in other')];
var labelsBefore = SK.laneLabels(lanes);
// Contents by id, so the check says which branch changed if one does.
function contentsById(list) {
  var out = {};
  list.forEach(function (l) { out[l.id] = json(l.items || null) + json({ parentId: l.parentId, fork: l.fork }); });
  return out;
}
var contentsBefore = contentsById(lanes);

// A leaf branch (no branches under it): delete c.
var withoutC = lanes.filter(function (l) { return l.id !== 'c'; });
check('deleting a leaf branch promotes nothing', SK.promoteUpdates(lanes, 'c').length === 0);
var labelsAfterC = SK.laneLabels(withoutC);
check('deleting a leaf branch changes no other label', ['main', 'a', 'b', 'other'].every(function (id) {
  return labelsAfterC[id] === labelsBefore[id];
}), json(labelsAfterC));
var contentsAfterC = contentsById(withoutC);
var changedC = Object.keys(contentsAfterC).filter(function (id) { return contentsAfterC[id] !== contentsBefore[id]; });
check('deleting a leaf branch changes no other contents, parent or fork', changedC.length === 0, changedC.join());
check('the deleted branch has no label left', labelsAfterC.c === undefined);

// A branch with a branch under it: delete a. Its branch sub moves up to where a forked from main.
var withSub = lanes.concat([{ id: 'subA', parentId: 'a', fork: { step: 1 }, created: 5, items: [note('s1', 'under a')] }]);
var labelsWithSub = SK.laneLabels(withSub);
var ups = SK.promoteUpdates(withSub, 'a');
check('deleting a branch promotes the branch under it to its fork point', ups.length === 1 && ups[0].id === 'subA' &&
  ups[0].parentId === 'main' && ups[0].fork.step === 2, json(ups));
var afterA = withSub.filter(function (l) { return l.id !== 'a'; }).map(function (l) {
  var u = ups.filter(function (x) { return x.id === l.id; })[0];
  return u ? Object.assign({}, l, { parentId: u.parentId, fork: u.fork }) : l;
});
var labelsAfterA = SK.laneLabels(afterA);
check('after promotion, the unrelated branch keeps its label', labelsAfterA.other === labelsWithSub.other &&
  labelsAfterA.other === '0.5', labelsAfterA.other);
check('the promoted branch keeps its contents', json(afterA.filter(function (l) { return l.id === 'subA'; })[0].items) === json([note('s1', 'under a')]));

// Deleting a middle sibling: a, b and c all fork from step 2. Deleting b must not change c's label (0.2C).
var siblings = [
  { id: 'main', parentId: null, fork: null, created: 0 },
  { id: 'a', parentId: 'main', fork: { step: 2 }, created: 1 },
  { id: 'b', parentId: 'main', fork: { step: 2 }, created: 2 },
  { id: 'c', parentId: 'main', fork: { step: 2 }, created: 3 }
];
var sibBefore = SK.laneLabels(siblings);
var sibAfter = SK.laneLabels(siblings.filter(function (l) { return l.id !== 'b'; }));
check('deleting a middle sibling leaves the first sibling label unchanged (0.2)', sibAfter.a === sibBefore.a, sibAfter.a);
console.log('retired ' + 'deleting a middle sibling relabels the last sibling (0.2C -> 0.2B): not a rule any more, branches are never deleted (decision, 17 Dec)');

var mainLaneAfter = afterA.filter(function (l) { return l.id === 'main'; })[0];
check('deleting branch a leaves the main line record unchanged', json(mainLaneAfter) === json(lanes[0]) && mainLaneAfter.parentId === null,
  json(mainLaneAfter));

console.log(failures ? failures + ' failed' : 'all snapshot and branch checks passed');
process.exitCode = failures ? 1 : 0;
