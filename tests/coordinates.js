// Node tests for the coordinate transforms: sheet inches to screen pixels and back, zoom and pan, the default
// zoom and its clamp, and the points, lengths and bounding boxes of items. Run from the project folder:  node tests/coordinates.js
//
// The real sketch files are loaded into one vm context (core, blocks, units, paint, annot, app/base, app/details,
// app/input), in the page's <script> order, with only the browser replaced by stubs. Browser only, not run here:
//   redraw                  (paints the sheet on a canvas; replaced by a counter)
//   pointer and wheel       (the event listeners in app/input.js: they only read the event and call the maths below,
//                            which is what is run here)
//   SK.paint, SK.paintGrid, SK.picture   (draw on a canvas 2D context; a canvas is needed to see the result)
//   penXY                   (reads the pen's calibration profile from the device; not a transform of the sheet)
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');

var ROOT = path.join(__dirname, '..');
var TOL = 1e-9;
var failures = 0, total = 0;
function check(name, ok, info) {
  total++;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function near(a, b) { return typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= TOL; }
function samePt(p, q) { return !!p && !!q && near(p[0], q[0]) && near(p[1], q[1]); }
function sameBox(b, c) { return !!b && !!c && near(b.minx, c.minx) && near(b.miny, c.miny) && near(b.maxx, c.maxx) && near(b.maxy, c.maxy); }
function sameView(v, w) { return !!v && !!w && near(v.x, w.x) && near(v.y, w.y) && near(v.z, w.z); }
function fmt(v) { return v == null ? String(v) : JSON.stringify(v); }

// ---- the page, reduced to what the transforms read ----
function stubEl() {
  return {
    getContext: function () { return { measureText: function () { return { width: 0 }; } }; },
    style: {}, addEventListener: function () {}, setPointerCapture: function () {}, appendChild: function () {}
  };
}
var ctx = vm.createContext({
  console: console, Math: Math, JSON: JSON, Object: Object, Array: Array, Error: Error, Number: Number, String: String,
  Infinity: Infinity, innerWidth: 1200, innerHeight: 800, devicePixelRatio: 1,
  performance: { now: function () { return 0; } },
  localStorage: { getItem: function () { return null; }, setItem: function () {} },
  document: { getElementById: stubEl, createElement: stubEl, body: stubEl() },
  setTimeout: function () { return 0; }, clearTimeout: function () {}
});
ctx.window = ctx;
ctx.SK = {};
['sketch/core.js', 'sketch/blocks.js', 'sketch/units.js', 'sketch/paint.js', 'sketch/annot.js',
  'sketch/app/base.js', 'sketch/app/details.js', 'sketch/app/input.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
});
var redraws = 0;
ctx.redraw = function () { redraws++; };
ctx.detail = null;
var SK = ctx.SK;
var toScreen = SK.toScreen, toWorld = SK.toWorld;

// Zoom levels to run every zoom-dependent check at: the default zoom of the finest scale (1/16"), the default of the
// 3" scale is 35, and the rest span well under and over it. Screen pixels per sheet inch.
var ZOOMS = [140 / 192, 0.5, 1, 4, 35, 140, 288];

// A square grid of sheet points and of screen points, for round trips.
function sheetGrid() {
  var out = [];
  for (var i = 0; i <= 24; i++) out.push([i * 0.37 - 4.5, 11 - i * 0.61]);
  out.push([1000.5, -333.25], [0, 0]);
  return out;
}
function screenGrid() {
  var out = [];
  for (var i = 0; i <= 24; i++) out.push([i * 13.7 - 200, 50 + i * 7.1]);
  out.push([1199, 799], [0, 0]);
  return out;
}

