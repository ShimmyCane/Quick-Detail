// Geometry: hit testing and bounds of drawn items, and the rule that picks items in a box.
// Run from the project folder:  node tests/geometry.js
//
// The real files sketch/core.js, units.js, hatch.js, annot.js and blocks.js run in one vm context. The two
// functions the box select uses, boundsOf and finishMarquee, are read from sketch/app/selection.js and run in the
// same context with stubs for the page. The text width is a stub: each character is half the text height wide.
// SK.measure (the page's canvas) is not loaded. Every expected number is worked out by hand from the formulas in
// the source. Nothing is written to disk and no browser is started.
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var failures = 0, passes = 0;
function check(name, ok, info) {
  if (ok) passes++; else failures++;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
}
function eq(a, b) { return Math.abs(a - b) < 1e-9; }
// A bounds box as [minx, miny, maxx, maxy], to 1e-9.
function boxIs(b, want) { return !!b && eq(b.minx, want[0]) && eq(b.miny, want[1]) && eq(b.maxx, want[2]) && eq(b.maxy, want[3]); }
function boxText(b) { return b ? [b.minx, b.miny, b.maxx, b.maxy].map(function (v) { return v.toFixed(5); }).join(', ') : 'null'; }
// Is point p inside box b (edges included)?
function inBox(b, p) { return p[0] >= b.minx - 1e-9 && p[0] <= b.maxx + 1e-9 && p[1] >= b.miny - 1e-9 && p[1] <= b.maxy + 1e-9; }

// ---- Load the real sketch files in one context ----
var sketchDir = path.join(__dirname, '..', 'sketch');
var ctx = vm.createContext({});
ctx.window = ctx;
ctx.SK = {};
['core.js', 'units.js', 'hatch.js', 'annot.js', 'blocks.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(sketchDir, f), 'utf8'), ctx, { filename: f });
});
var SK = ctx.SK;

// Text width stub. Each character is half the text height wide, so a label's box is easy to work out.
function measure(text, size) { return String(text).length * size * 0.5; }
// Annotation context at 1 inch on paper per inch in the world, no caps.
var ac = { factor: 1, caps: false, roundTo: 1 / 16, measure: measure };

function hit(item, p, tol) { return SK.hitItem(item, p, tol, ac); }

// ---- 1. Hit test: strokes ----
// Rule (annot.js hitItem, stroke): a point hits when its distance to the polyline is at most tol + w / 2.
var stroke = { id: 's1', kind: 'stroke', w: 0.02, pts: [[0, 0], [10, 0]] };   // tol 0.1 gives a limit of 0.11
check('stroke: a point 0.105 off the line is a hit (tol 0.1 plus half the 0.02 width)', hit(stroke, [5, 0.105], 0.1));
check('stroke: a point 0.115 off the line misses (over 0.11)', !hit(stroke, [5, 0.115], 0.1));
check('stroke: a point 0.5 off the line misses', !hit(stroke, [5, 0.5], 0.1));
check('stroke: a far point misses', !hit(stroke, [50, 50], 0.1));
check('stroke: a point 0.09 past the end is a hit', hit(stroke, [10.09, 0], 0.1));
check('stroke: a point 0.2 past the end misses', !hit(stroke, [10.2, 0], 0.1));

var thin = { id: 's2', kind: 'stroke', pts: [[0, 0], [10, 0]] };   // no width: tol alone
check('stroke with no width: 0.095 off is a hit at tol 0.1', hit(thin, [5, 0.095], 0.1));
check('stroke with no width: 0.105 off misses at tol 0.1', !hit(thin, [5, 0.105], 0.1));
check('stroke: a larger tol takes a point that a smaller tol missed', hit(thin, [5, 0.105], 0.2) && !hit(thin, [5, 0.105], 0.1));

var bent = { id: 's3', kind: 'stroke', pts: [[0, 0], [10, 0], [10, 10]] };
check('stroke: a point 0.05 from the second leg is a hit', hit(bent, [9.95, 5], 0.1));
check('stroke: the inside corner of a bent stroke misses when far', !hit(bent, [5, 5], 0.1));

