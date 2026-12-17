// Node tests for drawing object creation: stroke, note, dimension, hatch and image.
// Run from the project folder:  node tests/object-creation.js
// Pure creation paths run here: sketch/author.js (a written spec becomes items) and sketch/parallel.js (items become a spec
// again). The drawing code in sketch/app/draft.js, sketch/app/tools.js and sketch/app/panels.js builds items in the browser;
// those are checked from their source text (section B) and listed as browser only in docs/tickets/QD-TEST-013.md.
'use strict';
var fs = require('fs');
var path = require('path');
require('../sketch/core.js');
require('../sketch/units.js');
require('../sketch/hatch.js');
require('../sketch/annot.js');
require('../sketch/author.js');
require('../sketch/parallel.js');
var SK = globalThis.SK;
var failures = 0, passes = 0, waits = 0;

function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (ok) passes++; else failures++;
}
// A WAIT is a check the app does not yet pass, where the fix would change the saved format or a product rule.
// The check stays in the file; it is reported as WAIT and does not count as a failure.
function wait(name, info) {
  console.log('WAIT ' + name + (info ? '  ' + info : ''));
  waits++;
}
function throws(fn, text) {
  try { fn(); return false; } catch (e) { return String(e.message).indexOf(text) >= 0; }
}
// Deep equality: numbers within 1e-9, and the same set of keys in every object (a missing key is a difference).
function eq(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-9;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every(function (v, i) { return eq(v, b[i]); });
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    var ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
    return ka.join() === kb.join() && ka.every(function (k) { return eq(a[k], b[k]); });
  }
  return a === b;
}
function near(a, b) { return Math.abs(a - b) < 1e-9; }
function show(v) { return JSON.stringify(v); }

var P = SK.PAPER.text;           // paper text height for notes and dimensions, 3/32 in
var F = SK.scaleOf('3"=1\'-0"').factor;

// ---- A. Creation from a written spec (sketch/author.js) ----

check('the 3"=1\'-0" scale factor is 4', F === 4, 'factor=' + F);

var spec = {
  name: 'Creation check',
  scale: '3"=1\'-0"',
  tags: ['window', 'sill'],
  items: [
    { kind: 'line', pts: [[0, 0], [4, 0], [4, 3]], weight: 'w3', pen: 'red' },
    { kind: 'rect', x: 1, y: 2, w: 5, h: 6, weight: 'w1' },
    { kind: 'hatch', pattern: 'concrete', pts: [[0, 0], [10, 0], [10, 5], [0, 5]], outline: false, pen: 'blue' },
    { kind: 'note', text: 'WOOD SILL', at: [2, 3], width: 12, tip: [4, 5], arrow: 'open', pen: 'green' },
    { kind: 'note', text: 'TWO TIPS', at: [0, 0], width: 8, tips: [[1, 1], [2, 2]] },
    { kind: 'dim', mode: 'ortho', p1: [0, 0], p2: [12, 0], at: [6, -2] },
    { kind: 'dim', mode: 'aligned', p1: [0, 0], p2: [3, 4], at: [5, 5], end: 'arrow' },
    { kind: 'hatch', pattern: 'wood1', pts: [[20, 0], [24, 0], [24, 4]] }
  ]
};
var d = SK.authorDetail(spec);
var items = d.items;

check('the detail keeps its name, scale and tags', d.name === 'Creation check' && d.scale === '3"=1\'-0"' && d.tags.join() === 'window,sill', show([d.name, d.scale, d.tags]));
check('one item per spec entry, in order', items.length === 8 && items.map(function (it) { return it.kind; }).join() === 'stroke,stroke,hatch,note,note,dim,dim,hatch', items.map(function (it) { return it.kind; }).join());

// Stroke: the points, doubled at interior corners for smoothing, and the weight (paper weight times the scale factor).
var expStroke1 = { id: 'j1', kind: 'stroke', t0: 0, w: 0.14, c: 'red', pts: [[0, 0, 0.5, 0], [4, 0, 0.5, 0], [4, 0, 0.5, 0], [4, 3, 0.5, 0]] };
check('a line becomes a stroke with its points and weight w3 (0.035 x 4)', eq(items[0], expStroke1), show(items[0]));