// ================================================================
// 1. Sheet inches to screen pixels (toScreen)
// ================================================================
check('sheet to screen: 0.5 px per inch, view at (2, -1)', samePt(toScreen({ x: 2, y: -1, z: 0.5 }, [3, 4]), [0.5, 2.5]), fmt(toScreen({ x: 2, y: -1, z: 0.5 }, [3, 4])));
check('sheet to screen: 4 px per inch', samePt(toScreen({ x: 2, y: -1, z: 4 }, [3, 4]), [4, 20]), fmt(toScreen({ x: 2, y: -1, z: 4 }, [3, 4])));
check('sheet to screen: 35 px per inch', samePt(toScreen({ x: 2, y: -1, z: 35 }, [3, 4]), [35, 175]), fmt(toScreen({ x: 2, y: -1, z: 35 }, [3, 4])));
check('sheet to screen: 140 px per inch', samePt(toScreen({ x: 2, y: -1, z: 140 }, [3, 4]), [140, 700]), fmt(toScreen({ x: 2, y: -1, z: 140 }, [3, 4])));
check('sheet to screen: negative sheet points', samePt(toScreen({ x: -2, y: -1, z: 4 }, [-4, -6]), [-8, -20]), fmt(toScreen({ x: -2, y: -1, z: 4 }, [-4, -6])));
check('sheet to screen: the view corner maps to the screen origin', samePt(toScreen({ x: 5, y: 6, z: 3 }, [5, 6]), [0, 0]));

// ================================================================
// 2. Screen pixels to sheet inches (toWorld)
// ================================================================
check('screen to sheet: 0.5 px per inch', samePt(toWorld({ x: 2, y: -1, z: 0.5 }, [0.5, 2.5]), [3, 4]), fmt(toWorld({ x: 2, y: -1, z: 0.5 }, [0.5, 2.5])));
check('screen to sheet: 4 px per inch', samePt(toWorld({ x: 2, y: -1, z: 4 }, [4, 20]), [3, 4]), fmt(toWorld({ x: 2, y: -1, z: 4 }, [4, 20])));
check('screen to sheet: 35 px per inch', samePt(toWorld({ x: 2, y: -1, z: 35 }, [35, 175]), [3, 4]), fmt(toWorld({ x: 2, y: -1, z: 35 }, [35, 175])));
check('screen to sheet: 140 px per inch', samePt(toWorld({ x: 2, y: -1, z: 140 }, [140, 700]), [3, 4]), fmt(toWorld({ x: 2, y: -1, z: 140 }, [140, 700])));
check('screen to sheet: negative screen points', samePt(toWorld({ x: -2, y: -1, z: 4 }, [-8, -20]), [-4, -6]), fmt(toWorld({ x: -2, y: -1, z: 4 }, [-8, -20])));

// ================================================================
// 3. Round trips at several zoom levels (must agree within 1e-9)
// ================================================================
ZOOMS.forEach(function (z) {
  var v = { x: -3.25, y: 7.5, z: z }, bad = null;
  sheetGrid().forEach(function (p) { if (!samePt(toWorld(v, toScreen(v, p)), p) && !bad) bad = p; });
  check('round trip sheet, screen, sheet at zoom ' + z.toFixed(4), bad === null, bad ? 'fails at ' + fmt(bad) : 'all ' + sheetGrid().length + ' points');
});
ZOOMS.forEach(function (z) {
  var v = { x: 123.456, y: -78.9, z: z }, bad = null;
  screenGrid().forEach(function (s) { if (!samePt(toScreen(v, toWorld(v, s)), s) && !bad) bad = s; });
  check('round trip screen, sheet, screen at zoom ' + z.toFixed(4), bad === null, bad ? 'fails at ' + fmt(bad) : 'all ' + screenGrid().length + ' points');
});

