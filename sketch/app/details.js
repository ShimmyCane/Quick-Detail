// Quick Detail app — Details: new, open, save.
// Creating, caching, saving and opening a detail, its JSON parallel, and the live JSON file on disk.
// Part of the app split across sketch/app/*.js. The parts share the page's global scope, so load order matters:
// see the <script> list in index.html and docs/code-map/index.html.
'use strict';

// ===================================================================
// Details: open, save, new
// ===================================================================

// A sketch with no name yet is "Untitled 0001", "Untitled 0002", and so on, one past the highest in use, and tagged TEMP
// until it is renamed or the tag is removed. The digits keep them sorted in the order they were made.
function untitledName() {
  var top = 0;
  allDetails.forEach(function (d) {
    var m = /^Untitled (\d+)$/.exec(d.name || '');
    if (m) top = Math.max(top, +m[1]);
  });
  return 'Untitled ' + String(top + 1).padStart(4, '0');
}

// Drops a detail from the cache.
function uncache(id) {
  allDetails = allDetails.filter(function (d) { return d.id !== id; });
  delete sources[id];
}

// A new, unsaved detail. With no name it is Untitled 000N and tagged TEMP.
function newDetail(name) {
  return {
    id: uid('d'), name: name || untitledName(), scale: SK.DEFAULT_SCALE, tags: name ? [] : ['TEMP'], items: [],
    parentId: null, created: Date.now(), modified: Date.now(), rating: 1
  };
}

// The JSON parallel of a detail: its line work as a spec, its items, and every take with its commands.
// A take still recording is included too, as it is at this moment.
function parallelOf(d, list, live) {
  var takes = list.map(function (s) {
    return { id: s.id, created: s.created, duration: s.duration, scale: s.scale, base: s.base, events: s.events, speech: s.speech, voice: s.voice };
  });
  if (live && live.detailId === d.id) {
    takes.push({ id: 'live', created: null, duration: null, scale: live.scale, base: live.base, events: live.events, speech: live.speech, voice: live.voice, recording: true });
  }
  return SK.parallelOf(d, takes);
}
// Unsaved mark (owner decision Q9): "Not saved yet" under the title while a change is not in the database yet, and
// "Not saved: <reason>" when a save fails. It stays until a save of the latest change lands.
// The counts are kept per detail id, so a save of one detail can never mark another detail's changes as saved.
// editCounts goes up on every change to a detail (saveSoon); landedCounts is the last change of that detail a save wrote.
var editCounts = {}, landedCounts = {};
var inflightSaves = {};   // detail id -> the promise of its save that has not settled yet
var saveMark = null;   // made on first use, in the title block (sketch/css/sheet.css: .tb-unsaved)
function showSaveMark(text) {
  if (!saveMark && text) { saveMark = el('span', { class: 'tb-unsaved', id: 'saveMark', hidden: true }); $('title').appendChild(saveMark); }
  if (!saveMark) return;
  saveMark.textContent = text || '';
  saveMark.hidden = !text;
}
function unsavedFor(id) { return (landedCounts[id] || 0) < (editCounts[id] || 0); }
function unsavedNow() { return !!detail && unsavedFor(detail.id); }
// ---- Read-only records (owner decision Q14, ticket DEC-004) ----
// A detail record stored with no schema field (saved before the format marker existed) opens READ-ONLY. The sheet shows it,
// and you can look and zoom, but a change is refused and nothing is written to its stored record. readOnlyIds (base.js) is
// set from the stored list on every load, so it says what is on this device. Records the app writes carry the schema,
// because SK.DB.put stamps it, so a record the app saved is never read-only.
// Every change checks refuseReadOnly(id) before it changes anything in memory. saveDetail writes nothing for a read-only
// record, so no save (implicit or explicit) can stamp the schema onto it.
var READ_ONLY_MESSAGE = 'This detail is read-only until it is migrated. Migration is planned on the backend.';
function isReadOnly(id) { return !!readOnlyIds[id]; }
// Shows the refusal and returns true when the detail is read-only. Callers return at once when it is true.
function refuseReadOnly(id) {
  if (!isReadOnly(id)) return false;
  toast(READ_ONLY_MESSAGE);
  return true;
}

