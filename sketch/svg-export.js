// Quick Detail — SVG export of a detail's geometry: vectors in real inches, not a screenshot.
// Pure: runs in the page and in Node. SK.svg.fromItems(items, options) returns one SVG document as a string.
//
// Units: one SVG user unit is one real inch. The root has width and height in inches and a viewBox in the same
// units, so a viewer or CAD import reads 1 unit = 1 inch. The root also carries data-qd-units="in" and
// data-qd-scale-factor (real inches per paper inch). The y axis grows downward, as on the sheet, so there is no flip.
//
// Options (all optional):
//   factor     real inches per paper inch (default 4, the default scale 3"=1'-0")
//   scaleKey   the scale's name, written as data-qd-scale
//   margin     inches of space around the drawing (default 0.25). An empty detail is a 1 x 1 inch sheet.
//   ink        colour for ink and for any pen that is not known (default #000000)
//   mono       true: every pen is drawn in ink
//   caps       true: note text in capitals, as the sheet shows it
//   roundTo    rounding for dimension text, as in SK.dimText
//   measure    function(text, size) -> width in inches. Default: half the text height per character.
//   title      text for a <title> element
//   skipped    an array; each item left out is pushed as { id, kind, reason }
//
// What is drawn: stroke (a polyline; curves are already sampled points, and pressure is not used), note (its text
// lines, leaders and arrowheads), dim (extension lines, dimension line, ticks or arrows, text), hatch (pattern lines,
// stipple dots, solid fills, and the outline when set). Not drawn: image (a picture) and block (a reference to
// another detail); both are left out and listed in skipped. Rectangles and circles are not item kinds in the format,
// so there is nothing to draw for them.
//
// Text is written as <text> with every character escaped (&, <, >, quotes). Control characters that XML forbids are
// removed. A number that is not finite is dropped: a bad stroke point is left out, a note leader or hatch with a bad
// point is left out, and an item whose anchor point is bad is skipped.
(function (root) {
  'use strict';

  var SK = root.SK || {};
  SK.svg = SK.svg || {};

  var NS = 'http://www.w3.org/2000/svg';
  var DEFAULT_FACTOR = 4;
  var DEFAULT_MARGIN = 0.25;
  var DEFAULT_INK = '#000000';
  var FONT = 'Arial, Helvetica, sans-serif';
  var HEX = /^#[0-9a-f]{6}$/i;
  // Characters XML 1.0 does not allow. Tab, line feed and carriage return are allowed and kept.
  var BAD_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;

  function finite(v) { return typeof v === 'number' && isFinite(v); }
  function okPt(p) { return Array.isArray(p) && p.length >= 2 && finite(p[0]) && finite(p[1]); }
  function okPts(list) {
    return Array.isArray(list) ? list.filter(okPt).map(function (p) { return [p[0], p[1]]; }) : [];
  }
  // A number as SVG writes it: up to six decimals, no negative zero.
  function num(v) { return String((Math.round(v * 1e6) / 1e6) + 0); }

  // Escapes text for an XML text node or a double-quoted attribute.
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }
  SK.svg.escape = esc;

  function cleanText(s) { return String(s).replace(BAD_CHARS, ''); }

  function defaultMeasure(text, size) { return String(text).length * size * 0.5; }

  function contextOf(o) {
    var factor = finite(o.factor) && o.factor > 0 ? o.factor : DEFAULT_FACTOR;
    var ink = typeof o.ink === 'string' && HEX.test(o.ink) ? o.ink : DEFAULT_INK;
    return {
      factor: factor,
      ink: ink,
      mono: !!o.mono,
      annoW: SK.PAPER.line * factor,
      ac: {
        factor: factor,
        caps: !!o.caps,
        roundTo: o.roundTo,
        measure: typeof o.measure === 'function' ? o.measure : defaultMeasure
      },
      box: { minx: Infinity, miny: Infinity, maxx: -Infinity, maxy: -Infinity }
    };
  }

  // Widens the drawing's box to take in one point.
  function grow(cx, x, y) {
    var b = cx.box;
    if (x < b.minx) b.minx = x;
    if (x > b.maxx) b.maxx = x;
    if (y < b.miny) b.miny = y;
    if (y > b.maxy) b.maxy = y;
  }

  // The pen colour as a colour SVG can use. Names come from SK.PENS, #rrggbb is kept, anything else is the ink.
  function colourOf(c, cx) {
    if (cx.mono || c == null || c === 'ink') return cx.ink;
    if (typeof c !== 'string') return cx.ink;
    if (SK.PENS && Object.prototype.hasOwnProperty.call(SK.PENS, c)) return SK.PENS[c];
    if (HEX.test(c)) return c;
    return cx.ink;
  }

  function pathD(pts, closed) {
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + num(p[0]) + ' ' + num(p[1]); }).join('');
    return closed ? d + 'Z' : d;
  }

  function growPts(cx, pts, r) {
    pts.forEach(function (p) { grow(cx, p[0] - r, p[1] - r); grow(cx, p[0] + r, p[1] + r); });
  }

  // A drawing primitive from annot.js or hatch.js (path, dot, text) as one SVG element, or null when it has no
  // usable geometry. A primitive with any bad number is dropped whole, because its shape would be wrong.
  function primSvg(pr, col, width, cx) {
    if (!pr || typeof pr !== 'object') return null;
    if (pr.k === 'path') {
      if (!Array.isArray(pr.pts) || !pr.pts.every(okPt)) return null;
      var pts = pr.pts.map(function (p) { return [p[0], p[1]]; });
      if (pts.length < (pr.fill ? 3 : 2)) return null;
      growPts(cx, pts, 0);
      var closed = !!(pr.closed || pr.fill);
      var d = pathD(pts, closed);
      if (pr.fill) return '<path d="' + d + '" fill="' + col + '" stroke="none"/>';
      var w = width * (pr.heavy ? 2.4 : 1);
      return '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + num(w) +
        '" stroke-linecap="round" stroke-linejoin="round"/>';
    }
    if (pr.k === 'dot') {
      if (!okPt(pr.c) || !finite(pr.r) || pr.r < 0) return null;
      growPts(cx, [pr.c], pr.r);
      return '<circle cx="' + num(pr.c[0]) + '" cy="' + num(pr.c[1]) + '" r="' + num(pr.r) + '" fill="' + col + '"/>';
    }
    if (pr.k === 'text') {
      if (!okPt(pr.at) || !finite(pr.size) || pr.size <= 0) return null;
      var text = cleanText(pr.text == null ? '' : pr.text);
      if (text === '') return null;
      var tw = cx.ac.measure(text, pr.size);
      if (!finite(tw) || tw < 0) tw = 0;
      var x = pr.at[0], y = pr.at[1], s = pr.size, rot = finite(pr.rot) ? pr.rot : 0;
      var x0 = pr.align === 'right' ? -tw : pr.align === 'center' ? -tw / 2 : 0;
      var cs = Math.cos(rot), sn = Math.sin(rot);
      [[x0, -s], [x0 + tw, -s], [x0 + tw, s * 0.25], [x0, s * 0.25]].forEach(function (q) {
        grow(cx, x + q[0] * cs - q[1] * sn, y + q[0] * sn + q[1] * cs);
      });
      var anchor = pr.align === 'right' ? 'end' : pr.align === 'center' ? 'middle' : 'start';
      var turn = rot !== 0 ? ' transform="rotate(' + num(rot * 180 / Math.PI) + ' ' + num(x) + ' ' + num(y) + ')"' : '';
      return '<text' + turn + ' x="' + num(x) + '" y="' + num(y) + '" font-size="' + num(s) +
        '" text-anchor="' + anchor + '" fill="' + col + '" font-family="' + esc(FONT) + '">' + esc(text) + '</text>';
    }
    return null;
  }

  function primsOut(prims, col, width, cx) {
    var out = [];
    (prims || []).forEach(function (pr) {
      var el = primSvg(pr, col, width, cx);
      if (el) out.push(el);
    });
    return out;
  }

  // A polyline of a stroke. Bad points are dropped; one point left is a dot.
  function strokeOut(it, col, cx) {
    var pts = okPts(it.pts);
    if (!pts.length) return { els: [], reason: 'no usable points' };
    var w = finite(it.w) && it.w > 0 ? it.w : SK.WEIGHTS.w1 * cx.factor;
    if (pts.length === 1) {
      growPts(cx, pts, w / 2);
      return { els: ['<circle cx="' + num(pts[0][0]) + '" cy="' + num(pts[0][1]) + '" r="' + num(w / 2) + '" fill="' + col + '"/>'] };
    }
    growPts(cx, pts, w / 2);
    return {
      els: ['<path d="' + pathD(pts, false) + '" fill="none" stroke="' + col + '" stroke-width="' + num(w) +
        '" stroke-linecap="round" stroke-linejoin="round"/>']
    };
  }

  // A note: its layout from annot.js. Leaders with a bad tip or bad bends are cut down, and a bad anchor skips the note.
  function noteOut(it, col, cx) {
    if (!okPt(it.at)) return { els: [], reason: 'anchor point is not a number pair' };
    var leaders = (Array.isArray(it.leaders) ? it.leaders : []).filter(function (ld) {
      return ld && okPt(ld.tip);
    }).map(function (ld) {
      return { id: ld.id, tip: [ld.tip[0], ld.tip[1]], bends: okPts(ld.bends), arrow: ld.arrow };
    });
    var clean = {
      id: it.id, kind: 'note', text: it.text == null ? '' : cleanText(it.text),
      at: [it.at[0], it.at[1]],
      width: finite(it.width) && it.width > 0 ? it.width : 0,
      height: finite(it.height) ? it.height : null,
      size: finite(it.size) && it.size > 0 ? it.size : undefined,
      justify: it.justify, leaders: leaders
    };
    var lay = SK.noteLayout(clean, cx.ac);
    return { els: primsOut(lay.prims, col, cx.annoW, cx) };
  }

  // A dimension: its layout from annot.js. Needs its two measured points (and the vertex, when angular).
  function dimOut(it, col, cx) {
    if (!okPt(it.at) || !okPt(it.p1) || !okPt(it.p2)) return { els: [], reason: 'a point is not a number pair' };
    var mode = it.mode;
    if (mode !== 'ortho' && mode !== 'aligned' && mode !== 'angular') return { els: [], reason: 'unknown dimension mode' };
    if (mode === 'angular' && !okPt(it.vertex)) return { els: [], reason: 'angular dimension has no vertex' };
    var clean = {
      id: it.id, kind: 'dim', mode: mode,
      p1: [it.p1[0], it.p1[1]], p2: [it.p2[0], it.p2[1]],
      at: [it.at[0], it.at[1]],
      vertex: okPt(it.vertex) ? [it.vertex[0], it.vertex[1]] : null,
      text: it.text == null ? null : cleanText(it.text),
      size: finite(it.size) && it.size > 0 ? it.size : undefined,
      end: it.end, roundTo: it.roundTo
    };
    if (mode === 'ortho') {
      clean.orient = it.orient === 'v' || it.orient === 'h' ? it.orient : SK.orthoOrient(clean.p1, clean.p2, clean.at);
    }
    var lay = SK.dimLayout(clean, cx.ac);
    return { els: primsOut(lay.prims, col, cx.annoW, cx) };
  }

  // A hatch: its fill lines from hatch.js inside its polygon, and its outline when set.
  function hatchOut(it, col, cx) {
    var pts = okPts(it.pts);
    if (pts.length < 3) return { els: [], reason: 'a hatch needs three points' };
    var clean = { kind: 'hatch', pattern: it.pattern, pts: pts, outline: !!it.outline };
    var prims = SK.hatchPrims(clean, cx.factor);
    var els = primsOut(prims, col, cx.annoW, cx);
    return { els: els, reason: 'no fill for pattern "' + String(it.pattern) + '"' };
  }

  // Draws one item. Returns { els, reason } where reason says why nothing was drawn.
  function drawItem(it, cx) {
    if (!it || typeof it !== 'object') return { els: [], reason: 'not an item' };
    var col = colourOf(it.c, cx);
    var r;
    if (it.kind === 'stroke') r = strokeOut(it, col, cx);
    else if (it.kind === 'note') r = noteOut(it, col, cx);
    else if (it.kind === 'dim') r = dimOut(it, col, cx);
    else if (it.kind === 'hatch') r = hatchOut(it, col, cx);
    else if (it.kind === 'image') return { els: [], reason: 'pictures are not exported' };
    else if (it.kind === 'block') return { els: [], reason: 'references to other details are not exported' };
    else return { els: [], reason: 'unknown kind' };
    if (!r.els.length) return { els: [], reason: r.reason || 'no drawable geometry' };
    return { els: r.els, reason: null };
  }

  // Builds one SVG document from a detail's items. Items are drawn in order; see the header for options.
  SK.svg.fromItems = function (items, options) {
    var o = options || {};
    var cx = contextOf(o);
    var skipped = Array.isArray(o.skipped) ? o.skipped : null;
    var groups = [];
    (Array.isArray(items) ? items : []).forEach(function (it) {
      var r = drawItem(it, cx);
      var id = it && it.id != null ? String(it.id) : '';
      var kind = it && it.kind != null ? String(it.kind) : '';
      if (r.els.length) {
        groups.push('<g data-id="' + esc(id) + '" data-kind="' + esc(kind) + '">\n' + r.els.join('\n') + '\n</g>');
      } else if (skipped) {
        skipped.push({ id: id, kind: kind, reason: r.reason });
      }
    });

    var margin = finite(o.margin) && o.margin >= 0 ? o.margin : DEFAULT_MARGIN;
    var b = cx.box;
    var x0 = 0, y0 = 0, W = 1, H = 1;
    if (b.minx <= b.maxx && b.miny <= b.maxy) {
      x0 = b.minx - margin;
      y0 = b.miny - margin;
      W = b.maxx - b.minx + 2 * margin;
      H = b.maxy - b.miny + 2 * margin;
    }

    var out = '<?xml version="1.0" encoding="UTF-8"?>\n';
    out += '<svg xmlns="' + NS + '" width="' + num(W) + 'in" height="' + num(H) + 'in" viewBox="' +
      num(x0) + ' ' + num(y0) + ' ' + num(W) + ' ' + num(H) + '" data-qd-units="in" data-qd-scale-factor="' +
      num(cx.factor) + '"' + (o.scaleKey != null ? ' data-qd-scale="' + esc(o.scaleKey) + '"' : '') + '>\n';
    if (o.title != null) out += '<title>' + esc(cleanText(o.title)) + '</title>\n';
    if (groups.length) out += groups.join('\n') + '\n';
    return out + '</svg>\n';
  };

  root.SK = SK;
  if (typeof module !== 'undefined' && module.exports) module.exports = SK;
})(typeof window !== 'undefined' ? window : globalThis);
