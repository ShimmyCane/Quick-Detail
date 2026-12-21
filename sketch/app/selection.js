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

// Clears the selection without opening or closing the bars (a tool change keeps the bars as they are).
function clearSelection() {
  sel = null;
  group = null;
  renderChips();
  redraw();
}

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
  if (c.leaders) c.leaders.forEach(function (ld) {
    if (ld.tip) ld.tip = shift(ld.tip);
    if (ld.bends) ld.bends = ld.bends.map(shift);   // the bends move with the tip, so the arrow keeps its shape
  });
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
        endDraft();   // back to the draw tool: the next tap is the arrow's point (the select tool never runs a draft step)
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

// ---- The help eye: one row of buttons, then an eye. Hover or tap the eye to read what each button does. ----
var HELP = {
  'Duplicate': 'Makes a copy a little down and to the right, and selects it.',
  'Group': 'Ties the selected items together. They select, move, copy and delete as one until you ungroup.',
  'Ungroup': 'Separates the items again, so each one can be picked on its own.',
  'Delete': 'Removes the selection. Undo brings it back.',
  'Clear': 'Lets go of the selection.',
  'Bring to front': 'Draws this above everything else.',
  'Move forward': 'Draws this one step above the item it sits under.',
  'Move back': 'Draws this one step below the item it sits over.',
  'Send to back': 'Draws this below everything else.',
  'Edit text': 'Opens the note text to change the words.',
  '+ Arrow': 'Adds an arrow that points to a new spot.',
  '− Arrow': 'Removes the last arrow, or the one chosen.',
  'Arrows': 'Changes the arrowhead style.',
  'Arrow': 'Changes the arrowhead style of this arrow.',
  'Size': 'Sets the size of the lettering or line.',
  'Auto height': 'Lets the note fit its text again.',
  'Pattern': 'Changes the hatch pattern.',
  'Hide outline': 'Hides the outline round the hatched area.',
  'Show outline': 'Shows the outline round the hatched area.',
  'No print': 'Shows the picture faintly and leaves it out of exports.',
  'Prints': 'Prints the picture as well as showing it.',
  'Accept as detail': 'Makes a new detail from this picture.',
  'Scale': 'Scales the picture by a percentage of its size.',
  'Calibrate': 'Sets the picture to a real length from two points on it.',
  'Turn': 'Turns the picture by a number of degrees.',
  'Straight': 'Sets the picture back to level.',
  'Text': 'Changes the dimension text. <> keeps the measured value.',
  'Use measured': 'Goes back to the measured value.',
  'Type': 'Ortho (across or up and down) or aligned to the line.',
  'Ends': 'Changes the mark at each end of the dimension.',
  'Round': 'Rounds the measured value to a set step.',
  'Open source': 'Opens the detail this block came from.',
  'Copy in': 'Turns the block into plain lines here.',
  'Opacity': 'How faint the block shows.',
  'Print': 'Includes or leaves out the block when printing.',
  // The commands on the bars, in the library and in the Info panel (keyed by the button's label).
  'Select and move': 'Picks an item up to move, scale or rotate it. Drag empty space to pan.',
  'Erase': 'Removes whole elements, one tap each. Undo brings them back.',
  'Zoom to fit everything': 'Zooms so everything on the sheet fits the screen.',
  'Line weight': 'Sets how thick new lines are. Tap or drag to choose.',
  'Pen colour': 'Sets the colour of new lines. Tap or drag to choose.',
  'Dimension type': 'Chooses ortho (across or up and down) or aligned dimensions. Tap or drag to choose.',
  'Text': 'Adds a note with an arrow that points to a spot on the sheet.',
  'Hatch': 'Fills a region with a hatch pattern.',
  'Add image': 'Adds a picture that does not print. Use it for reference.',
  'Show or hide underlays': 'Shows or hides the pictures that do not print.',
  'Scenes': 'Starts a new scene. Hold to stop recording.',
  'Undo': 'Takes back the last change. Hold for Redo.',
  'Redo': 'Brings back the change you just undid.',
  'Hide the toolbars': 'Hides both bars for more room. Tap again to show them.',
  'Library': 'Opens your details: open, insert as a block, duplicate, or save as a picture or GIF.',
  'Info': 'The file (save, save as, new), the scale, tags, blocks, metadata and exports.',
  'Settings': 'Background, drawing, toolbars, dimensions, keys and the change log.',
  'Log': 'The record of what was drawn and said, with playback.',
  'More tools': 'Shows the tools that do not fit on the bar.',
  'Insert as block': 'Puts a copy of this detail on the sheet as a block. Its lines stay in step with the source.',
  'Open': 'Opens this detail on the sheet.',
  'PNG': 'Downloads the drawing as a picture.',
  'GIF': 'Downloads a GIF of this detail\'s recordings.'
};
// The help for a button: its data-help, then its entry (by label), then its own title.
function helpFor(b) {
  if (b.dataset && b.dataset.help) return b.dataset.help;
  var label = (b.getAttribute('aria-label') || '').trim(), t = (b.textContent || '').trim(), keys = Object.keys(HELP);
  if (HELP[label]) return HELP[label];
  for (var i = 0; i < keys.length; i++) if (t === keys[i] || t.indexOf(keys[i] + ' ') === 0) return HELP[keys[i]];
  return b.title || '';
}
// What a button is called in the help list: its label, else its text.
function labelOf(b) { return (b.getAttribute('aria-label') || b.textContent || '').trim(); }

