// Node tests for the DXF export (sketch/dxf-export.js, QD-PORT-006): section order, the EOF marker, the even line count,
// each item kind's entities, layer names, exact coordinates, the y flip, the factor, invalid numbers skipped and counted,
// unknown and undrawn items, and an empty detail.
// Run from the project folder:  node tests/dxf-export.js
'use strict';
require('../sketch/core.js');
require('../sketch/units.js');
require('../sketch/annot.js');
require('../sketch/dxf-export.js');
var SK = globalThis.SK;
var DX = SK.dxf;
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}

// Splits a DXF string into [code, value] pairs. Also returns the raw line list for the line checks.
function parse(text) {
  var lines = text.split('\r\n');
  var pairs = [];
  for (var i = 0; i + 1 < lines.length; i += 2) pairs.push([lines[i].trim(), lines[i + 1]]);
  return { lines: lines, pairs: pairs };
}
// Entities of one type (LINE, TEXT) from the ENTITIES section, each as an object of code -> value (last one wins for repeats).
function entities(text, type) {
  var p = parse(text).pairs, out = [], cur = null, inEnt = false;
  p.forEach(function (pr) {
    if (pr[0] === '2' && pr[1] === 'ENTITIES') { inEnt = true; return; }
    if (pr[0] === '0' && pr[1] === 'ENDSEC') { inEnt = false; return; }
    if (!inEnt) return;
    if (pr[0] === '0') {
      cur = { type: pr[1], codes: [] };
      out.push(cur);
    } else if (cur) cur.codes.push(pr);
  });
  return out.filter(function (e) { return e.type === type; }).map(function (e) {
    var o = {};
    e.codes.forEach(function (pr) { o[pr[0]] = pr[1]; });
    return o;
  });
}
function allEntities(text) {
  var p = parse(text).pairs, out = [], inEnt = false;
  p.forEach(function (pr) {
    if (pr[0] === '2' && pr[1] === 'ENTITIES') { inEnt = true; return; }
    if (pr[0] === '0' && pr[1] === 'ENDSEC') { inEnt = false; return; }
    if (inEnt && pr[0] === '0') out.push(pr[1]);
  });
  return out;
}
function sectionNames(text) {
  var p = parse(text).pairs, names = [];
  for (var i = 0; i + 1 < p.length; i++) if (p[i][0] === '0' && p[i][1] === 'SECTION') names.push(p[i + 1][1]);
  return names;
}
function near(a, b) { return Math.abs(Number(a) - b) <= 1e-9; }
function layersIn(text) {
  var p = parse(text).pairs, names = [];
  for (var i = 0; i + 1 < p.length; i++) if (p[i][0] === '0' && p[i][1] === 'LAYER' && p[i + 1][0] === '2') names.push(p[i + 1][1]);
  return names;
}

var text0 = { id: 's1', kind: 'stroke', pts: [[0, 0, 0.5, 0], [3, 4, 0.5, 10]] };

// --- Structure ---
var empty = DX.fromItems([]);
check('empty detail: returns a string', typeof empty === 'string');
check('section order is HEADER, TABLES, ENTITIES', JSON.stringify(sectionNames(empty)) === JSON.stringify(['HEADER', 'TABLES', 'ENTITIES']), sectionNames(empty).join(','));
check('file ends with EOF', /EOF\r\n$/.test(empty));
check('EOF is the last group value pair', parse(empty).pairs.slice(-1)[0][1] === 'EOF' && parse(empty).pairs.slice(-1)[0][0] === '0');
var stroke = DX.fromItems([text0]);
check('line count is even (stroke file)', (parse(stroke).lines.length - 1) % 2 === 0 && stroke.endsWith('\r\n'), 'lines ' + (parse(stroke).lines.length - 1));
check('CRLF only: no bare LF', stroke.indexOf('\n') === stroke.indexOf('\r\n') + 1 && stroke.split('\n').length === stroke.split('\r\n').length);
check('HEADER sets AC1009 and inches', /\r\n1\r\nAC1009\r\n/.test(empty) && /9\r\n\$INSUNITS\r\n70\r\n1\r\n/.test(empty));
check('empty detail: no entities', allEntities(empty).length === 0);
check('empty detail: layer table lists the six detail layers', JSON.stringify(layersIn(empty).slice(1)) === JSON.stringify(DX.LAYER_LIST), layersIn(empty).join(','));
check('empty detail: layer 0 is first in the table', layersIn(empty)[0] === '0');
check('layer names are the documented six', JSON.stringify(DX.LAYER_LIST) === JSON.stringify(['DETAIL_LINES', 'DETAIL_TEXT', 'DETAIL_DIMS', 'DETAIL_LEADERS', 'DETAIL_HATCH', 'DETAIL_IMAGES']));

