// Quick Detail app — Settings panel.
// Background, grid, toolbars, note capitals, dimension rounding, the version list and the change log.
// Part of the app split across sketch/app/*.js. The parts share the page's global scope, so load order matters:
// see the <script> list in index.html and docs/code-map/index.html.
'use strict';

var BACKGROUNDS = [
  { v: '#bdbdbd', l: 'Gray (default)' },
  { v: '#000000', l: 'Black' },
  { v: '#ffffff', l: 'White' },
  { v: '#f3ead7', l: 'Cream' },
  { v: '#2b3a4a', l: 'Slate' }
];

// Saves the settings to IndexedDB.
function saveSettings() { SK.DB.put('kv', settings, 'settings').catch(function () {}); }

// Redraws the Settings panel.
function refreshSettings() {
  var body = $('panelBody');
  body.innerHTML = '';
  renderSettings(body);
}

// Sets the sheet's background colour.
function setBackground(v) {
  settings.bg = v;
  saveSettings();
  redraw();
  refreshSettings();
}

// Settings → Appearance: background swatches and the grid.
function appearanceSection() {
  var swatches = BACKGROUNDS.map(function (b) {
    return el('button', { class: 'swatch' + (settings.bg === b.v ? ' on' : ''), title: b.l, 'aria-label': b.l, style: 'background:' + b.v, on: { click: function () { setBackground(b.v); } } });
  });
  var custom = el('input', { type: 'color', value: settings.bg, 'aria-label': 'Custom background colour', on: { change: function (e) { setBackground(e.target.value); } } });
  var grid = el('input', { type: 'checkbox', checked: settings.grid, on: { change: function (e) {
    settings.grid = e.target.checked;
    saveSettings();
    redraw();
  } } });
  return section('Appearance', [
    el('div', { class: 'swatches' }, swatches.concat([el('label', { class: 'swatch custom', title: 'Custom colour' }, [custom])])),
    el('label', { class: 'check' }, [grid, ' Reference grid (screen only)'])
  ]);
}

// Settings → Drawing: how pen strokes are drawn, and how many of their points are kept. Applies to the sheet, thumbnails, exports and replays.
var LINE_SHAPES = [
  { v: 'curves', l: 'Curves' },
  { v: 'arcs', l: 'Poly arcs' },
  { v: 'polyline', l: 'Polyline' },
  { v: 'sketch', l: 'Sketchy' }
];
// Copies the settings into the paint module, which draws the strokes.
function applyStrokeShape() {
  // The old "smooth out the lines" switch: off meant straight segments, now the Polyline shape.
  if (settings.smoothLines === false) { settings.lineShape = 'polyline'; delete settings.smoothLines; saveSettings(); }
  var s = settings.lineShape;
  SK.strokeShape.shape = s === 'arcs' || s === 'polyline' || s === 'sketch' ? s : 'curves';   // the old 'lines' (one straight line) draws as curves
  SK.strokeShape.keep = keepPercent(settings.pointsKept) / 100;
}
// The points-kept share, a whole percentage from 10 to 100.
function keepPercent(v) { return Math.min(100, Math.max(10, Math.round(+(v || 100)))); }
// The last line drawn: the last stroke in draw order (the array order of the detail's items), or null.
function lastStrokeIndex() {
  for (var i = detail.items.length - 1; i >= 0; i--) if (detail.items[i].kind === 'stroke') return i;
  return -1;
}
// The note under the buttons: the value the last line drawn has.
function lastLineText() {
  var i = lastStrokeIndex();
  if (i < 0) return 'No lines drawn yet.';
  var it = detail.items[i];
  return 'The last line drawn is at ' + keepPercent(it.keep == null ? settings.pointsKept : it.keep) + '%.';
}
// Writes a points-kept share onto the last line ('last') or every line ('all'), as one undo step. 'last' changes only that
// line; 'all' also sets the default that new lines, and lines with no value of their own, take.
function applyKeep(pct, scope) {
  if (drawing || pb) return;
  if (scope === 'last') {
    var i = lastStrokeIndex();
    if (i < 0) { toast('There is no line to apply this to yet.'); return; }
    var before = detail.items[i], next = clone(before);
    next.keep = pct;
    commitPut(next, before, false);
  } else {
    var any = detail.items.some(function (it) { return it.kind === 'stroke'; });
    if (!any) { toast('There are no lines to apply this to yet.'); return; }
    commitReplace(detail.items.map(function (it) {
      if (it.kind !== 'stroke') return it;
      var c = clone(it); c.keep = pct; return c;
    }));
    settings.pointsKept = pct;
    saveSettings();
  }
  applyStrokeShape();
  redraw();
  var note = document.getElementById('lastLineNote');
  if (note) note.textContent = lastLineText();
}
function drawingSection() {
  var shape = el('select', { class: 'field', 'aria-label': 'Line shape', on: { change: function (e) {
    settings.lineShape = e.target.value;
    saveSettings(); applyStrokeShape(); redraw();
  } } });
  LINE_SHAPES.forEach(function (o) { shape.appendChild(el('option', { value: o.v, text: o.l, selected: (settings.lineShape || 'curves') === o.v })); });
  // The slider picks a value; it changes nothing until one of the two buttons applies it to lines.
  var pending = keepPercent(settings.pointsKept);
  var readout = el('output', { class: 'muted small', text: pending + '%' });
  var keep = el('input', { type: 'range', min: '10', max: '100', step: '1', value: String(pending), 'aria-label': 'Points kept', on: {
    input: function (e) { pending = keepPercent(e.target.value); readout.textContent = pending + '%'; }
  } });
  var lastNote = el('p', { class: 'muted small', id: 'lastLineNote', text: lastLineText() });
  var applyLast = el('button', { type: 'button', class: 'btn', text: 'Apply to last line', on: { click: function () { applyKeep(pending, 'last'); } } });
  var applyAll = el('button', { type: 'button', class: 'btn', text: 'Apply to all lines', on: { click: function () { applyKeep(pending, 'all'); } } });
  return section('Drawing', [
    el('label', { class: 'check' }, ['Shape ', shape]),
    el('label', { class: 'check' }, ['Points kept ', keep, ' ', readout]),
    el('div', {}, [applyLast, ' ', applyAll]),
    lastNote,
    el('p', { class: 'muted small', text: 'Fewer points make a line coarser: a polyline turns into a few clear segments, a curve gets choppier. Lines keep their own value once applied.' }),
    el('p', { class: 'muted small', id: 'widthLogNote', text: SK.WidthLog ? SK.WidthLog.settingsText() : '' })
  ]);
}

