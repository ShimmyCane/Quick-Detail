// SVG export of geometry: each item kind, escaping, empty detail, invalid numbers, and that the output parses.
// Run from the project folder:  node tests/svg-export.js
//
// The real files sketch/core.js, units.js, hatch.js, annot.js and svg-export.js run in one vm context, as the page
// loads them. The text width is a stub: each character is half the text height wide, unless a case gives its own
// measure. Nothing is written to disk and no browser is started. The XML check is a small tag-balance and
// entity checker written here: it reads every tag, requires one root svg, and requires every & to start an entity.
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var failures = 0, passes = 0;
function check(name, ok, info) {
  if (ok) passes++; else failures++;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
}
function eq(a, b) { return Math.abs(a - b) < 1e-9; }

// ---- Load the real sketch files in one context ----
var sketchDir = path.join(__dirname, '..', 'sketch');
var ctx = vm.createContext({});
ctx.window = ctx;
ctx.SK = {};
['core.js', 'units.js', 'hatch.js', 'annot.js', 'svg-export.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(sketchDir, f), 'utf8'), ctx, { filename: f });
});
var SK = ctx.SK;
var fromItems = SK.svg.fromItems;

// ---- A small XML checker: tags balance, one root, entities valid, attribute values clean ----
var ENTITY = /&(amp|lt|gt|quot|apos);/g;
function checkXml(xml) {
  var errors = [];
  var s = xml.replace(/^<\?xml version="1\.0" encoding="UTF-8"\?>\n?/, '');
  var stack = [], roots = [], names = [], pos = 0;
  var tagRe = /<(\/?)([A-Za-z][\w.:-]*)((?:\s+[A-Za-z_:][\w.:-]*="[^"]*")*)\s*(\/?)>/y;
  while (pos < s.length) {
    if (s[pos] === '<') {
      tagRe.lastIndex = pos;
      var m = tagRe.exec(s);
      if (!m) { errors.push('bad tag at ' + pos + ': ' + s.slice(pos, pos + 30)); break; }
      var closing = m[1] === '/', name = m[2], attrs = m[3], selfClose = m[4] === '/';
      if (/</.test(attrs)) errors.push('raw < in attributes of <' + name + '>');
      if (/&(?!(amp|lt|gt|quot|apos);)/.test(attrs)) errors.push('bare & in attributes of <' + name + '>');
      if (closing) {
        var top = stack.pop();
        if (top !== name) errors.push('closing </' + name + '> does not match <' + (top || 'nothing') + '>');
      } else {
        if (stack.length === 0) roots.push(name);
        names.push(name);
        if (!selfClose) stack.push(name);
      }
      pos = tagRe.lastIndex;
    } else {
      var next = s.indexOf('<', pos);
      if (next < 0) next = s.length;
      var text = s.slice(pos, next);
      if (/&(?!(amp|lt|gt|quot|apos);)/.test(text)) errors.push('bare & in text at ' + pos);
      if (stack.length === 0 && text.trim() !== '') errors.push('text outside the root element');
      pos = next;
    }
  }
  if (stack.length) errors.push('unclosed: ' + stack.join(', '));
  if (roots.length !== 1) errors.push('expected one root element, found ' + roots.length);
  if (roots.length === 1 && roots[0] !== 'svg') errors.push('root is <' + roots[0] + '>, not <svg>');
  return { ok: errors.length === 0, errors: errors, names: names };
}
function decode(t) {
  return t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}
// The text of every <text> element, decoded.
function textsOf(xml) {
  var out = [], re = /<text\b[^>]*>([^<]*)<\/text>/g, m;
  while ((m = re.exec(xml))) out.push(decode(m[1]));
  return out;
}
function count(xml, re) { return (xml.match(re) || []).length; }
function viewBoxOf(xml) {
  var m = /viewBox="([^"]+)"/.exec(xml);
  return m ? m[1].split(' ').map(Number) : null;
}
function parsesOk(xml) { return checkXml(xml).ok; }

// ---- Cases ----

// Empty and odd input
var empty = fromItems([]);
check('empty detail: parses, one svg root, no item groups', parsesOk(empty) && count(empty, /<g /g) === 0,
  checkXml(empty).errors.join('; '));
