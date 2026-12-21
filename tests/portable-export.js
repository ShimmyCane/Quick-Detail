// QD-PORT-003: the portable document export (sketch/portable.js). Node tests, no browser. Run from the project folder:
//   node tests/portable-export.js
// Drawing only: pictures are left out and reported through opts.skipped; recordings (takes) are never written.
// Exit 0 means every check passed.
'use strict';
var fs = require('fs');
var path = require('path');
require('../sketch/core.js');
require('../sketch/units.js');
require('../sketch/hatch.js');
require('../sketch/annot.js');
require('../sketch/author.js');
require('../sketch/portable.js');
var SK = globalThis.SK;
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

// A walk over the whole object tree: returns the path of the first undefined or function found, or null.
function findBad(v, where) {
  if (v === undefined) return where || '(root)';
  if (typeof v === 'function') return where;
  if (v === null || typeof v !== 'object') return null;
  var keys = Object.keys(v);
  for (var i = 0; i < keys.length; i++) {
    var bad = findBad(v[keys[i]], (where || '') + '.' + keys[i]);
    if (bad) return bad;
  }
  return null;
}

// Exact equality of two JSON-able values (numbers compared with ===).
function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

// ---- a realistic detail: the authored example, with its own id, rating and fire rating ----
var example = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'docs', 'examples', 'window-sill-concrete-12in.json'), 'utf8'));
var d = SK.authorDetail(example);
d.id = 'd42';
d.parentId = null;
d.created = 1700000000000;
d.modified = 1700000123000;
d.rating = 4;
d.fireRating = '2hr';
d.tags = ['wall', 'concrete'];
var factor = SK.scaleOf(d.scale).factor;

// ---- add the kinds the example may not carry: a picture (left out of the file), a block, a note with a set size, a dim with a size ----
var jpegPayload = 'QUJDREVGRw==';   // base64 of "ABCDEFG", stands in for JPEG bytes
d.items.push({ id: 'i900', kind: 'image', src: 'data:image/jpeg;base64,' + jpegPayload, name: 'photo', at: [1.5, -2.25], w: 6, h: 4, noPrint: true, extra: { keep: true } });
d.items.push({ id: 'b901', kind: 'block', sourceId: 'd7', at: [0.5, 0.5], k: 1, opacity: 0.4, print: false });
d.items.push({ id: 'n902', kind: 'note', text: 'Sized note', at: [3, 4], width: 2.5, height: null, size: 2 * 3 / 32, justify: 'auto',
  leaders: [{ id: 'l1', tip: [1.25, 5.5], bends: [], arrow: 'filled' }] });
d.items.push({ id: 'm903', kind: 'dim', mode: 'ortho', p1: [0, 0], p2: [12, 0], at: [6, -1], orient: 'h', text: null, size: 3 / 32, end: 'tick', roundTo: null });
d.items[0].futureItemField = { note: 'written by a later version' };
d.items.find(function (it) { return it.id === 'b901'; }).extra = { keep: true };
d.futureTopField = 'kept';
d.cloudSeen = 1700000100000;
d.schema = 'quick-detail/detail-1';

var before = JSON.stringify(d);
var skipped = [];
var p = SK.portable.toJSON(d, { skipped: skipped });
check('the input detail is not changed', JSON.stringify(d) === before);
check('the picture is left out and reported once, with its id and kind', skipped.length === 1 && skipped[0].id === 'i900' && skipped[0].kind === 'image', JSON.stringify(skipped));
check('the export works with no options too', JSON.stringify(SK.portable.toJSON(d)) === JSON.stringify(p));

// ---- schema stamp and units ----
check('schema stamp is quick-detail/portable-1', p.schema === 'quick-detail/portable-1', 'schema=' + p.schema);
check('the stamp is the one the code exports', SK.PORTABLE_SCHEMA === 'quick-detail/portable-1');
check('lengths are declared as real inches', p.units && p.units.length === 'in');
check('scale carries its key and the real-inch factor', p.scale.key === d.scale && p.scale.factor === factor, 'factor=' + p.scale.factor);

// ---- detail metadata ----
check('name, id and tags are copied', p.name === d.name && p.id === 'd42' && same(p.tags, ['wall', 'concrete']));
check('rating, fireRating, created and modified keep their values', p.rating === 4 && p.fireRating === '2hr' && p.created === 1700000000000 && p.modified === 1700000123000);
var unrated = SK.portable.toJSON(Object.assign({}, d, { rating: null, fireRating: undefined }));
check('an unrated detail writes rating and fireRating as null', unrated.rating === null && unrated.fireRating === null);
var bare = SK.portable.toJSON({ name: 'bare', scale: d.scale, items: [] });
check('missing created, modified and tags give null (and an empty tag list)', bare.created === null && bare.modified === null && same(bare.tags, []) && bare.rating === null);
check('lane: a main line has parentId null and fork null', p.lane.parentId === null && p.lane.fork === null);
var branch = SK.portable.toJSON(Object.assign({}, d, { parentId: 'd7', fork: { step: 3 } }));
check('lane: a branch keeps its parent and fork step', branch.lane.parentId === 'd7' && branch.lane.fork.step === 3);