// ================================================================
// 4. Scale factors, the default zoom and its clamp
// ================================================================
check('scale 3"=1\'-0" has 4 real inches per printed inch', SK.scaleOf('3"=1\'-0"').factor === 4);
check('scale Full size has 1 real inch per printed inch', SK.scaleOf('Full size').factor === 1);
check('scale 1/16"=1\'-0" has 192 real inches per printed inch', SK.scaleOf('1/16"=1\'-0"').factor === 192);
check('an unknown scale falls back to the default (3" = 1\'-0", factor 4)', SK.scaleOf('no such scale').factor === 4);
check('factorOf reads the detail scale', ctx.factorOf({ scale: '3"=1\'-0"' }) === 4 && ctx.factorOf({ scale: 'Full size' }) === 1);
check('default zoom at 3" = 1\'-0" is 35 px per real inch', near(ctx.defaultZ({ scale: '3"=1\'-0"' }), 35), String(ctx.defaultZ({ scale: '3"=1\'-0"' })));
check('default zoom at Full size is 140 px per real inch', near(ctx.defaultZ({ scale: 'Full size' }), 140));
check('default zoom at 1/16" = 1\'-0" is 140 / 192 px per real inch', near(ctx.defaultZ({ scale: '1/16"=1\'-0"' }), 140 / 192));
var everyScale = SK.SCALES.every(function (s) { return near(ctx.defaultZ({ scale: s.key }) * s.factor, 140); });
check('every scale starts with one printed inch at 140 px', everyScale, SK.SCALES.map(function (s) { return s.key; }).join(' | '));
var d3 = { scale: '3"=1\'-0"' };
var defZ = ctx.defaultZ(d3), start = { x: 0, y: 0, z: defZ };
var a4 = toScreen(start, [0, 0]), b4 = toScreen(start, [4, 0]);
check('a 4 real-inch line is 140 px long at the default zoom of 3" = 1\'-0"', near(Math.hypot(b4[0] - a4[0], b4[1] - a4[1]), 140), 'length ' + Math.hypot(b4[0] - a4[0], b4[1] - a4[1]));
ctx.detail = null;
check('clampZ with no detail open keeps 1 to 288 px per inch within its range', near(ctx.clampZ(1), 4) && near(ctx.clampZ(20), 20) && near(ctx.clampZ(1000), 288));
ctx.detail = d3;
check('clampZ at 3" = 1\'-0" keeps the default zoom divided by 6 up to 12 times it', near(ctx.clampZ(0.5), 35 / 6) && near(ctx.clampZ(1000), 420) && near(ctx.clampZ(35), 35));
ctx.detail = null;

// ================================================================
// 5. Zoom and pan (zoomAt, startPan, moveGesture, startPinch)
// ================================================================
ctx.detail = null;
ctx.view = { x: 0, y: 0, z: 10 };
ctx.zoomAt([400, 300], 2);
check('zoom in by 2 at a screen point: the view becomes (20, 15) at 20 px per inch', sameView(ctx.view, { x: 20, y: 15, z: 20 }), fmt(ctx.view));
check('zoom keeps the sheet point under the cursor still', samePt(toWorld(ctx.view, [400, 300]), [40, 30]));
ctx.zoomAt([400, 300], 0.5);
check('zooming out by the same factor returns the original view', sameView(ctx.view, { x: 0, y: 0, z: 10 }), fmt(ctx.view));
ctx.view = { x: 0, y: 0, z: 10 };
ctx.zoomAt([400, 300], 1000);
check('zoom is clamped at 288 px per inch, and the point under the cursor is still fixed', near(ctx.view.z, 288) && samePt(toWorld(ctx.view, [400, 300]), [40, 30]), fmt(ctx.view));
ctx.detail = d3;
ZOOMS.forEach(function (z) {
  ctx.view = { x: -3.25, y: 7.5, z: z };
  var sp = [300, 200], before = toWorld(ctx.view, sp);
  ctx.zoomAt(sp, 1.25);
  var afterOk = samePt(toWorld(ctx.view, sp), before);
  ctx.zoomAt(sp, 0.8);
  afterOk = afterOk && samePt(toWorld(ctx.view, sp), before);
  check('zoom in and out keeps the point under the cursor at start zoom ' + z.toFixed(4), afterOk, 'now at ' + ctx.view.z.toFixed(4));
});
ctx.detail = null;

