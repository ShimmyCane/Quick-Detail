// QD-DOC-001: docs/format/detail-format.md is checked against the code in sketch/.
//   1  every top-level field named in section 2 of the doc appears in sketch/ (as a property, key or string),
//   2  every item kind named in section 3 appears in sketch/ as kind: 'name',
//   3  every field the code writes into a detail record is named in the doc. The writers are read from sketch/:
//      the newDetail literal and the copy literals in sketch/app/cloud-ui.js and sketch/app/library.js, every
//      assignment to d.x, detail.x, mine.x, copy.x, p.x or host.x in sketch/app/, the fork written by the scene
//      delete in sketch/app/log.js and sketch/viewer.js, and the schema stamp in sketch/store.js,
//   4  every field an item is written with is named in the doc. Item literals are the objects with both id and kind
//      in sketch/app/*.js and sketch/author.js, and item edits are assignments to it.x, n.x, d.x (and c.x in selection.js).
// Prints ok, FAIL and WAIT lines. WAIT lines are the owner decisions in section 8 of the doc, and a field that is
// documented but has no writer. Exit code 1 when any check FAILs.
// Run from the project folder:  node tests/format-doc.js [path to the doc]
// Reads files only: no browser, no network, no new packages.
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

// ---- WAIT: the owner's decisions, from section 8 ----

owner.forEach(function (w) { wait(w); });

console.log(fails ? 'FAIL: ' + fails + ' check(s) failed' : 'ok: all checks passed (' + fieldRows.length + ' fields, ' + kinds.length + ' item kinds, ' + nDetail + ' detail writers, ' + nItem + ' item writers)');
process.exitCode = fails ? 1 : 0;