check('empty detail: 1 by 1 inch sheet', viewBoxOf(empty) && eq(viewBoxOf(empty)[2], 1) && eq(viewBoxOf(empty)[3], 1));
check('null items: parses and draws nothing', parsesOk(fromItems(null)) && count(fromItems(null), /<g /g) === 0);
var skipNull = [];
fromItems([null, 5, 'x'], { skipped: skipNull });
check('non-object items are skipped and reported', skipNull.length === 3 && skipNull[0].reason === 'not an item');
var odd = fromItems([{ kind: 'nonsense', id: 'q1' }]);
check('unknown kind: skipped, reported with its id', parsesOk(odd) && count(odd, /<g /g) === 0);
var oddSkip = [];
fromItems([{ kind: 'nonsense', id: 'q1' }], { skipped: oddSkip });
check('unknown kind: reason says so', oddSkip.length === 1 && oddSkip[0].id === 'q1' && /unknown kind/.test(oddSkip[0].reason));

// Strokes
var s1 = fromItems([{ id: 's1', kind: 'stroke', w: 0.02, c: 'ink', pts: [[1, 2, 0.5, 0], [3, 4, 0.5, 10]] }]);
check('stroke: polyline path with M and L in inches', s1.indexOf('d="M1 2L3 4"') >= 0, s1);
check('stroke: width is the item weight in inches', s1.indexOf('stroke-width="0.02"') >= 0);
check('stroke: y is not flipped (y 4 stays 4)', s1.indexOf('L3 4') >= 0);
check('stroke: viewBox has the margin and half the stroke weight around the drawing', (function () {
  // Points 1..3 by 2..4, weight 0.02 (half 0.01), margin 0.25: x from 0.74, width 2.52.
  var v = viewBoxOf(s1);
  return eq(v[0], 0.74) && eq(v[1], 1.74) && eq(v[2], 2.52) && eq(v[3], 2.52);
})());
var sPen = fromItems([{ kind: 'stroke', c: 'blue', w: 0.01, pts: [[0, 0], [1, 1]] }]);
check('stroke: named pen uses its SK.PENS colour', sPen.indexOf('stroke="#2456c7"') >= 0);
var sHex = fromItems([{ kind: 'stroke', c: '#12ab34', w: 0.01, pts: [[0, 0], [1, 1]] }]);
check('stroke: #rrggbb colour is kept', sHex.indexOf('stroke="#12ab34"') >= 0);
var sBad = fromItems([{ kind: 'stroke', c: 'chartreuse', w: 0.01, pts: [[0, 0], [1, 1]] }]);
check('stroke: unknown pen name falls back to the ink', sBad.indexOf('stroke="#000000"') >= 0);
var sMono = fromItems([{ kind: 'stroke', c: 'red', w: 0.01, pts: [[0, 0], [1, 1]] }], { mono: true, ink: '#333333' });
check('stroke: mono option draws every pen in the ink', sMono.indexOf('stroke="#333333"') >= 0 && sMono.indexOf('d1342b') < 0);
var sDot = fromItems([{ kind: 'stroke', w: 0.04, pts: [[2, 3]] }]);
check('stroke: one point is a dot of half the weight', sDot.indexOf('<circle cx="2" cy="3" r="0.02"') >= 0);
var sNaN = fromItems([{ kind: 'stroke', w: 0.01, pts: [[0, 0], [NaN, 1], [2, 2], [Infinity, 3]] }]);
check('stroke: NaN and Infinity points are dropped, the rest kept', sNaN.indexOf('d="M0 0L2 2"') >= 0 && parsesOk(sNaN));
var sNoPts = [];
fromItems([{ id: 'bad', kind: 'stroke', w: 0.01, pts: [[NaN, 0]] }], { skipped: sNoPts });
check('stroke: no usable points: skipped and reported', sNoPts.length === 1 && sNoPts[0].reason === 'no usable points');
var sW = fromItems([{ kind: 'stroke', w: -1, pts: [[0, 0], [1, 0]] }]);
check('stroke: bad weight uses the thinnest weight at the default scale', sW.indexOf('stroke-width="0.04"') >= 0,
  'expected w1 0.01 x factor 4');

