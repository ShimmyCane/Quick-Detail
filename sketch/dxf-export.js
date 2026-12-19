// Quick Detail — DXF export (QD-PORT-006). Pure: no DOM, no file access, so the same file runs in the page and in Node tests.
// SK.dxf.fromItems(items, options) turns a detail's items into an ASCII DXF file, AutoCAD R12 (AC1009).
//
// What it writes, for each item kind in docs/format/detail-format.md:
//   stroke  -> LINE segments on DETAIL_LINES (a curve is a chain of short segments; no LWPOLYLINE, which R12 does not have)
//   note    -> one TEXT per line of text on DETAIL_TEXT; one LINE chain per leader on DETAIL_LEADERS
//   dim     -> extension lines, a dimension line and a TEXT value on DETAIL_DIMS; an angular dim's arc is 24 segments
//   hatch   -> the closed boundary as LINE segments on DETAIL_HATCH (the pattern itself is not drawn)
//   image   -> the picture's outline box on DETAIL_IMAGES (the picture itself is not exported)
//   block   -> not drawn: its source detail is not in this record. Reported.
//
// Units: real inches. $INSUNITS is 1 (inches). Sheet y grows downward; DXF y grows upward, so y is written negated
// unless options.flipY is false. Numbers are written with up to 10 decimal places, trailing zeros removed.
// Line endings: CRLF on every line, and the file ends with a CRLF after "EOF". The number of lines is always even.
//
// Invalid input: a coordinate or size that is not a finite number (or is larger than 1e12 in size) is skipped, not written.
// Each skipped value is listed in options.report, which is an array the caller passes in. Nothing is thrown for bad items.
(function (root) {
  'use strict';

  var SK = root.SK || {};
  var DXF = {};

  // Text height used when an item has no size. Paper inches, as SK.PAPER.text in sketch/units.js.
  var PAPER_TEXT = 3 / 32;
  var LINE_SPACING = 1.5;      // line pitch of a note, as a multiple of its text height (sketch/annot.js)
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

  function isNum(v) { return typeof v === 'number' && isFinite(v) && Math.abs(v) <= MAX_ABS; }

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

  function text(out, layer, at, height, str, flip) {
    var P = pt(at, flip);
    var clean = String(str).replace(/[\x00-\x1f]/g, ' ');
    out.push([0, 'TEXT'], [8, layer],
      [10, fmt(P[0])], [20, fmt(P[1])], [30, '0'],
      [40, fmt(height)], [1, clean], [50, '0']);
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

  KINDS.note = function (out, item, ctx, factor, flip) {
    var at = ctx.point(item.at, 'at');
    var h = ctx.size(item.size, factor);
    if (at && h) {
      var raw = item.text == null ? '' : String(item.text);
      raw.replace(/\r/g, '').split('\n').forEach(function (str, i) {
        if (str === '') return;
        // The baseline of the first line sits one text height below the top of the box (y grows downward).
        var base = [at[0], at[1] + h + i * LINE_SPACING * h];
        text(out, LAYERS.text, base, h, str, flip);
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

  KINDS.dim = function (out, item, ctx, factor, flip) {
    var p1 = ctx.point(item.p1, 'p1');
    var p2 = ctx.point(item.p2, 'p2');
    var at = ctx.point(item.at, 'at');
    var h = ctx.size(item.size, factor);
    var mode = item.mode;
    var ext = [], dimLine = [], measured, mid, valueText;

    if (mode === 'ortho') {
      if (!p1 || !p2 || !at) return;
      if (item.orient !== 'v' && item.orient !== 'h') { ctx.skip('orient is not h or v'); return; }
      var a, b;
      if (item.orient === 'v') {
        a = [at[0], p1[1]]; b = [at[0], p2[1]];
        measured = Math.abs(p2[1] - p1[1]);
      } else {
        a = [p1[0], at[1]]; b = [p2[0], at[1]];
        measured = Math.abs(p2[0] - p1[0]);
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
      measured = L;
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
      measured = Math.abs(sweep) * 180 / Math.PI;
      valueText = fmt(measured, 4) + ' deg';
    } else {
      ctx.skip('mode is not ortho, aligned or angular');
      return;
    }

    ext.forEach(function (e) { line(out, LAYERS.dims, e[0], e[1], flip); });
    chain(out, LAYERS.dims, dimLine, flip, false);

    if (!mid) mid = [(dimLine[0][0] + dimLine[dimLine.length - 1][0]) / 2, (dimLine[0][1] + dimLine[dimLine.length - 1][1]) / 2];
    if (typeof item.text === 'string') valueText = item.text;
    else if (valueText == null) valueText = fmt(measured, 4);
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
    chain(out, LAYERS.hatch, pts, flip, true);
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
    var flip = opt.flipY !== false;
    var report = Array.isArray(opt.report) ? opt.report : null;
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
      KINDS[kind](out, item, ctx, factor, flip);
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