// ---- Storage: two deliberate purges (owner request, 21 Dec). Nothing is removed until the confirm card's button is pressed.
// Local device only: cloud copies and cloud versions are not changed. The rules are in sketch/lanes.js
// (SK.purgeBranchesPlan) and sketch/versions.js (SK.purgeHistoryPlan). A branch is normally never deleted; this is the exception.
var purging = false;   // true while a purge is being written, so a second press does nothing

function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

// What this device holds, read once for a plan: { details, sessions, parallels }.
function readForPurge() {
  return Promise.all([SK.DB.all('details'), SK.DB.all('sessions'), SK.DB.all('parallels')])
    .then(function (r) { return { details: r[0], sessions: r[1], parallels: r[2] }; });
}

// The branch purge for the open detail. The takes and parallel copies that go with each removed detail are included.
function branchPurge(data) {
  var plan = SK.purgeBranchesPlan(data.details, detail.id);
  var gone = {};
  plan.remove.forEach(function (d) { gone[d.id] = true; });
  var takes = data.sessions.filter(function (s) { return gone[s.detailId]; });
  var parallels = data.parallels.filter(function (p) { return gone[p.detailId]; });
  var bytes = takes.concat(parallels).reduce(function (n, r) { return n + SK.recordBytes(r); }, 0);
  return { plan: plan, takes: takes, parallels: parallels, bytes: bytes };
}
// The deletes for a branch purge: each removed detail, its takes, its parallel copy and its live file handle.
function branchDeletes(p) {
  var out = [];
  p.plan.remove.forEach(function (d) { out.push({ store: 'details', key: d.id }, { store: 'kv', key: 'live:' + d.id }); });
  p.takes.forEach(function (s) { out.push({ store: 'sessions', key: s.id }); });
  p.parallels.forEach(function (q) { out.push({ store: 'parallels', key: q.detailId }); });
  return out;
}
// The deletes for a history purge: every removed parallel copy and every orphaned take.
function historyDeletes(h) {
  return h.parallels.map(function (p) { return { store: 'parallels', key: p.detailId }; })
    .concat(h.takes.map(function (s) { return { store: 'sessions', key: s.id }; }));
}

// The confirm card. Cancel is the safe choice, so it has focus. The delete button is shown only when something will go.
function confirmPurge(title, lines, deleteLabel, go) {
  var back = null;
  function close() { if (back) back.remove(); }
  var buttons = [el('button', { class: 'btn', text: 'Cancel', on: { click: close } })];
  if (go) buttons.unshift(el('button', { class: 'btn danger', text: deleteLabel, on: { click: function () { close(); go(); } } }));
  var card = el('div', { class: 'pop-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, [
    el('b', { text: title }),
    el('div', { class: 'muted' }, lines.map(function (l) { return el('p', { text: l }); })),
    el('div', { class: 'row' }, buttons)
  ]);
  back = el('div', { class: 'pop-back' }, [card]);
  document.body.appendChild(back);
  card.querySelector('.row .btn:last-child').focus();
}

