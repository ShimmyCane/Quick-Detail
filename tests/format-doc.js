// QD-DOC-001: docs/format/detail-format.md is checked against the code in sketch/.
//   1  every top-level field named in section 2 of the doc appears in sketch/ (as a property, key or string),
//   2  every item kind named in section 3 appears in sketch/ as kind: 'name',
//   3  every field the code writes into a detail record is named in the doc. The writers are read from sketch/:
//      the newDetail literal and the copy literals in sketch/app/cloud-ui.js and sketch/app/library.js, every
//      assignment to d.x, detail.x, mine.x, copy.x, p.x or host.x in sketch/app/, the fork written by the scene
//      delete in sketch/app/log.js and sketch/viewer.js, and the schema stamp in sketch/store.js,
//   4  every field an item is written with is named in the doc. Item literals are the objects with both id and kind
//      in sketch/app/*.js and sketch/author.js, and item edits are assignments to it.x, n.x, d.x (and c.x in selection.js),
//   5  the facts for fire rating (DEC-007), schema stamps and text_scale, and the parallel's extra fields, checked
//      against the code: the codes and labels, setFireRating, the detail and cloud fields, the schema values and the
//      stamp in sketch/store.js, the read-only rule, and text_scale written by sketch/parallel.js and read by sketch/author.js.
//      Section 5 loads the pure modules (core, units, hatch, annot, author, parallel) in Node, as tests/author.js does.
// Prints ok, FAIL and WAIT lines. WAIT lines are the owner decisions in section 8 of the doc, and a field that is
// documented but has no writer. Exit code 1 when any check FAILs.
// Run from the project folder:  node tests/format-doc.js [path to the doc]
// Reads files and loads the pure sketch modules: no browser, no network, no new packages.
'use strict';
var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var DOC = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'docs', 'format', 'detail-format.md');
var SRC_DIR = path.join(ROOT, 'sketch');
var fails = 0;

function ok(line) { console.log('ok ' + line); }
function fail(line) { console.log('FAIL ' + line); fails++; }
function wait(line) { console.log('WAIT ' + line); }

// ---- read the source ----

function walk(dir, out) {
  fs.readdirSync(dir).forEach(function (name) {
    var p = path.join(dir, name);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else if (/\.js$/.test(name)) out.push(p);
  });
  return out;
}
var files = walk(SRC_DIR, []).sort();
var text = {};   // relative path (forward slashes) -> file text
files.forEach(function (f) { text[path.relative(ROOT, f).split(path.sep).join('/')] = fs.readFileSync(f, 'utf8'); });
function rel(p) { return p.split(path.sep).join('/'); }

// ---- read the doc ----

if (!fs.existsSync(DOC)) { fail('doc: ' + rel(path.relative(ROOT, DOC)) + ' is missing'); process.exit(1); }
var docText = fs.readFileSync(DOC, 'utf8');
var lines = docText.split('\n');

// The lines of one "## " section, from the heading that starts with prefix to the next "## ".
function section(prefix) {
  var out = [], on = false;
  lines.forEach(function (l) {
    if (/^## /.test(l)) { on = l.indexOf('## ' + prefix) === 0; return; }
    if (on) out.push(l);
  });
  return out;
}
var fieldRows = section('2.').map(function (l) { var m = /^\| `([A-Za-z_]\w*)` \|/.exec(l); return m ? m[1] : null; }).filter(Boolean);
var kinds = section('3.').map(function (l) { var m = /^### `(\w+)`/.exec(l); return m ? m[1] : null; }).filter(Boolean);
var owner = section('8.').filter(function (l) { return /^- WAIT:/.test(l); }).map(function (l) { return l.replace(/^- WAIT:\s*/, ''); });

if (!fieldRows.length) fail('doc: no top-level fields found in section 2 (table rows like | `id` | ...)');
if (!kinds.length) fail('doc: no item kinds found in section 3 (headings like ### `stroke`)');

// ---- literal and key helpers ----

// Blanks out the contents of string literals, so a colon inside a string is not read as a key.
function blankStrings(s) {
  return s.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g, function (m) { return '"' + new Array(m.length - 1).join('_') + '"'; });
}
// The text of the object literal that opens at index open (text[open] is "{"), with braces balanced.
function literalAt(src, open) {
  var depth = 0;
  for (var i = open; i < src.length; i++) {
    var ch = src[i];
    if (ch === "'" || ch === '"' || ch === '`') {
      var q = ch; i++;
      while (i < src.length && src[i] !== q) { if (src[i] === '\\') i++; i++; }
      continue;
    }
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) return src.slice(open, i + 1); }
  }
  return null;
}
// Keys of an object literal: each [key, depth] where depth 1 is the literal's own keys, deeper ones are nested.
function keysOf(lit) {
  var s = blankStrings(lit), out = [], depth = 0;
  var re = /[{}\[\]()]|([A-Za-z_]\w*)\s*:(?!:)/g, m;
  while ((m = re.exec(s))) {
    if (m[1]) out.push([m[1], depth]);
    else if (m[0] === '{' || m[0] === '[' || m[0] === '(') depth++;
    else depth--;
  }
  return out;
}