var dotStroke = { id: 's4', kind: 'stroke', pts: [[2, 2]] };   // one point: a round target of radius tol
check('single-point stroke: 0.05 away is a hit at tol 0.1', hit(dotStroke, [2.05, 2], 0.1));
check('single-point stroke: 0.2 away misses at tol 0.1', !hit(dotStroke, [2.2, 2], 0.1));

// ---- 2. Hit test: notes (a box, and leaders) ----
// Rule (annot.js hitItem, note): a point inside the note box grown by tol is a hit.
var note = { id: 'n1', kind: 'note', text: 'HELLO', at: [2, 2], width: 4, height: 1, justify: 'left', leaders: [] };
// The box is x 2 to 6 and y 2 to 3 (height 1, which is above one line).
check('note: a point inside the box is a hit', hit(note, [4, 2.5], 0.1));
check('note: 0.05 past the right edge is a hit (tol 0.1)', hit(note, [6.05, 2.5], 0.1));
check('note: 0.2 past the right edge misses', !hit(note, [6.2, 2.5], 0.1));
check('note: 0.05 above the top edge is a hit', hit(note, [4, 1.95], 0.1));
check('note: 0.2 above the top edge misses', !hit(note, [4, 1.8], 0.1));
check('note: a far point misses', !hit(note, [20, 20], 0.1));

// A leader runs from its tip at (0, 0) to the box. Its arrow is 'none', so the leader is a plain line.
var noted = { id: 'n2', kind: 'note', text: 'HELLO', at: [2, 2], width: 4, height: 1, justify: 'left',
  leaders: [{ id: 'l1', tip: [0, 0], arrow: 'none' }] };
check('note leader: a point 0.07 from the tip is a hit (tol 0.1)', hit(noted, [0.05, 0.05], 0.1));
check('note leader: a point 0.5 along the x axis from the tip misses', !hit(noted, [0.5, 0], 0.1));

// ---- 3. Hit test: dimensions ----
// The dimension is aligned, from (0, 0) to (4, 0), dragged to y = -1. Its text is 'X', so its box is known.
var dim = { id: 'd1', kind: 'dim', mode: 'aligned', p1: [0, 0], p2: [4, 0], at: [2, -1], end: 'none', text: 'X' };
// Its parts (annot.js dimLayout, end 'none'): a dimension line y = -1 from x 0 to 4, extension lines at x = 0 and
// x = 4 from y -0.0625 to -1.125, and the text box x 1.9766 to 2.0234, y -1.15625 to -1.03906.
check('dimension: a point on the dimension line is a hit', hit(dim, [2, -1], 0.1));
check('dimension: 0.06 off the dimension line is a hit at tol 0.1', hit(dim, [1, -1.06], 0.1));
check('dimension: 0.06 off the dimension line misses at tol 0.01', !hit(dim, [1, -1.06], 0.01));
check('dimension: a point 0.05 from an extension line is a hit', hit(dim, [-0.05, -0.5], 0.1));
check('dimension: a point 0.04 under the text box is a hit (the box counts with tol)', hit(dim, [2, -1.2], 0.1));
check('dimension: a far point misses', !hit(dim, [2, -1.4], 0.1));

// ---- 4. Hit test: hatches (a closed shape) ----
// Rule (annot.js hitItem, hatch): inside the outline, or within tol of it.
var sq = { id: 'h1', kind: 'hatch', pattern: 'steel', outline: false, pts: [[0, 0], [4, 0], [4, 4], [0, 4]] };
check('hatch: a point inside the square is a hit', hit(sq, [2, 2], 0.1));
check('hatch: a point inside, near an edge, is a hit', hit(sq, [0.05, 2], 0.1));
check('hatch: 0.05 outside the right edge is a hit (tol 0.1)', hit(sq, [4.05, 2], 0.1));
check('hatch: 0.05 outside the right edge misses at tol 0.01', !hit(sq, [4.05, 2], 0.01));
check('hatch: 0.2 outside the right edge misses', !hit(sq, [4.2, 2], 0.1));
check('hatch: a far point misses', !hit(sq, [-10, -10], 0.1));