// Settings → Storage → Purge other branches: shows what goes, then asks.
function askPurgeBranches() {
  if (purging || !detail) return;
  readForPurge().then(function (data) {
    var p = branchPurge(data);
    var n = p.plan.remove.length, readOnly = p.plan.readOnly.length;
    var lines = [];
    if (!n) lines.push('There are no other branches of this detail on this device. Nothing will be removed.');
    else {
      lines.push('Removes ' + plural(n, 'branch', 'branches') + ': ' + p.plan.remove.map(function (d) { return d.name; }).join(', ') + '.');
      lines.push('With ' + plural(p.takes.length, 'recording', 'recordings') + ' and their saved copies: about ' + SK.megabytes(p.bytes) + '.');
    }
    lines.push('Kept: "' + detail.name + '" and the details it grew from, up to the main line' + (readOnly ? ', and ' + plural(readOnly, 'read-only record', 'read-only records') + ' (never purged)' : '') + '.');
    lines.push('This device only. Cloud copies are NOT changed. This cannot be undone.');
    confirmPurge('Purge other branches?', lines, 'Delete ' + plural(n, 'branch', 'branches') + ' for good', n ? function () {
      purging = true;
      SK.DB.delMany(branchDeletes(p)).then(function () {
        p.plan.remove.forEach(function (d) { uncache(d.id); });
        return loadDetails();
      }).then(function () { toast('Removed ' + plural(n, 'branch', 'branches') + ' from this device.'); refreshSettings(); })
        .catch(function (e) { fail(e, 'Could not purge: '); })
        .then(function () { purging = false; });
    } : null);
  }).catch(function (e) { fail(e, 'Could not read this device: '); });
}

// Settings → Storage → Purge all history: shows what goes, then asks.
function askPurgeHistory() {
  if (purging) return;
  readForPurge().then(function (data) {
    var h = SK.purgeHistoryPlan(data.details, data.sessions, data.parallels);
    var copies = h.parallels.length, orphans = h.takes.length;
    var lines = [];
    if (!copies && !orphans) lines.push('There is no history to remove on this device. Nothing will be removed.');
    else lines.push('Removes ' + plural(copies, 'saved copy', 'saved copies') + ' of history' + (orphans ? ' and ' + plural(orphans, 'recording', 'recordings') + ' whose detail no longer exists' : '') + ': about ' + SK.megabytes(h.bytes) + '.');
    lines.push('Kept: every detail\'s drawing, pictures, recordings and notes, and its links to branches. The saved copies rebuild the next time a detail is opened or saved.');
    lines.push('This device only. Cloud versions are NOT changed. This cannot be undone.');
    confirmPurge('Purge all history?', lines, 'Delete history for good', copies || orphans ? function () {
      purging = true;
      SK.DB.delMany(historyDeletes(h)).then(function () {
        // The open detail's saved copy is rebuilt at once, so an export made now still has it.
        return detail ? saveNow() : null;
      }).then(function () { toast('Removed about ' + SK.megabytes(h.bytes) + ' of history from this device.'); refreshSettings(); })
        .catch(function (e) { fail(e, 'Could not purge: '); })
        .then(function () { purging = false; });
    } : null);
  }).catch(function (e) { fail(e, 'Could not read this device: '); });
}

// The Storage section: the two purges, each with a short note on what it keeps.
function storageSection() {
  return section('Storage', [
    el('p', { class: 'muted small', text: 'Both purges delete records on this device for good. Cloud copies and cloud versions are not changed.' }),
    el('p', { class: 'muted small', text: 'Other branches removes the branches of the open detail\'s tree, except the open detail and the details above it. Read-only records are kept.' }),
    el('p', { class: 'muted small', text: 'All history removes the saved copy of each detail\'s history. Drawings, pictures, recordings and notes are kept.' }),
    el('div', {}, [
      el('button', { type: 'button', class: 'btn danger', text: 'Purge other branches…', on: { click: askPurgeBranches } }),
      ' ',
      el('button', { type: 'button', class: 'btn danger', text: 'Purge all history…', on: { click: askPurgeHistory } })
    ])
  ]);
}