// Saves a detail and its JSON parallel to IndexedDB.
// Both records go in one transaction, so a failed save leaves the last saved pair as it was, never a mix.
function saveDetail(d, list, live) {
  if (isReadOnly(d.id)) return Promise.resolve();   // read-only: nothing is written, so the stamp is not added
  cacheDetail(d);
  var id = d.id, seen = editCounts[id] || 0;   // the changes of this detail this save writes: every one made up to now
  var isOpen = function () { return !!detail && detail.id === id; };
  var run = SK.DB.putMany([
    { store: 'details', value: d },
    { store: 'parallels', value: parallelOf(d, list, live), key: id }
  ]).then(function () {
    if (seen > (landedCounts[id] || 0)) landedCounts[id] = seen;
    if (!unsavedFor(id)) { if (isOpen()) showSaveMark(''); clearPendingCopy(id); }
  }, function (e) {
    var msg = e && e.message ? e.message : e;
    if (isOpen() && unsavedFor(id)) showSaveMark('Not saved: ' + msg);
    else if (!isOpen()) toast('Could not save "' + d.name + '": ' + msg);   // a detail that is no longer open
    throw e;
  });
  inflightSaves[id] = run;
  var settle = function () { if (inflightSaves[id] === run) delete inflightSaves[id]; };
  run.then(settle, settle);
  return run;
}
// Saves the open detail 400 ms after the last change.
function saveSoon() {
  clearTimeout(saveTimer);
  defaultsOnly = null;   // an edit: the open copy is saved from now on
  var id = detail.id;
  editCounts[id] = (editCounts[id] || 0) + 1;
  showSaveMark('Not saved yet');
  var d = detail, list = sessions, live = take;
  saveTimer = setTimeout(function () { saveDetail(d, list, live).catch(function (e) { fail(e, 'Could not save: '); }); }, 400);
}
// Saves the open detail now.
function saveNow() {
  clearTimeout(saveTimer);
  defaultsOnly = null;
  return saveDetail(detail, sessions, take);
}
// Saves a change that has not been saved yet, at once (owner decision Q7: when the page is hidden or closed).
// Nothing happens when every change is already saved. An IndexedDB write started as the page closes may never finish
// (a reload happens straight after an edit in the browser test), so first a copy of the open detail goes to
// localStorage, which is written at once. The next start takes that copy and saves it (sketch/app/start.js).
// The copy is removed again when a save lands with nothing left unsaved.
var PENDING_KEY = 'qd.pendingDetail';
function flushUnsaved() {
  if (!detail) return;
  if (unsavedFor(detail.id)) {
    try { localStorage.setItem(PENDING_KEY, JSON.stringify(detail)); } catch (e) { /* too large or blocked: the save below still runs */ }
    saveUnlessDefaults().catch(function () {});
  }
  // A detail that was switched away from can still have changes whose save has not landed (its save failed, or has not
  // finished). Its record is saved again from memory, with its sessions read back from the store.
  Object.keys(editCounts).forEach(function (id) {
    if (id === detail.id || !unsavedFor(id) || !sources[id]) return;
    SK.DB.sessionsOf(id).then(function (list) { return saveDetail(sources[id], list, null); }).catch(function () {});
  });
}
// Removes the pending copy. With an id, only when the copy is of that detail (another detail's copy stays).
function clearPendingCopy(id) {
  try {
    if (id !== undefined) {
      var raw = localStorage.getItem(PENDING_KEY);
      var kept = raw ? JSON.parse(raw) : null;
      if (!kept || kept.id !== id) return;
    }
    localStorage.removeItem(PENDING_KEY);
  } catch (e) { /* nothing to clear */ }
}
// Takes the copy kept by flushUnsaved, once. Returns the detail, or null when there is none or it is not readable.
function takePendingCopy() {
  var raw = null;
  try { raw = localStorage.getItem(PENDING_KEY); clearPendingCopy(); } catch (e) { return null; }
  try { var d = raw ? JSON.parse(raw) : null; return d && typeof d.id === 'string' && Array.isArray(d.items) ? d : null; } catch (e) { return null; }
}

// The live JSON file: rewritten about four times a second while you draw, and after each change.
// One timer per detail id, so a pending write of one detail does not hold back another.
var liveTimers = {}, liveChain = Promise.resolve();
// Rewrites the live JSON file within 250 ms, when one is linked.
function scheduleLive() {
  if (!detail || !SK.LiveFile.linked(detail.id)) return;
  var id = detail.id;
  if (liveTimers[id]) return;
  liveTimers[id] = setTimeout(function () { delete liveTimers[id]; writeLive(id); }, 250);
}
// Writes the live file of a detail now when a write is waiting for it. Called before the sheet switches away from it,
// so the last change of the old detail is written with the old detail's state.
function flushLive(id) {
  if (!liveTimers[id]) return;
  clearTimeout(liveTimers[id]);
  delete liveTimers[id];
  writeLive(id);
}
// Writes the open detail's parallel to its live JSON file.
function writeLive(id) {
  if (!detail || detail.id !== id || !SK.LiveFile.linked(id)) return;
  var text = JSON.stringify(parallelOf(detail, sessions, take), null, 1);
  liveChain = liveChain.then(function () { return SK.LiveFile.write(id, text); })
    .catch(function (e) { toast('Could not write the JSON file: ' + (e && e.message || e)); });
}

// A new view starts at a typical detail: 6 in. square, across the shorter side of the screen, centred on the content.
function homeView(d) {
  var z = Math.min(W(), H()) * 0.8 / 6;
  var b = SK.itemsBounds(visible(d.items), acFor(d));
  var cx = b ? (b.minx + b.maxx) / 2 : 0, cy = b ? (b.miny + b.maxy) / 2 : 0;
  return { x: cx - W() / (2 * z), y: cy - H() / (2 * z), z: z };
}