// An L-shape, with a notch cut from the top right. The notch is outside the shape.
var lshape = { id: 'h2', kind: 'hatch', pattern: 'steel', outline: false, pts: [[0, 0], [4, 0], [4, 1], [1, 1], [1, 4], [0, 4]] };
check('hatch, L-shape: a point in the upright leg is a hit', hit(lshape, [0.5, 3], 0.1));
check('hatch, L-shape: a point in the foot is a hit', hit(lshape, [2, 0.5], 0.1));
check('hatch, L-shape: a point in the notch misses (2 from every edge)', !hit(lshape, [3, 3], 0.1));

// ---- 5. Hit test: images (a rectangle, and a turned one) ----
// Rule (annot.js hitItem, image): inside the rectangle grown by tol.
var pic = { id: 'i1', kind: 'image', src: 'data:,', at: [10, 5], w: 4, h: 2 };   // x 10 to 14, y 5 to 7
check('image: a point inside is a hit', hit(pic, [12, 6], 0.1));
check('image: 0.05 left of the left edge is a hit', hit(pic, [9.95, 6], 0.1));
check('image: 0.15 left of the left edge misses', !hit(pic, [9.85, 6], 0.1));
check('image: 0.05 below the bottom edge is a hit', hit(pic, [12, 7.05], 0.1));
check('image: 0.2 below the bottom edge misses', !hit(pic, [12, 7.2], 0.1));
check('image: a far point misses', !hit(pic, [0, 0], 0.1));

// Turned a quarter turn about its centre (12, 6): it now covers x 11 to 13 and y 4 to 8.
var turned = { id: 'i2', kind: 'image', src: 'data:,', at: [10, 5], w: 4, h: 2, rot: Math.PI / 2 };
check('turned image: a point inside the turned box is a hit', hit(turned, [12, 7.5], 0.1));
check('turned image: 1.05 right of the centre is a hit (the short side is 2, so 1 each way)', hit(turned, [13.05, 6], 0.1));
check('turned image: 2.5 right of the centre misses', !hit(turned, [14.5, 6], 0.1));

// ---- 6. Hit test: blocks ----
// A block whose source is not on this device is drawn as a placeholder box (blocks.js): from its position,
// 2.5 by 1.5 times its scale k. Here k is 2, so the box is x 1 to 6, y 1 to 4.
var missing = { id: 'b1', kind: 'block', sourceId: 'gone', at: [1, 1], k: 2 };
var srcDetail = { id: 'src', items: [{ id: 'x1', kind: 'stroke', w: 0, pts: [[0, 0], [1, 0]] }] };
function sourceOf(id) { return id === 'src' ? srcDetail : null; }
check('block, source missing: a point inside the placeholder is a hit', SK.blockHit(missing, [3, 2], 0.1, sourceOf, ac));
check('block, source missing: 0.05 past the placeholder edge is a hit', SK.blockHit(missing, [6.05, 2], 0.1, sourceOf, ac));
check('block, source missing: 0.2 past the placeholder edge misses', !SK.blockHit(missing, [6.2, 2], 0.1, sourceOf, ac));

// A block whose source is here: its stroke runs from (0, 0) to (1, 0), moved to (1, 1) and scaled by 2.
var present = { id: 'b2', kind: 'block', sourceId: 'src', at: [1, 1], k: 2 };
check('block, source here: a point 0.05 off the scaled stroke is a hit', SK.blockHit(present, [2, 1.05], 0.1, sourceOf, ac));
check('block, source here: a point 0.2 off the scaled stroke misses', !SK.blockHit(present, [2, 1.2], 0.1, sourceOf, ac));

