// Quick Detail app — Right panel and Info.
// Opening and closing the right panel, images, drawing a detail from a JSON spec, the live file box,
// and the Info (project) panel.
// Part of the app split across sketch/app/*.js. The parts share the page's global scope, so load order matters:
// see the <script> list in index.html and docs/code-map/index.html.
'use strict';

// ===================================================================
// Panels: project info, library, settings, log
// ===================================================================

// Closes the right panel or the log, and ends a replay.
function closePanel() {
  if (panelKind === 'log') $('log').hidden = true;
  else $('panel').hidden = true;
  document.body.classList.remove('panel-open');   // the left bar comes back
  panelKind = null;
  if (pb) exitReplay(); else parkPlayer();   // closing the panel ends its replay, as Done does
  document.querySelectorAll('.rail [data-act], .lrail [data-act]').forEach(function (b) {
    if (b.getAttribute('data-act') !== tool) b.classList.remove('on');
  });
}

// The replay controls live in the right panel. Off the panel they wait on the body, hidden, so the panel can be redrawn.
function parkPlayer() {
  var pl = $('player');
  if (pl.parentNode !== document.body) document.body.appendChild(pl);
  pl.hidden = true;
}

// Playback in the right panel: the replay controls, while a replay is open. Entered from the Log's Replay chip.
function renderPlayback(body) {
  if (!pb) return;
  $('player').hidden = false;
  body.appendChild($('player'));
}

// Opens a right panel: project (Info), playback, settings or log. The same one again closes it.
function openPanel(kind) {
  if (panelKind === kind) { closePanel(); return; }
  if (panelKind) closePanel();
  if (editing) closeEditor(true);
  panelKind = kind;
  var btn = document.querySelector('.rail [data-act="' + kind + '"]');
  if (btn) btn.classList.add('on');
  if (kind === 'log') { $('log').hidden = false; renderLog(); return; }
  document.body.classList.add('panel-open');   // narrow screens: the left bar steps aside (CSS)
  $('panelTitle').textContent = { project: 'File', playback: 'Playback', settings: 'Settings' }[kind];
  var body = $('panelBody');
  body.innerHTML = '';
  $('panel').hidden = false;
  if (kind === 'project') renderProject(body);
  else if (kind === 'playback') renderPlayback(body);
  else renderSettings(body);
}

// A panel section: a heading and its contents.
function section(title, kids) {
  return el('section', {}, [el('h3', { text: title })].concat(kids));
}

// Images: placed on the no-print layer, faint on screen and left out of exports. Scaled down to keep the detail light.
var IMAGE_MAX_PX = 1600;

// Adds an image file as a no-print underlay, half the screen wide, in the middle of the view.
function addImage(file) {
  var url = URL.createObjectURL(file);
  var im = new Image();
  im.onload = function () {
    URL.revokeObjectURL(url);
    var k = Math.min(1, IMAGE_MAX_PX / Math.max(im.naturalWidth, im.naturalHeight));
    var cv = document.createElement('canvas');
    cv.width = Math.round(im.naturalWidth * k);
    cv.height = Math.round(im.naturalHeight * k);
    var c = cv.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, cv.width, cv.height);
    c.drawImage(im, 0, 0, cv.width, cv.height);
    // Half the screen wide, centred in the view.
    var w = Math.min(cv.width, W() * 0.5) / view.z, h = w * cv.height / cv.width;
    var mid = SK.toWorld(view, [W() / 2, H() / 2]);
    var item = {
      id: uid('i'), kind: 'image', src: cv.toDataURL('image/jpeg', 0.85), name: file.name.replace(/\.[^.]+$/, ''),
      at: [mid[0] - w / 2, mid[1] - h / 2], w: w, h: h, noPrint: true
    };
    commitPut(item, null);
    select(item.id);
    toast('Image added on the no-print layer. Draw over it freely. Use the arrow tool to move it or see its options.');
  };
  im.onerror = function () { URL.revokeObjectURL(url); toast('That file could not be read as an image.'); };
  im.src = url;
}

// Keep an image as its own library detail: printable, named, at the top-left of a new sheet.
function acceptImage(it) {
  var title = window.prompt('Title for the new detail', it.name || 'Image detail');
  if (title == null || !title.trim()) return;
  var d = newDetail(title.trim());
  d.scale = detail.scale;
  d.tags = (detail.tags || []).slice();
  d.items = [Object.assign(clone(it), { id: uid('i'), at: [0, 0], noPrint: false })];
  saveDetail(d, [], null).then(function () {
    toast('Saved "' + d.name + '" to the library.');
  }).catch(function (e) { fail(e, 'Could not save: '); });
}