// A saved detail can be missing a field, or hold a scale the app does not know (an older or damaged record).
// Opening fills these in for the open copy only, with the defaults below. The stored record is not rewritten here:
// it changes when the person edits the sketch and the next save writes the open copy.
// Returns { d: the detail to open, notes: a plain list of what was filled in (empty when nothing was) }.
// When nothing is missing, d is the same object that was passed in.
// defaultsOnly is the open copy that was filled in and has not been edited or saved yet. Implicit saves (switching
// away, or the tab being hidden) skip it, so an untouched damaged record is not rewritten. Any edit or explicit save clears it.
var defaultsOnly = null;
// Saves the open detail, except an untouched copy filled in from defaults or given new item ids on open (see openDetail).
function saveUnlessDefaults() { return detail === defaultsOnly ? Promise.resolve() : saveNow(); }
function withDefaults(raw) {
  var d = Object.assign({}, raw), notes = [];
  if (typeof d.name !== 'string' || !d.name) { d.name = untitledName(); notes.push('name (shown as ' + d.name + ')'); }
  if (!Array.isArray(d.items)) { d.items = []; notes.push('items (none saved, so the sheet is empty)'); }
  if (!Array.isArray(d.tags)) { d.tags = []; notes.push('tags (none saved)'); }
  if (!SK.SCALES.some(function (s) { return s.key === d.scale; })) {
    notes.push((d.scale == null ? 'scale (none saved)' : 'scale "' + d.scale + '" (not known)') + ', shown as ' + SK.DEFAULT_SCALE);
    d.scale = SK.DEFAULT_SCALE;
  }
  var bare = 0;
  d.items = d.items.map(function (it) {
    if (it && it.kind === 'stroke' && !Array.isArray(it.pts)) { bare++; return Object.assign({}, it, { pts: [] }); }
    return it;
  });
  if (bare) notes.push(bare + ' stroke' + (bare > 1 ? 's' : '') + ' with no points (left blank)');
  return notes.length ? { d: d, notes: notes } : { d: raw, notes: notes };
}

// Item ids must be unique within a detail (docs/format/detail-format.md, section 5). Each item after the first with an
// id already used in the detail gets a new id (uid, prefix i, as copy-in does). Returns { d, changed }: d is the same
// object when every id is unique, otherwise a copy with the new ids. Nothing is saved here: the stored record changes
// only at the next save of the open copy, which is when the person edits it (see openDetail).
function uniqueItemIds(raw) {
  var taken = Object.create(null), seen = Object.create(null), changed = false;
  raw.items.forEach(function (it) { if (it && it.id != null) taken[it.id] = true; });
  var items = raw.items.map(function (it) {
    if (!it || it.id == null) return it;
    if (!seen[it.id]) { seen[it.id] = true; return it; }
    var id;
    do { id = uid('i'); } while (taken[id]);
    taken[id] = true;
    changed = true;
    return Object.assign({}, it, { id: id });
  });
  if (!changed) return { d: raw, changed: false };
  return { d: Object.assign({}, raw, { items: items }), changed: true };
}

// from: the detail whose block was used to open this one (see openSource), or nothing.
function openDetail(raw, from) {
  // A take that is recording or still being saved is saved first, so the switch sees its scenes (owner decision S2).
  if (take || takeSaves > 0) return stopRecording().then(function () { return openDetail(raw, from); });
  var fixed = withDefaults(raw), ids = uniqueItemIds(fixed.d), d = ids.d;
  var said = [];
  if (fixed.notes.length) said.push('Opened with defaults for ' + fixed.notes.join('; ') + '.');
  if (ids.changed) said.push('Two parts had the same id; one was given a new id.');
  if (said.length) toast(said.join(' ') + ' The saved record is unchanged until you edit it.');
  if (pb) exitReplay();
  if (detail && detail.id !== d.id) {
    saveUnlessDefaults().catch(function () {});
    flushLive(detail.id);
  }
  detail = d;
  defaultsOnly = said.length ? d : null;
  originHost = from || null;
  ops = [];
  redos = [];
  logHistory.clear();   // the log's undo covers changes since this lane was opened
  sel = null;
  endDraft();
  view = homeView(d);
  SK.DB.put('kv', d.id, 'currentDetail').catch(function () {});
  sessions = [];
  redraw();
  updateScenes();
  loadDetails().then(function () {
    if (detail !== d) return;
    redraw();
    var users = SK.usersOf(d.id, allDetails);
    if (users.length) showBlockPopup(d, users);
  }).catch(function () {});
  return SK.DB.sessionsOf(d.id).then(function (list) {
    if (detail !== d) return;
    sessions = list.sort(function (a, b) { return a.created - b.created; });
    SK.DB.put('parallels', parallelOf(d, sessions, take), d.id).catch(function () {});   // older details get their parallel on open
    SK.LiveFile.restore(d.id).then(function (live) { if (live && detail === d) writeLive(d.id); });
    updateScenes();
    if (panelKind === 'log') renderLog();
  });
}