var helpPinned = false;   // the eye was tapped: the descriptions stay open until it is tapped again
var helpPop = null, helpEyeNow = null;
// One shared pop-up beside the eye, so it fits a horizontal bar, a vertical rail or a card alike.
function showHelp(eye, buttons) {
  if (!helpPop) { helpPop = el('div', { class: 'help-pop', role: 'note' }); document.body.appendChild(helpPop); }
  var list = typeof buttons === 'function' ? buttons() : buttons;
  helpPop.innerHTML = '';
  list.forEach(function (b) {
    var h = helpFor(b);
    if (h) helpPop.appendChild(el('div', { class: 'help-line' }, [el('b', { text: labelOf(b) }), ' ' + h]));
  });
  if (!helpPop.childNodes.length) helpPop.appendChild(el('div', { class: 'help-line', text: 'Nothing to explain here.' }));
  helpPop.hidden = false;
  helpEyeNow = eye;
  requestAnimationFrame(function () {
    var r = eye.getBoundingClientRect(), w = helpPop.offsetWidth || 280, h = helpPop.offsetHeight || 0;
    var left = r.right + 8;
    if (left + w > window.innerWidth - 8) left = Math.max(8, r.left - w - 8);
    helpPop.style.left = left + 'px';
    helpPop.style.top = Math.max(8, Math.min(r.top, window.innerHeight - h - 8)) + 'px';
  });
}
function hideHelp() { if (helpPop) helpPop.hidden = true; helpEyeNow = null; }
// Closes a pinned pop-up when the page is tapped elsewhere.
document.addEventListener('pointerdown', function (e) {
  if (!helpPinned || !helpPop || helpPop.contains(e.target) || (helpEyeNow && helpEyeNow.contains(e.target))) return;
  helpPinned = false; hideHelp();
  document.querySelectorAll('.chip.eye.on').forEach(function (x) { x.classList.remove('on'); x.setAttribute('aria-expanded', 'false'); });
});
// Adds an eye to a bar or card. `buttons` is an array, or a function that returns the buttons when the help is shown.
// A mouse hovering the eye, or a tap, shows what those buttons do; a tap again or a tap elsewhere closes it.
function helpEye(bar, buttons) {
  var eye = el('button', { class: 'chip eye' + (helpPinned ? ' on' : ''), type: 'button', title: 'What these do', 'aria-label': 'What these buttons do', 'aria-expanded': String(helpPinned) });
  eye.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  eye.addEventListener('click', function () {
    helpPinned = !helpPinned;
    eye.classList.toggle('on', helpPinned);
    eye.setAttribute('aria-expanded', String(helpPinned));
    if (helpPinned) showHelp(eye, buttons); else hideHelp();
  });
  eye.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') showHelp(eye, buttons); });
  eye.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && !helpPinned) hideHelp(); });
  bar.appendChild(eye);
  return eye;
}
// Shows or hides every helper icon (the eyes) at once, from Settings → Help. A pop-up that is open closes with them.
function applyHelpIcons() {
  var off = settings.helpIcons === false;
  document.body.classList.toggle('no-help', off);
  if (off) { helpPinned = false; hideHelp(); }
}
// The eyes on the fixed bars: the left bar and its + column, and the right rail. Each lists the buttons that are showing.
function barHelpButtons(ids) {
  return function () {
    return [].slice.call(document.querySelectorAll(ids))
      .filter(function (b) { return b.getClientRects().length && !b.classList.contains('eye') && !b.dataset.color && !b.dataset.weight; });
  };
}
helpEye(document.getElementById('lrail'), barHelpButtons('#lrail button[aria-label], #lrail button[title]'));
helpEye(document.getElementById('lrailMore'), barHelpButtons('#lrailMore button[aria-label], #lrailMore button[title]'));
helpEye(document.getElementById('rail'), barHelpButtons('#rail button[aria-label], #rail button[title]'));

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
    // A stroke is picked by its drawn outline, so its thickness counts: half its width on each side of its centre line.
    if (it.kind === 'stroke') {
      var half = (it.w || 0) / 2;
      q = { minx: q.minx - half, miny: q.miny - half, maxx: q.maxx + half, maxy: q.maxy + half };
    }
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
  if (!real) {
    redraw();
    toast(/\/\s*0(?!\d)/.test(typed) ? 'A fraction cannot have 0 on the bottom. The picture keeps its size. Start again.' : 'Could not read that length. Start again.');
    return;
  }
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
