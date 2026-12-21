// Sketch v3 — painting items onto a canvas at a view, for the sheet, thumbnails and exports.
// A view is { x, y, z }: the world point (inches) at the top-left corner, and CSS pixels per world inch.
(function (root) {
  'use strict';

  var SK = root.SK || {};
  SK.FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
  // How a pen stroke is drawn, set from Settings → Drawing.
  // shape: 'curves' = an arc where the stroke runs round a circle, else smooth curves through the midpoints;
  //        'arcs' = a chain of circular arcs, one per run of points that lies on a circle, else straight segments;
  //        'polyline' = straight segments through each kept point;
  //        'sketch' = the polyline with a small, even hand-drawn wobble between its points (see SK.sketchPath).
  // keep: the share of a stroke's points that are drawn (0.5 to 1). Fewer points give coarser, choppier lines.
  SK.strokeShape = { shape: 'curves', keep: 1 };

  // The points a stroke is drawn through: all of them at keep 1, otherwise evenly spaced ones, with the first and last kept.
  SK.thinPoints = function (p, keep) {
    var n = p.length;
    if (keep >= 1 || n < 3) return p;
    var m = Math.max(3, Math.round(n * keep));
    if (m >= n) return p;
    var out = [];
    for (var i = 0; i < m; i++) out.push(p[Math.round(i * (n - 1) / (m - 1))]);
    return out;
  };

  // The circle through pts, by least squares (Kasa fit), in the units of pts. Returns { cx, cy, r, a0, sweep, worst }, where
  // worst is the furthest a point lies from the circle, or null when the points do not make a circle.
  SK.fitCircle = function (pts) {
    var n = pts.length;
    if (n < 3) return null;
    var sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, sz = 0, sxz = 0, syz = 0;
    pts.forEach(function (q) {
      var x = q[0], y = q[1], z = x * x + y * y;
      sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; sz += z; sxz += x * z; syz += y * z;
    });
    // Least squares for x² + y² = a x + b y + c, solved by Cramer's rule on the normal equations.
    var M = [[sxx, sxy, sx], [sxy, syy, sy], [sx, sy, n]], v = [sxz, syz, sz];
    function det3(m) {
      return m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    }
    var d = det3(M);
    if (Math.abs(d) < 1e-9) return null;
    var col = function (k) { return M.map(function (row, i) { return row.map(function (x, j) { return j === k ? v[i] : x; }); }); };
    var a = det3(col(0)) / d, b = det3(col(1)) / d, c = det3(col(2)) / d;
    var cx = a / 2, cy = b / 2, r2 = c + cx * cx + cy * cy;   // a = 2 cx, b = 2 cy, c = r² - cx² - cy²
    if (!(r2 > 0)) return null;
    var r = Math.sqrt(r2);
    if (r > 5000) return null;   // effectively a straight line
    var worst = 0;
    pts.forEach(function (q) { worst = Math.max(worst, Math.abs(Math.hypot(q[0] - cx, q[1] - cy) - r)); });
    // Total turn along the stroke, from the angle of each point seen from the centre.
    var sweep = 0, prev = Math.atan2(pts[0][1] - cy, pts[0][0] - cx);
    for (var i = 1; i < n; i++) {
      var ang = Math.atan2(pts[i][1] - cy, pts[i][0] - cx), dlt = ang - prev;
      if (dlt > Math.PI) dlt -= 2 * Math.PI; else if (dlt < -Math.PI) dlt += 2 * Math.PI;
      sweep += dlt; prev = ang;
    }
    return { cx: cx, cy: cy, r: r, a0: Math.atan2(pts[0][1] - cy, pts[0][0] - cx), sweep: sweep, worst: worst };
  };

  // The circle a stroke runs round, in screen pixels: null unless its points lie on one circle within 3% of the radius
  // and turn at least 35 degrees. Returns { cx, cy, r, a0, sweep }.
  SK.strokeArc = function (pts) {
    var f = pts.length >= 4 ? SK.fitCircle(pts) : null;
    if (!f || f.worst > 0.03 * f.r + 0.5 || Math.abs(f.sweep) < 35 * Math.PI / 180) return null;
    return f;
  };

  // The arc through a run's two real end points, with the radius and side of the fitted circle. Its end points are exactly
  // a and b, so the arc meets the next run where that run starts. Returns { cx, cy, r, a0, sweep } in world units.
  function chordArc(f, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
    if (d < 1e-9) return f;
    var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    var h2 = f.r * f.r - (d / 2) * (d / 2), h = h2 > 0 ? Math.sqrt(h2) : 0;
    var nx = -dy / d, ny = dx / d;
    var c1 = [mx + h * nx, my + h * ny], c2 = [mx - h * nx, my - h * ny];
    var c = Math.hypot(c1[0] - f.cx, c1[1] - f.cy) <= Math.hypot(c2[0] - f.cx, c2[1] - f.cy) ? c1 : c2;
    var a0 = Math.atan2(a[1] - c[1], a[0] - c[0]), ab = Math.atan2(b[1] - c[1], b[0] - c[0]);
    var s = ab - a0;
    if (s > Math.PI) s -= 2 * Math.PI; else if (s < -Math.PI) s += 2 * Math.PI;
    if (f.sweep > 0 && s < 0) s += 2 * Math.PI; else if (f.sweep < 0 && s > 0) s -= 2 * Math.PI;
    return { cx: c[0], cy: c[1], r: Math.hypot(a[0] - c[0], a[1] - c[1]), a0: a0, sweep: s };
  }

  // A stroke as runs for the 'arcs' shape, in inches: { arc } for a circle through a run of points, or { a, b } for one
  // straight segment where no circle fits. Cached per stroke, so each redraw does not refit it.
  var runCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  SK.arcRuns = function (p, keep) {
    var hit = runCache && runCache.get(p);
    if (hit && hit.keep === keep) return hit.runs;
    var q = SK.thinPoints(p, keep), runs = [], i = 0, n = q.length;
    while (i < n - 1) {
      var end = -1, fit = null;
      // At least four points, so a run is a real curve and not a circle through three points by chance.
      for (var j = i + 3; j < n; j++) {
        var f = SK.fitCircle(q.slice(i, j + 1));
        if (!f || f.worst > 0.04 * f.r + 0.01) break;
        end = j; fit = f;
      }
      if (end < 0) { runs.push({ a: q[i], b: q[i + 1] }); i += 1; }
      else { runs.push({ arc: chordArc(fit, q[i], q[end]), a: q[i], b: q[end] }); i = end; }
    }
    if (runCache) runCache.set(p, { keep: keep, runs: runs });
    return runs;
  };

  // The Sketchy shape: a hand-drawn wobble. Each stretch longer than SK.SKETCH.gap screen pixels gets a control point every
  // gap pixels, pushed sideways by a smooth offset of at most SK.SKETCH.amp pixels. The offset is fixed in screen pixels,
  // so the wobble looks the same at every zoom, and it is seeded from the stroke's id, so a redraw does not change it.
  SK.SKETCH = { gap: 14, amp: 1.1 };
  // sp: the stroke's points in screen pixels. Returns the points to draw through, the first and last unchanged.
  SK.sketchPath = function (sp, seedStr) {
    var seed = 0;
    for (var s = 0; s < String(seedStr || '').length; s++) seed = (seed * 31 + String(seedStr).charCodeAt(s)) % 9973;
    var phase = seed * 0.37, amp = SK.SKETCH.amp, out = [sp[0]], k = 0;
    for (var i = 0; i < sp.length - 1; i++) {
      var a = sp[i], b = sp[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
      if (len < 1e-6) continue;
      var n = Math.max(1, Math.round(len / SK.SKETCH.gap)), nx = -dy / len, ny = dx / len;
      for (var j = 1; j < n; j++) {
        k++;
        var off = amp * (0.65 * Math.sin(phase + 0.9 * k) + 0.35 * Math.sin(2.3 * phase + 2.1 * k));   // within ±amp
        var t = j / n;
        out.push([a[0] + dx * t + nx * off, a[1] + dy * t + ny * off]);
      }
      out.push(b);
    }
    return out;
  };

  var meter = document.createElement('canvas').getContext('2d');
  meter.font = '100px ' + SK.FONT;
  // Text width in world inches for a given text height.
  SK.measure = function (text, size) { return meter.measureText(text).width * size / 100; };

  // Images by source, loaded once. SK.onImageLoad runs when one finishes, so the page can repaint.
  var images = {};
  function imageOf(src) {
    var im = images[src];
    if (!im) {
      im = images[src] = new Image();
      im.onload = function () { if (SK.onImageLoad) SK.onImageLoad(); };
      im.src = src;
    }
    return im.complete && im.naturalWidth ? im : null;
  }

  // Resolves once every image among the items has loaded (or failed), for pictures drawn once.
  SK.whenImages = function (items) {
    return Promise.all(items.filter(function (it) { return it.kind === 'image'; }).map(function (it) {
      imageOf(it.src);
      var im = images[it.src];
      if (im.complete) return null;
      return new Promise(function (resolve) { im.addEventListener('load', resolve); im.addEventListener('error', resolve); });
    }));
  };

  // Reference grid over the sheet, in screen space. A minor square is one printed inch and every twelfth line is major,
  // The step changes with the zoom (SK.GRID_STEPS), so the lines stay readable from a 1/8" detail to an 8' site. Colours are shades of the background (SK.gridShades).
  // When the minor squares are too close together on screen, only the major lines are drawn (and spaced wider still
  // if even they are too close). Screen only; exports never include the grid.
  SK.paintGrid = function (c, v, factor, w, h, ratio, bg) {
    var minor = SK.gridStep(factor);            // one printed inch, in world units
    var shades = SK.gridShades(bg);
    // The step for this zoom: the finest one whose lines are far enough apart on screen. The grid stays on whole steps.
    var steps = SK.GRID_STEPS, step = steps[steps.length - 1];
    for (var s = 0; s < steps.length; s++) { if (steps[s] * minor * v.z >= SK.GRID_MIN_PX) { step = steps[s]; break; } }
    var base = step * minor;
    while (base * v.z < 5) base *= 2;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.lineWidth = Math.max(0.5, 0.5 * SK.WEIGHTS.w1 * factor * v.z);   // half the thinnest drawn line, on screen
    function line(k, horizontal) {
      c.strokeStyle = shades.major;
      var p = Math.round((k * base - (horizontal ? v.y : v.x)) * v.z) + 0.5;
      c.beginPath();
      if (horizontal) { c.moveTo(0, p); c.lineTo(w, p); } else { c.moveTo(p, 0); c.lineTo(p, h); }
      c.stroke();
    }
    var i0 = Math.floor(v.x / base), i1 = Math.ceil((v.x + w / v.z) / base);
    for (var i = i0; i <= i1; i++) line(i, false);
    var j0 = Math.floor(v.y / base), j1 = Math.ceil((v.y + h / v.z) / base);
    for (var j = j0; j <= j1; j++) line(j, true);
  };

  SK.toScreen = function (v, p) { return [(p[0] - v.x) * v.z, (p[1] - v.y) * v.z]; };
  SK.toWorld = function (v, s) { return [s[0] / v.z + v.x, s[1] / v.z + v.y]; };

  // A view that fits bounds into w × h CSS pixels with a margin.
  SK.fitView = function (b, w, h, pad, maxZ) {
    if (!b) return null;
    var bw = Math.max(b.maxx - b.minx, 1e-3), bh = Math.max(b.maxy - b.miny, 1e-3);
    var z = Math.min((w - 2 * pad) / bw, (h - 2 * pad) / bh);
    if (maxZ) z = Math.min(z, maxZ);
    return { x: b.minx - (w / z - bw) / 2, y: b.miny - (h / z - bh) / 2, z: z };
  };

  // The width rule for a pen stroke, shared by the final stroke and the live preview while the pen is down.
  // The weight is scaled by the average pressure over the stroke's points, so a stroke has one width along its length.
  // The width is never thinner than SK.STROKE_MIN_PX on screen.
  SK.STROKE_MIN_PX = 0.9;
  SK.strokeWidth = function (s) {
    var sum = 0;
    s.pts.forEach(function (p) { sum += p[2]; });
    return s.w * (0.55 + 0.9 * sum / s.pts.length);
  };
  // The on-screen line width (CSS pixels) for a stroke at zoom z.
  SK.strokeLinePx = function (s, z) { return Math.max(SK.strokeWidth(s) * z, SK.STROKE_MIN_PX); };

  // Paints items. c is a 2D context whose transform maps CSS pixels to device pixels by `ratio`.
  // opts: { ac, ink, paper, fill (bool), dim (array of ids drawn faded), w, h }
  SK.paint = function (c, items, v, opts) {
    var ac = opts.ac, ratio = opts.ratio || 1;
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (opts.fill !== false) {
      c.fillStyle = opts.paper;
      c.fillRect(0, 0, opts.w, opts.h);
    }
    c.lineCap = 'round';
    c.lineJoin = 'round';
    var annoW = Math.max(SK.PAPER.line * ac.factor * v.z, 0.75);

    // Images sit under the linework. A no-print image (an underlay) shows faintly on screen. Every image is left out
    // when opts.hideUnderlay is set (hidden by hand), and a no-print image is left out when opts.print is set.
    items.forEach(function (it) {
      if (it.kind !== 'image' || opts.hideUnderlay || (it.noPrint && opts.print)) return;
      var im = imageOf(it.src);
      if (!im) return;
      c.globalAlpha = (it.noPrint ? 0.55 : 1) * (opts.alpha == null ? 1 : opts.alpha);
      if (it.rot) {
        var cc = SK.toScreen(v, SK.imageCentre(it));
        c.save();
        c.translate(cc[0], cc[1]);
        c.rotate(it.rot);
        c.drawImage(im, -it.w * v.z / 2, -it.h * v.z / 2, it.w * v.z, it.h * v.z);
        c.restore();
      } else {
        var s = SK.toScreen(v, it.at);
        c.drawImage(im, s[0], s[1], it.w * v.z, it.h * v.z);
      }
    });
    c.globalAlpha = 1;

    items.forEach(function (it) {
      if (it.kind === 'image') return;
      var ink = opts.mono ? opts.ink : opts.bg ? SK.inkFor(it.c, opts.bg) : opts.ink;   // mono: every pen in ink
      c.strokeStyle = ink;
      c.fillStyle = ink;
      c.globalAlpha = opts.faded && opts.faded.indexOf(it.id) >= 0 ? 0.35 : (opts.alpha == null ? 1 : opts.alpha);
      if (it.kind === 'stroke') {
        var p = it.pts;
        if (!p.length) return;
        c.lineWidth = SK.strokeLinePx(it, v.z);
        c.beginPath();
        var s0 = SK.toScreen(v, p[0]);
        c.moveTo(s0[0], s0[1]);
        // A stroke keeps its own share of points when one was applied to it (it.keep, a percentage); otherwise the default.
        var shape = SK.strokeShape.shape, keep = it.keep != null ? it.keep / 100 : SK.strokeShape.keep, q = SK.thinPoints(p, keep);
        if (p.length === 1) c.lineTo(s0[0] + 0.1, s0[1]);
        else if (shape === 'polyline') { for (var k = 1; k < q.length; k++) { var pk = SK.toScreen(v, q[k]); c.lineTo(pk[0], pk[1]); } }
        else if (shape === 'sketch') {
          var sketchPts = SK.sketchPath(q.map(function (x) { return SK.toScreen(v, x); }), it.id);
          for (var sk = 1; sk < sketchPts.length; sk++) c.lineTo(sketchPts[sk][0], sketchPts[sk][1]);
        }
        else if (shape === 'arcs') {
          SK.arcRuns(p, keep).forEach(function (run) {
            // Every run starts and ends on a real point, so neighbouring runs meet with no gap or jump.
            var ra = SK.toScreen(v, run.a);
            c.lineTo(ra[0], ra[1]);
            if (run.arc) { var cc = SK.toScreen(v, [run.arc.cx, run.arc.cy]); c.arc(cc[0], cc[1], run.arc.r * v.z, run.arc.a0, run.arc.a0 + run.arc.sweep, run.arc.sweep < 0); }
            else { var rb = SK.toScreen(v, run.b); c.lineTo(rb[0], rb[1]); }
          });
        }
        else {
          var sp = q.length > 3 ? q.map(function (x) { return SK.toScreen(v, x); }) : null;
          var arc = sp ? SK.strokeArc(sp) : null;
          if (arc) c.arc(arc.cx, arc.cy, arc.r, arc.a0, arc.a0 + arc.sweep, arc.sweep < 0);
          else {
            for (var i = 1; i < q.length - 1; i++) {
              var a = SK.toScreen(v, q[i]);
              var m = SK.toScreen(v, [(q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2]);
              c.quadraticCurveTo(a[0], a[1], m[0], m[1]);
            }
            var e = SK.toScreen(v, q[q.length - 1]); c.lineTo(e[0], e[1]);
          }
        }
        c.stroke();
        return;
      }
      SK.itemPrims(it, ac).forEach(function (pr) { paintPrim(c, pr, v, annoW); });
    });
    c.globalAlpha = 1;
  };

  function paintPrim(c, pr, v, annoW) {
    if (pr.k === 'path') {
      c.lineWidth = annoW * (pr.heavy ? 2.4 : 1);
      c.beginPath();
      pr.pts.forEach(function (q, i) {
        var s = SK.toScreen(v, q);
        if (i) c.lineTo(s[0], s[1]); else c.moveTo(s[0], s[1]);
      });
      if (pr.closed) c.closePath();
      if (pr.fill) c.fill(); else c.stroke();
    } else if (pr.k === 'dot') {
      var sc = SK.toScreen(v, pr.c);
      c.beginPath();
      c.arc(sc[0], sc[1], Math.max(pr.r * v.z, 1), 0, Math.PI * 2);
      c.fill();
    } else if (pr.k === 'text') {
      var px = pr.size * v.z;
      if (px < 2) return;
      var st = SK.toScreen(v, pr.at);
      c.save();
      c.translate(st[0], st[1]);
      if (pr.rot) c.rotate(pr.rot);
      c.font = px + 'px ' + SK.FONT;
      c.textAlign = pr.align;
      c.textBaseline = 'alphabetic';
      c.fillText(pr.text, 0, 0);
      c.restore();
    }
  }

  // A canvas of items fitted to bounds b, for thumbnails and exports.
  SK.picture = function (items, b, w, h, opts) {
    var cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    var v = SK.fitView(b, w, h, opts.pad == null ? 8 : opts.pad, opts.maxZ) || { x: 0, y: 0, z: 1 };
    SK.paint(cv.getContext('2d'), items, v, { ac: opts.ac, ink: opts.ink, paper: opts.paper, bg: opts.paper, w: w, h: h, mono: opts.mono, print: opts.print });
    return cv;
  };

  root.SK = SK;
})(window);