// The words for a drawing that comes in with parts left out (see sketch/author.js, SK.authorDetail).
var IMPORT_SOME_MSG = 'Some parts did not import correctly. Please review and redraw if needed.';
var IMPORT_NONE_MSG = 'Nothing could be imported. Check the drawing as JSON, or redraw it.';
// The lines to show in the paste box after a partial import. drawBox shows them when the File panel next draws.
var importNotes = null;

// A new detail drawn from a JSON spec (see sketch/author.js). Opens it, and returns the detail.
// Parts that cannot be read are left out; if any were, report(lines) is called with the message and one line per part.
// If no part can be read, it throws with IMPORT_NONE_MSG and makes no detail.
function drawFromSpec(spec, report) {
  var text = typeof spec === 'string' ? spec : JSON.stringify(spec);
  var parsed = JSON.parse(text);
  var made = SK.authorDetail(parsed);
  if (!made.items.length) throw new Error(IMPORT_NONE_MSG);
  var d = newDetail(made.name);
  d.scale = made.scale;
  d.tags = made.tags;
  d.items = made.items;
  var lines = made.skipped.length ? [IMPORT_SOME_MSG].concat(made.skipped.map(function (s) {
    return 'Part ' + s.index + ': ' + s.reason;
  })) : null;
  return saveDetail(d, [], null).then(function () {
    closePanel();
    return openDetail(d);
  }).then(function () {
    if (lines && report) report(lines);
    return d;
  });
}

// The fields of a portable detail that the import sets by name (the rest are unknown fields, kept as they are).
var IMPORT_FIELDS = ['name', 'scale', 'tags', 'items', 'created', 'modified', 'rating', 'fireRating'];

// Import JSON (a file): a portable or parallel file is read as a whole detail; any other file is read as a drawing spec,
// the same as the paste box. Messages go to a toast, since the panel may already be closed by then.
function importJsonFile(file) {
  return file.text().then(function (text) {
    var parsed = null;
    try { parsed = JSON.parse(text); } catch (e) { parsed = null; }
    var portable = parsed && (parsed.schema === SK.PORTABLE_SCHEMA || parsed.schema === SK.PARALLEL_SCHEMA);
    if (!portable) {
      return drawFromSpec(text, function (lines) { toast(lines.join(' ')); }).then(function (d) { toast('Drawn: ' + d.name + '.'); });
    }
    var res = SK.portable.fromJSON(text);
    if (!res.ok) { toast(res.errors.map(function (e) { return (e.path ? e.path + ' ' : '') + e.reason; }).join('; ')); return; }
    var src = res.detail;
    // A new detail, not linked to any branch (no parentId or fork), made now: its created and modified are the import time.
    var d = newDetail(src.name || 'Untitled detail');
    var now = Date.now();
    d.created = now;
    d.modified = now;
    d.scale = src.scale;
    d.tags = src.tags || [];
    d.items = src.items || [];
    if (src.rating !== undefined) d.rating = src.rating;
    if (src.fireRating !== undefined) d.fireRating = src.fireRating;
    // Unknown top-level fields are kept on the detail, as the import warning says. The known ones are set above.
    Object.keys(src).forEach(function (k) {
      if (IMPORT_FIELDS.indexOf(k) >= 0) return;
      Object.defineProperty(d, k, { value: src[k], enumerable: true, writable: true, configurable: true });
    });
    return saveDetail(d, [], null).then(function () {
      closePanel();
      return openDetail(d);
    }).then(function () {
      var n = res.warnings ? res.warnings.length : 0;
      toast('Imported as a new, unlinked detail: ' + d.name + '.' + (n ? ' ' + n + ' note(s) on the import.' : ''));
    });
  }).catch(function (e) { toast(e && e.message ? e.message : String(e)); });
}

