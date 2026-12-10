// Quick Detail app — Selection and its chips.
// select(), the chips bar for the selected item, duplicate, group and delete, the help eye, the collapse button and the microphone.
// Part of the app split across sketch/app/*.js. The parts share the page's global scope, so load order matters:
// see the <script> list in index.html and docs/code-map/index.html.
'use strict';

// ===================================================================
// Selection and its chips
// ===================================================================

// Selects an item (or nothing), optionally one of a note's arrows, and shows its chips.
// A grouped item (one with a group id) picks its whole group, so the group moves, copies and deletes as one.
function select(id, leader) {
  var it = id ? byId(id) : null;
  var members = it && it.grp ? groupIdsOf(it.grp) : [];
  if (members.length > 1) { sel = null; group = members; }
  else {
    sel = id ? { id: id, leader: leader == null ? null : leader } : null;
    group = null;   // a single pick replaces any group
  }
  if (settings.autoCollapse) setCollapsed(!!id);
  renderChips();
  redraw();
}

// The selected item, when it is an image or block (an underlay).
function selectedUnderlay() {
  var it = sel && byId(sel.id);
  return !!it && SK.isUnderlay(it);
}

// Collapsed: both toolbars hide, for more room on a phone or tablet. The collapse button stays to bring them back.
function setCollapsed(on) {
  document.body.classList.toggle('collapsed', on);
  $('collapseBtn').setAttribute('aria-pressed', String(on));
  if (typeof fitLeftRail === 'function') fitLeftRail();   // the bar may need its second column again once shown
}
$('collapseBtn').addEventListener('click', function () { setCollapsed(!document.body.classList.contains('collapsed')); });

// The microphone starts muted. Unmuting asks for it (once the browser allows it, it is not asked again).
// The icon: a microphone with a green dot when it is on, and with a red slash when it is muted.
var MIC_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>';
function renderMic() {
  var m = SK.Mic.isMuted(), b = $('micBtn');
  b.innerHTML = MIC_ICON + (m ? '<path class="slash" d="M4 4l16 16"/></svg>' : '<circle class="dot" cx="19" cy="5" r="3"/></svg>');
  b.setAttribute('aria-pressed', String(!m));
  b.setAttribute('aria-label', m ? 'Microphone muted' : 'Microphone on');
  b.title = m ? 'Microphone muted: recordings have no sound. Tap to unmute.' : 'Microphone on: recordings capture sound. Tap to mute.';
  b.classList.toggle('on', !m);
}
$('micBtn').addEventListener('click', function () {
  var unmuting = SK.Mic.isMuted();
  SK.Mic.setMuted(!unmuting).then(function (live) {
    renderMic();
    if (unmuting && !live) toast('The microphone is not available or was refused. Recordings stay silent.');
  });
});
renderMic();

// Deletes the selected item.
function deleteSelected() {
  if (!sel) { if (group) deleteGroup(); return; }
  var id = sel.id;
  sel = null;
  commitDel(id);
}

// A copy of an element, moved by (dx, dy) in drawing units. Covers every place an element keeps a position.
function offsetCopy(it, dx, dy) {
  var c = clone(it);
  function shift(p) { return [p[0] + dx, p[1] + dy].concat(p.slice(2)); }
  if (c.pts) c.pts = c.pts.map(shift);
  ['at', 'p1', 'p2', 'vertex'].forEach(function (k) { if (c[k]) c[k] = shift(c[k]); });
  if (c.leaders) c.leaders.forEach(function (ld) { if (ld.tip) ld.tip = shift(ld.tip); });
  return c;
}

// Duplicate puts a copy a little down and to the right, so it can be seen and moved. It is selected at once.
function duplicateSelected() {
  var it = sel && byId(sel.id);
  if (!it) return;
  var d = SK.PAPER.text * factorOf(detail) * 2;
  var copy = offsetCopy(it, d, d);
  copy.id = uid(it.id.charAt(0));
  commitPut(copy, null);
  select(copy.id);
  toast('Duplicated. Drag the copy where you need it.');
}