// --- Strokes ---
var s = entities(stroke, 'LINE');
check('stroke of 2 points: one LINE', s.length === 1, 'count ' + s.length);
check('stroke LINE is on DETAIL_LINES', s[0] && s[0]['8'] === 'DETAIL_LINES');
check('stroke coordinates exact (y flipped)', s[0] && near(s[0]['10'], 0) && near(s[0]['20'], 0) && near(s[0]['11'], 3) && near(s[0]['21'], -4), JSON.stringify(s[0]));
check('stroke z is 0', s[0] && s[0]['30'] === '0' && s[0]['31'] === '0');
var curve = DX.fromItems([{ id: 's2', kind: 'stroke', pts: [[0, 0, 1, 0], [1, 1, 1, 1], [2, 0, 1, 2], [3, 1, 1, 3]] }]);
check('stroke of 4 points: 3 chained LINEs', entities(curve, 'LINE').length === 3);
check('chain joins end to start', (function () {
  var l = entities(curve, 'LINE');
  return near(l[0]['11'], l[1]['10']) && near(l[0]['21'], l[1]['20']) && near(l[1]['11'], l[2]['10']) && near(l[1]['21'], l[2]['20']);
})());
var single = DX.fromItems([{ id: 's3', kind: 'stroke', pts: [[1, 1, 1, 0]] }]);
check('stroke of 1 point: no LINE', entities(single, 'LINE').length === 0);

// --- Flip and factor ---
var noflip = DX.fromItems([text0], { flipY: false });
var nl = entities(noflip, 'LINE')[0];
check('flipY false: y written as is', near(nl['20'], 0) && near(nl['21'], 4));
var scaled = DX.fromItems([{ id: 'n9', kind: 'note', text: 'Hi', at: [0, 0], size: 1, leaders: [] }], { factor: 4, flipY: false });
check('factor multiplies the text height', entities(scaled, 'TEXT')[0]['40'] === '4');
check('factor 0 throws', (function () { try { DX.fromItems([], { factor: 0 }); return false; } catch (e) { return true; } })());

// --- Notes ---
var note = { id: 'n1', kind: 'note', text: 'Wall top\nFlashing', at: [2, 1], size: 0.5, leaders: [{ id: 'l1', tip: [5, 6], bends: [[4, 3]], arrow: 'filled' }] };
var nf = DX.fromItems([note]);
var tx = entities(nf, 'TEXT');
check('note: one TEXT per line', tx.length === 2, 'count ' + tx.length);
check('note TEXT is on DETAIL_TEXT', tx[0] && tx[0]['8'] === 'DETAIL_TEXT');
check('note TEXT value is the words', tx[0] && tx[0]['1'] === 'Wall top' && tx[1]['1'] === 'Flashing');
check('note TEXT height is the size', tx[0] && near(tx[0]['40'], 0.5));
check('note first line baseline is top plus one height, y flipped', tx[0] && near(tx[0]['10'], 2) && near(tx[0]['20'], -1.5), JSON.stringify(tx[0]));
check('note second line sits 1.5 heights lower', tx[1] && near(tx[1]['20'], -(1.5 + 0.75)), JSON.stringify(tx[1]));
var ld = entities(nf, 'LINE');
check('leader: two segments (start to bend, bend to tip) on DETAIL_LEADERS', ld.length === 2 && ld.every(function (e) { return e['8'] === 'DETAIL_LEADERS'; }), 'count ' + ld.length);
check('leader coordinates exact', ld[0] && near(ld[0]['10'], 2) && near(ld[0]['20'], -1) && near(ld[0]['11'], 4) && near(ld[0]['21'], -3) && near(ld[1]['11'], 5) && near(ld[1]['21'], -6));
var blank = DX.fromItems([{ id: 'n2', kind: 'note', text: '', at: [0, 0], size: 1, leaders: [] }]);
check('empty note: no TEXT', entities(blank, 'TEXT').length === 0);