// Paste a drawing as JSON and make it a new detail. Messages show here, under the box: the error, or the parts
// that did not import.
function drawBox() {
  var box = el('textarea', { class: 'field json-box', rows: '6', placeholder: '{ "name": "...", "items": [ ... ] }', 'aria-label': 'Drawing as JSON' });
  var msg = el('div', { class: 'muted' });
  var say = function (lines) {
    msg.innerHTML = '';
    lines.forEach(function (t) { msg.appendChild(el('p', { text: t })); });
  };
  if (importNotes) { say(importNotes); importNotes = null; }
  else say(['Positions in inches, y down.']);
  return el('div', {}, [box, msg, el('div', { class: 'row' }, [
    el('button', { class: 'btn', text: 'Create detail', on: { click: function () {
      if (!box.value.trim()) { say(['Paste a JSON drawing first.']); return; }
      try {
        drawFromSpec(box.value, function (lines) {
          // Opening the detail closes this panel. Show the File panel again, JSON open, with the lines in its box.
          importNotes = lines;
          openPanel('project');
        }).then(function (d) { toast('Drawn: ' + d.name + '.'); });
      } catch (e) {
        say([e.message]);
      }
    } } })
  ])]);
}

// Keep a JSON file on this computer in step with the drawing. Choose it once; it is rewritten as you draw.
function liveBox() {
  var id = detail.id;
  if (!SK.LiveFile.supported()) {
    return el('p', { class: 'muted', text: 'A live file needs Chrome or Edge on a computer. The detail and its JSON parallel still save in this browser.' });
  }
  var note = el('p', { class: 'muted' });
  var row = el('div', { class: 'row' });
  var draw = function () {
    row.innerHTML = '';
    if (SK.LiveFile.linked(id)) {
      note.textContent = 'Keeping ' + SK.LiveFile.name(id) + ' up to date as you draw.';
      row.appendChild(el('button', { class: 'btn', text: 'Stop', on: { click: function () { SK.LiveFile.stop(id); draw(); } } }));
    } else if (SK.LiveFile.waiting(id)) {
      note.textContent = SK.LiveFile.name(id) + ' is saved from an earlier visit. Resume to keep it up to date.';
      row.appendChild(el('button', { class: 'btn', text: 'Resume', on: { click: function () {
        SK.LiveFile.resume(id).then(function (ok) { if (ok) { writeLive(id); draw(); } else toast('Permission to write the file was not given.'); });
      } } }));
    } else {
      note.textContent = 'No file chosen. Choose one, and it will hold this detail as JSON as you draw.';
      row.appendChild(el('button', { class: 'btn', text: 'Choose JSON file…', on: { click: function () {
        SK.LiveFile.choose(id, slug(detail.name) + '.live.json').then(function () { writeLive(id); draw(); }).catch(function (e) {
          if (e && e.name !== 'AbortError') toast('Could not choose the file: ' + e.message);
        });
      } } }));
    }
  };
  draw();
  return el('div', {}, [note, row]);
}