// Replace the selected item with a changed copy.
function edit(fn) {
  var it = byId(sel.id);
  if (!it) return;
  var n = clone(it);
  fn(n);
  commitPut(n, it);
}

// A dropdown chip.
function chipSelect(label, options, value, onChange) {
  var s = el('select', { 'aria-label': label, on: { change: function (e) { onChange(e.target.value); } } });
  options.forEach(function (o) { s.appendChild(el('option', { value: o.v, text: o.l, selected: String(o.v) === String(value) })); });
  return el('label', { class: 'chip sel' }, [label + ' ', s]);
}

// The block sizes offered: 25%, 50%, 100%, 200% and 400%, the block's current size when it is another, and Other… for any percent.
function blockSizeOptions(current) {
  var sizes = [0.25, 0.5, 1, 2, 4];
  if (sizes.indexOf(current) < 0) sizes.push(current);
  sizes.sort(function (a, b) { return a - b; });
  return sizes.map(function (v) { return { v: v, l: Math.round(v * 100) + '%' }; }).concat([{ v: 'other', l: 'Other…' }]);
}

// Draw order for a hatch: where it sits among the linework. Underlays always paint first, so they are not offered here.
// A button is off when its move would change nothing.
function drawOrderChips(it) {
  return [['front', 'Bring to front'], ['forward', 'Move forward'], ['backward', 'Move back'], ['back', 'Send to back']].map(function (o) {
    var moved = SK.drawOrderMove(detail.items, it.id, o[0]);
    return el('button', { class: 'chip', text: o[1], disabled: !moved, on: { click: function () { commitReplace(SK.drawOrderMove(detail.items, it.id, o[0])); } } });
  });
}