// ---- every item present, in order, with its id and kind ----
var drawn = d.items.filter(function (it) { return it.kind !== 'image'; });
check('one entry per sheet item, except the picture', p.items.length === drawn.length, p.items.length + ' of ' + drawn.length);
var allThere = drawn.every(function (it, i) { return p.items[i] && p.items[i].id === it.id && p.items[i].kind === it.kind; });
check('every non-picture item id and kind is present in drawing order', allThere);
var kinds = {};
p.items.forEach(function (it) { kinds[it.kind] = true; });
check('the five drawn kinds are carried (stroke, note, dim, hatch, block)', ['stroke', 'note', 'dim', 'hatch', 'block'].every(function (k) { return kinds[k]; }) && !kinds.image, Object.keys(kinds).join(','));

// ---- geometry numbers exact (real inches, copied, not screen pixels) ----
var stroke = d.items.filter(function (it) { return it.kind === 'stroke'; })[0];
var pStroke = p.items.filter(function (it) { return it.id === stroke.id; })[0];
check('a stroke keeps every point and its width exactly', same(pStroke.pts, stroke.pts) && pStroke.w === stroke.w, 'w=' + pStroke.w);
var hatch = d.items.filter(function (it) { return it.kind === 'hatch'; })[0];
var pHatch = p.items.filter(function (it) { return it.id === hatch.id; })[0];
check('a hatch keeps its polygon exactly', same(pHatch.pts, hatch.pts) && pHatch.pattern === hatch.pattern);
var pDim = p.items.filter(function (it) { return it.id === 'm903'; })[0];
check('an ortho dim keeps p1, p2 and at exactly', same(pDim.p1, [0, 0]) && same(pDim.p2, [12, 0]) && same(pDim.at, [6, -1]));
var pNote = p.items.filter(function (it) { return it.id === 'n902'; })[0];
check('a note keeps its at, width and leader tip exactly', same(pNote.at, [3, 4]) && pNote.width === 2.5 && same(pNote.leaders[0].tip, [1.25, 5.5]));
var pBlock = p.items.filter(function (it) { return it.id === 'b901'; })[0];
check('a block keeps its at, k and source id exactly', same(pBlock.at, [0.5, 0.5]) && pBlock.k === 1 && pBlock.sourceId === 'd7');

// ---- units: text heights in real inches ----
check('a note with size 2 paper text heights gives textHeight in real inches', pNote.textHeight === 2 * 3 / 32 * factor, 'textHeight=' + pNote.textHeight);
check('the paper size field is gone once converted', pNote.size === undefined && pDim.size === undefined);
check('a dim with size 3/32 gives 3/32 times the factor', pDim.textHeight === 3 / 32 * factor, 'textHeight=' + pDim.textHeight);
var noSize = SK.portable.toJSON({ name: 'n', scale: d.scale, items: [{ id: 'n1', kind: 'note', text: 'x', at: [0, 0], width: 1, leaders: [] }] });
check('a note with no size uses the paper default in real inches', noSize.items[0].textHeight === SK.PAPER.text * factor);

// ---- pictures: base64 only, when present ----
check('a picture writes no item at all', p.items.every(function (it) { return it.id !== 'i900'; }));
check('no picture data is written: no base64 payload, no data URL, no image field', JSON.stringify(p).indexOf(jpegPayload) < 0 && JSON.stringify(p).indexOf('data:image') < 0 && JSON.stringify(p).indexOf('"image"') < 0);

// ---- unknown fields kept ----
check('an unknown top-level field is kept', p.futureTopField === 'kept');
check('an unknown field on an item is kept', same(p.items[0].futureItemField, { note: 'written by a later version' }));
check('an unknown field inside an item is kept', same(p.items.filter(function (it) { return it.id === 'b901'; })[0].extra, { keep: true }));
check('storage-only fields (cloudSeen) are kept rather than lost', p.cloudSeen === 1700000100000);
check('the record storage stamp is replaced, not copied', d.schema === 'quick-detail/detail-1' && p.schema === 'quick-detail/portable-1' && JSON.stringify(p).indexOf('quick-detail/detail-1') < 0);

// ---- recordings are never written (Portable files hold the drawing only) ----
var take = {
  id: 'r1', created: 1000, duration: 5000, scale: d.scale, base: [],
  speech: [{ t: 100, text: 'concrete wall twelve inch' }],
  voice: [[0, 4000]],
  events: [{ t: 0, type: 'put', item: d.items[0], anim: false }]
};
var withTakes = SK.portable.toJSON(d, { takes: [take] });
check('even when takes are passed, no takes field is written', withTakes.takes === undefined && p.takes === undefined);
check('the takes do not change the rest of the document', JSON.stringify(withTakes) === JSON.stringify(p));

// ---- no undefined or function anywhere ----
check('no undefined or function values in the document', findBad(p) === null, findBad(p) || '');
check('no undefined or function values for a bare detail', findBad(bare) === null, findBad(bare) || '');

// ---- JSON round trip ----
var text = JSON.stringify(p);
check('it round-trips through JSON.parse and JSON.stringify unchanged', JSON.stringify(JSON.parse(text)) === text);
var back = JSON.parse(text);
check('the parsed object is deep-equal to the original', same(back, JSON.parse(JSON.stringify(p))));

console.log('');
console.log(failures === 0 ? 'All portable export checks passed.' : failures + ' check(s) FAILED.');
process.exit(failures === 0 ? 0 : 1);
