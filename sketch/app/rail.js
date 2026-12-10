// Quick Detail app — Left bar, right rail and keys.
// Colour, weight and dimension pickers, the left-bar tools, the overflow column on small screens,
// hold-for-redo, the scene button, library header wiring, and keyboard shortcuts.
// Part of the app split across sketch/app/*.js. The parts share the page's global scope, so load order matters:
// see the <script> list in index.html and docs/code-map/index.html.
'use strict';

// ===================================================================
// Rail, scene button, keys
// ===================================================================

// Every tool click, on the left bar and on its overflow column. A tool that moved to the overflow column
// (small or short screens) must work the same as one on the bar.
function onLeftBarTool(e) {
  var a = e.target.closest('[data-act]');
  if (a && a.getAttribute('data-act') === 'image') $('imageFile').click();
  else if (a && a.getAttribute('data-act') === 'underlay') toggleUnderlay();
  else if (a && a.getAttribute('data-act') === 'extents') { if (pb) exitReplay(); fitAll(); }
  else if (a) {
    if (pb) exitReplay();
    var act = a.getAttribute('data-act');
    setTool(act === 'select' && tool === 'select' ? 'draw' : act);   // the arrow toggles back to drawing
  }
}
$('lrail').addEventListener('click', onLeftBarTool);
$('lrailMore').addEventListener('click', onLeftBarTool);
// Redo, as a button beside undo: lit only when there is a step to redo.
$('imageFile').addEventListener('change', function (e) {
  var file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (file) addImage(file);
});
SK.onImageLoad = function () { redraw(); };

// Underlays (no-print images) can be hidden by hand. They stay in the detail, its exports and the cloud upload.
function toggleUnderlay() {
  settings.underlay = !settings.underlay;
  saveSettings();
  var it = sel && byId(sel.id);
  if (!settings.underlay && it && it.kind === 'image' && it.noPrint) select(null);
  renderUnderlay();
  redraw();
  toast(settings.underlay ? 'Underlays shown.' : 'Underlays hidden.');
}
// Shows whether underlays are on, on the left bar.
function renderUnderlay() {
  var b = document.querySelector('.lrail [data-act="underlay"]');
  if (b) { b.classList.toggle('on', settings.underlay); b.textContent = settings.underlay ? '◐' : '○'; }
}
renderPen();

// Dimension type: a picker like colour and weight. The dot shows the current type; the row holds the three.
var DIM_ICON = {
  ortho: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 4v16M21 4v16M3 12h18M3 12l3-2.5M3 12l3 2.5M21 12l-3-2.5M21 12l-3 2.5"/></svg>',
  aligned: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 20L20 4M2 15l7 7M22 9l-7-7"/><path d="M8.5 15.5l-1.5 1.5"/></svg>',
  angular: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 20H21M4 20L18 5"/><path d="M11 20a7 7 0 0 0-2.4-5.3"/></svg>'
};
var DIM_NAME = { ortho: 'Orthographic (horizontal or vertical)', aligned: 'Aligned (along the line)', angular: 'Angular (between two lines)' };
(function buildDimRow() {
  var row = document.querySelector('#dimPicker .pick-row');
  ['ortho', 'aligned', 'angular'].forEach(function (m) {
    var b = el('button', { type: 'button', 'data-dimmode': m, title: DIM_NAME[m], 'aria-label': DIM_NAME[m] });
    b.innerHTML = DIM_ICON[m];
    row.appendChild(b);
  });
})();
// Shows the current dimension type on the left bar.
function renderDimPicker() {
  var cur = $('dimCur');
  cur.innerHTML = DIM_ICON[dimMode];
  cur.setAttribute('data-dim', dimMode);
  cur.classList.toggle('on', tool === 'dim');
  document.querySelectorAll('#dimPicker [data-dimmode]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-dimmode') === dimMode); });
}
setupPicker('dimPicker', 'data-dimmode', function (m) {
  dimMode = m;
  if (tool === 'dim') { draft = { tool: 'dim', mode: m, pts: [] }; showDimHint(); redraw(); }
  else setTool('dim');
  renderDimPicker();
});
renderDimPicker();