// Rect: the four corners plus the closing point, interior corners doubled.
var expStroke2 = { id: 'j2', kind: 'stroke', t0: 0, w: 0.04, c: 'ink', pts: [[1, 2, 0.5, 0], [6, 2, 0.5, 0], [6, 2, 0.5, 0], [6, 8, 0.5, 0], [6, 8, 0.5, 0], [1, 8, 0.5, 0], [1, 8, 0.5, 0], [1, 2, 0.5, 0]] };
check('a rect becomes a closed stroke with weight w1 (0.01 x 4) and default ink', eq(items[1], expStroke2), show(items[1]));

// Hatch: pattern, outline and pen kept; the outline flag given as false stays false.
var expHatch3 = { id: 'j3', kind: 'hatch', pattern: 'concrete', pts: [[0, 0], [10, 0], [10, 5], [0, 5]], outline: false, c: 'blue' };
check('a hatch keeps its pattern, its outline (false) and its pen', eq(items[2], expHatch3), show(items[2]));
var expHatch8 = { id: 'j8', kind: 'hatch', pattern: 'wood1', pts: [[20, 0], [24, 0], [24, 4]], outline: true, c: 'ink' };
check('a hatch with no outline flag gets outline true and default ink', eq(items[7], expHatch8), show(items[7]));

// Note: text, box position, width, size and leader (tip, arrow, no bends).
var expNote4 = { id: 'j4', kind: 'note', text: 'WOOD SILL', c: 'green', at: [2, 3], width: 12, height: null, size: P, justify: 'auto',
  leaders: [{ id: 'j4l0', tip: [4, 5], bends: [], arrow: 'open' }] };
check('a note keeps its text, box position, width and its leader tip and arrow', eq(items[3], expNote4), show(items[3]));
var expNote5 = { id: 'j5', kind: 'note', text: 'TWO TIPS', c: 'ink', at: [0, 0], width: 8, height: null, size: P, justify: 'auto',
  leaders: [{ id: 'j5l0', tip: [1, 1], bends: [], arrow: 'filled' }, { id: 'j5l1', tip: [2, 2], bends: [], arrow: 'filled' }] };
check('a note with two tips keeps both leaders, arrow filled by default', eq(items[4], expNote5), show(items[4]));

// Dimensions: two points, mode, the line position, and the orientation read from the offset.
var expDim6 = { id: 'j6', kind: 'dim', mode: 'ortho', at: [6, -2], text: null, size: P, end: 'tick', roundTo: null, c: 'ink', p1: [0, 0], p2: [12, 0], orient: 'h' };
check('an ortho dim keeps its two points and mode, and reads horizontal from the offset', eq(items[5], expDim6), show(items[5]));
var expDim7 = { id: 'j7', kind: 'dim', mode: 'aligned', at: [5, 5], text: null, size: P, end: 'arrow', roundTo: null, c: 'ink', p1: [0, 0], p2: [3, 4] };
check('an aligned dim keeps its two points, mode and end, with no orientation', eq(items[6], expDim7), show(items[6]));
check('an ortho dim measures 12 inches, an aligned dim 5 inches (3-4-5)', SK.dimMeasure(items[5]) === 12 && SK.dimMeasure(items[6]) === 5, SK.dimMeasure(items[5]) + ' and ' + SK.dimMeasure(items[6]));

// Every item and leader has its own id.
var allIds = [];
items.forEach(function (it) {
  allIds.push(it.id);
  (it.leaders || []).forEach(function (l) { allIds.push(l.id); });
});
check('every item and leader id is unique (' + allIds.length + ' ids)', allIds.every(function (v, i) { return allIds.indexOf(v) === i; }), allIds.join(' '));