// Pan: dragging the pointer moves the sheet with it.
ctx.view = { x: 0, y: 0, z: 10 };
ctx.touches = {};
ctx.startPan({ pointerId: 7 }, [100, 100]);
check('pan starts with a pan gesture holding the start view', ctx.gesture && ctx.gesture.kind === 'pan' && ctx.gesture.id === 7 && sameView(ctx.gesture.v0, { x: 0, y: 0, z: 10 }));
ctx.moveGesture({ pointerId: 7 }, [150, 80]);
check('pan by (+50, -20) px at 10 px per inch moves the view by (-5, +2) inches', sameView(ctx.view, { x: -5, y: 2, z: 10 }), fmt(ctx.view));
check('pan keeps the sheet point under the pointer still', samePt(toWorld(ctx.view, [150, 80]), toWorld({ x: 0, y: 0, z: 10 }, [100, 100])));
var beforeOther = JSON.stringify(ctx.view);
ctx.moveGesture({ pointerId: 9 }, [0, 0]);
check('pan ignores moves from another pointer', JSON.stringify(ctx.view) === beforeOther);
ZOOMS.forEach(function (z) {
  ctx.view = { x: 0.5, y: -0.5, z: z };
  ctx.gesture = null;
  ctx.startPan({ pointerId: 3 }, [100, 100]);
  var under = toWorld(ctx.view, [100, 100]);
  ctx.moveGesture({ pointerId: 3 }, [130, 60]);
  check('pan at zoom ' + z.toFixed(4) + ' keeps the sheet point under the pointer', samePt(toWorld(ctx.view, [130, 60]), under) && near(ctx.view.z, z), fmt(ctx.view));
});
ctx.gesture = null;

// Pinch: two fingers scale about their midpoint.
ctx.view = { x: 0, y: 0, z: 10 };
ctx.touches = { 1: [100, 100], 2: [200, 100] };
ctx.startPinch([1, 2]);
check('pinch starts with its midpoint (150, 100) and span 100 px', ctx.gesture && ctx.gesture.kind === 'pinch' && samePt(ctx.gesture.c0, [150, 100]) && near(ctx.gesture.d0, 100));
ctx.touches[2] = [300, 100];
ctx.moveGesture({ pointerId: 2 }, [300, 100]);
check('pinch from 100 px to 200 px apart doubles the zoom (10 to 20) about the midpoint', sameView(ctx.view, { x: 5, y: 5, z: 20 }), fmt(ctx.view));
check('pinch keeps the sheet point under the midpoint still', samePt(toWorld(ctx.view, [200, 100]), toWorld({ x: 0, y: 0, z: 10 }, [150, 100])));
ctx.gesture = null;
[35, 140].forEach(function (z) {
  ctx.detail = d3;
  ctx.view = { x: 1, y: 2, z: z };
  ctx.touches = { 1: [100, 100], 2: [200, 100] };
  ctx.startPinch([1, 2]);
  var under = toWorld(ctx.view, ctx.gesture.c0);
  ctx.touches[2] = [250, 100];                    // span 150 px: 1.5 times the start
  ctx.moveGesture({ pointerId: 2 }, [250, 100]);
  check('pinch by 1.5 at zoom ' + z + ' gives zoom ' + (z * 1.5) + ' and keeps the midpoint still',
    near(ctx.view.z, z * 1.5) && samePt(toWorld(ctx.view, [175, 100]), under), fmt(ctx.view));
  ctx.gesture = null;
});
ctx.detail = null;