// The chips bar for the selected item: its options, Duplicate, draw order and Delete.
function renderChips() {
  var bar = $('chips');
  bar.innerHTML = '';
  var it = sel && byId(sel.id);
  if (editing) {
    bar.appendChild(el('button', { class: 'chip on', text: 'Done', on: { mousedown: function (e) { e.preventDefault(); }, click: function () { closeEditor(true); } } }));
    bar.hidden = false;
    return;
  }
  if (!it && group) {
    var gbtns = [el('span', { class: 'muted small', text: group.length + ' selected' })];
    gbtns.push(groupIdOf(group)
      ? el('button', { class: 'chip', text: 'Ungroup', on: { click: ungroupSelected } })
      : el('button', { class: 'chip', text: 'Group', on: { click: groupSelected } }));
    gbtns.push(el('button', { class: 'chip', text: 'Duplicate', on: { click: duplicateGroup } }));
    gbtns.push(el('button', { class: 'chip danger', text: 'Delete', on: { click: deleteGroup } }));
    gbtns.push(el('button', { class: 'chip', text: 'Clear', on: { click: function () { select(null); } } }));
    gbtns.forEach(function (c) { bar.appendChild(c); });
    helpEye(bar, gbtns.slice(1));
    bar.hidden = false;
    return;
  }
  if (!it) { bar.hidden = true; return; }
  var sizes = [{ v: 3 / 32, l: '3/32"' }, { v: 1 / 8, l: '1/8"' }, { v: 3 / 16, l: '3/16"' }, { v: 1 / 4, l: '1/4"' }];
  var chips = [];
  if (it.kind === 'note') {
    var li = sel.leader != null && it.leaders[sel.leader] ? sel.leader : null;
    var arrowNow = it.leaders.length ? it.leaders[li == null ? 0 : li].arrow : 'filled';
    chips.push(
      el('button', { class: 'chip', text: 'Edit text', on: { click: function () { openEditor(it, false); } } }),
      el('button', { class: 'chip', text: '+ Arrow', on: { click: function () {
        draft = { tool: 'addLeader', id: it.id };
        showHint('Tap where the new arrow points.');
      } } }),
      it.leaders.length ? el('button', { class: 'chip', text: '− Arrow', on: { click: function () {
        edit(function (n) { n.leaders.splice(li == null ? n.leaders.length - 1 : li, 1); });
        sel.leader = null;
        renderChips();
      } } }) : null,
      chipSelect(li == null ? 'Arrows' : 'Arrow', SK.ARROWS.map(function (a) { return { v: a.key, l: a.label }; }), arrowNow, function (v) {
        edit(function (n) { n.leaders.forEach(function (ld, i) { if (li == null || i === li) ld.arrow = v; }); });
      }),
      chipSelect('Size', sizes, it.size, function (v) { edit(function (n) { n.size = +v; }); }),
      it.height != null ? el('button', { class: 'chip', text: 'Auto height', on: { click: function () { edit(function (n) { n.height = null; }); } } }) : null
    );
  } else if (it.kind === 'hatch') {
    chips.push(
      chipSelect('Pattern', SK.HATCHES.filter(function (h) { return h.key !== 'none'; }).map(function (h) { return { v: h.key, l: h.label }; }), it.pattern, function (v) {
        edit(function (n) { n.pattern = v; });
      }),
      el('button', { class: 'chip', text: it.outline ? 'Hide outline' : 'Show outline', on: { click: function () {
        edit(function (n) { n.outline = !it.outline; });
      } } })
    );
  } else if (it.kind === 'image') {
    chips.push(
      el('button', { class: 'chip' + (it.noPrint ? ' on' : ''), text: it.noPrint ? 'No print' : 'Prints', title: 'No-print images show faintly and are left out of exports', on: { click: function () {
        edit(function (n) { n.noPrint = !it.noPrint; });
      } } }),
      el('button', { class: 'chip', text: 'Accept as detail…', on: { click: function () { acceptImage(it); } } }),
      el('button', { class: 'chip', text: 'Scale…', title: 'Scale the picture by a percentage of its current size, around its centre', on: { click: function () {
        var pct = parseFloat(window.prompt('Scale to what percent of the current size?', '100'));
        if (!pct || pct <= 0) return;
        var k = pct / 100, c = SK.imageCentre(it);
        edit(function (n) { n.w = it.w * k; n.h = it.h * k; n.at = [c[0] - n.w / 2, c[1] - n.h / 2]; });
      } } }),
      el('button', { class: 'chip', text: 'Calibrate…', title: 'Click two points on the picture, then give their real length. The picture is scaled to that length, keeping the first point where it is.', on: { click: function () { startCalibrate(it); } } }),
      el('button', { class: 'chip', text: 'Turn…', title: 'Turn the picture by degrees about its centre (positive is clockwise on screen)', on: { click: function () {
        var deg = parseFloat(window.prompt('Turn by how many degrees? Positive turns clockwise.', '90'));
        if (!deg) return;
        edit(function (n) { n.rot = (it.rot || 0) + deg * Math.PI / 180; });
      } } }),
      el('button', { class: 'chip', text: 'Straight', title: 'Set the picture back to level', on: { click: function () { edit(function (n) { n.rot = 0; }); } } })
    );
  } else if (it.kind === 'dim') {
    chips.push(
      el('button', { class: 'chip', text: 'Text…', on: { click: function () {
        var v = window.prompt('Dimension text. <> stands for the measured value (' + SK.dimText(Object.assign({}, it, { text: null }), ac()) + ').', it.text || '<>');
        if (v == null) return;
        edit(function (n) { n.text = v.trim() === '<>' || !v.trim() ? null : v; });
      } } }),
      it.text ? el('button', { class: 'chip', text: 'Use measured', on: { click: function () { edit(function (n) { n.text = null; }); } } }) : null,
      it.mode !== 'angular' ? chipSelect('Type', [{ v: 'ortho', l: 'Ortho' }, { v: 'aligned', l: 'Aligned' }], it.mode, function (v) {
        edit(function (n) { n.mode = v; if (v === 'ortho') n.orient = SK.orthoOrient(n.p1, n.p2, n.at); });
      }) : null,
      chipSelect('Ends', SK.ARROWS.filter(function (a) { return a.key !== 'none'; }).map(function (a) { return { v: a.key, l: a.label }; }), it.end, function (v) { edit(function (n) { n.end = v; }); }),
      chipSelect('Round', [{ v: '', l: 'Default' }].concat(ROUNDINGS.map(function (r) { return { v: r.v, l: r.l }; })), it.roundTo || '', function (v) { edit(function (n) { n.roundTo = v ? +v : null; }); }),
      chipSelect('Size', sizes, it.size, function (v) { edit(function (n) { n.size = +v; }); })
    );
  }
  if (it.kind === 'block' && sourceOf(it.sourceId)) {
    chips.push(
      el('button', { class: 'chip', text: 'Open source', on: { click: function () { openSource(it); } } }),
      el('button', { class: 'chip', text: 'Copy in', title: 'Turn the lines into plain copies here', on: { click: function () { copyInBlock(it); } } }),
      chipSelect('Size', blockSizeOptions(SK.blockScale(it)), SK.blockScale(it), function (v) {
        var box = SK.blockBounds(it, sourceOf, ac());
        if (v === 'other') {
          var pct = parseFloat(window.prompt('Size of the block, as a percent of its source?', String(Math.round(SK.blockScale(it) * 100))));
          if (!pct || pct <= 0) return;
          v = pct / 100;
        }
        edit(function (n) { scaleBlockTo(n, box, +v); });
      }),
      chipSelect('Opacity', [{ v: 0.2, l: '20%' }, { v: 0.4, l: '40%' }, { v: 0.6, l: '60%' }, { v: 0.8, l: '80%' }, { v: 1, l: '100%' }], it.opacity == null ? 0.4 : it.opacity, function (v) {
        edit(function (n) { n.opacity = +v; });
      }),
      chipSelect('Print', [{ v: 'no', l: 'Leave out' }, { v: 'yes', l: 'Include' }], it.print ? 'yes' : 'no', function (v) {
        edit(function (n) { n.print = v === 'yes'; });
      })
    );
  }
  // Every element can be duplicated. Underlays (images and blocks) have no order of their own, so they get no order buttons.
  chips.unshift(el('button', { class: 'chip', text: 'Duplicate', title: 'Make a copy, offset a little from this one', on: { click: duplicateSelected } }));
  if (!SK.isUnderlay(it)) chips.push.apply(chips, drawOrderChips(it));
  chips.push(el('button', { class: 'chip danger', text: 'Delete', on: { click: deleteSelected } }));
  chips = chips.filter(Boolean);
  chips.forEach(function (c) { bar.appendChild(c); });
  helpEye(bar, chips);
  bar.hidden = false;
}