// Notes
var n1 = fromItems([{ id: 'n1', kind: 'note', text: 'Sealant', at: [1, 1], width: 3, height: null, size: 0.09375,
  justify: 'auto', leaders: [{ id: 'l1', tip: [0.5, 2], bends: [], arrow: 'filled' }] }]);
check('note: its text is written as a text element', textsOf(n1).indexOf('Sealant') >= 0, textsOf(n1).join('|'));
check('note: text size is the paper size times the factor (3/32 x 4)', n1.indexOf('font-size="0.375"') >= 0);
check('note: leader and filled arrowhead are drawn as paths', count(n1, /<path /g) >= 2 && n1.indexOf('fill="#000000" stroke="none"') >= 0);
var n2 = fromItems([{ kind: 'note', text: 'A', at: [0, 0], width: 1, leaders: [{ tip: [NaN, 0] }] }]);
check('note: a leader with a bad tip is left out, the text stays', parsesOk(n2) && textsOf(n2).indexOf('A') >= 0 && n2.indexOf('stroke-linecap') < 0);
var n3 = [];
fromItems([{ kind: 'note', text: 'A', at: [NaN, 0] }], { skipped: n3 });
check('note: a bad anchor point skips the note and says why', n3.length === 1 && /anchor/.test(n3[0].reason));
var nMeasure = fromItems([{ kind: 'note', text: 'Wide words here', at: [0, 0], width: 0.5, size: 0.1 }],
  { measure: function (t, s) { return t.length * s; } });
check('note: options.measure is used for wrapping', parsesOk(nMeasure) && textsOf(nMeasure).length >= 1);
var nCaps = fromItems([{ kind: 'note', text: 'lower', at: [0, 0], width: 2 }], { caps: true });
check('note: caps option writes capitals', textsOf(nCaps).indexOf('LOWER') >= 0);

// Dimensions
var d1 = fromItems([{ id: 'm1', kind: 'dim', mode: 'aligned', p1: [0, 0], p2: [4, 0], at: [0, 1], text: null, size: 0.09375, end: 'tick' }]);
check('dim aligned: extension lines, dimension line and text', count(d1, /<path /g) >= 3 && textsOf(d1).length === 1,
  'paths ' + count(d1, /<path /g) + ' texts ' + textsOf(d1).join('|'));
check('dim aligned: the text shows the measured length (4 inches)', textsOf(d1)[0].indexOf('4') >= 0, textsOf(d1)[0]);
var d2 = fromItems([{ kind: 'dim', mode: 'ortho', orient: 'h', p1: [0, 0], p2: [3, 2], at: [0, 5], text: 'SEE <>' }]);
check('dim ortho: override text with <> standing for the measured value', textsOf(d2).some(function (t) { return t.indexOf('SEE ') === 0 && t.length > 4; }), textsOf(d2).join('|'));
var d3 = fromItems([{ kind: 'dim', mode: 'angular', vertex: [0, 0], p1: [2, 0], p2: [0, 2], at: [1, 1] }]);
check('dim angular: an arc path and text', count(d3, /<path /g) >= 3 && textsOf(d3).length === 1);
var d4 = []; fromItems([{ id: 'ang', kind: 'dim', mode: 'angular', p1: [2, 0], p2: [0, 2], at: [1, 1] }], { skipped: d4 });
check('dim angular without a vertex: skipped and reported', d4.length === 1 && /vertex/.test(d4[0].reason));
var d5 = []; fromItems([{ kind: 'dim', mode: 'radial', p1: [0, 0], p2: [1, 0], at: [0, 1] }], { skipped: d5 });
check('dim with an unknown mode: skipped and reported', d5.length === 1 && /unknown dimension mode/.test(d5[0].reason));
var d6 = []; fromItems([{ kind: 'dim', mode: 'aligned', p1: [0, 0], p2: [Infinity, 0], at: [0, 1] }], { skipped: d6 });
check('dim with an infinite point: skipped', d6.length === 1);