// The home view centres the drawing on the screen.
var homeOf = ctx.homeView({ items: [{ id: 's1', kind: 'stroke', pts: [[0, 0, 0.5, 0], [6, 4, 0.5, 10]], w: 0.02 }] });
check('home view: the drawing bounds (0,0)-(6,4) are centred on the screen at 106.67 px per inch',
  near(homeOf.z, 640 / 6) && samePt(toWorld(homeOf, [600, 400]), [3, 2]), fmt(homeOf));

// ================================================================
// 6. Points on an image, turned or not (imageCentre, imageToWorld, worldToImage)
// ================================================================
var img = { id: 'i1', kind: 'image', src: 'data:,', at: [10, 20], w: 4, h: 2 };
check('image centre is the middle of its box', samePt(SK.imageCentre(img), [12, 21]));
check('unturned image: its top-left corner is at (10, 20)', samePt(SK.imageToWorld(img, 0, 0), [10, 20]));
check('unturned image: its bottom-right corner is at (14, 22)', samePt(SK.imageToWorld(img, 4, 2), [14, 22]));
check('unturned image: a point inside maps to (11, 20.5)', samePt(SK.imageToWorld(img, 1, 0.5), [11, 20.5]));
check('unturned image: a sheet point maps back to image coordinates (4, 2)', samePt(SK.worldToImage(img, [14, 22]), [4, 2]));
var turned = { id: 'i2', kind: 'image', src: 'data:,', at: [10, 20], w: 4, h: 2, rot: Math.PI / 2 };
check('image turned 90 degrees: its centre does not move', samePt(SK.imageToWorld(turned, 2, 1), [12, 21]));
check('image turned 90 degrees: corner (0,0) moves to (13, 19)', samePt(SK.imageToWorld(turned, 0, 0), [13, 19]), fmt(SK.imageToWorld(turned, 0, 0)));
check('image turned 90 degrees: corner (4,0) moves to (13, 23)', samePt(SK.imageToWorld(turned, 4, 0), [13, 23]), fmt(SK.imageToWorld(turned, 4, 0)));
check('image turned 90 degrees: corner (4,2) moves to (11, 23)', samePt(SK.imageToWorld(turned, 4, 2), [11, 23]), fmt(SK.imageToWorld(turned, 4, 2)));
check('image turned 90 degrees: corner (0,2) moves to (11, 19)', samePt(SK.imageToWorld(turned, 0, 2), [11, 19]), fmt(SK.imageToWorld(turned, 0, 2)));
[0, 0.3, Math.PI / 2, Math.PI, -1.1].forEach(function (r) {
  var it = { id: 'i3', kind: 'image', src: 'data:,', at: [-3.5, 8.25], w: 6.5, h: 2.75, rot: r }, bad = null;
  [[0, 0], [6.5, 2.75], [3.25, 1.375], [1, 2], [5.5, 0.25], [-2, 7]].forEach(function (q) {
    var p = SK.imageToWorld(it, q[0], q[1]);
    if (!samePt(SK.worldToImage(it, p), q) && !bad) bad = q;
  });
  check('image point round trip at turn ' + r.toFixed(3) + ' rad', bad === null, bad ? 'fails at ' + fmt(bad) : 'all points');
});

