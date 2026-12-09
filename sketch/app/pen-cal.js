// Quick Detail app — Pen calibration: the calibration screen, saved pointer profiles, and correction of pen input.
// The math is in sketch/pen-cal.js. Profiles D (default: no correction), 1 and 2 are kept in settings.penProfiles.
// Part of the app split across sketch/app/*.js. The parts share the page's global scope, so load order matters:
// see the <script> list in index.html and docs/code-map/index.html.
'use strict';

// ===================================================================
// Pen calibration: a pointer profile corrects where the pencil lands, most of all when it is held at an angle
// ===================================================================

var penCal = null;   // { kind, points, tilts, strokes, cur, ov, svg, status } while the calibration screen is open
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
  status.textContent = 'Follow each grey line from end to end with the pencil, held the way you usually hold it. Then press Done.';
  ov.appendChild(status);
  var bar = document.createElement('div');
  bar.style.cssText = 'position:absolute;right:14px;bottom:14px;display:flex;gap:8px;';
  function button(label, fn) {
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = label;
    b.style.cssText = 'font:15px system-ui,sans-serif;padding:8px 14px;border:1px solid #666;border-radius:6px;background:#fff;color:#111;';
    b.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    b.addEventListener('click', fn);
    return b;
  }
  bar.appendChild(button('Start over', function () { penRestartCalibration(); }));
  bar.appendChild(button('Cancel', function () { penEndCalibration(); }));
  bar.appendChild(button('Done', function () { penFinishCalibration(); }));
  ov.appendChild(bar);
  document.body.appendChild(ov);

  penCal = { kind: kind, points: [], tilts: [], strokes: [], cur: null, ov: ov, svg: svg, status: status };
  ov.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    ov.setPointerCapture(e.pointerId);
    penCal.cur = [];
    penCal.strokes.push(penCal.cur);
    penAddSample(e);
  });
  ov.addEventListener('pointermove', function (e) {
    if (!penCal || !penCal.cur) return;
    var events = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    if (!events.length) events = [e];
    events.forEach(penAddSample);
  });
  ov.addEventListener('pointerup', function () { if (penCal) penCal.cur = null; });
  ov.addEventListener('pointercancel', function () { if (penCal) penCal.cur = null; });
}

// Records one raw pencil or mouse position, with the pencil's tilt when the device reports it.
function penAddSample(e) {
  if (!penCal || !penCal.cur) return;
  var p = [e.clientX, e.clientY];
  penCal.points.push(p);
  penCal.cur.push(p);
  if (e.pointerType === 'pen' && e.altitudeAngle > 0) penCal.tilts.push(90 - e.altitudeAngle * 180 / Math.PI);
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

// Builds the profile from what was drawn and saves it under the kind. A profile that does not help is not saved.
function penFinishCalibration() {
  if (!penCal) return;
  var c = penCal, w = window.innerWidth, h = window.innerHeight, segs = SK.penTargets(w, h);
  var tilt = c.tilts.length ? c.tilts.reduce(function (a, b) { return a + b; }, 0) / c.tilts.length : null;
  var pairs = SK.penPairs(c.points, segs, SK.PEN_FOLLOW_PX);
  var prof = SK.penBuildProfile(pairs, { tilt: tilt, drawn: c.points, segs: segs });
  if (!prof) { c.status.textContent = 'Not enough of the grey lines was followed. Trace each line from end to end, then press Done.'; return; }
  if (!(prof.after < prof.before)) { c.status.textContent = 'No gain on these lines, so profile ' + c.kind + ' is unchanged. Try again more slowly.'; return; }
  settings.penProfiles = settings.penProfiles || {};
  settings.penProfiles[c.kind] = { affine: prof.affine, field: prof.field, before: prof.before, after: prof.after, tilt: prof.tilt, n: prof.n, at: Date.now() };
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
  var held = p.tilt != null ? ', pencil held about ' + Math.round(p.tilt) + '° from upright' : '';
  return 'Calibrated: ' + p.before.toFixed(1) + ' px off before, ' + p.after.toFixed(1) + ' px after' + held + '.';
}
