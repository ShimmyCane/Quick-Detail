// QD-PORT-004: JSON import with validation. SK.portable.fromJSON reads a portable detail file and checks it.
//   A valid file with each item kind imports; each kind of bad field gives an error with its path; huge numbers,
//   truncated JSON, wrong schema and empty input are refused; unknown fields are kept and reported as warnings;
//   item ids are replaced; the function never throws.
// Pure: no browser, no storage. Run from the project folder:  node tests/portable-import.js
'use strict';
require('../sketch/core.js');
require('../sketch/units.js');
require('../sketch/portable-import.js');
var SK = globalThis.SK;
var failures = 0;
var count = 0;
function check(name, ok, info) {
  count++;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

var SCALE = '3"=1\'-0"';
var SCHEMA = 'quick-detail/portable-1';

// A file with one valid item of each kind.
function sampleItems() {
  return [
    { id: 'x1', kind: 'stroke', c: 'red', w: 0.04, pts: [[0, 0, 0.5, 0], [1, 0]], t0: 0 },
    { id: 'x2', kind: 'note', text: '12" concrete wall', at: [1, 2], width: 3, height: null, size: 0.09375, justify: 'auto',
      leaders: [{ id: 'l1', tip: [0.5, 0.5], bends: [], arrow: 'filled' }] },
    { id: 'x3', kind: 'dim', mode: 'ortho', p1: [0, 0], p2: [12, 0], at: [6, -1], orient: 'h', text: null, size: 0.09375, end: 'tick', roundTo: null },
    { id: 'x4', kind: 'hatch', pattern: 'wood1', pts: [[0, 0], [2, 0], [2, 2]], outline: true },
    { id: 'x5', kind: 'image', src: 'data:image/jpeg;base64,AAAA', name: 'photo', at: [0, 0], w: 4, h: 3, noPrint: true },
    { id: 'x6', kind: 'block', sourceId: 'd123', at: [0, 0], k: 1, opacity: 0.4, print: false }
  ];
}
function file(extra) {
  var base = { schema: SCHEMA, name: 'Window sill', scale: SCALE, tags: ['window'], items: [] };
  return Object.assign(base, extra || {});
}
function text(obj) { return JSON.stringify(obj); }
// Runs an import of a file with one item and returns the result.
function oneItem(item) { return SK.portable.fromJSON(text(file({ items: [item] }))); }
function hasError(res, path) { return !res.ok && res.errors.some(function (e) { return e.path === path; }); }
function errorAt(res, path) { return res.ok ? null : res.errors.filter(function (e) { return e.path === path; })[0]; }

// 1. A valid file with every kind imports.
var good = SK.portable.fromJSON(text(file({ items: sampleItems() })));
check('a valid file with all six item kinds imports', good.ok === true, good.ok ? '' : JSON.stringify(good.errors));
check('the valid file gives no warnings', good.ok && good.warnings.length === 0, good.ok ? 'warnings=' + good.warnings.length : '');
check('the imported detail keeps name, scale and tags', good.ok && good.detail.name === 'Window sill' && good.detail.scale === SCALE && good.detail.tags[0] === 'window');
check('the imported detail has all six items', good.ok && good.detail.items.length === 6);
check('the imported stroke keeps its width and points', good.ok && good.detail.items[0].w === 0.04 && good.detail.items[0].pts[1][0] === 1);
check('the imported note keeps its leader tip', good.ok && good.detail.items[1].leaders[0].tip[0] === 0.5 && good.detail.items[1].leaders[0].arrow === 'filled');
check('the schema field is not copied into the detail', good.ok && !('schema' in good.detail));

// 2. Ids are fresh.
check('every item gets a new id, not the id in the file', good.ok && good.detail.items.every(function (it, i) { return it.id && it.id !== sampleItems()[i].id; }));
check('item ids start with their kind prefix', good.ok && good.detail.items[0].id.charAt(0) === 's' && good.detail.items[1].id.charAt(0) === 'n' && good.detail.items[5].id.charAt(0) === 'b');
var ids = good.ok ? good.detail.items.map(function (it) { return it.id; }) : [];
check('item ids are unique within the detail', ids.length === new Set(ids).size);
var two = SK.portable.fromJSON(text(file({ items: [sampleItems()[0], sampleItems()[0]] })));
check('two items with the same id in the file get two different ids', two.ok && two.detail.items[0].id !== two.detail.items[1].id);
var again = SK.portable.fromJSON(text(file({ items: sampleItems() })));
check('importing the same file twice gives different ids', again.ok && good.ok && again.detail.items[0].id !== good.detail.items[0].id);
check('leaders get fresh ids too', good.ok && good.detail.items[1].leaders[0].id && good.detail.items[1].leaders[0].id !== 'l1');

// 3. Empty and non-text input.
var empty = SK.portable.fromJSON('');
check('empty input is refused with a clear error', !empty.ok && empty.errors[0].reason === 'the file is empty');
check('whitespace-only input is refused', !SK.portable.fromJSON('   \n\t ').ok);
check('input that is not text is refused', !SK.portable.fromJSON(null).ok && !SK.portable.fromJSON(42).ok);
check('no input at all is refused without throwing', (function () { try { return !SK.portable.fromJSON().ok; } catch (e) { return false; } })());

// 4. Broken JSON.
var whole = text(file({ items: sampleItems() }));
var cut = SK.portable.fromJSON(whole.slice(0, Math.floor(whole.length / 2)));
check('truncated JSON is refused', !cut.ok && cut.errors[0].reason.indexOf('not valid JSON') >= 0);
check('JSON with trailing text is refused', !SK.portable.fromJSON(whole + ' trailing').ok);
check('NaN is refused (not valid JSON)', !SK.portable.fromJSON('{"schema":"' + SCHEMA + '","name":NaN}').ok);
check('a top-level array is refused', !SK.portable.fromJSON('[1,2]').ok && hasError(SK.portable.fromJSON('[1,2]'), ''));
check('a top-level null is refused', !SK.portable.fromJSON('null').ok);

// 5. Schema.
check('a file with no schema is refused at schema', hasError(SK.portable.fromJSON(text({ name: 'x', scale: SCALE, items: [] })), 'schema'));
var wrong = SK.portable.fromJSON(text(file({ schema: 'quick-detail/detail-1' })));
check('a detail-1 record is refused as the wrong schema', hasError(wrong, 'schema') && wrong.errors.length === 1);
check('a parallel file is refused as the wrong schema', hasError(SK.portable.fromJSON(text(file({ schema: 'quick-detail/parallel-1' }))), 'schema'));

// 6. Top-level fields.
check('a missing name is refused', hasError(SK.portable.fromJSON(text({ schema: SCHEMA, scale: SCALE, items: [] })), 'name'));
check('a name that is a number is refused', hasError(SK.portable.fromJSON(text(file({ name: 12 }))), 'name'));
check('an empty name is refused', hasError(SK.portable.fromJSON(text(file({ name: '  ' }))), 'name'));
check('an unknown scale is refused', hasError(SK.portable.fromJSON(text(file({ scale: '7"=1\'-0"' }))), 'scale'));
check('a missing scale is refused', hasError(SK.portable.fromJSON(text({ schema: SCHEMA, name: 'x', items: [] })), 'scale'));
check('a known scale is accepted', SK.portable.fromJSON(text(file({ scale: 'Full size' }))).ok === true);
check('tags that are not a list are refused', hasError(SK.portable.fromJSON(text(file({ tags: 'window' }))), 'tags'));
check('a tag that is a number is refused', hasError(SK.portable.fromJSON(text(file({ tags: ['ok', 5] }))), 'tags[1]'));
check('a missing items list is refused', hasError(SK.portable.fromJSON(text({ schema: SCHEMA, name: 'x', scale: SCALE })), 'items'));
check('items that is not a list is refused', hasError(SK.portable.fromJSON(text(file({ items: {} }))), 'items'));
check('rating 9 is refused', hasError(SK.portable.fromJSON(text(file({ rating: 9 }))), 'rating'));
check('rating 3 is accepted and kept', (function () { var r = SK.portable.fromJSON(text(file({ rating: 3 }))); return r.ok && r.detail.rating === 3; })());
check('a fire rating that is not a code is refused', hasError(SK.portable.fromJSON(text(file({ fireRating: '5hr' }))), 'fireRating'));
check('fire rating unrated is accepted and not kept', (function () { var r = SK.portable.fromJSON(text(file({ fireRating: 'unrated' }))); return r.ok && !('fireRating' in r.detail); })());
check('a fire rating of 2hr is kept', (function () { var r = SK.portable.fromJSON(text(file({ fireRating: '2hr' }))); return r.ok && r.detail.fireRating === '2hr'; })());

// 7. Items: type and common fields.
check('a non-object item is refused at its path', hasError(SK.portable.fromJSON(text(file({ items: [42] }))), 'items[0]'));
check('an item with an unknown kind is refused', hasError(oneItem({ kind: 'polygon', pts: [] }), 'items[0].kind'));
check('an item with no kind is refused', hasError(oneItem({ w: 1 }), 'items[0].kind'));
check('a pen colour that is not known is refused', hasError(oneItem(Object.assign({}, sampleItems()[0], { c: 'teal' })), 'items[0].c'));
check('a #rrggbb colour is accepted', oneItem(Object.assign({}, sampleItems()[0], { c: '#12ab34' })).ok === true);

// 8. Items: bad numbers and points.
check('a stroke with no width is refused as missing', (function () { var s = sampleItems()[0]; delete s.w; var r = oneItem(s); return errorAt(r, 'items[0].w') && errorAt(r, 'items[0].w').reason === 'is missing'; })());
check('a stroke with a negative width is refused', hasError(oneItem(Object.assign({}, sampleItems()[0], { w: -0.1 })), 'items[0].w'));
check('a stroke with no points is refused', hasError(oneItem(Object.assign({}, sampleItems()[0], { pts: [] })), 'items[0].pts'));
check('a point with a text coordinate is refused', hasError(oneItem(Object.assign({}, sampleItems()[0], { pts: [['1', 2]] })), 'items[0].pts[0][0]'));
check('a pressure above 1 is refused', hasError(oneItem(Object.assign({}, sampleItems()[0], { pts: [[0, 0, 2]] })), 'items[0].pts[0][2]'));
check('a note with a size of zero is refused', hasError(oneItem(Object.assign({}, sampleItems()[1], { size: 0 })), 'items[0].size'));
check('a note with a width of zero is refused', hasError(oneItem(Object.assign({}, sampleItems()[1], { width: 0 })), 'items[0].width'));
check('a note whose leaders are not a list is refused', hasError(oneItem(Object.assign({}, sampleItems()[1], { leaders: 'x' })), 'items[0].leaders'));
check('a note leader with a bad tip is refused at its path', hasError(oneItem(Object.assign({}, sampleItems()[1], { leaders: [{ tip: [0, 'y'] }] })), 'items[0].leaders[0].tip[1]'));

// 9. Items: dimensions, hatches, pictures, blocks.
check('a dimension with an unknown mode is refused', hasError(oneItem(Object.assign({}, sampleItems()[2], { mode: 'diagonal' })), 'items[0].mode'));
check('an angular dimension with no vertex is refused', hasError(oneItem(Object.assign({}, sampleItems()[2], { mode: 'angular' })), 'items[0].vertex'));
check('a hatch with two points is refused', hasError(oneItem(Object.assign({}, sampleItems()[3], { pts: [[0, 0], [1, 1]] })), 'items[0].pts'));
check('a hatch with no pattern is refused as missing', (function () { var h = sampleItems()[3]; delete h.pattern; return hasError(oneItem(h), 'items[0].pattern'); })());
check('an image that is not a data:image address is refused', hasError(oneItem(Object.assign({}, sampleItems()[4], { src: 'http://example.com/a.jpg' })), 'items[0].src'));
check('an image with zero height is refused', hasError(oneItem(Object.assign({}, sampleItems()[4], { h: 0 })), 'items[0].h'));
check('a block with a size multiplier of 50 is refused', hasError(oneItem(Object.assign({}, sampleItems()[5], { k: 50 })), 'items[0].k'));
check('a block with no source is refused', (function () { var b = sampleItems()[5]; delete b.sourceId; return hasError(oneItem(b), 'items[0].sourceId'); })());

// 10. Huge and non-finite numbers.
check('a point of 1e7 inches is refused as too large', (function () { var r = oneItem(Object.assign({}, sampleItems()[0], { pts: [[1e7, 0]] })); return hasError(r, 'items[0].pts[0][0]') && errorAt(r, 'items[0].pts[0][0]').reason.indexOf('limit') >= 0; })());
check('a point of minus 2e6 inches is refused', hasError(oneItem(Object.assign({}, sampleItems()[0], { pts: [[0, -2e6]] })), 'items[0].pts[0][1]'));
check('a point of exactly 1e6 inches is accepted', oneItem(Object.assign({}, sampleItems()[0], { pts: [[1e6, 0]] })).ok === true);
check('a point just over 1e6 inches is refused', hasError(oneItem(Object.assign({}, sampleItems()[0], { pts: [[1000000.5, 0]] })), 'items[0].pts[0][0]'));
check('1e400 (Infinity after parsing) is refused', hasError(oneItem(Object.assign({}, sampleItems()[0], { w: 1e400 })), 'items[0].w'));
check('a width of 1e9 on a note is refused', hasError(oneItem(Object.assign({}, sampleItems()[1], { width: 1e9 })), 'items[0].width'));
check('a huge value in the top-level created field is refused', hasError(SK.portable.fromJSON(text(file({ created: 1e30 }))), 'created'));

// 11. Unknown fields are kept and reported.
var extraTop = SK.portable.fromJSON(text(file({ project: 'Tower A', items: sampleItems() })));
check('an unknown top-level field is kept in the detail', extraTop.ok && extraTop.detail.project === 'Tower A');
check('an unknown top-level field gives one warning at its path', extraTop.ok && extraTop.warnings.length === 1 && extraTop.warnings[0].path === 'project', extraTop.ok ? JSON.stringify(extraTop.warnings) : '');
var extraItem = SK.portable.fromJSON(text(file({ items: [Object.assign({}, sampleItems()[0], { colourName: 'brick' })] })));
check('an unknown item field is kept on the item', extraItem.ok && extraItem.detail.items[0].colourName === 'brick');
check('an unknown item field gives a warning at its path', extraItem.ok && extraItem.warnings.some(function (w) { return w.path === 'items[0].colourName'; }));
var leaderExtra = SK.portable.fromJSON(text(file({ items: [Object.assign({}, sampleItems()[1], { leaders: [{ tip: [1, 1], shade: 2 }] })] })));
check('an unknown leader field is kept and warned', leaderExtra.ok && leaderExtra.detail.items[0].leaders[0].shade === 2 && leaderExtra.warnings.some(function (w) { return w.path === 'items[0].leaders[0].shade'; }));
var withIds = SK.portable.fromJSON(text(file({ id: 'd9', parentId: 'd1', fork: { step: 2 }, items: [] })));
check('parentId, fork and id are not imported but warned', withIds.ok && !('parentId' in withIds.detail) && !('fork' in withIds.detail) && !('id' in withIds.detail) && withIds.warnings.length === 3, withIds.ok ? 'warnings=' + withIds.warnings.length : '');
check('warnings is always a list', Array.isArray(good.warnings) && Array.isArray(extraTop.warnings));

// 12. Hostile keys and safety.
var proto = SK.portable.fromJSON('{"schema":"' + SCHEMA + '","name":"x","scale":' + JSON.stringify(SCALE) + ',"items":[],"__proto__":{"polluted":1}}');
check('a __proto__ key is kept as data and does not change the prototype', proto.ok && ({}).polluted === undefined && Object.prototype.hasOwnProperty.call(proto.detail, '__proto__'));
check('an error does not leak to Object.prototype', (function () { SK.portable.fromJSON('{"__proto__":{"polluted2":1}}'); return ({}).polluted2 === undefined; })());
check('a non-object input (array of objects) is refused without throwing', (function () { try { return !SK.portable.fromJSON([{ schema: SCHEMA }]).ok; } catch (e) { return false; } })());
check('fromJSON on an object (not text) is refused without throwing', (function () { try { return !SK.portable.fromJSON({ schema: SCHEMA }).ok; } catch (e) { return false; } })());
check('the schema constant is exported', SK.PORTABLE_SCHEMA === SCHEMA);

// 13. Errors list every bad field, not just the first.
var many = SK.portable.fromJSON(text(file({ name: 5, scale: 'nope', items: [{ kind: 'stroke', w: 'a', pts: [] }] })));
check('all bad fields are reported together', !many.ok && many.errors.length >= 4, many.ok ? '' : 'errors=' + many.errors.length);
check('each error has a path and a reason', !many.ok && many.errors.every(function (e) { return typeof e.path === 'string' && typeof e.reason === 'string' && e.reason.length > 0; }));

console.log(count + ' checks, ' + (count - failures) + ' passed, ' + failures + ' failed');
console.log(failures ? failures + ' failed' : 'all passed');
process.exit(failures ? 1 : 0);
