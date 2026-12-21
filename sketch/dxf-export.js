// Quick Detail — DXF export (QD-PORT-006). Pure: no DOM, no file access, so the same file runs in the page and in Node tests.
// SK.dxf.fromItems(items, options) turns a detail's items into DXF text, AutoCAD R12 (AC1009). The text is Unicode
// in JavaScript; SK.dxf.toBytes(text) turns it into the bytes of the file (see "Text" below).
//
// What it writes, for each item kind in docs/format/detail-format.md:
//   stroke  -> LINE segments on DETAIL_LINES (a curve is a chain of short segments; no LWPOLYLINE, which R12 does not have)
//   note    -> the text laid out as the sheet lays it out (SK.noteLayout in sketch/annot.js: the same wrap, lines and
//              justify), one TEXT per line on DETAIL_TEXT; one LINE chain per leader on DETAIL_LEADERS
//   dim     -> extension lines, a dimension line and a TEXT value on DETAIL_DIMS; the value is the sheet's text
//              (SK.dimText: the measured value, rounded as the app rounds it, with <> standing for it); an angular
//              dim's arc is 24 segments
//   hatch   -> the closed boundary as LINE segments on DETAIL_HATCH, only when the outline is set (as in the SVG).
//              The pattern itself is not drawn
//   image   -> the picture's outline box on DETAIL_IMAGES (the picture itself is not exported)
//   block   -> not drawn: its source detail is not in this record. Reported.
//
// Text: this follows AutoCAD's pre-2007 rules (R12 and R2004 and older are single-byte text, not UTF-8; UTF-8 is only
// used from R2007 on). The header says $DWGCODEPAGE ANSI_1252. toBytes writes each character as follows:
//   ASCII (below 0x80)                  -> its one byte
//   Windows-1252 characters             -> their one byte (0x80-0x9F from a small table, 0xA0-0xFF as Latin-1), e.g. e acute is E9
//   any other character, and each half of a surrogate pair -> \U+XXXX (4 hex digits, uppercase), e.g. Cyrillic is \U+0416
//   a backslash followed by U+ in the text -> \U+005C, so it is not read as an escape
// The file contains no UTF-8 sequences. Needs sketch/annot.js loaded first (note layout and dimension text come from it).
//
// Units: real inches. $INSUNITS is 1 (inches). Sheet y grows downward; DXF y grows upward, so y is written negated
// unless options.flipY is false. Numbers are written with up to 10 decimal places, trailing zeros removed.
// Line endings: CRLF on every line, and the file ends with a CRLF after "EOF". The number of lines is always even.
//
// Options: factor (real inches per paper inch), flipY, roundTo (dimension rounding, as settings.roundTo), measure
// (function(text, size) -> width in inches, for note wrap; the page passes SK.measure), report.
//
// Invalid input: a coordinate or size that is not a finite number (or is larger than 1e12 in size) is skipped, not written.
// Each skipped value is listed in options.report, which is an array the caller passes in. Nothing is thrown for bad items.
(function (root) {
  'use strict';

  var SK = root.SK || {};
  var DXF = {};

  // Text height used when an item has no size. Paper inches, as SK.PAPER.text in sketch/units.js.
  var PAPER_TEXT = 3 / 32;
  var ARC_SEGMENTS = 24;
  var MAX_ABS = 1e12;

  var LAYERS = {
    lines: 'DETAIL_LINES',
    text: 'DETAIL_TEXT',
    dims: 'DETAIL_DIMS',
    leaders: 'DETAIL_LEADERS',
    hatch: 'DETAIL_HATCH',
    images: 'DETAIL_IMAGES'
  };
  var LAYER_LIST = [LAYERS.lines, LAYERS.text, LAYERS.dims, LAYERS.leaders, LAYERS.hatch, LAYERS.images];

  // Writes a number with up to 10 decimal places and no trailing zeros. -0 is written as 0.
  function fmt(n, places) {
    if (n === 0) return '0';
    var s = n.toFixed(places == null ? 10 : places);
    if (s.indexOf('.') >= 0) s = s.replace(/0+$/, '').replace(/\.$/, '');
    return s === '-0' ? '0' : s;
  }

  // Windows-1252 bytes 0x80-0x9F, as the Unicode code point each one stands for (null: not assigned in Windows-1252).
  var CP1252_HIGH = [0x20AC, null, 0x201A, 0x0192, 0x201E, 0x2026, 0x2020, 0x2021, 0x02C6, 0x2030, 0x0160, 0x2039, 0x0152, null, 0x017D, null,
    null, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2013, 0x2014, 0x02DC, 0x2122, 0x0161, 0x203A, 0x0153, null, 0x017E, 0x0178];
  var CP1252_BYTE = {};
  CP1252_HIGH.forEach(function (cp, i) { if (cp != null) CP1252_BYTE[cp] = 0x80 + i; });

  // The byte for one UTF-16 code unit, or null when it is written as a \U+XXXX escape instead.
  function cp1252Byte(u) {
    if (u < 0x80) return u;
    if (u >= 0xA0 && u <= 0xFF) return u;
    return Object.prototype.hasOwnProperty.call(CP1252_BYTE, u) ? CP1252_BYTE[u] : null;
  }

  // The file's bytes from its text (see "Text" at the top). Every character is one byte or one escape; no UTF-8.
  DXF.toBytes = function (text) {
    var s = String(text).replace(/\\(?=U\+)/g, '\\U+005C');
    var out = [];
    function pushAscii(str) { for (var k = 0; k < str.length; k++) out.push(str.charCodeAt(k)); }
    for (var i = 0; i < s.length; i++) {
      var u = s.charCodeAt(i);   // a UTF-16 code unit: an astral character arrives as two units, so two escapes
      var b = cp1252Byte(u);
      if (b != null) out.push(b);
      else pushAscii('\\U+' + ('000' + u.toString(16).toUpperCase()).slice(-4));
    }
    return new Uint8Array(out);
  };

  function isNum(v) { return typeof v === 'number' && isFinite(v) && Math.abs(v) <= MAX_ABS; }
  // The same default as sketch/svg-export.js when no measure function is given: half a text height per character.
  function defaultMeasure(text, size) { return String(text).length * size * 0.5; }

  function makeCtx(item, report) {
    var id = item && item.id != null ? item.id : null;
    var kind = item && typeof item.kind === 'string' ? item.kind : null;
    function push(entry) { if (report) report.push(entry); }
    return {
      // A value that is not a finite number. Reported with the field name it came from.
      bad: function (field, value) {
        push({ id: id, kind: kind, reason: 'invalid number', field: field, value: String(value) });
      },
      // A whole item, or part of one, that is not drawn for a reason that is not a bad number.
      skip: function (reason) { push({ id: id, kind: kind, reason: reason }); },
      // Reads [x, y] in sheet inches. Returns null and reports each bad number.
      point: function (p, field) {
        if (!Array.isArray(p)) { this.bad(field, p); return null; }
        var ok = true;
        if (!isNum(p[0])) { this.bad(field + '[0]', p[0]); ok = false; }
        if (!isNum(p[1])) { this.bad(field + '[1]', p[1]); ok = false; }
        return ok ? [p[0], p[1]] : null;
      },
      // A text height in real inches: the item's paper size times the factor. Null and reported when bad.
      size: function (v, factor) {
        if (v == null) return PAPER_TEXT * factor;
        if (!isNum(v) || v <= 0) { this.bad('size', v); return null; }
        return v * factor;
      }
    };
  }

  // Each entity is a list of [group code, value] pairs. Points are in sheet inches; the writer maps y when flipY is on.
  function pt(p, flip) { return [p[0], flip ? -p[1] : p[1]]; }

  function line(out, layer, a, b, flip) {
    var A = pt(a, flip), B = pt(b, flip);
    out.push([0, 'LINE'], [8, layer],
      [10, fmt(A[0])], [20, fmt(A[1])], [30, '0'],
      [11, fmt(B[0])], [21, fmt(B[1])], [31, '0']);
  }

  // A chain of segments through pts, in order. Fewer than two points draws nothing.
  function chain(out, layer, pts, flip, closed) {
    for (var i = 1; i < pts.length; i++) line(out, layer, pts[i - 1], pts[i], flip);
    if (closed && pts.length > 2) line(out, layer, pts[pts.length - 1], pts[0], flip);
  }

  // One TEXT entity. align is 'left' (the default), 'center' or 'right'; the second alignment point (11, 21) is then
  // the same point, which R12 needs for a justified TEXT.
  function text(out, layer, at, height, str, flip, align) {
    var P = pt(at, flip);
    var clean = String(str).replace(/[\x00-\x1f]/g, ' ');
    var just = align === 'center' ? 1 : align === 'right' ? 2 : 0;
    var e = [[0, 'TEXT'], [8, layer],
      [10, fmt(P[0])], [20, fmt(P[1])], [30, '0'],
      [40, fmt(height)], [1, clean], [50, '0']];
    if (just) e.push([72, String(just)], [11, fmt(P[0])], [21, fmt(P[1])], [31, '0']);
    out.push.apply(out, e);
  }

  // ---------------------------------------------------------------
  // One function per item kind. Each draws into out, and reports what it could not draw.
  // ---------------------------------------------------------------

  var KINDS = {};

  KINDS.stroke = function (out, item, ctx, factor, flip) {
    if (!Array.isArray(item.pts)) { ctx.skip('pts is not a list'); return; }
    var pts = [];
    item.pts.forEach(function (p, i) {
      var q = ctx.point(p, 'pts[' + i + ']');
      if (q) pts.push(q);
    });
    if (pts.length < 2) { ctx.skip('fewer than 2 valid points'); return; }
    chain(out, LAYERS.lines, pts, flip, false);
  };

  KINDS.note = function (out, item, ctx, factor, flip, ac) {
    var at = ctx.point(item.at, 'at');
    var h = ctx.size(item.size, factor);
    if (at && h) {
      // The lines come from the sheet's own layout: the same wrap, width, box height and justify (SK.noteLayout).
      var lay = SK.noteLayout({
        id: item.id, kind: 'note', text: item.text == null ? '' : String(item.text), at: at,
        width: isNum(item.width) && item.width > 0 ? item.width : 0,
        height: isNum(item.height) ? item.height : null,
        size: item.size, justify: item.justify, leaders: []
      }, ac);
      lay.prims.forEach(function (pr) {
        if (pr.k !== 'text') return;
        text(out, LAYERS.text, pr.at, h, pr.text, flip, pr.align);
      });
    }
    var leaders = Array.isArray(item.leaders) ? item.leaders : [];
    leaders.forEach(function (ld, i) {
      var pts = [];
      if (at) pts.push(at);   // a leader starts at the top-left corner of the note's box
      if (ld && Array.isArray(ld.bends)) {
        ld.bends.forEach(function (b, j) {
          var q = ctx.point(b, 'leaders[' + i + '].bends[' + j + ']');
          if (q) pts.push(q);
        });
      }
      var tip = ctx.point(ld && ld.tip, 'leaders[' + i + '].tip');
      if (tip) pts.push(tip);
      chain(out, LAYERS.leaders, pts, flip, false);
    });
  };

  KINDS.dim = function (out, item, ctx, factor, flip, ac) {
    var p1 = ctx.point(item.p1, 'p1');
    var p2 = ctx.point(item.p2, 'p2');
    var at = ctx.point(item.at, 'at');
    var h = ctx.size(item.size, factor);
    var mode = item.mode;
    var ext = [], dimLine = [], mid, valueText;

    if (mode === 'ortho') {
      if (!p1 || !p2 || !at) return;
      if (item.orient !== 'v' && item.orient !== 'h') { ctx.skip('orient is not h or v'); return; }
      var a, b;
      if (item.orient === 'v') {
        a = [at[0], p1[1]]; b = [at[0], p2[1]];
      } else {
        a = [p1[0], at[1]]; b = [p2[0], at[1]];
      }
      ext = [[p1, a], [p2, b]];
      dimLine = [a, b];
    } else if (mode === 'aligned') {
      if (!p1 || !p2 || !at) return;
      var Lx = p2[0] - p1[0], Ly = p2[1] - p1[1], L = Math.hypot(Lx, Ly);
      if (!(L > 0)) { ctx.skip('zero length'); return; }
      var nx = -Ly / L, ny = Lx / L;
      var off = (at[0] - p1[0]) * nx + (at[1] - p1[1]) * ny;
      var A = [p1[0] + nx * off, p1[1] + ny * off];
      var B = [p2[0] + nx * off, p2[1] + ny * off];
      ext = [[p1, A], [p2, B]];
      dimLine = [A, B];
    } else if (mode === 'angular') {
      var v = ctx.point(item.vertex, 'vertex');
      if (!p1 || !p2 || !at || !v) return;
      var r = Math.hypot(at[0] - v[0], at[1] - v[1]);
      if (!(r > 0)) { ctx.skip('zero radius'); return; }
      var a1 = Math.atan2(p1[1] - v[1], p1[0] - v[0]);
      var a2 = Math.atan2(p2[1] - v[1], p2[0] - v[0]);
      var sweep = a2 - a1;
      while (sweep > Math.PI) sweep -= 2 * Math.PI;
      while (sweep <= -Math.PI) sweep += 2 * Math.PI;
      var arc = [];
      for (var k = 0; k <= ARC_SEGMENTS; k++) {
        var ang = a1 + sweep * k / ARC_SEGMENTS;
        arc.push([v[0] + r * Math.cos(ang), v[1] + r * Math.sin(ang)]);
      }
      ext = [[p1, arc[0]], [p2, arc[ARC_SEGMENTS]]];
      dimLine = arc;
      mid = [v[0] + r * Math.cos(a1 + sweep / 2), v[1] + r * Math.sin(a1 + sweep / 2)];
    } else {
      ctx.skip('mode is not ortho, aligned or angular');
      return;
    }

    ext.forEach(function (e) { line(out, LAYERS.dims, e[0], e[1], flip); });
    chain(out, LAYERS.dims, dimLine, flip, false);

    if (!mid) mid = [(dimLine[0][0] + dimLine[dimLine.length - 1][0]) / 2, (dimLine[0][1] + dimLine[dimLine.length - 1][1]) / 2];
    // The value text is the sheet's: SK.dimText measures, rounds and applies any <> override, as the app does.
    valueText = SK.dimText({
      id: item.id, kind: 'dim', mode: mode, p1: p1, p2: p2, vertex: v || null, at: at,
      orient: item.orient, text: item.text == null ? null : String(item.text), roundTo: item.roundTo
    }, ac);
    if (h && valueText !== '') text(out, LAYERS.dims, mid, h, valueText, flip);
  };


  KINDS.hatch = function (out, item, ctx, factor, flip) {
    if (!Array.isArray(item.pts)) { ctx.skip('pts is not a list'); return; }
    var pts = [];
    item.pts.forEach(function (p, i) {
      var q = ctx.point(p, 'pts[' + i + ']');
      if (q) pts.push(q);
    });
    if (pts.length < 3) { ctx.skip('fewer than 3 valid points'); return; }
    // The boundary is drawn only when the outline is set, as the SVG does. Without it the hatch draws nothing.
    if (item.outline === true) chain(out, LAYERS.hatch, pts, flip, true);
  };

  KINDS.image = function (out, item, ctx, factor, flip) {
    var at = ctx.point(item.at, 'at');
    var w = item.w, h = item.h, rot = item.rot == null ? 0 : item.rot;
    var okW = isNum(w), okH = isNum(h), okR = isNum(rot);
    if (!okW) ctx.bad('w', w);
    if (!okH) ctx.bad('h', h);
    if (!okR) ctx.bad('rot', rot);
    if (!at || !okW || !okH || !okR) return;
    if (w <= 0 || h <= 0) { ctx.skip('width or height is zero or negative'); return; }
    var c = Math.cos(rot), s = Math.sin(rot);
    var corners = [[0, 0], [w, 0], [w, h], [0, h]].map(function (d) {
      return [at[0] + d[0] * c - d[1] * s, at[1] + d[0] * s + d[1] * c];
    });
    chain(out, LAYERS.images, corners, flip, true);
  };

  KINDS.block = function (out, item, ctx) {
    ctx.skip('not drawn: a block shows another detail, which is not in this record');
  };

  // ---------------------------------------------------------------
  // The file
  // ---------------------------------------------------------------

  function assemble(entities) {
    var head = [
      [0, 'SECTION'], [2, 'HEADER'],
      [9, '$ACADVER'], [1, 'AC1009'],
      [9, '$DWGCODEPAGE'], [3, 'ANSI_1252'],
      [9, '$INSUNITS'], [70, '1'],
      [9, '$MEASUREMENT'], [70, '0'],
      [0, 'ENDSEC']
    ];
    var tables = [
      [0, 'SECTION'], [2, 'TABLES'],
      [0, 'TABLE'], [2, 'LTYPE'], [70, '1'],
      [0, 'LTYPE'], [2, 'CONTINUOUS'], [70, '0'], [3, 'Solid line'], [72, '65'], [73, '0'], [40, '0'],
      [0, 'ENDTAB'],
      [0, 'TABLE'], [2, 'LAYER'], [70, String(LAYER_LIST.length + 1)],
      [0, 'LAYER'], [2, '0'], [70, '0'], [62, '7'], [6, 'CONTINUOUS']
    ];
    LAYER_LIST.forEach(function (name) {
      tables.push([0, 'LAYER'], [2, name], [70, '0'], [62, '7'], [6, 'CONTINUOUS']);
    });
    tables.push([0, 'ENDTAB'], [0, 'ENDSEC']);
    var body = [[0, 'SECTION'], [2, 'ENTITIES']].concat(entities, [[0, 'ENDSEC'], [0, 'EOF']]);
    return head.concat(tables, body).map(function (p) { return p[0] + '\r\n' + p[1]; }).join('\r\n') + '\r\n';
  }

  // items: the detail's items array. options: { factor (real inches per paper inch, default 1), flipY (default true),
  // report (an array the caller passes in; every skipped value or item is pushed here) }.
  // Returns the DXF file as one string.
  DXF.fromItems = function (items, options) {
    var opt = options || {};
    var factor = opt.factor == null ? 1 : opt.factor;
    if (!(typeof factor === 'number' && isFinite(factor) && factor > 0)) {
      throw new Error('DXF export: factor must be a positive number');
    }
    if (!SK.noteLayout || !SK.dimText) throw new Error('DXF export: sketch/annot.js must be loaded first');
    var flip = opt.flipY !== false;
    var report = Array.isArray(opt.report) ? opt.report : null;
    // The layout context for note wrap and dimension text: the factor, the rounding and the measure, as the sheet has them.
    var ac = {
      factor: factor,
      caps: false,
      roundTo: opt.roundTo,
      measure: typeof opt.measure === 'function' ? opt.measure : defaultMeasure
    };
    if (items != null && !Array.isArray(items)) {
      if (report) report.push({ id: null, kind: null, reason: 'items is not a list' });
    }
    var list = Array.isArray(items) ? items : [];
    var out = [];
    list.forEach(function (item) {
      var ctx = makeCtx(item, report);
      var kind = item && typeof item.kind === 'string' ? item.kind : null;
      if (!kind || !Object.prototype.hasOwnProperty.call(KINDS, kind)) {
        ctx.skip('unknown kind');
        return;
      }
      KINDS[kind](out, item, ctx, factor, flip, ac);
    });
    return assemble(out);
  };

  DXF.LAYERS = LAYERS;
  DXF.LAYER_LIST = LAYER_LIST;
  DXF.formatNumber = fmt;

  SK.dxf = DXF;
  root.SK = SK;
  if (typeof module !== 'undefined' && module.exports) module.exports = SK;
})(typeof window !== 'undefined' ? window : globalThis);
