// Quick Detail — the portable document of a detail (QD-PORT-003). One self-contained JSON object: the detail's
// metadata, every sheet item with its geometry in real inches, the lane (branch) link, and, when takes are given, the
// recorded commands and scenes. Pictures are carried as base64 when present. Unknown fields are kept.
// Pure: no DOM, no IndexedDB. Runs in the page and in Node tests. The schema is written in docs/format/portable.md.
(function (root) {
  'use strict';

  var SK = root.SK || {};

  SK.PORTABLE_SCHEMA = 'quick-detail/portable-1';

  // Top-level fields the portable document writes under its own names. Every other field of the detail is kept as it
  // is, except `schema`, which is the record's storage stamp and is replaced by the portable stamp.
  var MODELLED = ['id', 'name', 'scale', 'tags', 'parentId', 'fork', 'items', 'created', 'modified', 'rating', 'fireRating', 'schema'];
  var DATA_URL = /^data:([^;,]+);base64,(.*)$/;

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
  // Two fields are converted: a note or dim `size` (paper inches) becomes `textHeight` (real inches, size times the scale
  // factor, the paper default when the item has no size); a picture `src` data URL becomes `image: { mime, base64 }`.
  function itemOf(it, f) {
    var out = clean(it);
    if ((it.kind === 'note' || it.kind === 'dim') && typeof it.size === 'number') {
      out.textHeight = it.size * f;
      delete out.size;
    } else if ((it.kind === 'note' || it.kind === 'dim') && it.size === undefined) {
      out.textHeight = SK.PAPER.text * f;
    }
    if (it.kind === 'image' && typeof it.src === 'string') {
      var m = DATA_URL.exec(it.src);
      if (m) {
        delete out.src;
        out.image = { mime: m[1], base64: m[2] };
      }
    }
    return out;
  }

  // The recorded takes, as the parallel file holds them: commands (their items converted as sheet items), speech and
  // scenes. Only used when the caller passes takes.
  function takeOf(t, detail, f) {
    var events = (t.events || []).map(function (ev) {
      var e = clean(ev);
      if (ev && ev.item && typeof ev.item === 'object') e.item = itemOf(ev.item, f);
      return e;
    });
    var scenes = t.events ? SK.segment({ events: t.events, speech: t.speech || [], voice: t.voice || [] }) : [];
    return {
      id: t.id,
      created: t.created ? new Date(t.created).toISOString() : null,
      duration: t.duration == null ? null : t.duration,
      recording: !!t.recording,
      scale: { key: t.scale || detail.scale || SK.DEFAULT_SCALE, factor: SK.scaleOf(t.scale || detail.scale).factor },
      base: clean(t.base || []),
      commands: events,
      speech: clean(t.speech || []),
      scenes: scenes.map(function (m) {
        return { id: m.id, start: m.start, end: m.end, text: m.text, items: m.ids.slice(), marked: !!m.marked };
      })
    };
  }

  // SK.portable.toJSON(detail, opts) -> a plain object holding the whole detail. opts.takes (optional) is the same list
  // of takes SK.parallelOf takes; when given, the commands and scenes are included. The input is not changed.
  SK.portable = SK.portable || {};
  SK.portable.toJSON = function (detail, opts) {
    var key = detail.scale || SK.DEFAULT_SCALE;
    var f = SK.scaleOf(key).factor;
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
      items: (detail.items || []).map(function (it) { return itemOf(it, f); })
    };
    if (opts && opts.takes) out.takes = opts.takes.map(function (t) { return takeOf(t, detail, f); });
    Object.keys(detail).forEach(function (k) {
      if (MODELLED.indexOf(k) < 0 && detail[k] !== undefined && typeof detail[k] !== 'function') out[k] = clean(detail[k]);
    });
    return out;
  };

  root.SK = SK;
  if (typeof module !== 'undefined' && module.exports) module.exports = SK;
})(typeof window !== 'undefined' ? window : globalThis);
