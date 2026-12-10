// Quick Detail app — Box select and group move.
// A drag on empty space picks what is inside it, and a group moves, copies and deletes as one
// Part of the app split across sketch/app/*.js. The parts share the page's global scope, so load order matters:
// see the <script> list in index.html and docs/code-map/index.html.
'use strict';

// ===================================================================
// Box select and groups
// ===================================================================

// ---- Box select and group move ----
// In select mode a pen or mouse drag on empty space draws a box. Every item wholly inside it is picked. Two or more
// items become a group: drag inside the group's dashed box to move them all, as one undo step. Tap empty space or press
// Esc to clear. A finger on empty space still pans; two fingers pinch.

// The bounds of one item in world units (a block through its source).
function boundsOf(it) {
  return it.kind === 'block' ? SK.blockBounds(it, sourceOf, ac()) : SK.itemBounds(it, ac());
}

// The box round the whole group, or null.
function groupBox() {
  if (!group) return null;
  var b = null;
  group.forEach(function (id) {
    var it = byId(id), q = it && boundsOf(it);
    if (!q) return;
    b = b ? { minx: Math.min(b.minx, q.minx), miny: Math.min(b.miny, q.miny), maxx: Math.max(b.maxx, q.maxx), maxy: Math.max(b.maxy, q.maxy) }
          : { minx: q.minx, miny: q.miny, maxx: q.maxx, maxy: q.maxy };
  });
  return b;
}

// Ends the box. Dragged left to right (the upper left corner first), only the items wholly inside are picked.
// Dragged right to left, as in CAD, every item the box touches is picked, even partly. One picks as a single item;
// two or more form a group.
function finishMarquee(a, b) {
  var x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
  var touching = a[0] > b[0];
  var ids = [];
  detail.items.forEach(function (it) {
    if (SK.isUnderlay(it) && !settings.underlay) return;
    var q = boundsOf(it);
    if (!q) return;
    var hit = touching
      ? q.maxx >= x0 && q.minx <= x1 && q.maxy >= y0 && q.miny <= y1
      : q.minx >= x0 && q.maxx <= x1 && q.miny >= y0 && q.maxy <= y1;
    if (hit) ids.push(it.id);
  });
  $('hint').hidden = true;   // the select hint would sit over the group's chips
  select(null);
  if (ids.length === 1) select(ids[0]);
  else if (ids.length > 1) { group = ids; renderChips(); }
  redraw();
}

// Moves the group: a copy of every item is offset as the pointer moves; the undo step is written when the drag ends.
function startGroupDrag(w) {
  drag = { group: true, ids: group.slice(), all: clone(detail.items), w0: w };
}
function moveGroupDrag(w) {
  var dx = w[0] - drag.w0[0], dy = w[1] - drag.w0[1];
  detail.items = drag.all.map(function (it) { return drag.ids.indexOf(it.id) >= 0 ? offsetCopy(it, dx, dy) : it; });
  redraw();
}
function endGroupDrag(d) {
  var after = detail.items;
  var moved = after.some(function (it, i) { return JSON.stringify(it) !== JSON.stringify(d.all[i]); });
  detail.items = d.all;
  if (moved) commitReplace(after);
  else redraw();
}

// Copies the group a little down and to the right, and selects the copies as the new group.
function duplicateGroup() {
  var d = SK.PAPER.text * factorOf(detail) * 2;
  var gid = groupIdOf(group), newGid = gid ? uid('g') : null;   // a grouped set copies as a new group
  var copies = detail.items.filter(function (it) { return group.indexOf(it.id) >= 0; }).map(function (it) {
    var c = offsetCopy(it, d, d);
    c.id = uid(it.id.charAt(0));
    if (newGid && it.grp === gid) c.grp = newGid; else delete c.grp;
    return c;
  });
  var ids = copies.map(function (c) { return c.id; });
  commitReplace(detail.items.concat(copies));
  group = ids.length > 1 ? ids : null;
  renderChips();
  redraw();
  toast('Duplicated ' + ids.length + '. Drag the copies where you need them.');
}

// ---- Persistent groups. A group is items that share a group id (grp). Picking one picks them all (see select). ----
// The members of a group id, in drawing order.
function groupIdsOf(gid) {
  return detail.items.filter(function (it) { return it.grp && it.grp === gid; }).map(function (it) { return it.id; });
}
// The group id shared by the ids given, or null when they are not all in one group.
function groupIdOf(ids) {
  var gid = null;
  for (var i = 0; i < ids.length; i++) {
    var it = byId(ids[i]);
    if (!it || !it.grp) return null;
    if (gid && gid !== it.grp) return null;
    gid = it.grp;
  }
  return gid;
}
// Ties the box-selected items into one group, as one undo step.
function groupSelected() {
  if (!group || group.length < 2) return;
  var ids = group.slice(), gid = uid('g');
  commitReplace(detail.items.map(function (it) {
    if (ids.indexOf(it.id) < 0) return it;
    var c = clone(it);
    c.grp = gid;
    return c;
  }));
  toast('Grouped ' + ids.length + '. Tap any of them to pick the group.');
}
// Takes the selected group apart, as one undo step. Its items stay selected for the next step.
function ungroupSelected() {
  var ids = group || (sel ? [sel.id] : []), gid = groupIdOf(ids);
  if (!gid) return;
  var n = 0;
  commitReplace(detail.items.map(function (it) {
    if (it.grp !== gid) return it;
    n++;
    var c = clone(it);
    delete c.grp;
    return c;
  }));
  select(null);
  toast('Ungrouped ' + n + '. Each item can be picked on its own.');
}

// Deletes every item in the group, as one undo step.
function deleteGroup() {
  var ids = group;
  group = null;
  commitReplace(detail.items.filter(function (it) { return ids.indexOf(it.id) < 0; }));
}

// ---- Calibrate: two points on a picture and their real length. The picture is scaled so the two points measure that
// length, keeping the first point where it is. Lengths are in real inches; on paper they print at the sheet's scale.
