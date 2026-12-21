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

  [
    appearanceSection(),
    drawingSection(),
    section('Help', [el('label', { class: 'check' }, [helpIcons, ' Show helper icon (the eye on bars and cards)'])]),
    section('Pen', [el('label', { class: 'check' }, ['Pointer profile ', penChoice]), penText, el('div', {}, [penRecal, ' ', penClear]), el('p', { text: 'Each profile is one way of holding a pen that has no tilt sensor. The sensor drifts more as the pen tilts, so calibrate each profile holding the pen the way that profile is for.' })]),
    section('Toolbars', [
      el('label', { class: 'check' }, [autoCollapse, ' Hide toolbars while an object is selected'])
    ]),
    section('Notes', [el('label', { class: 'check' }, [caps, ' Capitals'])]),
    section('Dimensions', [el('label', { class: 'check' }, ['Round to ', round])]),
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