// --- Dimensions ---
var dAligned = { id: 'm1', kind: 'dim', mode: 'aligned', p1: [0, 0], p2: [3, 4], at: [0, 2], size: 0.25, text: null };
var da = DX.fromItems([dAligned]);
var dl = entities(da, 'LINE');
check('aligned dim: two extension lines and one dimension line on DETAIL_DIMS', dl.length === 3 && dl.every(function (e) { return e['8'] === 'DETAIL_DIMS'; }), 'count ' + dl.length);
var dtxt = entities(da, 'TEXT');
check('aligned dim: value is the measured length as the sheet writes it (5")', dtxt.length === 1 && dtxt[0]['1'] === '5"', dtxt[0] && dtxt[0]['1']);
check('aligned dim: text on DETAIL_DIMS', dtxt[0] && dtxt[0]['8'] === 'DETAIL_DIMS');
check('aligned dim: offset line is 2 in from p1 along the normal', (function () {
  // Normal to (3,4) is (-4,3)/5. Offset from p1 to at is (0,2) dot n = 6/5. So the line is at (-0.8*... ) computed below.
  var nx = -4 / 5, ny = 3 / 5, off = 2 * ny;
  var ax = 0 + nx * off, ay = 0 + ny * off;
  return near(dl[0]['11'], ax) && near(dl[0]['21'], -ay);
})());
var dOrtho = { id: 'm2', kind: 'dim', mode: 'ortho', orient: 'h', p1: [0, 0], p2: [4, 1], at: [0, 3], size: 0.25, text: 'FIXED' };
var dorth = DX.fromItems([dOrtho]);
check('ortho h dim: text override is used', entities(dorth, 'TEXT')[0]['1'] === 'FIXED');
var dl2 = entities(dorth, 'LINE');
check('ortho h dim: dimension line at at.y, from p1.x to p2.x', dl2.length === 3 && near(dl2[2]['10'], 0) && near(dl2[2]['11'], 4) && near(dl2[2]['20'], -3) && near(dl2[2]['21'], -3), JSON.stringify(dl2[2]));
var dOrthoV = { id: 'm3', kind: 'dim', mode: 'ortho', orient: 'v', p1: [0, 0], p2: [4, 7], at: [9, 0], size: 0.25 };
check('ortho v dim: measured value is the vertical distance (7")', entities(DX.fromItems([dOrthoV]), 'TEXT')[0]['1'] === '7"');
var dAng = { id: 'm4', kind: 'dim', mode: 'angular', vertex: [0, 0], p1: [2, 0], p2: [0, 2], at: [1, 1], size: 0.25 };
var dangOut = DX.fromItems([dAng]);
check('angular dim: arc gives 24 segments plus two extension lines (26 LINEs)', entities(dangOut, 'LINE').length === 26, 'count ' + entities(dangOut, 'LINE').length);
check('angular dim: value is 90 degrees as the sheet writes it', entities(dangOut, 'TEXT')[0]['1'] === SK.formatAngle(90), entities(dangOut, 'TEXT')[0] && entities(dangOut, 'TEXT')[0]['1']);

// --- Hatch and image ---
var hatch = DX.fromItems([{ id: 'h1', kind: 'hatch', pattern: 'wood1', outline: true, pts: [[0, 0], [2, 0], [2, 2], [0, 2]] }]);
var hl = entities(hatch, 'LINE');
check('hatch with its outline set: closed boundary of 4 LINEs on DETAIL_HATCH', hl.length === 4 && hl.every(function (e) { return e['8'] === 'DETAIL_HATCH'; }), 'count ' + hl.length);
var hatchNoOutline = DX.fromItems([{ id: 'h3', kind: 'hatch', pattern: 'wood1', outline: false, pts: [[0, 0], [2, 0], [2, 2], [0, 2]] }]);
check('hatch with no outline: no boundary is drawn (as in the SVG)', entities(hatchNoOutline, 'LINE').length === 0);
check('hatch with 2 valid points: nothing drawn', entities(DX.fromItems([{ id: 'h2', kind: 'hatch', pts: [[0, 0], [1, 1]] }]), 'LINE').length === 0);
var img = DX.fromItems([{ id: 'i1', kind: 'image', at: [1, 1], w: 2, h: 3, rot: 0, src: 'data:image/jpeg;base64,AAAA' }]);
var il = entities(img, 'LINE');
check('image: outline box of 4 LINEs on DETAIL_IMAGES', il.length === 4 && il.every(function (e) { return e['8'] === 'DETAIL_IMAGES'; }));
check('image: no picture data in the file', img.indexOf('base64') < 0);

