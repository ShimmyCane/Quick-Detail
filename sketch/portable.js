// Quick Detail — the portable document of a detail (QD-PORT-003). One self-contained JSON object: the detail's
// metadata, every sheet item with its geometry in real inches, and the lane (branch) link. Drawing only: pictures are
// left out (each one is counted and reported through opts.skipped), and recordings (takes) are not written. Unknown
// fields are kept. Pure: no DOM, no IndexedDB. Runs in the page and in Node tests. The format is in docs/format/portable.md.
(function (root) {
  'use strict';

  var SK = root.SK || {};

  SK.PORTABLE_SCHEMA = 'quick-detail/portable-1';

  // Top-level fields the portable document writes under its own names. Every other field of the detail is kept as it
  // is, except `schema`, which is the record's storage stamp and is replaced by the portable stamp.
  var MODELLED = ['id', 'name', 'scale', 'tags', 'parentId', 'fork', 'items', 'created', 'modified', 'rating', 'fireRating', 'schema'];

  // A JSON-safe deep copy. undefined and functions are dropped from objects (and written as null in arrays); a number
  // that is not finite is written as null, so the result never holds undefined and always survives JSON.
  function clean(v) {
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (Array.isArray(v)) {
      return v.map(function (x) { return (x === undefined || typeof x === 'function') ? null : clean(x); });
    }
    if (typeof v === 'object') {
      var o = {};
      Object.keys(v).forEach(function (k) {
        if (v[k] !== undefined && typeof v[k] !== 'function') o[k] = clean(v[k]);
      });
      return o;
    }
    return null;
  }

  // One sheet item. Geometry is copied exactly: the stored points, widths, positions and sizes are already real inches.
  // One field is converted: a note or dim `size` (paper inches) becomes `textHeight` (real inches, size times the scale
  // factor, the paper default when the item has no size). The importer reverses this (sketch/portable-import.js).
  function itemOf(it, f) {
    var out = clean(it);
    if ((it.kind === 'note' || it.kind === 'dim') && typeof it.size === 'number') {
      out.textHeight = it.size * f;
      delete out.size;
    } else if ((it.kind === 'note' || it.kind === 'dim') && it.size === undefined) {
      out.textHeight = SK.PAPER.text * f;
    }
    return out;
  }

  // SK.portable.toJSON(detail, opts) -> a plain object holding the drawing of the detail. The input is not changed.
  // opts.skipped (optional) is an array; each picture left out is pushed as { id, kind, reason }, so the caller can
  // tell the person how many were left out.
  SK.portable = SK.portable || {};
  SK.portable.toJSON = function (detail, opts) {
    var key = detail.scale || SK.DEFAULT_SCALE;
    var f = SK.scaleOf(key).factor;
    var skipped = opts && Array.isArray(opts.skipped) ? opts.skipped : null;
    var items = [];
    (detail.items || []).forEach(function (it) {
      if (it && it.kind === 'image') {
        if (skipped) skipped.push({ id: it.id === undefined ? null : it.id, kind: 'image', reason: 'pictures are not written to a portable file' });
        return;
      }
      items.push(itemOf(it, f));
    });
    var out = {
      schema: SK.PORTABLE_SCHEMA,
      units: { length: 'in', note: 'Every length is in real inches on the sheet. Text heights are real inches (textHeight).' },
      id: detail.id === undefined ? null : detail.id,
      name: detail.name === undefined ? null : detail.name,
      scale: { key: key, factor: f, note: 'real inches per paper inch' },
      tags: clean(detail.tags || []),
      rating: detail.rating === undefined ? null : detail.rating,
      fireRating: SK.fireRatingCode(detail.fireRating) === 'unrated' ? null : SK.fireRatingCode(detail.fireRating),
      created: detail.created === undefined ? null : detail.created,
      modified: detail.modified === undefined ? null : detail.modified,
      lane: {
        parentId: detail.parentId === undefined ? null : detail.parentId,
        fork: detail.fork === undefined || detail.fork === null ? null : clean(detail.fork)
      },
      items: items
    };
    Object.keys(detail).forEach(function (k) {
      if (MODELLED.indexOf(k) < 0 && detail[k] !== undefined && typeof detail[k] !== 'function') out[k] = clean(detail[k]);
    });
    return out;
  };

  root.SK = SK;
  if (typeof module !== 'undefined' && module.exports) module.exports = SK;
})(typeof window !== 'undefined' ? window : globalThis);