// Hatches
var poly = [[0, 0], [4, 0], [4, 2], [0, 2]];
var h1 = fromItems([{ id: 'h1', kind: 'hatch', pattern: 'wood1', pts: poly, outline: false, c: 'green' }]);
check('hatch wood: grain lines clipped inside the box, in the pen colour', count(h1, /<path /g) >= 2 && h1.indexOf('stroke="#1f8a4c"') >= 0);
var h2 = fromItems([{ kind: 'hatch', pattern: 'steel', pts: poly, outline: false }]);
check('hatch steel: a solid filled path, no stroke', h2.indexOf('fill="#000000" stroke="none"') >= 0);
var h3 = fromItems([{ kind: 'hatch', pattern: 'concrete', pts: poly, outline: false }]);
check('hatch stipple: dots written as circles', count(h3, /<circle /g) > 0);
var h4 = fromItems([{ kind: 'hatch', pattern: 'steel', pts: poly, outline: true }]);
check('hatch outline: closed outline path with Z', h4.indexOf('Z"') >= 0);
var h5 = []; fromItems([{ kind: 'hatch', pattern: 'wood1', pts: [[0, 0], [1, 1]] }], { skipped: h5 });
check('hatch with two points: skipped and reported', h5.length === 1 && /three points/.test(h5[0].reason));
var h6 = []; fromItems([{ kind: 'hatch', pattern: 'nope', pts: poly, outline: false }], { skipped: h6 });
check('hatch with an unknown pattern and no outline: skipped', h6.length === 1 && /nope/.test(h6[0].reason));

// Pictures and references are not exported
var im = []; var imOut = fromItems([{ id: 'i1', kind: 'image', src: 'data:image/jpeg;base64,AAAA', at: [0, 0], w: 1, h: 1 }], { skipped: im });
check('image: not drawn, reported as a picture', im.length === 1 && /pictures/.test(im[0].reason) && parsesOk(imOut) && imOut.indexOf('<image') < 0);
var bl = []; var blOut = fromItems([{ id: 'b1', kind: 'block', sourceId: 'd9', at: [0, 0], k: 1 }], { skipped: bl });
check('block: not drawn, reported as a reference', bl.length === 1 && /references/.test(bl[0].reason) && parsesOk(blOut));

// Escaping
var nasty = '<script>&"\'>x</script> & done';
var e1 = fromItems([{ kind: 'note', text: nasty, at: [0, 0], width: 9 }]);
check('escaping: text with markup and quotes parses', parsesOk(e1), checkXml(e1).errors.join('; '));
check('escaping: text decodes back to the original', textsOf(e1).indexOf(nasty) >= 0, textsOf(e1).join(' | '));
check('escaping: no raw < inside the text element', e1.indexOf('<script>') < 0 && e1.indexOf('&lt;script&gt;') >= 0);
var eT = fromItems([], { title: 'A & B <draft> "x"', scaleKey: '3"=1\'-0"' });
check('escaping: title and scale attribute are escaped and parse', parsesOk(eT) &&
  eT.indexOf('<title>A &amp; B &lt;draft&gt; &quot;x&quot;</title>') >= 0 && eT.indexOf('data-qd-scale="3&quot;=1&apos;-0&quot;"') >= 0);
var eId = fromItems([{ id: 'a"<b>&', kind: 'stroke', w: 0.01, pts: [[0, 0], [1, 1]] }]);
check('escaping: item id in an attribute is escaped and parses', parsesOk(eId) && eId.indexOf('data-id="a&quot;&lt;b&gt;&amp;"') >= 0);
var eCtl = fromItems([{ kind: 'note', text: 'ab\u0001c\u000bd', at: [0, 0], width: 9 }]);
check('escaping: XML-forbidden control characters are removed', parsesOk(eCtl) && textsOf(eCtl).indexOf('abcd') >= 0);
var eCol = fromItems([{ kind: 'stroke', c: '"><x/>', w: 0.01, pts: [[0, 0], [1, 1]] }]);
check('colour: an injected colour string falls back to the ink and parses', parsesOk(eCol) && eCol.indexOf('stroke="#000000"') >= 0);
var eEsc = SK.svg.escape('a & <b> "c" \'d\'');
check('escape: helper escapes &, <, >, double and single quotes', eEsc === 'a &amp; &lt;b&gt; &quot;c&quot; &apos;d&apos;', eEsc);

