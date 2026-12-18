// Sketch v3 — pen calibration, pure math. The pencil can read a little off where the tip lands, most of all when it is
// held at an angle. A calibration has the user follow known lines; each point they drew is paired with the point on
// the line it was meant for. From those pairs this file fits one straight-line map (the same stretch, turn and shift
// everywhere) and a residual field (what is left after that map, kept at each drawn point). Correcting a new point
// means taking off the residual found near it, then undoing the straight-line map.
// No DOM here, so the same file runs in the page and in Node tests.
(function (root) {
  'use strict';

  var SK = root.SK || {};

  // Solves a 3 x 3 system M x = v by Gaussian elimination. Returns null when the system is singular.
  function solve3(M, v) {
    var a = [[M[0][0], M[0][1], M[0][2], v[0]], [M[1][0], M[1][1], M[1][2], v[1]], [M[2][0], M[2][1], M[2][2], v[2]]];
    for (var c = 0; c < 3; c++) {
      var piv = c;
      for (var r = c + 1; r < 3; r++) if (Math.abs(a[r][c]) > Math.abs(a[piv][c])) piv = r;
      if (Math.abs(a[piv][c]) < 1e-12) return null;
      var t = a[c]; a[c] = a[piv]; a[piv] = t;
      for (var r2 = 0; r2 < 3; r2++) {
        if (r2 === c) continue;
        var f = a[r2][c] / a[c][c];
        for (var k = c; k < 4; k++) a[r2][k] -= f * a[c][k];
      }
    }
    return [a[0][3] / a[0][0], a[1][3] / a[1][1], a[2][3] / a[2][2]];
  }

  // The straight-line map that best takes each target point t to the drawn point d: d = A t (least squares).
  // Returns { a, b, c, d, e, f } with X = a x + b y + c and Y = d x + e y + f, or null when the points do not spread out.
  SK.penFitAffine = function (pairs) {
    var M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], bx = [0, 0, 0], by = [0, 0, 0];
    pairs.forEach(function (p) {
      var v = [p.t[0], p.t[1], 1];
      for (var i = 0; i < 3; i++) {
        for (var j = 0; j < 3; j++) M[i][j] += v[i] * v[j];
        bx[i] += v[i] * p.d[0];
        by[i] += v[i] * p.d[1];
      }
    });
    var sx = solve3(M, bx), sy = solve3(M, by);
    if (!sx || !sy) return null;
    return { a: sx[0], b: sx[1], c: sx[2], d: sy[0], e: sy[1], f: sy[2] };
  };

  SK.penApply = function (A, p) { return [A.a * p[0] + A.b * p[1] + A.c, A.d * p[0] + A.e * p[1] + A.f]; };

  SK.penInvert = function (A, p) {
    var det = A.a * A.e - A.b * A.d;
    var x = p[0] - A.c, y = p[1] - A.f;
    return [(A.e * x - A.b * y) / det, (-A.d * x + A.a * y) / det];
  };

  // The residual field: how far the pencil landed from the straight-line map, as a smooth polynomial over the screen.
  // Coordinates are scaled by FIELD_PX so the solve stays well conditioned. Degree 3 has ten terms per axis.
  var FIELD_PX = 1000, FIELD_DEG = 3;
  // How many times pairing is redone through the latest profile.
  var PAIR_PASSES = 4;
  function terms(x, y) {
    var u = x / FIELD_PX, v = y / FIELD_PX, out = [];
    for (var i = 0; i <= FIELD_DEG; i++) for (var j = 0; i + j <= FIELD_DEG; j++) out.push(Math.pow(u, i) * Math.pow(v, j));
    return out;
  }
  // Solves a small n x n system by Gaussian elimination. Returns null when singular.
  function solveN(M, v) {
    var n = v.length, a = M.map(function (row, i) { return row.concat([v[i]]); });
    for (var c = 0; c < n; c++) {
      var piv = c;
      for (var r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[piv][c])) piv = r;
      if (Math.abs(a[piv][c]) < 1e-12) return null;
      var t = a[c]; a[c] = a[piv]; a[piv] = t;
      for (var r2 = 0; r2 < n; r2++) {
        if (r2 === c) continue;
        var f = a[r2][c] / a[c][c];
        for (var k = c; k <= n; k++) a[r2][k] -= f * a[c][k];
      }
    }
    return a.map(function (row, i) { return row[n] / row[i]; });
  }
  // Fits the residual field to [x, y, rx, ry] samples. Returns { cx, cy } coefficients, or null.
  SK.penFitField = function (samples) {
    var k = terms(0, 0).length, Mx = [], bx = [], by = [];
    for (var i = 0; i < k; i++) { Mx.push(new Array(k).fill(0)); bx.push(0); by.push(0); }
    samples.forEach(function (f) {
      var b = terms(f[0], f[1]);
      for (var i2 = 0; i2 < k; i2++) {
        for (var j = 0; j < k; j++) Mx[i2][j] += b[i2] * b[j];
        bx[i2] += b[i2] * f[2];
        by[i2] += b[i2] * f[3];
      }
    });
    var cx = solveN(Mx, bx), cy = solveN(Mx, by);
    return cx && cy ? { cx: cx, cy: cy } : null;
  };
  SK.penResidual = function (field, p) {
    if (!field) return [0, 0];
    var b = terms(p[0], p[1]), rx = 0, ry = 0;
    for (var i = 0; i < b.length; i++) { rx += field.cx[i] * b[i]; ry += field.cy[i] * b[i]; }
    return [rx, ry];
  };

  // The corrected position of a drawn point under a profile. A profile with no map leaves the point as it is.
  SK.penCorrect = function (profile, p) {
    if (!profile || !profile.affine) return p;
    var r = SK.penResidual(profile.field, p);
    return SK.penInvert(profile.affine, [p[0] - r[0], p[1] - r[1]]);
  };

  function rms(list) {
    if (!list.length) return 0;
    var s = list.reduce(function (n, e) { return n + e * e; }, 0);
    return Math.sqrt(s / list.length);
  }

  // The error, in screen pixels, of a set of pairs: how far each drawn point is from its target.
  // profile === null measures the drawing as it came; otherwise it measures the corrected points.
  SK.penError = function (pairs, profile) {
    return rms(pairs.map(function (p) {
      var q = profile ? SK.penCorrect(profile, p.d) : p.d;
      return Math.hypot(q[0] - p.t[0], q[1] - p.t[1]);
    }));
  };

  // A profile from calibration pairs: { t: target point, d: where the pencil landed }, plus the pencil's tilt if known.
  // Builds the profile from pairs. When the drawn points are given, the pairs are redone a few times, each time judging
  // every point through the profile from the pass before, until the pairs stop changing.
  SK.penBuildProfile = function (pairs, meta) {
    function fitFrom(list) {
      var A = SK.penFitAffine(list);
      if (!A) return null;
      var samples = list.map(function (p) {
        var at = SK.penApply(A, p.t);
        return [p.d[0], p.d[1], p.d[0] - at[0], p.d[1] - at[1]];
      });
      var field = SK.penFitField(samples);
      return field ? { affine: A, field: field } : null;
    }
    var prof = fitFrom(pairs);
    if (!prof) return null;
    if (meta && meta.drawn) {
      for (var pass = 0; pass < PAIR_PASSES; pass++) {
        var through = prof;
        var again = SK.penPairs(meta.drawn, meta.segs, SK.PEN_FOLLOW_PX, function (p) { return SK.penCorrect(through, p); });
        var next = fitFrom(again);
        if (!next || again.length < pairs.length * 0.9) break;
        pairs = again;
        prof = next;
      }
    }
    var profile = { affine: prof.affine, field: prof.field, n: pairs.length, tilt: meta && meta.tilt != null ? meta.tilt : null };
    profile.before = SK.penError(pairs, null);
    profile.after = SK.penError(pairs, profile);
    return profile;
  };

  // The target lines for a calibration, in screen pixels for a w x h window: horizontal and vertical lines across the
  // screen, and two diagonals. Each is [x1, y1, x2, y2].
  SK.penTargets = function (w, h) {
    var segs = [];
    [0.2, 0.4, 0.6, 0.8].forEach(function (f) { segs.push([w * 0.1, h * f, w * 0.9, h * f]); });
    [0.2, 0.5, 0.8].forEach(function (f) { segs.push([w * f, h * 0.15, w * f, h * 0.85]); });
    segs.push([w * 0.1, h * 0.1, w * 0.9, h * 0.9]);
    segs.push([w * 0.9, h * 0.1, w * 0.1, h * 0.9]);
    return segs;
  };

  // The point on a segment nearest to p, and how far p is from it.
  function nearestOn(seg, p) {
    var dx = seg[2] - seg[0], dy = seg[3] - seg[1];
    var len2 = dx * dx + dy * dy || 1;
    var u = Math.max(0, Math.min(1, ((p[0] - seg[0]) * dx + (p[1] - seg[1]) * dy) / len2));
    var t = [seg[0] + u * dx, seg[1] + u * dy];
    return { t: t, dist: Math.hypot(p[0] - t[0], p[1] - t[1]) };
  }

  // Pairs for drawn points. Each point within maxDist of a target line belongs to that line. Along the line, a point's
  // place is found from the points drawn on it: the span they cover is stretched to the whole line, so the user is asked
  // to follow each line from end to end. A line covered for less than COVER of its length gives no pairs, since its ends
  // would be guesses.
  var COVER = 0.8;
  // How near a drawn point must be to a line to count as followed. Lines are spaced far enough apart that a few pixels of
  // drift never move a point to the wrong line.
  SK.PEN_FOLLOW_PX = 20;
  // A point this little nearer one line than the next is at a crossing and is not used.
  var AMBIGUOUS_PX = 6;
  // With a guess (a function from a drawn point to where it was probably meant to land, from an earlier pass), each point
  // is judged there rather than where the drift put it.
  SK.penPairs = function (drawn, segs, maxDist, guess) {
    var groups = segs.map(function () { return []; });
    drawn.forEach(function (raw) {
      var p = guess ? guess(raw) : raw;
      var best = null, bi = -1, second = Infinity;
      segs.forEach(function (s, i) {
        var n = nearestOn(s, p);
        if (!best || n.dist < best.dist) { second = best ? best.dist : Infinity; best = n; bi = i; }
        else if (n.dist < second) second = n.dist;
      });
      // Near a crossing, two lines are about as close: the point is left out rather than given to the wrong line.
      if (best && best.dist <= maxDist && second - best.dist >= AMBIGUOUS_PX) groups[bi].push({ raw: raw, t: p });
    });
    var pairs = [];
    segs.forEach(function (s, i) {
      var g = groups[i];
      if (!g.length) return;
      var dx = s[2] - s[0], dy = s[3] - s[1], len = Math.hypot(dx, dy) || 1;
      var ux = dx / len, uy = dy / len;
      var us = g.map(function (p) { return (p.t[0] - s[0]) * ux + (p.t[1] - s[1]) * uy; });
      var lo = Math.min.apply(null, us), hi = Math.max.apply(null, us);
      if (hi - lo < COVER * len) return;
      g.forEach(function (p, k) {
        var u = Math.max(0, Math.min(len, (us[k] - lo) / (hi - lo) * len));
        pairs.push({ t: [s[0] + ux * u, s[1] + uy * u], d: p.raw });
      });
    });
    return pairs;
  };

  root.SK = SK;
})(typeof window !== 'undefined' ? window : globalThis);