// Small screens: when the left bar runs down past the screen, its last tools move into a second column, opened by the "+".
// Each tool is put back where it was before every refit, so the bar always fills from the top.
var LEFT_BAR_TOP = 60, LEFT_BAR_BOTTOM = 124;   // px kept clear at scale 1: the title block (about 97 px) and its 14 px margin
// The palette scale is locked to one size on every screen. The bars, title and panels are sized in the same
// units as a phone, so a tablet gives the room to the sheet, not to the chrome. Change this one number to resize them all.
var PALETTE_SCALE = 1;
var UI = PALETTE_SCALE;   // the screen scale used by the bars and the overflow column (see tablet.css)
// Whether this is a tablet: a touch screen at least 600 px across its short side. Decides the default for every colour and weight.
function isTablet() { return window.matchMedia('(pointer: coarse)').matches && Math.min(window.innerWidth, window.innerHeight) >= 600; }
// Sets the scale. It is always PALETTE_SCALE now; it is kept as a function so the resize path still runs.
function setUiScale() {
  UI = PALETTE_SCALE;
  document.documentElement.style.setProperty('--ui', String(UI));
  applyPenLayout();
}
// Every colour and line weight shown at once: on by default on a tablet, or as Settings says.
function applyPenLayout() {
  document.body.classList.toggle('all-pens', isTablet());
}
var railMoved = [];      // { unit, slot } for each tool moved out
var railOpen = false;    // whether the second column is open
// Puts every tool moved to the overflow column back on the left bar.
function railHome() {
  while (railMoved.length) { var m = railMoved.pop(); m.slot.parentNode.replaceChild(m.unit, m.slot); }
}
// Hides tool groups that are left empty.
function railTidy() {
  document.querySelectorAll('#lrail .lgroup.tools').forEach(function (g) { g.hidden = !g.querySelector('.tool'); });
}
// Opens or closes the overflow column, beside the bar's bottom edge.
function railShowMore() {
  var more = $('lrailMore'), plus = $('lrailPlus'), body = $('lrailMoreBody');
  var on = railOpen && body.children.length > 0;
  more.hidden = !on;
  plus.setAttribute('aria-expanded', String(on));
  plus.classList.toggle('on', on);
  if (on) {
    // The bar grows up from the lower left corner, so the second column lines up with its bottom edge.
    var r = $('lrail').getBoundingClientRect();
    more.style.left = Math.round((r.right + 10) / UI) + 'px';
    more.style.top = 'auto';
    more.style.bottom = Math.round((window.innerHeight - r.bottom) / UI) + 'px';
  }
}
// Moves the tools that do not fit on the left bar into the overflow column, from the bottom up.
function fitLeftRail() {
  var rail = $('lrail'), plusGroup = $('lrailMoreGroup'), body = $('lrailMoreBody');
  railHome();
  plusGroup.hidden = true;
  railTidy();
  // The bar sits between the top of the sheet and the title block at the bottom left, so that is the room it has.
  // The bar's bottom edge sits just above the title block, which grows with the scale. Measured, not assumed.
  var t = $('title').getBoundingClientRect();
  var clear = t.height ? window.innerHeight - t.top + 12 * UI : LEFT_BAR_BOTTOM * UI;
  rail.style.bottom = Math.round(clear / UI) + 'px';
  var room = window.innerHeight - clear - LEFT_BAR_TOP * UI;
  if (rail.getBoundingClientRect().height > room) {
    plusGroup.hidden = false;
    var units = Array.prototype.slice.call(rail.querySelectorAll('.tool, .picker'));
    for (var i = units.length - 1; i >= 0 && rail.getBoundingClientRect().height > room; i--) {
      var unit = units[i], slot = document.createElement('span');
      slot.hidden = true;
      unit.parentNode.insertBefore(slot, unit);
      railMoved.push({ unit: unit, slot: slot });
      body.insertBefore(unit, body.firstChild);   // walking up from the bottom keeps the original order
    }
    railTidy();
  }
  if (!body.children.length) railOpen = false;
  railShowMore();
}
$('lrailPlus').addEventListener('click', function () { railOpen = !railOpen; railShowMore(); });
window.addEventListener('resize', function () { setUiScale(); fitLeftRail(); });
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitLeftRail);
setUiScale();
fitLeftRail();