// ---- 7. Bounds of each item kind ----
// Rule: itemBounds (annot.js). Strokes and hatches use their points. Images use their box. Notes and dimensions use
// their drawn parts (text corners, lines and leaders), and a note also its box.
check('bounds, stroke: its points', boxIs(SK.itemBounds(stroke, ac), [0, 0, 10, 0]), boxText(SK.itemBounds(stroke, ac)));
check('bounds, stroke: a bent stroke takes the full corner', boxIs(SK.itemBounds(bent, ac), [0, 0, 10, 10]));
check('bounds, hatch: its outline', boxIs(SK.itemBounds(sq, ac), [0, 0, 4, 4]));
check('bounds, hatch, L-shape: its outline', boxIs(SK.itemBounds(lshape, ac), [0, 0, 4, 4]));
check('bounds, image: its box', boxIs(SK.itemBounds(pic, ac), [10, 5, 14, 7]));
check('bounds, image turned a quarter: its turned box', boxIs(SK.itemBounds(turned, ac), [11, 4, 13, 8]), boxText(SK.itemBounds(turned, ac)));
check('bounds, note: its box', boxIs(SK.itemBounds(note, ac), [2, 2, 6, 3]), boxText(SK.itemBounds(note, ac)));
check('bounds, note with a leader: the leader tip at (0, 0) adds to the box', boxIs(SK.itemBounds(noted, ac), [0, 0, 6, 3]), boxText(SK.itemBounds(noted, ac)));
check('bounds, dimension: its line, extension lines and text', boxIs(SK.itemBounds(dim, ac), [0, -1.15625, 4, -0.0625]), boxText(SK.itemBounds(dim, ac)));
check('bounds, block with a missing source: the placeholder box', boxIs(SK.blockBounds(missing, sourceOf, ac), [1, 1, 6, 4]));
check('bounds, block with its source here: the source moved and scaled', boxIs(SK.blockBounds(present, sourceOf, ac), [1, 1, 3, 1]));

// ---- 8. Bounds of a group, and a point inside a box ----
check('bounds, group: a stroke and an image give one box', boxIs(SK.itemsBounds([stroke, pic], ac), [0, 0, 14, 7]));
check('bounds, group: a hatch and a dimension give one box', boxIs(SK.itemsBounds([sq, dim], ac), [0, -1.15625, 4, 4]));
check('bounds, group: no items give no box', SK.itemsBounds([], ac) === null);
check('bounds box: a point inside the note box is inside its bounds', inBox(SK.itemBounds(note, ac), [4, 2.5]));
check('bounds box: a point in the turned picture is inside its bounds', inBox(SK.itemBounds(turned, ac), [12, 7.5]));
check('bounds box: a point 1.5 right of the turned picture is outside its bounds', !inBox(SK.itemBounds(turned, ac), [14.5, 6]));

// ---- 9. The box-select rule (sketch/app/selection.js, finishMarquee) ----
// Dragged left to right, only the items wholly inside the box are picked. Dragged right to left, every item the
// box touches is picked, even partly. Edges count as inside and as touching. The bounds are the item's box. A stroke
// counts with its thickness (owner decision Q4, DEC-001): its bounds grow by half its width on every side, so its
// drawn outline is what must lie inside the box or touch it. A thin stroke (width 0) is the same as before.
var selSrc = fs.readFileSync(path.join(sketchDir, 'app', 'selection.js'), 'utf8');
// The source text of one top-level function, from its header to its closing brace.
function functionSource(src, name) {
  var start = src.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('no function ' + name + ' in selection.js');
  var i = src.indexOf('{', start), depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') { depth--; if (depth === 0) break; }
  }
  return src.slice(start, i + 1);
}
// Stubs for the page. finishMarquee reads detail and settings, and calls select, renderChips, redraw and $.
ctx.ac = function () { return ac; };
ctx.sourceOf = sourceOf;
ctx.settings = { underlay: true };
ctx.$ = function () { return { hidden: false }; };
ctx.select = function (id) { ctx.selected = id; };
ctx.renderChips = function () {};
ctx.redraw = function () {};
vm.runInContext(functionSource(selSrc, 'boundsOf'), ctx, { filename: 'selection.js' });
vm.runInContext(functionSource(selSrc, 'finishMarquee'), ctx, { filename: 'selection.js' });

// Runs the real finishMarquee on a list of items and returns what it picked.
function pick(items, a, b) {
  ctx.detail = { items: items };
  ctx.group = null;
  ctx.selected = undefined;
  ctx.finishMarquee(a, b);
  return { one: ctx.selected === undefined ? undefined : ctx.selected, group: ctx.group ? Array.from(ctx.group) : null };
}

