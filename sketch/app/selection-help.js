// Quick Detail app — Selection help: the eye on every bar and card.
// The help text for each button, the pop-up it opens, and the switch in Settings that hides every eye
// Part of the app split across sketch/app/*.js. The parts share the page's global scope, so load order matters:
// see the <script> list in index.html and docs/code-map/index.html.
'use strict';

// ===================================================================
// Help eye and pop-up
// ===================================================================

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
  if (helpPinned) requestAnimationFrame(function () { showHelp(eye, buttons); });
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