// --- Block and unknown kinds ---
var rep1 = [];
var blk = DX.fromItems([{ id: 'b1', kind: 'block', sourceId: 'd9', at: [0, 0], k: 1 }], { report: rep1 });
check('block: nothing drawn, reported as not drawn', allEntities(blk).length === 0 && rep1.length === 1 && /not drawn/.test(rep1[0].reason));
var rep2 = [];
DX.fromItems([{ id: 'x1', kind: 'mystery' }], { report: rep2 });
check('unknown kind: reported', rep2.length === 1 && rep2[0].reason === 'unknown kind' && rep2[0].kind === 'mystery');

// --- Invalid numbers ---
var rep3 = [];
var bad = DX.fromItems([{ id: 's5', kind: 'stroke', pts: [[0, 0], [NaN, 1], [2, 2], ['3', 4], [5, Infinity]] }], { report: rep3 });
check('invalid numbers: a stroke keeps its valid points', entities(bad, 'LINE').length === 1, 'lines ' + entities(bad, 'LINE').length);
check('invalid numbers: each bad value is counted (NaN, string, Infinity)', rep3.filter(function (r) { return r.reason === 'invalid number'; }).length === 3, 'count ' + rep3.length);
check('invalid numbers: the report names the field', rep3.length >= 1 && rep3[0].field === 'pts[1][0]' && rep3[0].id === 's5', JSON.stringify(rep3[0]));
var rep4 = [];
var badNote = DX.fromItems([{ id: 'n5', kind: 'note', text: 'A', at: [1, 'x'], size: -1, leaders: [] }], { report: rep4 });
check('bad note: text and leaders not drawn; at and size both reported', entities(badNote, 'TEXT').length === 0 && rep4.filter(function (r) { return r.reason === 'invalid number'; }).length === 2, 'count ' + rep4.length);
var rep5 = [];
DX.fromItems([{ id: 'i5', kind: 'image', at: [0, 0], w: 'wide', h: 2 }], { report: rep5 });
check('bad image width: reported, nothing drawn', rep5.length === 1 && rep5[0].field === 'w');
var rep6 = [];
var sizeBig = DX.fromItems([{ id: 'n6', kind: 'note', text: 'Z', at: [0, 0], size: 1e13, leaders: [] }], { report: rep6 });
check('size beyond 1e12 is invalid', rep6.length === 1 && entities(sizeBig, 'TEXT').length === 0);
var rep7 = [];
DX.fromItems([{ id: 'x7', kind: 'stroke' }], { report: rep7 });
check('stroke with no pts list: reported, not thrown', rep7.length === 1 && rep7[0].reason === 'pts is not a list');
var rep8 = [];
DX.fromItems(null, { report: rep8 });
check('items null: treated as empty', allEntities(DX.fromItems(null)).length === 0 && rep8.length === 0);

// --- Number format ---
check('number format: exact decimals', DX.formatNumber(1.25) === '1.25' && DX.formatNumber(-0.5) === '-0.5');
check('number format: zero and negative zero are 0', DX.formatNumber(0) === '0' && DX.formatNumber(-0) === '0');
check('number format: tiny values do not use exponent notation', DX.formatNumber(0.0000001) === '0.0000001');

