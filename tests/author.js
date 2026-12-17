// Node tests for drawing from JSON. Run from the project folder:  node tests/author.js
'use strict';
var fs = require('fs');
var path = require('path');
require('../sketch/core.js');
require('../sketch/units.js');
require('../sketch/hatch.js');
require('../sketch/annot.js');
require('../sketch/author.js');
var SK = globalThis.SK;
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function throws(fn, text) {
  try { fn(); return false; } catch (e) { return String(e.message).indexOf(text) >= 0; }
}
// True when a result skipped exactly one part, at this position, and its reason contains the text.
function onlySkipped(made, index, text) {
  return made.skipped.length === 1 && made.skipped[0].index === index && made.skipped[0].reason.indexOf(text) >= 0;
}

var example = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'examples', 'window-sill-concrete-12in.json'), 'utf8'));
var d = SK.authorDetail(example);

check('example builds a named detail', d.name === 'Interior window sill, 12in concrete wall', d.name);
check('example keeps its scale and tags', d.scale === '3"=1\'-0"' && d.tags.join() === 'window,wall');
check('one item per spec entry', d.items.length === example.items.length, d.items.length + ' items');

var ids = d.items.map(function (it) { return it.id; });
check('ids are unique', ids.filter(function (v, i) { return ids.indexOf(v) === i; }).length === ids.length);

// Text sizes from the spec: text_scale as a number, and by class.
var P = SK.PAPER.text;
var sized = SK.authorDetail({ name: 'Sizes', scale: '1/4"=1\'-0"', items: [
  { kind: 'note', text: 'plain', at: [0, 0], width: 40, tip: [1, 1] },
  { kind: 'note', text: 'Title', at: [0, 0], width: 40, tip: [1, 1], text_class: 'title' },
  { kind: 'note', text: 'Small', at: [0, 0], width: 40, tip: [1, 1], text_class: 'small' },
  { kind: 'dim', mode: 'ortho', p1: [0, 0], p2: [10, 0], at: [5, -2] }
], text_scale: { title: 6, note: 4, small: 3.5, dim: 3.5 } });
check('no text_scale keeps paper text', Math.abs(d.items.filter(function (it) { return it.kind === 'note'; })[0].size - P) < 1e-9);
check('note class sets its size', Math.abs(sized.items[0].size - P * 4) < 1e-9, sized.items[0].size);
check('title class sets its size', Math.abs(sized.items[1].size - P * 6) < 1e-9, sized.items[1].size);
check('small class sets its size', Math.abs(sized.items[2].size - P * 3.5) < 1e-9, sized.items[2].size);
check('dim takes the dim size', Math.abs(sized.items[3].size - P * 3.5) < 1e-9, sized.items[3].size);
var numeric = SK.authorDetail({ name: 'N', scale: '1/4"=1\'-0"', text_scale: 2, items: [
  { kind: 'note', text: 'two', at: [0, 0], width: 20, tip: [1, 1] } ] });
check('a number sets every note', Math.abs(numeric.items[0].size - P * 2) < 1e-9);
check('unknown text_class is skipped, saying so', onlySkipped(SK.authorDetail({ name: 'X', items: [
  { kind: 'note', text: 'x', at: [0, 0], width: 20, tip: [1, 1], text_class: 'huge' } ], text_scale: { note: 4 } }), 1, 'unknown text_class'));
check('non-positive text_scale is skipped, saying so', onlySkipped(SK.authorDetail({ name: 'X', items: [
  { kind: 'note', text: 'x', at: [0, 0], width: 20, tip: [1, 1] } ], text_scale: -1 }), 1, 'positive'));

var stroke = d.items.filter(function (it) { return it.kind === 'stroke'; });
check('lines and rects become strokes', stroke.length === 3, stroke.length + ' strokes');
check('a rect stroke lists its interior corners twice and has a world weight', stroke[0].pts.length === 8 && stroke[0].w === SK.WEIGHTS.w3 * 4, 'pts=' + stroke[0].pts.length + ' w=' + stroke[0].w);
check('a rect closes on its first point', JSON.stringify(stroke[0].pts[0].slice(0, 2)) === JSON.stringify(stroke[0].pts[7].slice(0, 2)));

var hatches = d.items.filter(function (it) { return it.kind === 'hatch'; });
check('hatch keeps its pattern and outline', hatches[0].pattern === 'concrete' && hatches[0].outline === true);

var notes = d.items.filter(function (it) { return it.kind === 'note'; });
check('notes get a leader and a size', notes.length === 4 && notes[0].leaders.length === 1 && notes[0].size === SK.PAPER.text);
check('note arrow defaults to filled', notes[0].leaders[0].arrow === 'filled');