// ================================================================
// 7. Bounding boxes and lengths of items (boundsOf, itemBounds, itemsBounds, scale bar)
// ================================================================
check('boundsOf: the box of three points', sameBox(SK.boundsOf([[1, 2], [5, -1], [3, 7]]), { minx: 1, miny: -1, maxx: 5, maxy: 7 }));
check('boundsOf: no points give no box', SK.boundsOf([]) === null);
var stroke = { id: 's1', kind: 'stroke', t0: 0, w: 0.02, pts: [[1, 2, 0.5, 0], [5, -1, 0.5, 10], [3, 7, 0.2, 20]] };
check('itemBounds of a stroke is the box of its points', sameBox(SK.itemBounds(stroke, null), { minx: 1, miny: -1, maxx: 5, maxy: 7 }), fmt(SK.itemBounds(stroke, null)));
check('itemBounds of an unturned image is its box', sameBox(SK.itemBounds(img, null), { minx: 10, miny: 20, maxx: 14, maxy: 22 }), fmt(SK.itemBounds(img, null)));
check('itemBounds of an image turned 90 degrees is the box of its four corners', sameBox(SK.itemBounds(turned, null), { minx: 11, miny: 19, maxx: 13, maxy: 23 }), fmt(SK.itemBounds(turned, null)));
check('itemsBounds: the box that holds a stroke and an image', sameBox(SK.itemsBounds([stroke, img], null), { minx: 1, miny: -1, maxx: 14, maxy: 22 }), fmt(SK.itemsBounds([stroke, img], null)));
check('itemsBounds: no items give no box', SK.itemsBounds([], null) === null);
var sb = { minx: 1, miny: -1, maxx: 5, maxy: 7 };
var sA = toScreen({ x: 0, y: 0, z: 35 }, [sb.minx, sb.miny]), sZ = toScreen({ x: 0, y: 0, z: 35 }, [sb.maxx, sb.maxy]);
check('the stroke box on screen at 35 px per inch is 140 px wide and 280 px tall', samePt(sA, [35, -35]) && samePt(sZ, [175, 245]) && near(sZ[0] - sA[0], 140) && near(sZ[1] - sA[1], 280), fmt([sA, sZ]));
[10, 35, 140].forEach(function (z) {
  var p = toScreen({ x: 0, y: 0, z: z }, [0, 0]), q = toScreen({ x: 0, y: 0, z: z }, [3, 4]);
  var len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  check('a 5 inch length is ' + 5 * z + ' px at ' + z + ' px per inch', near(len, 5 * z), 'got ' + len);
});
var fit = SK.fitView({ minx: 0, miny: 0, maxx: 10, maxy: 5 }, 400, 300, 20);
check('fitView: the box fits with a 20 px margin at 36 px per inch', fit && near(fit.z, 36) && near(fit.x, -5 / 9) && near(fit.y, -5 / 3), fmt(fit));
check('fitView: the box corners land on the margins (20, 60) and (380, 240)', fit && samePt(toScreen(fit, [0, 0]), [20, 60]) && samePt(toScreen(fit, [10, 5]), [380, 240]));
var fitMax = SK.fitView({ minx: 0, miny: 0, maxx: 10, maxy: 5 }, 400, 300, 20, 10);
check('fitView: a maximum zoom of 10 is respected and the box is centred at (200, 150)', fitMax && near(fitMax.z, 10) && samePt(toScreen(fitMax, [5, 2.5]), [200, 150]), fmt(fitMax));
check('fitView: no bounds give no view', SK.fitView(null, 400, 300, 20) === null);
var bar = SK.scaleBarChoice(10, 1000);
check('scale bar at 10 px per inch on a 1000 px screen is 36 inches, 360 px, labelled 3\'', bar && bar.inches === 36 && near(bar.px, 360) && bar.label === "3'", fmt(bar));
var bar1 = SK.scaleBarChoice(1, 1000);
check('scale bar at 1 px per inch is 384 inches, labelled 32\'', bar1 && bar1.inches === 384 && near(bar1.px, 384) && bar1.label === "32'", fmt(bar1));
check('scale bar needs a positive zoom', SK.scaleBarChoice(0, 1000) === null && SK.scaleBarChoice(-3, 1000) === null);
check('scale labels: 1 1/2", 12", 1\'-6", 3\'', SK.formatScaleLabel(1.5) === '1\u00bd"' && SK.formatScaleLabel(12) === '12"' && SK.formatScaleLabel(18) === "1'-6\"" && SK.formatScaleLabel(36) === "3'");

// ================================================================
console.log(failures ? failures + ' of ' + total + ' checks failed' : 'all ' + total + ' coordinate checks passed');
process.exitCode = failures ? 1 : 0;