// ---- Calibrate: two points on a picture and their real length. The picture is scaled so the two points measure that
// length, keeping the first point where it is. Lengths are in real inches; on paper they print at the sheet's scale.
var calib = null;   // { id, pts } while the two points are being picked

function startCalibrate(it) {
  calib = { id: it.id, pts: [] };
  redraw();
  toast('Click the first point on the picture. Esc cancels.');
}

function cancelCalibrate() {
  calib = null;
  redraw();
  toast('Calibration cancelled.');
}

function calibratePick(w) {
  var it = calib && byId(calib.id);
  if (!it) { calib = null; redraw(); return; }
  calib.pts.push(w);
  if (calib.pts.length === 1) { redraw(); toast('Now click the second point on the picture.'); return; }
  var a = calib.pts[0], b = calib.pts[1];
  var measured = Math.hypot(b[0] - a[0], b[1] - a[1]);
  calib = null;
  var typed = window.prompt('Real length between the two points, for example 2\'-0" or 24" or 2 ft:', '');
  if (typed == null) { redraw(); toast('Calibration cancelled.'); return; }
  var real = SK.parseLength(typed);
  if (!real) { redraw(); toast('Could not read that length. Start again.'); return; }
  if (measured < 1e-6) { redraw(); toast('Those two points are the same. Start again.'); return; }
  var k = real / measured;
  var c = SK.imageCentre(it);
  var nc = [a[0] + k * (c[0] - a[0]), a[1] + k * (c[1] - a[1])];   // scaled about the first point
  var n = clone(it);
  n.w = it.w * k;
  n.h = it.h * k;
  n.at = [nc[0] - n.w / 2, nc[1] - n.h / 2];
  commitPut(n, it);
  toast('Calibrated: ' + SK.formatLength(real) + ' prints as ' + SK.formatLength(real / factorOf(detail)) + ' at ' + detail.scale + '.');
}