// Weights: each paper weight times the scale factor.
var weightsOk = ['w1', 'w2', 'w3', 'w4'].every(function (k, i) {
  var w = SK.authorDetail({ name: 'W', items: [{ kind: 'line', pts: [[0, 0], [1, 0]], weight: k }] }).items[0].w;
  return near(w, [0.04, 0.08, 0.14, 0.24][i]);
});
check('weights w1 to w4 become 0.04, 0.08, 0.14, 0.24 at 3"=1\'-0"', weightsOk);

// Pens: a name, a hex colour and the default all become the item colour.
var penItems = SK.authorDetail({ name: 'P', items: [
  { kind: 'line', pts: [[0, 0], [1, 0]] },
  { kind: 'line', pts: [[0, 0], [1, 0]], pen: 'red' },
  { kind: 'line', pts: [[0, 0], [1, 0]], pen: '#A1B2C3' }
] }).items.map(function (it) { return it.c; });
check('pen default is ink, a name is kept, a hex colour is kept', penItems.join() === 'ink,red,#A1B2C3', penItems.join());

// Refusals that keep a bad item out of the detail.
var angR = SK.authorDetail({ name: 'A', items: [{ kind: 'dim', mode: 'angular', p1: [0, 0], p2: [1, 0], at: [0, 1] }] });
check('an angular dim is reported as a part that did not import (browser only, see section B)', angR.items.length === 0 && angR.skipped.length === 1 && /dim mode must be ortho or aligned/.test(angR.skipped[0].reason));
var hatchR = SK.authorDetail({ name: 'H', items: [{ kind: 'hatch', pattern: 'marble', pts: [[0, 0], [1, 0], [1, 1]] }] });
check('a hatch with an unknown pattern is reported as a part that did not import', hatchR.items.length === 0 && hatchR.skipped.length === 1 && /hatch pattern .* is unknown/.test(hatchR.skipped[0].reason));

// ---- A2. The parallel: items become a spec again, and the spec builds the same items ----

var par = SK.parallelOf(d, [], 0);
check('the parallel spec lists 8 entries, one per item (no angular dims here)', par.spec.items.length === 8, String(par.spec.items.length));
check('the parallel spec kinds are line, line, hatch, note, note, dim, dim, hatch',
  par.spec.items.map(function (s) { return s.kind; }).join() === 'line,line,hatch,note,note,dim,dim,hatch', par.spec.items.map(function (s) { return s.kind; }).join());

var again = SK.authorDetail(JSON.parse(JSON.stringify(par.spec)));
check('a spec from the parallel builds the same items (points, weights, notes, dims, hatches)', eq(again.items, items));
check('a stroke keeps its points and weight through the parallel', eq(again.items[0].pts, expStroke1.pts) && near(again.items[0].w, 0.14));
check('a note keeps its text, position and leader through the parallel', again.items[3].text === 'WOOD SILL' && eq(again.items[3].at, [2, 3]) && eq(again.items[3].leaders[0].tip, [4, 5]));
check('a dim keeps its two points and mode through the parallel', again.items[5].mode === 'ortho' && eq(again.items[5].p1, [0, 0]) && eq(again.items[5].p2, [12, 0]) && again.items[6].mode === 'aligned');

// DEC-003: a note or dim the user resized keeps its size through the parallel. The parallel spec writes text_scale on
// such an item, as a multiple of the paper text size. A default-size item writes no text_scale.
var sized = SK.authorDetail({ name: 'S', scale: '3"=1\'-0"', text_scale: { note: 2, dim: 1.5 }, items: [
  { kind: 'note', text: 'BIG', at: [0, 0], width: 10, tip: [1, 1] },
  { kind: 'dim', mode: 'ortho', p1: [0, 0], p2: [10, 0], at: [5, -2] }
] });
var sizedSpec = SK.parallelOf(sized, [], 0).spec.items;
check('a note sized 2x writes text_scale 2 in the parallel spec', sizedSpec[0].text_scale === 2, show(sizedSpec[0]));
check('a dim sized 1.5x writes text_scale 1.5 in the parallel spec', sizedSpec[1].text_scale === 1.5, show(sizedSpec[1]));
var sizedAgain = SK.authorDetail(JSON.parse(JSON.stringify(SK.parallelOf(sized, [], 0).spec)));
check('a note sized 2x comes back at 2x through the parallel', near(sizedAgain.items[0].size, SK.PAPER.text * 2) && near(sizedAgain.items[0].size, sized.items[0].size),
  'size ' + sizedAgain.items[0].size.toFixed(6) + ' in');
