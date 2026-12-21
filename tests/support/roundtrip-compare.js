// Round-trip comparer for two Quick Detail details (a detail is { name, scale, tags, rating, fireRating, items }).
// Pure: no browser, no SK, no DOM. Other tests require it with require('./support/roundtrip-compare.js').
//
// compareDetails(a, b, tolerance) returns { same: boolean, differences: [{ path, a, b }] }.
// Rules:
//   name, scale            compared as values (numbers within tolerance, text exact).
//   tags                   compared as a multiset: order does not matter, a missing or extra tag is a difference.
//   rating, fireRating     null and absent are the same. fireRating absent and 'unrated' are the same (core.js: absent means Unrated).
//   items                  matched by id, order does not matter. The count is compared too. An id on one side only is a difference.
//   each item              every field except id is compared: kind, geometry (pts, at, width, p1, p2, ...), note text exact,
//                          leaders, pen and weight, and so on. Numbers match within tolerance (|a - b| <= tolerance, boundary counts as same).
//                          Strings, booleans and null must match exactly. A string '1' and a number 1 are different.
//   NaN                    NaN matches NaN in the same place. NaN against a number is a difference.
//   Infinity               matches Infinity with the same sign only.
// Absent and undefined are the same. Arrays are compared index by index, and a length change is a difference.
// Paths look like: name, scale, tags, rating, items.count, items[s1].pts[1][0], items[n1].text, items[d1]
// (an item with no match on the other side, or a duplicate id, is reported on the whole item).
'use strict';

var DEFAULT_TOLERANCE = 1e-6;

function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

function push(out, path, a, b) { out.push({ path: path, a: a, b: b }); }

// Compares any two values. Numbers within tolerance, everything else exactly, arrays and plain objects by content.
function compareValue(a, b, tol, path, out) {
  if (typeof a === 'number' || typeof b === 'number') {
    if (typeof a !== 'number' || typeof b !== 'number') return push(out, path, a, b);
    if (a !== a && b !== b) return; // NaN and NaN
    if (a === b) return;
    if (!isFinite(a) || !isFinite(b)) return push(out, path, a, b);
    if (Math.abs(a - b) > tol) push(out, path, a, b);
    return;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b)) return push(out, path, a, b);
    if (a.length !== b.length) push(out, path + '.length', a.length, b.length);
    var n = Math.min(a.length, b.length);
    for (var i = 0; i < n; i++) compareValue(a[i], b[i], tol, path + '[' + i + ']', out);
    return;
  }
  if (isObj(a) || isObj(b)) {
    if (!isObj(a) || !isObj(b)) return push(out, path, a, b);
    compareObject(a, b, tol, path, out, null);
    return;
  }
  if (a !== b) push(out, path, a, b);
}

// Compares the keys of two plain objects (union of keys, sorted for a stable order). Keys in skip are not compared.
function compareObject(a, b, tol, path, out, skip) {
  var keys = {};
  Object.keys(a).forEach(function (k) { keys[k] = true; });
  Object.keys(b).forEach(function (k) { keys[k] = true; });
  Object.keys(keys).sort().forEach(function (k) {
    if (skip && skip[k]) return;
    compareValue(a[k], b[k], tol, path + '.' + k, out);
  });
}

// Tags as a sorted copy. Absent gives an empty list.
function sortedTags(t) {
  if (t === undefined || t === null) return [];
  return Array.isArray(t) ? t.slice().sort() : [t];
}

// Optional top-level field: null and absent both mean "not set".
function optional(v) { return v === null ? undefined : v; }

// fireRating: absent and 'unrated' are the same (core.js SK.fireRatingCode).
function fireValue(v) {
  if (v === undefined || v === null) return undefined;
  return String(v).toLowerCase() === 'unrated' ? undefined : v;
}

// Groups items by id, keeping the order they had within each id.
function groupById(items) {
  var map = new Map();
  items.forEach(function (it) {
    var id = isObj(it) ? String(it.id) : 'undefined';
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(it);
  });
  return map;
}

function itemPath(id, i) { return i === 0 ? 'items[' + id + ']' : 'items[' + id + '#' + i + ']'; }

function compareDetails(a, b, tolerance) {
  var tol = (typeof tolerance === 'number' && tolerance >= 0) ? tolerance : DEFAULT_TOLERANCE;
  var out = [];

  if (!isObj(a) || !isObj(b)) {
    push(out, 'detail', a, b);
    return { same: false, differences: out };
  }

  compareValue(a.name, b.name, tol, 'name', out);
  compareValue(a.scale, b.scale, tol, 'scale', out);

  var ta = sortedTags(a.tags), tb = sortedTags(b.tags);
  if (ta.length !== tb.length || ta.some(function (t, i) { return t !== tb[i]; })) {
    push(out, 'tags', a.tags, b.tags);
  }

  compareValue(optional(a.rating), optional(b.rating), tol, 'rating', out);
  compareValue(fireValue(a.fireRating), fireValue(b.fireRating), tol, 'fireRating', out);

  var ia = a.items === undefined || a.items === null ? [] : a.items;
  var ib = b.items === undefined || b.items === null ? [] : b.items;
  if (!Array.isArray(ia) || !Array.isArray(ib)) {
    push(out, 'items', a.items, b.items);
  } else {
    if (ia.length !== ib.length) push(out, 'items.count', ia.length, ib.length);
    var ga = groupById(ia), gb = groupById(ib);
    var ids = [];
    ga.forEach(function (v, k) { ids.push(k); });
    gb.forEach(function (v, k) { if (!ga.has(k)) ids.push(k); });
    ids.forEach(function (id) {
      var la = ga.get(id) || [], lb = gb.get(id) || [];
      var n = Math.max(la.length, lb.length);
      for (var i = 0; i < n; i++) {
        var p = itemPath(id, i);
        if (i >= la.length) push(out, p, undefined, lb[i]);
        else if (i >= lb.length) push(out, p, la[i], undefined);
        else if (isObj(la[i]) && isObj(lb[i])) compareObject(la[i], lb[i], tol, p, out, { id: true });
        else compareValue(la[i], lb[i], tol, p, out);
      }
    });
  }

  return { same: out.length === 0, differences: out };
}

module.exports = { compareDetails: compareDetails, DEFAULT_TOLERANCE: DEFAULT_TOLERANCE };
