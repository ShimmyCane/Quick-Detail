// Quick Detail — drawing from JSON. A plain description of a detail (lines, rectangles, hatches, notes, dimensions)
// becomes the same items the drawing tools make, so it can be opened, edited, undone and exported like any other detail.
// Pure: runs in the page and in Node tests.
//
// Spec (all positions are real inches, x to the right, y down; see docs/examples/window-sill-concrete-12in.json):
// {
//   "name": "Interior window sill, 12in concrete wall",
//   "scale": "3\"=1'-0\"",            optional, default 3"=1'-0"
//   "tags": ["window", "wall"],       optional, chips shown on the detail
//   "items": [
//     { "kind": "line", "pts": [[x, y], ...], "weight": "w3", "pen": "ink" },
//     { "kind": "rect", "x": 0, "y": 0, "w": 12, "h": 30, "weight": "w2" },
//     { "kind": "hatch", "pattern": "concrete", "pts": [[x, y], ...], "outline": true },
//     { "kind": "note", "text": "WOOD SILL", "at": [x, y], "width": 12, "tip": [x, y], "arrow": "filled" },
//     { "kind": "dim", "mode": "ortho", "p1": [x, y], "p2": [x, y], "at": [x, y] }
//   ]
// }
// weight: w1 extra fine, w2 fine (default), w3 medium, w4 heavy. pen: ink (default), red, blue, yellow, green.
// hatch pattern: any key in SK.HATCHES (concrete, wood1, insulation, cmu, steel, ...).
// note: text is wrapped to width; the box top-left is at; tip is where the arrow points. Optional "tips": [[x, y], ...] for more arrows.
// dim: mode ortho (horizontal or vertical, read from the drag) or aligned. at is a point on the dimension line's offset side.
// text_scale (optional): text size as a multiple of the paper text size. A number sets every note and dim. An object sets
//   them by class: { "title": 6, "note": 4, "small": 3.5, "dim": 3.5 }. A note's class is its "text_class" (default "note").
//   Without it, text is the paper size, as before.
// A note or dim may also carry its own "text_scale" (a number), which wins over the spec-level one for that item. The
//   parallel writes it only when the item's size is not the paper size (see sketch/parallel.js).
//
// Partial import: each item is built on its own. An item that cannot be read is left out and listed in the result's
// "skipped" list, as { index, reason } (index is the item's 1-based position in the spec's list). The other items still
// come out, in order. Only a spec-level problem (no items list, an unknown scale) throws.
(function (root) {
  'use strict';

  var SK = root.SK || {};

  // Spec-level errors: the whole spec cannot be used.
  function fail(msg) { throw new Error('Drawing spec: ' + msg); }

  // Item-level errors: the message names the part's problem only. The caller records it as a skipped part.
  function itemFail(msg) { throw new Error(msg); }

  function point(p, label) {
    if (!Array.isArray(p) || p.length < 2 || !isFinite(p[0]) || !isFinite(p[1])) itemFail(label + ' needs a point [x, y] in inches');
    return [Number(p[0]), Number(p[1])];
  }

  function pointList(pts, label, min) {
    if (!Array.isArray(pts) || pts.length < min) itemFail(label + ' needs at least ' + min + ' points');
    return pts.map(function (p) { return point(p, label); });
  }

  function penOf(name) {
    var key = name || 'ink';
    if (key !== 'ink' && !SK.PENS[key] && !SK.isHex(key)) itemFail('pen "' + key + '" is unknown (use ink, ' + Object.keys(SK.PENS).join(', ') + ', or #rrggbb)');
    return key;
  }

  function weightOf(name) {
    var key = name || 'w2';
    if (!SK.WEIGHTS[key]) itemFail('weight "' + key + '" is unknown (use w1, w2, w3 or w4)');
    return key;
  }

  // A stroke: the same shape the pen makes, with no pressure or timing. The page smooths strokes through their points,
  // so each interior corner is listed twice: the smoothing then keeps the corner sharp.
  function stroke(id, pts, weight, pen, f) {
    var out = [];
    pts.forEach(function (p, i) {
      out.push([p[0], p[1], 0.5, 0]);
      if (i > 0 && i < pts.length - 1) out.push([p[0], p[1], 0.5, 0]);
    });
    return { id: id, kind: 'stroke', t0: 0, w: SK.WEIGHTS[weight] * f, c: pen, pts: out };
  }

  // The text size multiple for one note or dim, from the spec's text_scale. 1 when the spec sets none.
  function textFactor(src, ts) {
    if (ts === undefined || ts === null) return 1;
    if (typeof ts === 'number') {
      if (!(ts > 0) || !isFinite(ts)) itemFail('text_scale must be a positive number');
      return ts;
    }
    if (typeof ts !== 'object') itemFail('text_scale must be a number or an object of classes');
    var v;
    if (src.kind === 'dim') v = ts.dim;
    else {
      var cls = src.text_class || 'note';
      if (ts[cls] === undefined && cls !== 'note') itemFail(src.kind + ' has an unknown text_class "' + cls + '"');
      v = ts[cls] !== undefined ? ts[cls] : ts.note;
    }
    if (v === undefined) return 1;
    if (!(v > 0) || !isFinite(v)) itemFail(src.kind + ' text_scale must be a positive number');
    return v;
  }

  // Builds the sheet item for one spec entry. n is its position in the spec, so every id in the detail is unique.
  function buildItem(src, n, f, specTs) {
    var id = 'j' + n;
    var pen = penOf(src.pen);
    var ts = src.text_scale !== undefined ? src.text_scale : specTs;
    if (src.kind === 'line') {
      return stroke(id, pointList(src.pts, 'line', 2), weightOf(src.weight), pen, f);
    }
    if (src.kind === 'rect') {
      var x = Number(src.x), y = Number(src.y), w = Number(src.w), h = Number(src.h);
      if (![x, y, w, h].every(isFinite) || !(w > 0) || !(h > 0)) itemFail('rect needs x, y, and a positive w and h');
      var box = [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
      return stroke(id, box, weightOf(src.weight), pen, f);
    }
    if (src.kind === 'hatch') {
      if (!SK.hatchOf || !SK.hatchOf(src.pattern)) itemFail('hatch pattern "' + src.pattern + '" is unknown');
      return {
        id: id, kind: 'hatch', pattern: src.pattern, pts: pointList(src.pts, 'hatch', 3),
        outline: src.outline !== false, c: pen
      };
    }
    if (src.kind === 'note') {
      var width = Number(src.width);
      if (!(width > 0)) itemFail('note needs a positive width in inches');
      var tips = (src.tips || []).concat(src.tip ? [src.tip] : []);
      if (!tips.length) itemFail('note needs a tip (where the arrow points)');
      return {
        id: id, kind: 'note', text: String(src.text || ''), c: pen,
        at: point(src.at, 'note at'), width: width, height: null,
        size: SK.PAPER.text * textFactor(src, ts), justify: 'auto',
        leaders: tips.map(function (t, i) {
          return { id: id + 'l' + i, tip: point(t, 'note tip'), bends: [], arrow: src.arrow || 'filled' };
        })
      };
    }
    if (src.kind === 'dim') {
      var mode = src.mode || 'ortho';
      if (mode !== 'ortho' && mode !== 'aligned') itemFail('dim mode must be ortho or aligned');
      var d = {
        id: id, kind: 'dim', mode: mode, at: point(src.at, 'dim at'), text: null,
        size: SK.PAPER.text * textFactor(src, ts), end: src.end || 'tick', roundTo: null, c: pen,
        p1: point(src.p1, 'dim p1'), p2: point(src.p2, 'dim p2')
      };
      if (mode === 'ortho') d.orient = SK.orthoOrient(d.p1, d.p2, d.at);
      return d;
    }
    itemFail("unknown kind '" + src.kind + "' (use line, rect, hatch, note or dim)");
  }

  // The reason for a skipped part, as one plain sentence ending in a full stop.
  function reasonOf(e) {
    var r = String(e && e.message ? e.message : e);
    return /[.!?]$/.test(r) ? r : r + '.';
  }

  // A complete detail from a spec. Each item is built on its own: one that cannot be read is skipped, and listed in
  // "skipped" as { index, reason } (index counts from 1). A spec-level problem throws an Error that says what is wrong.
  // A parallel (see sketch/parallel.js) works too: its spec is used.
  SK.authorDetail = function (spec) {
    if (!spec || typeof spec !== 'object') fail('expected an object with "items"');
    if (spec.schema === 'quick-detail/parallel-1' && spec.spec) spec = spec.spec;
    if (!Array.isArray(spec.items) || !spec.items.length) {
      if (typeof spec.schema === 'string') fail('this file has schema "' + spec.schema + '", so it is not a drawing spec and has no "items" to draw');
      fail('"items" must be a non-empty list');
    }
    var scaleKey = spec.scale || SK.DEFAULT_SCALE;
    if (!SK.SCALES.some(function (s) { return s.key === scaleKey; })) fail('unknown scale "' + scaleKey + '"');
    var f = SK.scaleOf(scaleKey).factor;
    var items = [], skipped = [];
    spec.items.forEach(function (src, i) {
      var index = i + 1;
      try {
        if (!src || typeof src !== 'object') itemFail('it is not an object, so it cannot be read as a line, rect, hatch, note or dim');
        items.push(buildItem(src, index, f, spec.text_scale));
      } catch (e) {
        skipped.push({ index: index, reason: reasonOf(e) });
      }
    });
    return {
      name: String(spec.name || 'Drawn detail'),
      scale: scaleKey,
      tags: Array.isArray(spec.tags) ? spec.tags.map(String) : [],
      items: items,
      skipped: skipped
    };
  };

  root.SK = SK;
  if (typeof module !== 'undefined' && module.exports) module.exports = SK;
})(typeof window !== 'undefined' ? window : globalThis);