check('a dim sized 1.5x comes back at 1.5x through the parallel', near(sizedAgain.items[1].size, SK.PAPER.text * 1.5) && near(sizedAgain.items[1].size, sized.items[1].size),
  'size ' + sizedAgain.items[1].size.toFixed(6) + ' in');
check('a default-size note and dim write no text_scale field (the spec stays as it was)',
  !('text_scale' in par.spec.items[3]) && !('text_scale' in par.spec.items[5]) && !('text_scale' in par.spec.items[6]));
check('a default-size note comes back at the paper size', near(again.items[3].size, P) && near(again.items[5].size, P));

// ---- B. Browser only: the creation code in sketch/app/*.js and sketch/app/tools.js (checked from the source text) ----
// Each entry is a line of source that builds the item. The check passes when the exact text is still in the file,
// so a reformat of one of these lines needs this list updated.
var root = path.join(__dirname, '..', 'sketch');
function src(rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); }
function has(file, text) { return src(file).indexOf(text) >= 0; }

check('[browser] a pen stroke is built with id, kind, t0, weight, colour and points (tools.js startStroke)',
  has('app/tools.js', "var it = { id: uid('s'), kind: 'stroke', t0: rel(e.timeStamp), w: weightWorld(), c: pen.color, pts: [] };"));
check('[browser] each stroke point is [x, y, pressure, time] (tools.js addPoint)',
  has('app/tools.js', "it.pts.push([r(w[0]), r(w[1]), r(e.pressure > 0 ? e.pressure : 0.5), Math.max(0, rel(e.timeStamp) - it.t0)]);"));
check('[browser] a note is built with id, empty text, box, size, justify and one filled leader (draft.js draftUp)',
  has('app/draft.js', "id: uid('n'), kind: 'note', text: '', c: pen.color,") &&
  has('app/draft.js', "width: width, height: null, size: SK.PAPER.text, justify: 'auto',") &&
  has('app/draft.js', "leaders: [{ id: uid('l'), tip: draft.tip, bends: [], arrow: 'filled' }]"));
check('[browser] a dimension is built with id, mode, text null, tick ends and the two points (draft.js buildDim)',
  has('app/draft.js', "var d = { id: uid('m'), kind: 'dim', mode: draft.mode, at: at, text: null, size: SK.PAPER.text, end: 'tick', roundTo: null, c: pen.color };") &&
  has('app/draft.js', 'd.p1 = p[0]; d.p2 = p[1];') &&
  has('app/draft.js', "if (draft.mode === 'ortho') d.orient = SK.orthoOrient(d.p1, d.p2, at);"));
check('[browser] a hatch is built with id, pattern, its polygon and outline flag (draft.js hatchUp)',
  has('app/draft.js', "commitPut({ id: uid('h'), kind: 'hatch', pattern: pen.hatch, pts: poly, outline: outline, c: pen.color }, null);"));
check('[browser] an image is built with id, source, name without extension, box and noPrint (panels.js addImage)',
  has('app/panels.js', "id: uid('i'), kind: 'image', src: cv.toDataURL('image/jpeg', 0.85), name: file.name.replace(/\\.[^.]+$/, ''),") &&
  has('app/panels.js', "at: [mid[0] - w / 2, mid[1] - h / 2], w: w, h: h, noPrint: true"));

console.log('');
console.log(failures ? failures + ' failed, ' + passes + ' passed, ' + waits + ' WAIT' : 'all ' + passes + ' object creation checks passed' + (waits ? ', ' + waits + ' WAIT' : ''));
process.exit(failures ? 1 : 0);