var dims = d.items.filter(function (it) { return it.kind === 'dim'; });
check('ortho dims read orientation from the offset', dims[0].orient === 'h' && dims[1].orient === 'v', dims[0].orient + ' ' + dims[1].orient);
check('a dim measures to 12 inches', SK.dimMeasure(dims[0]) === 12, String(SK.dimMeasure(dims[0])));
check('the wall dim reads 1\'-0"', SK.dimText(dims[0], { roundTo: 1 / 16 }) === '1\'-0"', SK.dimText(dims[0], { roundTo: 1 / 16 }));

check('default scale is 3"=1\'-0"', SK.authorDetail({ items: [{ kind: 'line', pts: [[0, 0], [1, 0]] }] }).scale === SK.DEFAULT_SCALE);
check('scale factor changes the stroke weight', SK.authorDetail({ scale: '1"=1\'-0"', items: [{ kind: 'line', pts: [[0, 0], [1, 0]], weight: 'w2' }] }).items[0].w === SK.WEIGHTS.w2 * 12);

check('refuses no items', throws(function () { SK.authorDetail({ items: [] }); }, 'non-empty'));
check('skips an unknown kind, saying so', onlySkipped(SK.authorDetail({ items: [{ kind: 'circle' }] }), 1, "unknown kind 'circle'"));
check('skips an unknown pen', onlySkipped(SK.authorDetail({ items: [{ kind: 'line', pts: [[0, 0], [1, 0]], pen: 'chartreuse' }] }), 1, 'pen "chartreuse" is unknown'));
check('skips an unknown hatch', onlySkipped(SK.authorDetail({ items: [{ kind: 'hatch', pattern: 'marble', pts: [[0, 0], [1, 0], [1, 1]] }] }), 1, 'hatch pattern "marble" is unknown'));
check('skips a note with no tip', onlySkipped(SK.authorDetail({ items: [{ kind: 'note', text: 'x', at: [0, 0], width: 4 }] }), 1, 'needs a tip'));
check('skips a rect with no size', onlySkipped(SK.authorDetail({ items: [{ kind: 'rect', x: 0, y: 0, w: 0, h: 2 }] }), 1, 'positive w and h'));
check('names the position of the item that is wrong', onlySkipped(SK.authorDetail({ items: [{ kind: 'line', pts: [[0, 0], [1, 0]] }, { kind: 'line', pts: [[0]] }] }), 2, 'needs at least 2 points'));

// ---- partial import: each item on its own ----
var valid = SK.authorDetail(example);
check('a valid spec gives no skipped parts', valid.skipped.length === 0 && Array.isArray(valid.skipped));
check('a valid spec keeps every item, ids j1 to jN by position', valid.items.length === example.items.length && valid.items.every(function (it, i) { return it.id === 'j' + (i + 1); }));

var middle = SK.authorDetail({ name: 'Middle', items: [
  { kind: 'line', pts: [[0, 0], [1, 0]] },
  { kind: 'circle' },
  { kind: 'rect', x: 0, y: 0, w: 2, h: 2 } ] });
check('one bad item in the middle: the good items stay, in order', middle.items.map(function (it) { return it.id; }).join() === 'j1,j3' && middle.items[0].kind === 'stroke' && middle.items[1].kind === 'stroke', middle.items.map(function (it) { return it.id; }).join());
check('one bad item in the middle: exactly that part is reported, by index', middle.skipped.length === 1 && middle.skipped[0].index === 2, JSON.stringify(middle.skipped));
check('one bad item in the middle: the reason says what is wrong', onlySkipped(middle, 2, "unknown kind 'circle' (use line, rect, hatch, note or dim)."));

var allBad = SK.authorDetail({ name: 'Bad', items: [{ kind: 'circle' }, { kind: 'stroke' }, 7] });
check('only bad items: no items come out', allBad.items.length === 0);
check('only bad items: every one is reported, by index', allBad.skipped.map(function (s) { return s.index; }).join() === '1,2,3', JSON.stringify(allBad.skipped));
check('a part that is not an object is reported as such', allBad.skipped[2].index === 3 && allBad.skipped[2].reason.indexOf('it is not an object') === 0);

var parallel2 = { schema: 'quick-detail/parallel-2', spec: example };
check('a parallel with another schema is refused, and the message names the schema', throws(function () { SK.authorDetail(parallel2); }, 'quick-detail/parallel-2'));

// The paste box text, read from the source (panels.js needs the page, so it is not run here).
var panelsSrc = fs.readFileSync(path.join(__dirname, '..', 'sketch', 'app', 'panels.js'), 'utf8');
check('the partial-import message is exactly as set', panelsSrc.indexOf("'Some parts did not import correctly. Please review and redraw if needed.'") >= 0);
check('the nothing-imported message is exactly as set', panelsSrc.indexOf("'Nothing could be imported. Check the drawing as JSON, or redraw it.'") >= 0);
check('each skipped part is one line: "Part N: reason"', panelsSrc.indexOf("'Part ' + s.index + ': ' + s.reason") >= 0);

console.log(failures ? failures + ' failed' : 'all passed');
process.exit(failures ? 1 : 0);
