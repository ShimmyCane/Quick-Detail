// Quick Detail app — Pen calibration: the calibration screen, saved pointer profiles, and correction of pen input.
// The math is in sketch/pen-cal.js. Profiles D (default: no correction), 1 and 2 are kept in settings.penProfiles.
// Part of the app split across sketch/app/*.js. The parts share the page's global scope, so load order matters:
// see the <script> list in index.html and docs/code-map/index.html.
'use strict';

// ===================================================================
// Pen calibration: a pointer profile corrects where the pencil lands, most of all when it is held at an angle
// ===================================================================

var penCal = null;   // { kind, points, strokes, cur, ov, svg, status } while the calibration screen is open
var PEN_NS = 'http://www.w3.org/2000/svg';

// The profile pen input uses right now: 'D' (no correction) or the key of a calibrated profile.
function penActiveKind() { return settings.penProfile || 'D'; }

// The saved profile for a key, or null for D and for keys never calibrated.
function penProfileOf(kind) {
  if (!kind || kind === 'D') return null;
  return (settings.penProfiles && settings.penProfiles[kind]) || null;
}

// Where a pointer event is, in screen pixels, after the active pen profile. Only the pen is corrected.
function penXY(e) {
  var p = [e.clientX, e.clientY];
  if (e.pointerType !== 'pen') return p;
  var prof = penProfileOf(penActiveKind());
  return prof ? SK.penCorrect(prof, p) : p;
}

