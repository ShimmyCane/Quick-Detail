// Sketch v3 — painting items onto a canvas at a view, for the sheet, thumbnails and exports.
// A view is { x, y, z }: the world point (inches) at the top-left corner, and CSS pixels per world inch.
(function (root) {
  'use strict';

  var SK = root.SK || {};
  SK.FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
  // How a pen stroke is drawn, set from Settings → Drawing. smooth: curve the line through its points.
  // shape (when smooth): 'curves' = an arc where the stroke runs round a circle, else smooth curves through the midpoints;
  // 'lines' = one straight line, first to last point. With smooth off, a stroke is straight segments through its points.
  SK.strokeShape = { smooth: true, shape: 'curves' };

  // The circle a stroke runs round, fitted in screen pixels (pts are [x, y] in screen space). Returns { cx, cy, r, a0, sweep }
  // when the points lie on one circle within 3% of its radius and turn at least 35 degrees; otherwise null.
  SK.strokeArc = function (pts) {
    var n = pts.length;
    if (n < 4) return null;
    var sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, sz = 0, sxz = 0, syz = 0;
    pts.forEach(function (q) {
      var x = q[0], y = q[1], z = x * x + y * y;
      sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; sz += z; sxz += x * z; syz += y * z;
    });
    // Least squares for x² + y² = a x + b y + c (Kasa fit), solved by Cramer's rule on the normal equations.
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
    if (worst > 0.03 * r + 0.5) return null;
    // Total turn along the stroke, from the angle of each point seen from the centre.
    var sweep = 0, prev = Math.atan2(pts[0][1] - cy, pts[0][0] - cx);
    for (var i = 1; i < n; i++) {
      var ang = Math.atan2(pts[i][1] - cy, pts[i][0] - cx), dlt = ang - prev;
      if (dlt > Math.PI) dlt -= 2 * Math.PI; else if (dlt < -Math.PI) dlt += 2 * Math.PI;
      sweep += dlt; prev = ang;
    }
    if (Math.abs(sweep) < 35 * Math.PI / 180) return null;
    return { cx: cx, cy: cy, r: r, a0: Math.atan2(pts[0][1] - cy, pts[0][0] - cx), sweep: sweep };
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

  function strokeWidth(s) {
    var sum = 0;
    s.pts.forEach(function (p) { sum += p[2]; });
    return s.w * (0.55 + 0.9 * sum / s.pts.length);
  }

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

    // Images sit under the linework. A no-print image (an underlay) shows faintly on screen; it is left out when
    // opts.print is set, and when opts.hideUnderlay is set (hidden by hand).
    items.forEach(function (it) {
      if (it.kind !== 'image' || (it.noPrint && (opts.print || opts.hideUnderlay))) return;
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
        c.lineWidth = Math.max(strokeWidth(it) * v.z, 0.9);
        c.beginPath();
        var s0 = SK.toScreen(v, p[0]);
        c.moveTo(s0[0], s0[1]);
        var smooth = SK.strokeShape.smooth, shape = SK.strokeShape.shape;
        var sp = smooth && shape === 'curves' && p.length > 3 ? p.map(function (q) { return SK.toScreen(v, q); }) : null;
        var arc = sp ? SK.strokeArc(sp) : null;
        if (p.length === 1) c.lineTo(s0[0] + 0.1, s0[1]);
        else if (!smooth) { for (var k = 1; k < p.length; k++) { var pk = SK.toScreen(v, p[k]); c.lineTo(pk[0], pk[1]); } }
        else if (shape === 'lines') { var last = SK.toScreen(v, p[p.length - 1]); c.lineTo(last[0], last[1]); }
        else if (arc) { c.arc(arc.cx, arc.cy, arc.r, arc.a0, arc.a0 + arc.sweep, arc.sweep < 0); }
        else {
          for (var i = 1; i < p.length - 1; i++) {
            var a = SK.toScreen(v, p[i]);
            var m = SK.toScreen(v, [(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2]);
            c.quadraticCurveTo(a[0], a[1], m[0], m[1]);
          }
          var e = SK.toScreen(v, p[p.length - 1]); c.lineTo(e[0], e[1]);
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