var sA = { id: 'a', kind: 'stroke', w: 0, pts: [[1, 1], [2, 1]] };          // bounds x 1 to 2, y 1
var sB = { id: 'b', kind: 'stroke', w: 0, pts: [[5, 1], [9, 1]] };          // bounds x 5 to 9, y 1
var hB = { id: 'h', kind: 'hatch', pattern: 'steel', outline: false, pts: [[0, 3], [2, 3], [2, 5], [0, 5]] };  // x 0 to 2, y 3 to 5
var set = [sA, sB, hB];

var r1 = pick(set, [0.5, 0.5], [3, 2]);
check('box, left to right, round one stroke: only that stroke is picked', r1.one === 'a' && r1.group === null, JSON.stringify(r1));
var r2 = pick(set, [1.5, 3.5], [2.5, 6]);
check('box, left to right, covers part of the hatch: nothing is picked', r2.one === null && r2.group === null, JSON.stringify(r2));
var r3 = pick(set, [2.5, 3.5], [1.5, 6]);
check('box, right to left, touches part of the hatch: the hatch is picked', r3.one === 'h' && r3.group === null, JSON.stringify(r3));
var r4 = pick(set, [1.8, 4.5], [1.2, 3.8]);
check('box, right to left, sits inside the hatch: the hatch is picked', r4.one === 'h', JSON.stringify(r4));
var r5 = pick(set, [1.2, 3.8], [1.8, 4.5]);
check('box, left to right, sits inside the hatch but not around it: nothing is picked', r5.one === null && r5.group === null, JSON.stringify(r5));
var r6 = pick(set, [1, 0.5], [2, 1.5]);
check('box, left to right, edges exactly on the stroke bounds: the stroke is picked (inside)', r6.one === 'a', JSON.stringify(r6));
var r7 = pick(set, [3, 1], [2, 0.5]);
check('box, right to left, touching the stroke at its right edge: the stroke is picked', r7.one === 'a', JSON.stringify(r7));
var r8 = pick(set, [0, 0], [10, 2]);
check('box, left to right, around two strokes: both are picked as a group', r8.one === null && r8.group !== null && r8.group.join(',') === 'a,b', JSON.stringify(r8));
var diag = { id: 'd', kind: 'stroke', w: 0, pts: [[0, 0], [10, 10]] };
var r9 = pick([diag], [6, 2], [5, 1]);
check('box, right to left, on the bounding box of a diagonal but not on the line: the diagonal is picked', r9.one === 'd', JSON.stringify(r9));

// Thick strokes (DEC-001, Q4). The stroke runs from (1, 1) to (2, 1) and is 1 wide, so its outline is x 0.5 to 2.5 and y 0.5 to 1.5.
var thick = { id: 't', kind: 'stroke', w: 1, pts: [[1, 1], [2, 1]] };
var r10 = pick([thick], [0.5, 0.8], [3, 1.2]);
check('box, left to right, round the centre line of a thick stroke but not its outline: the stroke is NOT picked (Q4)', r10.one === null && r10.group === null, JSON.stringify(r10));
var r11 = pick([thick], [0.4, 0.4], [3, 1.6]);
check('box, left to right, round the whole outline of a thick stroke: the stroke is picked', r11.one === 't', JSON.stringify(r11));
var r12 = pick([thick], [0.5, 0.5], [2.5, 1.5]);
check('box, left to right, exactly on the outline of a thick stroke: the stroke is picked (edges inside)', r12.one === 't', JSON.stringify(r12));
var r13 = pick([thick], [3, 1.4], [0.5, 2]);
check('box, right to left, touching the outline of a thick stroke but not its centre line: the stroke is picked (Q4)', r13.one === 't', JSON.stringify(r13));
var r14 = pick([thick], [3, 1.6], [0.5, 2]);
check('box, right to left, short of the outline of a thick stroke: the stroke is not picked', r14.one === null && r14.group === null, JSON.stringify(r14));

console.log(failures ? failures + ' failed, ' + passes + ' passed' : 'all ' + passes + ' geometry checks passed');
process.exit(failures ? 1 : 0);