// --- Full file has even line count and ends in EOF ---
var mixed = DX.fromItems([text0, note, dAligned, dAng, { id: 'h9', kind: 'hatch', outline: true, pts: [[0, 0], [1, 0], [1, 1]] }, { id: 'i9', kind: 'image', at: [0, 0], w: 1, h: 1 }]);
var lines = parse(mixed).lines;
check('mixed file: line count is even', (lines.length - 1) % 2 === 0, 'lines ' + (lines.length - 1));
check('mixed file: ends with EOF', /\r\nEOF\r\n$/.test(mixed));
check('mixed file: all six layers appear in use', ['DETAIL_LINES', 'DETAIL_TEXT', 'DETAIL_DIMS', 'DETAIL_LEADERS', 'DETAIL_HATCH', 'DETAIL_IMAGES'].every(function (layer) {
  return mixed.indexOf('\r\n8\r\n' + layer + '\r\n') >= 0;
}));
check('mixed file: section order holds', JSON.stringify(sectionNames(mixed)) === JSON.stringify(['HEADER', 'TABLES', 'ENTITIES']));

// --- Text as the sheet writes it (SK.noteLayout and SK.dimText) ---
var longNote = { id: 'n7', kind: 'note', text: 'Two layers of gypsum board over steel studs at sixteen inches on centre', at: [0, 0], width: 1.2, size: 0.09375, justify: 'auto', leaders: [] };
var measureFn = function (t, s) { return t.length * s * 0.5; };
var longOut = DX.fromItems([longNote], { factor: 4, flipY: false, measure: measureFn });
var wrapped = entities(longOut, 'TEXT').map(function (e) { return e['1']; });
var laid = SK.noteLayout(Object.assign({}, longNote), { factor: 4, caps: false, measure: measureFn }).prims.filter(function (p) { return p.k === 'text'; }).map(function (p) { return p.text; });
check('a long note is split into several TEXT lines', wrapped.length > 1, 'lines ' + wrapped.length);
check('a long note is split the way the sheet lays it out (SK.noteLayout)', JSON.stringify(wrapped) === JSON.stringify(laid), wrapped.join(' / '));
var rightNote = DX.fromItems([{ id: 'n8', kind: 'note', text: 'Right', at: [5, 0], width: 2, size: 1, justify: 'right', leaders: [] }], { flipY: false });
var rt = entities(rightNote, 'TEXT')[0];
check('a right-justified note writes its TEXT with a right alignment (72 = 2) at its right edge', rt && rt['72'] === '2' && rt['11'] === '7', rt ? JSON.stringify(rt) : 'no TEXT');
var override = entities(DX.fromItems([{ id: 'm8', kind: 'dim', mode: 'ortho', orient: 'h', p1: [0, 0], p2: [5.1, 0], at: [0, 2], size: 0.25, text: 'Span <> typ' }], { roundTo: 1 / 16 }), 'TEXT')[0];
check('a dimension override writes <> as the measured value, rounded as the sheet rounds it', override && override['1'] === 'Span ' + SK.formatLength(5.1, 1 / 16) + ' typ', override ? override['1'] : 'no TEXT');
check('a dimension with no roundTo uses the sheet default rounding (1/16)', entities(DX.fromItems([{ id: 'm9', kind: 'dim', mode: 'ortho', orient: 'h', p1: [0, 0], p2: [5.1, 0], at: [0, 2], size: 0.25 }]), 'TEXT')[0]['1'] === SK.formatLength(5.1, 1 / 16));
var roundOut = DX.fromItems([{ id: 'm10', kind: 'dim', mode: 'ortho', orient: 'h', p1: [0, 0], p2: [5.1, 0], at: [0, 2], size: 0.25 }], { roundTo: 1 / 2 });
check('the roundTo option changes the dimension text', entities(roundOut, 'TEXT')[0]['1'] === SK.formatLength(5.1, 1 / 2));

// --- The page passes the scale's factor (bug: the default scale gave text one quarter of its size) ---
var dflt = DX.fromItems([{ id: 'n10', kind: 'note', text: 'Default', at: [0, 0], leaders: [] }], { factor: SK.scaleOf(SK.DEFAULT_SCALE).factor });
check('at the default scale (3"=1\'-0", factor 4) a note with no size is 3/32 x 4 = 0.375 inch high', entities(dflt, 'TEXT')[0] && entities(dflt, 'TEXT')[0]['40'] === '0.375', entities(dflt, 'TEXT')[0] && entities(dflt, 'TEXT')[0]['40']);