// ---- 1 and 2: the doc's names appear in the source ----

function inSource(pattern) {
  var hit = null;
  Object.keys(text).some(function (f) { if (pattern.test(text[f])) { hit = f; return true; } return false; });
  return hit;
}

fieldRows.forEach(function (f) {
  var e = f.replace(/[$]/g, '\\$');
  var where = inSource(new RegExp('\\.' + e + '\\b|\\b' + e + '\\s*:|\'' + e + '\'|\\b' + e + '\\s*=[^=]'));
  if (where) ok('field `' + f + '` appears in source (first in ' + where + ')');
  else fail('field `' + f + '` is in the doc but appears nowhere in sketch/');
});

kinds.forEach(function (k) {
  var where = inSource(new RegExp("kind: '" + k + "'"));
  if (where) ok("item kind '" + k + "' appears in source (first in " + where + ')');
  else fail("item kind '" + k + "' is in the doc but kind: '" + k + "' appears nowhere in sketch/");
});

// ---- 3: the fields the code writes into a detail record ----

var detailWriters = {};   // field -> where it was found
function addWriter(map, key, where) { if (!map[key]) map[key] = where; }

// The newDetail literal, and the copy literals that are saved as detail records.
function literalsAfter(file, anchor) {
  var src = text[file], out = [], at = 0;
  while ((at = src.indexOf(anchor, at)) >= 0) {
    var open = src.indexOf('{', at);
    var lit = open >= 0 ? literalAt(src, open) : null;
    if (lit) out.push(lit);
    at += anchor.length;
  }
  return out;
}
literalsAfter('sketch/app/details.js', 'function newDetail(name)').forEach(function (lit) {
  keysOf(lit).forEach(function (kd) { if (kd[1] === 1) addWriter(detailWriters, kd[0], 'newDetail in sketch/app/details.js'); });
});
['sketch/app/cloud-ui.js', 'sketch/app/library.js'].forEach(function (file) {
  literalsAfter(file, 'var copy = {').forEach(function (lit) {
    keysOf(lit).forEach(function (kd) { if (kd[1] === 1) addWriter(detailWriters, kd[0], 'copy record in ' + file); });
  });
});