// The Settings panel.
function renderSettings(body) {
  var caps = el('input', { type: 'checkbox', checked: settings.caps, on: { change: function (e) {
    settings.caps = e.target.checked;
    saveSettings();
    redraw();
  } } });
  var round = el('select', { class: 'field', on: { change: function (e) {
    settings.roundTo = +e.target.value;
    saveSettings();
    redraw();
  } } });
  ROUNDINGS.forEach(function (r) { round.appendChild(el('option', { value: r.v, text: r.l, selected: r.v === settings.roundTo })); });

  var versions = el('ul', { class: 'versions' }, visibleVersions(VERSIONS, 5).map(function (v) {
    return el('li', {}, [v.href ? el('a', { href: v.href, text: v.label }) : el('b', { text: v.label }), el('span', { text: v.text })]);
  }));

  var changes = el('ul', { class: 'versions' }, CHANGES.map(function (c) {
    return el('li', {}, [el('b', { text: c[0] }), el('span', { text: c[1] })]);
  }));

  var autoCollapse = el('input', { type: 'checkbox', checked: settings.autoCollapse, on: { change: function (e) {
    settings.autoCollapse = e.target.checked;
    saveSettings();
    setCollapsed(!!sel && settings.autoCollapse);
  } } });

  // The helper icon (the eye on each bar and card) explains its buttons. This turns every one of them off or on.
  var helpIcons = el('input', { type: 'checkbox', checked: settings.helpIcons !== false, on: { change: function (e) {
    settings.helpIcons = e.target.checked;
    saveSettings();
    applyHelpIcons();
  } } });

  // Pen profiles: D is the default and is never corrected. 1 and 2 are calibrated against the pencil, and a calibrated
  // profile corrects pen input from then on.
  var penText = el('p', { text: penStatusText(penActiveKind()) });
  var penRecal = el('button', { type: 'button', class: 'btn', text: 'Calibrate', on: { click: function () { penStartCalibration(penActiveKind()); } } });
  var penClear = el('button', { type: 'button', class: 'btn', text: 'Clear calibration', on: { click: function () {
    var k = penActiveKind();
    if (settings.penProfiles) delete settings.penProfiles[k];
    settings.penProfile = 'D';
    saveSettings();
    penChoice.value = 'D';
    penRefresh();
  } } });
  function penRefresh() {
    var k = penActiveKind();
    penText.textContent = penStatusText(k);
    penRecal.disabled = k === 'D';
    penRecal.textContent = penProfileOf(k) ? 'Recalibrate' : 'Calibrate';
    penClear.disabled = !penProfileOf(k);
  }
  var penChoice = el('select', { on: { change: function (e) {
    settings.penProfile = e.target.value;
    saveSettings();
    penRefresh();
  } } }, ['D', '1', '2'].map(function (k) {
    var label = k === 'D' ? 'D (default)' : k + (penProfileOf(k) ? ' (calibrated)' : ' (not calibrated)');
    return el('option', { value: k, text: label, selected: k === penActiveKind() });
  }));
  penRefresh();

  // This device: the name shown in cloud rows and in conflict copies. Kept in this browser only.
  var deviceName = el('input', { type: 'text', class: 'field', value: deviceLabel(), maxlength: 40, 'aria-label': 'This device name', on: { change: function (e) {
    var label = SK.setDeviceLabel(deviceStorage(), e.target.value);
    e.target.value = label;
    toast('This device is named "' + label + '".');
  } } });

  [
    appearanceSection(),
    section('This device', [
      el('p', { class: 'muted small', text: 'A conflict copy is named after the device that made it, so name this one (for example, Office laptop).' }),
      el('label', { class: 'check' }, ['Name ', deviceName])
    ]),
    drawingSection(),
    section('Help', [el('label', { class: 'check' }, [helpIcons, ' Show helper icon (the eye on bars and cards)'])]),
    section('Pen', [el('label', { class: 'check' }, ['Pointer profile ', penChoice]), penText, el('div', {}, [penRecal, ' ', penClear]), el('p', { text: 'Each profile is one way of holding a pen that has no tilt sensor. The sensor drifts more as the pen tilts, so calibrate each profile holding the pen the way that profile is for.' })]),
    section('Toolbars', [
      el('label', { class: 'check' }, [autoCollapse, ' Hide toolbars while an object is selected'])
    ]),
    section('Notes', [el('label', { class: 'check' }, [caps, ' Capitals'])]),
    section('Dimensions', [el('label', { class: 'check' }, ['Round to ', round])]),
    storageSection(),
    el('details', {}, [el('summary', { text: 'Version' }), versions]),
    el('details', {}, [el('summary', { text: 'Changes' }), changes]),
    el('details', {}, [el('summary', { text: 'Keys and touch' }),
      el('p', { class: 'muted small', text: 'T text · D dimension · H hatch · E erase · G grid · U underlays · N new scene · F fit · Ctrl+Z undo · Delete removes · Esc cancels · Space+drag pans · Ctrl+wheel zooms' }),
      el('p', { class: 'muted small', text: 'With a pen, fingers pan and zoom and only the pen draws.' })
    ]),
    el('details', {}, [el('summary', { text: 'Files' }),
      el('p', { class: 'muted small', text: 'Links to the local files that are not in the cloud library. Each opens in a new tab.' }),
      el('button', { class: 'btn', text: 'Open files', on: { click: function () { window.open('files.html', '_blank', 'noopener'); } } })
    ])
  ].forEach(function (s) { body.appendChild(s); });
}