// The File panel (the ⓘ button): File first (Save, Save as, New), then name, scale, tags, blocks, branch, metadata, exports, JSON and Delete.
function renderProject(body) {
  var name = el('input', { type: 'text', value: detail.name, 'aria-label': 'Detail name', class: 'name-field', on: { input: function (e) {
    if (refuseReadOnly(detail.id)) { e.target.value = detail.name; return; }
    detail.name = e.target.value;
    detail.modified = Date.now();
    saveSoon();
    updateTitle();
  } } });
  var scale = el('select', { class: 'field', 'aria-label': 'Scale', on: { change: function (e) { setScale(e.target.value); } } });
  SK.SCALES.forEach(function (s) { scale.appendChild(el('option', { value: s.key, text: s.label, selected: s.key === detail.scale })); });

  // The fire rating (DEC-007): its own field, separate from the stars. Saved through saveSoon, as name and tags are.
  var fire = el('select', { class: 'field', 'aria-label': 'Fire rating', on: { change: function (e) {
    if (refuseReadOnly(detail.id)) { e.target.value = SK.fireRatingCode(detail.fireRating); return; }
    SK.setFireRating(detail, e.target.value);
    detail.modified = Date.now();
    saveSoon();
  } } });
  SK.FIRE_RATINGS.forEach(function (f) { fire.appendChild(el('option', { value: f.code, text: f.label, selected: f.code === SK.fireRatingCode(detail.fireRating) })); });

  var tagWrap = el('div', { class: 'tags' });
  function drawTags() {
    tagWrap.innerHTML = '';
    var all = FIXED_TAGS.concat(customTags.filter(function (t) { return FIXED_TAGS.indexOf(t) < 0; }));
    detail.tags.forEach(function (t) { if (all.indexOf(t) < 0) all.push(t); });
    all.forEach(function (t) {
      var on = detail.tags.indexOf(t) >= 0;
      tagWrap.appendChild(el('button', { class: 'chip' + (on ? ' on' : ''), text: t, 'aria-pressed': String(on), on: { click: function () {
        if (on) detail.tags = detail.tags.filter(function (x) { return x !== t; });
        else detail.tags = detail.tags.concat([t]);
        detail.modified = Date.now();
        saveSoon();
        drawTags();
      } } }));
    });
    var add = el('input', { type: 'text', placeholder: '+ tag', class: 'tag-input', 'aria-label': 'Add a custom tag', on: { keydown: function (e) {
      if (e.key !== 'Enter') return;
      var t = e.target.value.trim().toLowerCase();
      if (!t) return;
      if (customTags.indexOf(t) < 0 && FIXED_TAGS.indexOf(t) < 0) {
        customTags.push(t);
        SK.DB.put('kv', customTags, 'customTags').catch(function () {});
      }
      if (detail.tags.indexOf(t) < 0) detail.tags = detail.tags.concat([t]);
      saveSoon();
      drawTags();
    } } });
    tagWrap.appendChild(add);
  }
  drawTags();

  var jsonOpen = !!importNotes;   // after a partial import, the JSON section opens to show what did not come in

  var branch = null;
  if (detail.parentId) {
    branch = section('Branch', [
      el('p', { class: 'muted', text: 'Merging copies its lines, notes and dimensions into the parent.' }),
      el('div', { class: 'row' }, [
        el('button', { class: 'btn', text: 'Merge into parent', on: { click: mergeIntoParent } }),
        el('button', { class: 'btn', text: 'Open parent', on: { click: function () {
          SK.DB.get('details', detail.parentId).then(function (p) { if (p) { closePanel(); openDetail(p); } else toast('The parent detail was deleted.'); });
        } } })
      ])
    ]);
  }

  body.appendChild(section('File', [el('div', { class: 'row' }, [
    el('button', { class: 'btn', text: 'Save', on: { click: function () { if (refuseReadOnly(detail.id)) return; saveNow().then(function () { toast('Saved.'); }).catch(fail); } } }),
    el('button', { class: 'btn', text: 'Save as…', on: { click: saveAs } }),
    el('button', { class: 'btn', text: 'New', title: 'Start a blank detail', on: { click: function () {
      var d = newDetail();
      SK.DB.put('details', d).then(function () { closePanel(); openDetail(d); });
    } } })
  ])]));
  body.appendChild(name);

  [
    section('Scale', [scale]),
    section('Fire rating', [fire]),
    section('Tags', [tagWrap]),
    section('Blocks', blocksSection()),
    branch,
    section('Metadata', [el('div', { class: 'row' }, [
      el('button', { class: 'btn', text: 'Tag elements', on: { click: tagElements } }),
      el('button', { class: 'btn', text: 'Upload to cloud', on: { click: uploadToCloud } })
    ]), el('p', { class: 'muted', text: metadataPreview() })]),
    section('Export', [el('div', { class: 'row' }, [
      el('button', { class: 'btn', text: 'JPEG', on: { click: exportJpeg } }),
      el('button', { class: 'btn', text: 'PNG', on: { click: exportPng } }),
      el('button', { class: 'btn', text: 'Scenes', on: { click: exportSeries } }),
      el('button', { class: 'btn', text: 'Data', on: { click: exportData } }),
      el('button', { class: 'btn', text: 'Parallel', on: { click: exportParallel } }),
      el('button', { class: 'btn', text: 'PDF', on: { click: exportPdf } }),
      el('button', { class: 'btn', text: 'SVG', on: { click: exportSvg } }),
      el('button', { class: 'btn', text: 'DXF', on: { click: exportDxf } }),
      el('button', { class: 'btn', text: 'Portable', on: { click: exportPortable } })
    ])]),
    el('details', { open: jsonOpen }, [el('summary', { text: 'JSON' }), drawBox(), liveBox(),
      el('div', { class: 'row' }, [el('button', { class: 'btn', text: 'Import JSON', on: { click: function () { $('jsonFile').click(); } } })])]),
    el('div', { class: 'row' }, [el('button', { class: 'btn danger', text: 'Delete', on: { click: deleteDetail } })])
  ].forEach(function (s) { if (s) body.appendChild(s); });
}