// Opens the calibration screen for profile kind ('1' or '2'): grey target lines to follow with the pencil.
function penStartCalibration(kind) {
  if (penCal) return;
  var w = window.innerWidth, h = window.innerHeight, segs = SK.penTargets(w, h);
  var ov = document.createElement('div');
  ov.id = 'penCalOverlay';
  ov.style.cssText = 'position:fixed;inset:0;z-index:9000;background:#fff;touch-action:none;user-select:none;';
  var svg = document.createElementNS(PEN_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
  segs.forEach(function (s) {
    var l = document.createElementNS(PEN_NS, 'line');
    l.setAttribute('x1', s[0]); l.setAttribute('y1', s[1]); l.setAttribute('x2', s[2]); l.setAttribute('y2', s[3]);
    l.setAttribute('stroke', '#9a9a9a'); l.setAttribute('stroke-width', '2'); l.setAttribute('stroke-linecap', 'round');
    svg.appendChild(l);
  });
  ov.appendChild(svg);
  var status = document.createElement('div');
  status.style.cssText = 'position:absolute;left:50%;top:14px;transform:translateX(-50%);background:#fff;border:1px solid #888;border-radius:8px;padding:10px 14px;font:14px system-ui,sans-serif;color:#222;max-width:90vw;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.2);';
  status.textContent = 'Hold the pen the way this profile is for, and keep that hold for the whole screen. Follow each grey line from end to end. Then press Calculate.';
  ov.appendChild(status);
  var bar = document.createElement('div');
  bar.style.cssText = 'position:absolute;right:14px;bottom:14px;display:flex;gap:8px;';
  ov.appendChild(bar);
  penCal = { kind: kind, points: [], strokes: [], cur: null, ov: ov, svg: svg, status: status, bar: bar, busy: false, prof: null };
  penSetButtons([{ label: 'Start over', fn: penRestartCalibration }, { label: 'Cancel', fn: penEndCalibration }, { label: 'Calculate', fn: penCalculate }]);
  document.body.appendChild(ov);

  // Only the pen records. A finger, a palm or the mouse is ignored, and once a pen line has started, only that pen's
  // moves and its lift count (penCal.pid), so a palm resting on the screen cannot add points or end the line.
  ov.addEventListener('pointerdown', function (e) {
    if (penCal.cur || e.pointerType !== 'pen') return;
    ov.setPointerCapture(e.pointerId);
    penCal.pid = e.pointerId;
    penCal.cur = [];
    penCal.strokes.push(penCal.cur);
    penAddSample(e);
  });
  ov.addEventListener('pointermove', function (e) {
    if (!penCal || !penCal.cur || e.pointerId !== penCal.pid) return;
    var events = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    if (!events.length) events = [e];
    events.forEach(penAddSample);
  });
  ov.addEventListener('pointerup', function (e) { if (penCal && e.pointerId === penCal.pid) penCal.cur = null; });
  ov.addEventListener('pointercancel', function (e) { if (penCal && e.pointerId === penCal.pid) penCal.cur = null; });
}

// Records one raw pen position. Tilt is not recorded: most styluses report none, and a fixed default would be wrong.
function penAddSample(e) {
  if (!penCal || !penCal.cur) return;
  var p = [e.clientX, e.clientY];
  penCal.points.push(p);
  penCal.cur.push(p);
  var pl = penCal.svg.querySelector('polyline[data-cur]');
  if (!pl) {
    pl = document.createElementNS(PEN_NS, 'polyline');
    pl.setAttribute('fill', 'none'); pl.setAttribute('stroke', '#c0392b'); pl.setAttribute('stroke-width', '2.5');
    pl.setAttribute('stroke-linecap', 'round'); pl.setAttribute('stroke-linejoin', 'round');
    penCal.svg.appendChild(pl);
  }
  pl.setAttribute('points', penCal.cur.map(function (q) { return q[0] + ',' + q[1]; }).join(' '));
}

function penRestartCalibration() {
  if (!penCal) return;
  var kind = penCal.kind;
  penEndCalibration();
  penStartCalibration(kind);
}

function penEndCalibration() {
  if (!penCal) return;
  penCal.ov.remove();
  penCal = null;
}

// Shows the buttons in the bar. Each item is { label, fn }, and a click runs its fn.
function penSetButtons(items) {
  if (!penCal) return;
  penCal.bar.innerHTML = '';
  items.forEach(function (it) {
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = it.label; b.disabled = !!it.disabled;
    b.style.cssText = 'font:15px system-ui,sans-serif;padding:8px 14px;border:1px solid #666;border-radius:6px;background:#fff;color:#111;';
    b.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    b.addEventListener('click', it.fn);
    penCal.bar.appendChild(b);
  });
}

// Works out the profile from what was drawn. It takes a few seconds, so the screen says so first and the work runs after
// the screen has been repainted. When it is done the bar offers Retry (draw again) or Done (save and go back).
function penCalculate() {
  if (!penCal || penCal.busy) return;
  penCal.busy = true;
  penSetButtons([]);
  penCal.status.textContent = 'Calculating the correction… this takes a few seconds. Please wait.';
  setTimeout(function () {
    if (!penCal) return;
    var c = penCal, w = window.innerWidth, h = window.innerHeight, segs = SK.penTargets(w, h);
    var pairs = SK.penPairs(c.points, segs, SK.PEN_FOLLOW_PX);
    var prof = SK.penBuildProfile(pairs, { drawn: c.points, segs: segs });
    c.busy = false;
    if (!prof) {
      c.status.textContent = 'Not enough of the grey lines was followed. Retry, and trace each line from end to end.';
      penSetButtons([{ label: 'Retry', fn: penRetry }, { label: 'Cancel', fn: penEndCalibration }]);
      return;
    }
    if (!(prof.after < prof.before)) {
      c.status.textContent = 'No gain on these lines (' + prof.before.toFixed(1) + ' px before, ' + prof.after.toFixed(1) + ' px after). Retry, and try a little more slowly.';
      penSetButtons([{ label: 'Retry', fn: penRetry }, { label: 'Cancel', fn: penEndCalibration }]);
      return;
    }
    c.prof = prof;
    c.status.textContent = 'Calculated: ' + prof.before.toFixed(1) + ' px off before, ' + prof.after.toFixed(1) + ' px after. Retry to draw the lines again, or Done to save this profile and go back.';
    penSetButtons([{ label: 'Retry', fn: penRetry }, { label: 'Done', fn: penFinishCalibration }]);
  }, 40);
}

// Clears what was drawn and starts the lines again on the same screen.
function penRetry() {
  if (!penCal) return;
  penCal.points = []; penCal.strokes = []; penCal.cur = null; penCal.prof = null;
  penCal.svg.querySelectorAll('polyline').forEach(function (pl) { pl.remove(); });
  penCal.status.textContent = 'Hold the pen the way this profile is for, and keep that hold for the whole screen. Follow each grey line from end to end. Then press Calculate.';
  penSetButtons([{ label: 'Start over', fn: penRestartCalibration }, { label: 'Cancel', fn: penEndCalibration }, { label: 'Calculate', fn: penCalculate }]);
}

// Saves the calculated profile under its kind, makes it the active one, and goes back to Settings.
function penFinishCalibration() {
  if (!penCal || !penCal.prof) return;
  var c = penCal, prof = c.prof;
  settings.penProfiles = settings.penProfiles || {};
  settings.penProfiles[c.kind] = { affine: prof.affine, field: prof.field, before: prof.before, after: prof.after, n: prof.n, at: Date.now() };
  settings.penProfile = c.kind;
  saveSettings();
  penEndCalibration();
  toast('Profile ' + c.kind + ' saved: ' + prof.before.toFixed(1) + ' px off before, ' + prof.after.toFixed(1) + ' px after.');
}

// A line for the settings panel: whether the profile is calibrated, and by how much it helped.
function penStatusText(kind) {
  if (kind === 'D') return 'Default: pen input is used as it comes in.';
  var p = penProfileOf(kind);
  if (!p) return 'Not calibrated yet. Press Recalibrate and follow the lines.';
  return 'Calibrated for one hold: ' + p.before.toFixed(1) + ' px off before, ' + p.after.toFixed(1) + ' px after. Use it only for that hold.';
}
