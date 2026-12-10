// Quick Detail app — Undo long-press.
// Hold Undo to open the Undo and Redo panel; a tap undoes
// Part of the app split across sketch/app/*.js. The parts share the page's global scope, so load order matters:
// see the <script> list in index.html and docs/code-map/index.html.
'use strict';

// Undo: a tap undoes. Holding it opens a two-column panel, Undo on the left and Redo on the right. Drag onto one
// and let go to use it; let go anywhere else to cancel.
(function () {
  var btn = $('undoCorner'), menu = $('undoMenu'), undoItem = $('undoItem'), redoItem = $('redoItem');
  var timer = null, held = false, shown = false;
  function itemAt(x, y) {
    var t = document.elementFromPoint(x, y);
    if (!t) return null;
    if (undoItem.contains(t)) return undoItem;
    if (redoItem.contains(t)) return redoItem;
    return null;
  }
  function onMove(e) {
    var h = shown ? itemAt(e.clientX, e.clientY) : null;
    undoItem.classList.toggle('hot', h === undoItem && !undoItem.disabled);
    redoItem.classList.toggle('hot', h === redoItem && !redoItem.disabled);
  }
  function onUp(e) {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    var h = shown ? itemAt(e.clientX, e.clientY) : null;
    shown = false;
    menu.hidden = true;
    undoItem.classList.remove('hot');
    redoItem.classList.remove('hot');
    if (h === undoItem && !undoItem.disabled) undo();
    else if (h === redoItem && !redoItem.disabled) redo();
  }
  function show() {
    held = true;
    undoItem.disabled = !ops.length;
    redoItem.disabled = !redos.length;
    menu.hidden = false;
    shown = true;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }
  btn.addEventListener('pointerdown', function (e) {
    if (e.button > 0) return;
    held = false;
    clearTimeout(timer);
    timer = setTimeout(function () { timer = null; show(); }, 450);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (type) {
    btn.addEventListener(type, function () { if (timer && !shown) { clearTimeout(timer); timer = null; } });
  });
  btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  btn.addEventListener('click', function () {
    if (held) { held = false; return; }   // the hold already opened the panel
    undo();
  });
})();

$('rail').addEventListener('click', function (e) {
  var b = e.target.closest('[data-act]');
  if (!b) return;
  var act = b.getAttribute('data-act');
  if (act === 'library') openLibrary();
  else openPanel(act);
});