// Units, options and invalid numbers in options
var u1 = fromItems([{ kind: 'stroke', w: 0.01, pts: [[0, 0], [6, 3]] }], { margin: 0 });
check('units: width and height are in inches, viewBox in the same units', /width="6.01in" height="3.01in"/.test(u1) &&
  /viewBox="-0.005 -0.005 6.01 3.01"/.test(u1) && u1.indexOf('data-qd-units="in"') >= 0, u1.slice(0, 260));
var u2 = fromItems([{ kind: 'stroke', w: 0.01, pts: [[0, 0], [1, 1]] }], { factor: 8 });
check('units: data-qd-scale-factor follows the factor option', u2.indexOf('data-qd-scale-factor="8"') >= 0);
var u3 = fromItems([{ kind: 'stroke', w: 0.01, pts: [[0, 0], [1, 1]] }], { factor: NaN, margin: -2 });
check('options: a bad factor and a bad margin fall back to the defaults', u3.indexOf('data-qd-scale-factor="4"') >= 0 &&
  eq(viewBoxOf(u3)[0], -0.255));   // default margin 0.25 plus half the 0.01 weight
var u4 = fromItems([{ kind: 'stroke', w: 0.01, pts: [[0, 0], [1, 1]] }], { ink: 'black' });
check('options: a bad ink colour falls back to black', u4.indexOf('stroke="#000000"') >= 0);

// Whole detail, invalid input mixed in, and the output parses
var mixed = [
  { id: 's1', kind: 'stroke', w: 0.02, c: 'ink', pts: [[0, 0], [2, 0], [2, 2], [0, 2]] },
  { id: 'n1', kind: 'note', text: 'Wall <a> & "b"', at: [2.5, 0.5], width: 2, size: 0.09375,
    leaders: [{ id: 'l1', tip: [1, 1], bends: [], arrow: 'open' }] },
  { id: 'm1', kind: 'dim', mode: 'aligned', p1: [0, 2], p2: [2, 2], at: [0, 3] },
  { id: 'h1', kind: 'hatch', pattern: 'brick', pts: [[0, 0], [2, 0], [2, 2]], outline: true },
  { id: 'i1', kind: 'image', src: 'data:image/jpeg;base64,AAAA', at: [0, 0], w: 1, h: 1 },
  { id: 'x1', kind: 'stroke', w: 0.01, pts: [[NaN, NaN]] },
  { id: 'z9', kind: 'mystery' }
];
var skippedAll = [];
var all = fromItems(mixed, { title: 'Wall detail', scaleKey: '3"=1\'-0"', skipped: skippedAll });
var check1 = checkXml(all);
check('whole detail with mixed items: output parses', check1.ok, check1.errors.join('; '));
check('whole detail: every drawable item is a group, the rest are reported',
  count(all, /<g data-id=/g) === 4 && skippedAll.length === 3, 'groups ' + count(all, /<g data-id=/g) + ' skipped ' + skippedAll.length);
check('whole detail: each group carries its kind', all.indexOf('data-kind="hatch"') >= 0 && all.indexOf('data-kind="dim"') >= 0);
check('whole detail: viewBox holds the drawing (x 0 to 2.5 plus the note)', (function () {
  var v = viewBoxOf(all);
  return v && v[0] <= 0 && v[0] + v[2] >= 2.5 + 2 && v[1] <= 0 && v[1] + v[3] >= 3;
})());
check('whole detail: the same input gives the same string', fromItems(mixed, { title: 'Wall detail', scaleKey: '3"=1\'-0"' }) === all);

// The checker itself must catch broken XML
check('checker: catches an unclosed tag', !checkXml('<svg xmlns="x"><g></svg>').ok);
check('checker: catches a bare ampersand in text', !checkXml('<svg><text>A & B</text></svg>').ok);
check('checker: catches a raw < in an attribute', !checkXml('<svg><path d="<"/></svg>').ok);
check('checker: accepts a well-formed document', checkXml('<svg><text a="1">A &amp; B</text></svg>').ok);

console.log(failures ? failures + ' failed, ' + passes + ' passed' : 'all ' + passes + ' svg export checks passed');
process.exit(failures ? 1 : 0);