// The files that edit sheet items. Their d, it and n variables are items, not detail records.
var ITEM_EDIT_FILES = ['sketch/app/draft.js', 'sketch/app/tools.js', 'sketch/app/selection.js'];
// Assignments to a detail record's fields, in the app parts (not the item-editing files).
var assignRe = /\b(d|detail|mine|copy|p|host)\.([A-Za-z_]\w*)\s*=(?![=>])/g;
Object.keys(text).forEach(function (f) {
  if (f.indexOf('sketch/app/') !== 0 || ITEM_EDIT_FILES.indexOf(f) >= 0) return;
  var m; assignRe.lastIndex = 0;
  while ((m = assignRe.exec(blankStrings(text[f])))) addWriter(detailWriters, m[2], 'assignment in ' + f);
});
// The fork written when a scene is deleted: the copies of other details with only fork changed.
['sketch/app/log.js', 'sketch/viewer.js'].forEach(function (f) {
  var re = /Object\.assign\(\{\}, [^,]+, \{ fork:/g;
  if (re.test(text[f])) addWriter(detailWriters, 'fork', 'scene delete in ' + f);
});
// The schema stamp, added by the storage layer.
if (/schema: SK\.DETAIL_SCHEMA/.test(text['sketch/store.js'])) addWriter(detailWriters, 'schema', 'stamp in sketch/store.js');
// The fire rating is written by a call, SK.setFireRating(record, code), from the app parts.
Object.keys(text).forEach(function (f) {
  if (f.indexOf('sketch/app/') === 0 && /SK\.setFireRating\(/.test(text[f])) addWriter(detailWriters, 'fireRating', 'SK.setFireRating call in ' + f);
});

// ---- 4: the fields an item is written with ----

var itemWriters = {};
var itemFiles = ['sketch/app/draft.js', 'sketch/app/tools.js', 'sketch/app/panels.js', 'sketch/app/branches.js', 'sketch/author.js'];
itemFiles.forEach(function (f) {
  var src = text[f], i = -1;
  while ((i = src.indexOf('{', i + 1)) >= 0) {
    var lit = literalAt(src, i);
    if (!lit) continue;
    var top = keysOf(lit).filter(function (kd) { return kd[1] === 1; }).map(function (kd) { return kd[0]; });
    if (top.indexOf('id') >= 0 && top.indexOf('kind') >= 0) {
      keysOf(lit).forEach(function (kd) { addWriter(itemWriters, kd[0], 'item literal in ' + f); });
    }
  }
});
// Edits to an item. it and n are items in the item-editing files; d is an item only in draft.js and author.js.
// c is a copy of an item only in selection.js (its grp field).
var itemAssign = /\b(it|n)\.([A-Za-z_]\w*)\s*=(?![=>])/g;
var itemAssignD = /\bd\.([A-Za-z_]\w*)\s*=(?![=>])/g;
var itemAssignC = /\bc\.(grp)\s*=(?![=>])/g;
ITEM_EDIT_FILES.concat(['sketch/author.js']).forEach(function (f) {
  var s = blankStrings(text[f]), m;
  itemAssign.lastIndex = 0;
  while ((m = itemAssign.exec(s))) addWriter(itemWriters, m[2], 'edit in ' + f);
  if (f === 'sketch/app/draft.js' || f === 'sketch/author.js') {
    itemAssignD.lastIndex = 0;
    while ((m = itemAssignD.exec(s))) addWriter(itemWriters, m[1], 'edit in ' + f);
  }
  if (f === 'sketch/app/selection.js') {
    itemAssignC.lastIndex = 0;
    while ((m = itemAssignC.exec(s))) addWriter(itemWriters, m[1], 'group in ' + f);
  }
});

function checkWriters(label, map) {
  var names = Object.keys(map).sort();
  names.forEach(function (k) {
    var named = new RegExp('`' + k + '`').test(docText);
    if (named) ok(label + ' field `' + k + '` is named in the doc (written in ' + map[k] + ')');
    else fail(label + ' field `' + k + '` is written by the code (' + map[k] + ') but the doc does not name it');
  });
  return names.length;
}
var nDetail = checkWriters('detail', detailWriters);
var nItem = checkWriters('item', itemWriters);
if (!nDetail) fail('no detail writers found in sketch/ (the reader is broken, not the doc)');
if (!nItem) fail('no item writers found in sketch/ (the reader is broken, not the doc)');

// A documented field with no writer is worth an owner look.
fieldRows.forEach(function (f) {
  if (!detailWriters[f]) wait('field `' + f + '` is in the doc but no code writes it into a detail record: confirm it is still used');
});

// ---- 5: fire rating, schema stamps, text_scale, and the parallel's extra fields ----

function fact(name, cond, why) { if (cond) ok(name); else fail(name + (why ? ' (' + why + ')' : '')); }
function near(a, b) { return typeof a === 'number' && Math.abs(a - b) < 1e-9; }
function rowOf(field) { return lines.filter(function (l) { return l.indexOf('| `' + field + '` |') === 0; })[0] || ''; }

var SK = null;
try {
  ['core', 'units', 'hatch', 'annot', 'author', 'parallel'].forEach(function (m) { require(path.join(ROOT, 'sketch', m + '.js')); });
  SK = globalThis.SK;
} catch (e) {
  fail('the pure sketch modules did not load in Node: ' + e.message);
}

if (SK) {
  // Fire rating (DEC-007): the codes and labels, the write rule, and the parallel and cloud values.
  var codes = SK.FIRE_RATINGS.map(function (c) { return c.code; });
  fact('fire rating: SK.FIRE_RATINGS has the codes unrated, 1hr, 2hr, 3hr, 4hr', codes.join(',') === 'unrated,1hr,2hr,3hr,4hr', codes.join(','));
  SK.FIRE_RATINGS.forEach(function (c) {
    if (c.code === 'unrated') return;
    fact('fire rating: doc names code `' + c.code + '`', docText.indexOf('`' + c.code + '`') >= 0);
    fact('fire rating: doc names label "' + c.label + '"', docText.indexOf('"' + c.label + '"') >= 0);
  });
  fact('fire rating: setFireRating writes the code', SK.setFireRating({}, '3hr').fireRating === '3hr');
  fact('fire rating: setFireRating removes the field for Unrated', !('fireRating' in SK.setFireRating({ fireRating: '2hr' }, 'unrated')));
  fact('fire rating: null, missing and unknown values read as unrated', SK.fireRatingCode(undefined) === 'unrated' && SK.fireRatingCode(null) === 'unrated' && SK.fireRatingCode('9hr') === 'unrated');
  fact('fire rating: the doc says Unrated removes the field', /Unrated removes it/.test(rowOf('fireRating')));

  var base = { id: 'd1', name: 'Fire test', scale: SK.DEFAULT_SCALE, tags: [], parentId: null, items: [], created: 1, modified: 2, rating: 1 };
  fact('fire rating: parallel detail block writes the code', SK.parallelOf(Object.assign({}, base, { fireRating: '3hr' }), [], 0).detail.fireRating === '3hr');
  fact('fire rating: parallel detail block writes null when Unrated', SK.parallelOf(base, [], 0).detail.fireRating === null);
  fact('fire rating: cloud metadata writes fire_rating (null when Unrated)', /fire_rating: SK\.fireRatingCode\(detail\.fireRating\) === 'unrated' \? null/.test(text['sketch/cloud.js']));
  fact('fire rating: the doc names fire_rating', docText.indexOf('`fire_rating`') >= 0);

  // Schema stamps: the values, the stamp rule in the storage layer, and the read-only rule.
  var storeSrc = text['sketch/store.js'], parSrc = text['sketch/parallel.js'];
  var detSchema = /SK\.DETAIL_SCHEMA = '([^']+)'/.exec(storeSrc), parSchema = /SK\.PARALLEL_SCHEMA = '([^']+)'/.exec(parSrc);
  fact('schema: store.js sets the detail schema, named in the doc', !!detSchema && docText.indexOf('`' + detSchema[1] + '`') >= 0, detSchema ? detSchema[1] : 'not found');
  fact('schema: parallel.js sets the parallel schema, named in the doc', !!parSchema && docText.indexOf('`' + parSchema[1] + '`') >= 0, parSchema ? parSchema[1] : 'not found');
  fact('schema: the stamp applies to the details store only', /function stamp\(store, value\)[\s\S]*?store === 'details'/.test(storeSrc));
  fact('schema: put and putMany both stamp', /value = stamp\(store, value\)/.test(storeSrc) && /stamp\(w\.store, w\.value\)/.test(storeSrc));
  fact('schema: the doc says only the details store is stamped', /`details` store/.test(rowOf('schema')));
  fact('schema: a record with no schema is read-only (base.js)', /d\.schema == null\) readOnlyIds\[d\.id\] = true/.test(text['sketch/app/base.js']));
  fact('schema: the doc says a record with no schema is read-only', /read-only/.test(rowOf('schema')));
  fact('schema: saveDetail writes nothing for a read-only record', /function saveDetail[\s\S]*?if \(isReadOnly\(d\.id\)\) return Promise\.resolve\(\)/.test(text['sketch/app/details.js']));

  // The parallel: its top-level keys, and the fields the detail block copies as extras.
  var mkDetail = function (items, extra) { return Object.assign({}, base, { items: items }, extra || {}); };
  var pe = SK.parallelOf(mkDetail([], { cloudSeen: 5, deletedAt: null }), [], 0);
  fact('parallel: cloudSeen is copied into the detail block as an extra field', pe.detail.cloudSeen === 5);
  fact('parallel: deletedAt is copied into the detail block as an extra field', pe.detail.deletedAt === null && 'deletedAt' in pe.detail);
  fact('parallel: schema is not copied into the detail block', !('schema' in pe.detail));
  var knownMatch = /var KNOWN_DETAIL_FIELDS = \[([^\]]*)\]/.exec(parSrc);
  var known = knownMatch ? (knownMatch[1].match(/'[^']+'/g) || []).map(function (s) { return s.slice(1, -1); }) : [];
  fact('parallel: KNOWN_DETAIL_FIELDS is found in parallel.js', known.length > 0, 'the reader is broken, not the doc');
  var sec7 = section('7.').join('\n');
  fieldRows.forEach(function (f) {
    if (known.indexOf(f) >= 0) return;
    fact('parallel: doc section 7 names `' + f + '` as a field copied into the parallel as an extra', sec7.indexOf('`' + f + '`') >= 0);
  });
  var t1 = { id: 't1', created: 0, duration: 1000, scale: SK.DEFAULT_SCALE, base: [] };
  var pt = SK.parallelOf(mkDetail([]), [t1], 0);
  fact('parallel: top-level keys are the ones section 6 lists', Object.keys(pt).sort().join(',') === 'detail,detailId,items,saved,schema,spec,takes', Object.keys(pt).sort().join(','));
  fact('parallel: a take has the keys section 6 lists', Object.keys(pt.takes[0]).sort().join(',') === 'base,commands,created,duration,id,recording,scale,scenes,speech', Object.keys(pt.takes[0]).sort().join(','));

  // text_scale: parallel.js writes it for note and dim when the size is not the paper size, author.js reads it back.
  var note = function (id, size) {
    return { id: id, kind: 'note', text: 'NOTE', c: 'ink', at: [0, 0], width: 3, height: null, size: size, justify: 'auto', leaders: [{ id: id + 'L', tip: [1, 1], bends: [], arrow: 'filled' }] };
  };
  var pn = SK.parallelOf(mkDetail([note('n1', SK.PAPER.text * 2), note('n2', SK.PAPER.text)]), [], 0);
  fact('text_scale: parallel writes 2 for a note at twice the paper size', near(pn.spec.items[0].text_scale, 2));
  fact('text_scale: parallel writes no text_scale at the paper size', !('text_scale' in pn.spec.items[1]));
  var dimItem = { id: 'm1', kind: 'dim', mode: 'aligned', p1: [0, 0], p2: [4, 0], at: [0, 1], text: null, size: SK.PAPER.text * 3.5, end: 'tick', roundTo: null, c: 'ink' };
  var pd = SK.parallelOf(mkDetail([dimItem]), [], 0);
  fact('text_scale: parallel writes 3.5 for a dim', near(pd.spec.items[0].text_scale, 3.5));
  var back = SK.authorDetail(pn);
  fact('text_scale: author.js reads the parallel back to the same sizes', back.skipped.length === 0 && near(back.items[0].size, SK.PAPER.text * 2) && near(back.items[1].size, SK.PAPER.text));
  var specNum = SK.authorDetail({ scale: SK.DEFAULT_SCALE, text_scale: 3, items: [{ kind: 'note', text: 'A', at: [0, 0], width: 2, tip: [1, 1] }] });
  fact('text_scale: a spec-level number sets every note', near(specNum.items[0].size, SK.PAPER.text * 3));
  var specObj = SK.authorDetail({ scale: SK.DEFAULT_SCALE, text_scale: { note: 4, dim: 2 }, items: [
    { kind: 'note', text: 'A', at: [0, 0], width: 2, tip: [1, 1], text_scale: 5 },
    { kind: 'note', text: 'B', at: [0, 0], width: 2, tip: [1, 1] }
  ] });
  fact('text_scale: an item text_scale wins over the spec-level one', near(specObj.items[0].size, SK.PAPER.text * 5));
  fact('text_scale: a spec-level object gives a note its class value', near(specObj.items[1].size, SK.PAPER.text * 4));
  fact('text_scale: the doc names text_scale, text_class and the spec-level form', docText.indexOf('`text_scale`') >= 0 && docText.indexOf('`text_class`') >= 0 && /spec\.text_scale|spec-level/.test(docText));

  // block: the parallel writes a block entry; author.js has no reader for it, and the doc says so.
  var pb = SK.parallelOf(mkDetail([{ id: 'b1', kind: 'block', sourceId: 'd9', at: [0, 0], k: 1, opacity: 0.4, print: false }]), [], 0);
  fact('block: the parallel writes a block spec entry', pb.spec.items[0].kind === 'block' && pb.spec.items[0].sourceId === 'd9');
  var bb = SK.authorDetail(pb);
  fact('block: author.js skips a block spec entry as an unknown kind', bb.skipped.length === 1 && /unknown kind/.test(bb.skipped[0].reason));
  fact('block: doc section 7 says author.js skips block entries', /`block`/.test(sec7) && /unknown kind/.test(sec7));
}

// ---- WAIT: the owner's decisions, from section 8 ----

owner.forEach(function (w) { wait(w); });

console.log(fails ? 'FAIL: ' + fails + ' check(s) failed' : 'ok: all checks passed (' + fieldRows.length + ' fields, ' + kinds.length + ' item kinds, ' + nDetail + ' detail writers, ' + nItem + ' item writers)');
process.exitCode = fails ? 1 : 0;