(function () {
  var btn = $('sceneBtn'), timer = 0, held = false;
  btn.addEventListener('pointerdown', function () {
    held = false;
    SK.Mic.resume();
    timer = setTimeout(function () {
      held = true;
      if (take) { stopRecording(); toast('Recording stopped.'); }
    }, 650);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { btn.addEventListener(ev, function () { clearTimeout(timer); }); });
  btn.addEventListener('click', function () { if (!held) newScene(); });
})();

$('hintCancel').addEventListener('click', endDraft);
$('libClose').addEventListener('click', closeLibrary);
$('libSort').addEventListener('change', renderLibrary);
document.querySelectorAll('#libBg [data-bg]').forEach(function (b) {
  b.addEventListener('click', function () {
    settings.libBg = b.getAttribute('data-bg');
    saveSettings();
    lib.frames = {};
    renderLibrary();
  });
});
$('libSearch').addEventListener('input', function (e) { lib.query = e.target.value; renderLibrary(); });
document.querySelectorAll('#libPage [data-view]').forEach(function (b) {
  b.addEventListener('click', function () { lib.view = b.getAttribute('data-view'); lib.filters = []; lib.cloudRows = null; renderLibrary(); });
});
// Header menus and Edit tags
$('libSortBtn').addEventListener('click', function (e) { e.stopPropagation(); toggleMenu('libSortBtn', 'libSortMenu'); });
$('libMoreBtn').addEventListener('click', function (e) { e.stopPropagation(); toggleMenu('libMoreBtn', 'libMore'); });
document.querySelectorAll('#libSortMenu [data-sort]').forEach(function (b) {
  b.addEventListener('click', function () { $('libSort').value = b.getAttribute('data-sort'); closeMenus(); renderLibrary(); });
});
document.addEventListener('click', function (e) { if (!e.target.closest || !e.target.closest('.menu-wrap')) closeMenus(); });
$('tagsOpen').addEventListener('click', openTags);
$('tagsClose').addEventListener('click', closeTags);
$('tagsUndo').addEventListener('click', undoTagEdit);
$('panelClose').addEventListener('click', closePanel);
$('logClose').addEventListener('click', closePanel);

document.addEventListener('keydown', function (e) {
  var tag = e.target && e.target.tagName;
  var typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  if (e.key === 'Escape') {
    if (calib) cancelCalibrate();
    else if (!$('tagsPage').hidden) closeTags();
    else if (!$('libPage').hidden) closeLibrary();
    else if (draft) endDraft();
    else if (sel || group) select(null);
    else if (panelKind) closePanel();
    else if (pb) exitReplay();
    return;
  }
  if (typing) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && e.shiftKey) { e.preventDefault(); redo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveNow().then(function () { toast('Saved.'); }); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === ' ') {
    e.preventDefault();
    if (pb) { if (pb.playing) pausePlay(); else startPlay(); }
    else spaceDown = true;
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && (sel || group)) { e.preventDefault(); deleteSelected(); }
  else if (e.key === 't' || e.key === 'T') setTool('text');
  else if (e.key === 'd' || e.key === 'D') setTool('dim');
  else if (e.key === 'n' || e.key === 'N') newScene();
  else if (e.key === 'e' || e.key === 'E') setTool('erase');
  else if (e.key === 'v' || e.key === 'V') setTool(tool === 'select' ? 'draw' : 'select');
  else if (e.key === 'h' || e.key === 'H') setTool('hatch');
  else if (e.key === 'g' || e.key === 'G') { settings.grid = !settings.grid; saveSettings(); redraw(); toast(settings.grid ? 'Grid on.' : 'Grid off.'); }
  else if (e.key === 'u' || e.key === 'U') toggleUnderlay();
  else if (e.key === 'f' || e.key === 'F') fitAll();
  else if (e.key === '+' || e.key === '=') zoomAt([W() / 2, H() / 2], 1.25);
  else if (e.key === '-') zoomAt([W() / 2, H() / 2], 0.8);
});
document.addEventListener('keyup', function (e) { if (e.key === ' ') spaceDown = false; });

document.addEventListener('visibilitychange', function () {
  if (document.hidden) {
    stopRecording();
    SK.Mic.close();
    if (detail) saveNow().catch(function () {});
  }
});
// iPad: pinch zooms the sheet, never the page. Safari's own page zoom is blocked.
['gesturestart', 'gesturechange', 'gestureend'].forEach(function (ev) {
  document.addEventListener(ev, function (e) { e.preventDefault(); }, { passive: false });
});
window.addEventListener('resize', resize);
if (window.matchMedia) {
  var dark = window.matchMedia('(prefers-color-scheme: dark)');
  if (dark.addEventListener) dark.addEventListener('change', redraw);
}

$('rail').addEventListener('click', function (e) {
  var b = e.target.closest('[data-act]');
  if (!b) return;
  var act = b.getAttribute('data-act');
  if (act === 'library') openLibrary();
  else openPanel(act);
});