// --- Encoding: single bytes (Windows-1252) with \U+XXXX escapes, as AutoCAD reads pre-2007 DXF (not UTF-8) ---
// The bytes as a latin1 string, so each byte is one character and a byte check is a string check.
function asBytes(str) { return Buffer.from(DX.toBytes(str)).toString('latin1'); }
function nonAscii(str) { return asBytes(str).split('').filter(function (c) { return c.charCodeAt(0) >= 0x80; }).map(function (c) { return c.charCodeAt(0).toString(16).toUpperCase(); }); }
var uni = DX.fromItems([{ id: 'n9', kind: 'note', text: 'Caf\u00e9 5\u00b0', at: [0, 0], width: 5, size: 1, leaders: [] }]);
var ubytes = asBytes(uni);
check('the header declares $DWGCODEPAGE ANSI_1252', ubytes.indexOf('$DWGCODEPAGE\r\n3\r\nANSI_1252\r\n') >= 0 && ubytes.indexOf('UTF-8') < 0);
check('e acute (U+00E9) is one byte E9 in the file', ubytes.indexOf('Caf' + String.fromCharCode(0xE9)) >= 0);
check('degree sign (U+00B0) is one byte B0 in the file', ubytes.indexOf('5' + String.fromCharCode(0xB0)) >= 0);
check('the only non-ASCII bytes in that file are E9 and B0', nonAscii(uni).join(',') === 'E9,B0', nonAscii(uni).join(','));
check('the file has no UTF-8 multi-byte sequence for e acute (C3 A9)', ubytes.indexOf(String.fromCharCode(0xC3, 0xA9)) < 0);
check('Windows-1252 euro sign (U+20AC) is byte 80', asBytes('\u20ac') === String.fromCharCode(0x80));
check('Windows-1252 curly quote (U+201C) is byte 93', asBytes('\u201c') === String.fromCharCode(0x93));
check('undefined Windows-1252 byte (U+0081) is written as an escape', asBytes('\u0081') === '\\U+0081');
var cyr = asBytes('\u0416');
check('a Cyrillic character (U+0416) is the escape text \\U+0416', cyr === '\\U+0416', cyr);
var cjk = asBytes('\u4e2d');
check('a Chinese character (U+4E2D) is the escape text \\U+4E2D', cjk === '\\U+4E2D', cjk);
check('no UTF-8 sequences: Chinese text has no bytes at or above 0x80', nonAscii('\u4e2d\u6587').length === 0 && asBytes('\u4e2d').indexOf('\\U+4E2D') === 0);
check('an astral character (U+1F600) is two surrogate escapes', asBytes('\ud83d\ude00') === '\\U+D83D\\U+DE00', asBytes('\ud83d\ude00'));
check('a literal backslash-U+ in text is escaped as \\U+005C', asBytes('a\\U+0041b') === 'a\\U+005CU+0041b', asBytes('a\\U+0041b'));
check('a backslash not followed by U+ is written as is', asBytes('a\\b') === 'a\\b');
check('ASCII text is plain ASCII bytes', asBytes('Wall 2x4 @16"') === 'Wall 2x4 @16"');
var chinese = DX.fromItems([{ id: 'n11', kind: 'note', text: '\u4e2d', at: [0, 0], width: 5, size: 1, leaders: [] }]);
check('a Chinese note line is written as an escape in the file', asBytes(chinese).indexOf('\\U+4E2D') >= 0 && nonAscii(chinese).length === 0);
var escText = DX.fromItems([{ id: 'n12', kind: 'note', text: 'A\\U+0041', at: [0, 0], width: 5, size: 1, leaders: [] }]);
check('a backslash-U+ note is escaped in the file', asBytes(escText).indexOf('A\\U+005CU+0041') >= 0);

// --- The exporter needs annot.js ---
check('fromItems needs sketch/annot.js and says so when it is missing', (function () {
  var saved = SK.noteLayout; SK.noteLayout = undefined;
  try { DX.fromItems([]); return false; } catch (e) { return /annot\.js/.test(e.message); } finally { SK.noteLayout = saved; }
})());

console.log(failures ? 'dxf export checks: ' + failures + ' failed' : 'all dxf export checks passed');
process.exit(failures ? 1 : 0);
