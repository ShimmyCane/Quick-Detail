// Quick Detail — JSON import with validation (QD-PORT-004). SK.portable.fromJSON reads a portable detail file
// (schema quick-detail/portable-1, written by sketch/portable.js, see docs/format/portable.md) and checks it. It also
// reads a parallel file (quick-detail/parallel-1, sketch/parallel.js). Item ids are replaced with fresh ones. Pictures
// are never imported (each is skipped with a warning), recordings are not imported, and a branch link is not kept.
// Pure: no page, no storage. It never throws; bad input comes back as { ok: false, errors: [{ path, reason }] }.
// The result's warnings list every field or item that was not imported, or kept as an unknown field.
// Needs sketch/units.js loaded first (the known scales come from SK.SCALES). Pen colours come from SK.PENS when it is loaded.
(function (root) {
  'use strict';

  var SK = root.SK || {};
  SK.portable = SK.portable || {};

  var SCHEMA = 'quick-detail/portable-1';
  var PARALLEL_SCHEMA = 'quick-detail/parallel-1';
  var LIMIT = 1e6;
  var KINDS = ['stroke', 'note', 'dim', 'hatch', 'block'];
  var PREFIX = { stroke: 's', note: 'n', dim: 'm', hatch: 'h', block: 'b', leader: 'l' };
  var TOP_FIELDS = ['schema', 'name', 'scale', 'tags', 'items', 'created', 'modified', 'rating', 'fireRating'];
  // Written by the export or the parallel file, and read on purpose: units is a note for people, and the lane fields
  // are reported (see fromJSONText) rather than kept.
  var READ_NOT_KEPT = ['units', 'id', 'lane', 'parentId', 'fork', 'takes', 'saved', 'detailId', 'spec'];
  var DEFAULT_NAME = 'Untitled detail';
  var COMMON_FIELDS = ['c', 'grp'];
  var KIND_FIELDS = {
    stroke: ['t0', 'w', 'pts'],
    note: ['text', 'at', 'width', 'height', 'size', 'textHeight', 'justify', 'leaders'],
    dim: ['mode', 'p1', 'p2', 'vertex', 'at', 'orient', 'text', 'size', 'textHeight', 'end', 'roundTo'],
    hatch: ['pattern', 'pts', 'outline'],
    block: ['sourceId', 'at', 'k', 'opacity', 'print']
  };
  var LEADER_FIELDS = ['id', 'tip', 'bends', 'arrow'];
  var FIRE_CODES = ['1hr', '2hr', '3hr', '4hr', 'unrated'];
  var DIM_MODES = ['ortho', 'aligned', 'angular'];

  var seq = 0;

  function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function has(obj, k) { return Object.prototype.hasOwnProperty.call(obj, k); }
  function all(list) { return list.every(function (x) { return x; }); }
  function fail(errs, path, reason) { errs.push({ path: path, reason: reason }); return false; }
  function joinPath(base, k) { return base ? base + '.' + k : k; }

  // A fresh id for an item or leader. Same shape as uid in sketch/app/base.js: prefix, time, counter, random.
  function freshId(prefix) {
    seq += 1;
    return prefix + Date.now().toString(36) + seq.toString(36) + Math.random().toString(36).slice(2, 5);
  }

  // Checks a finite number within the sane limit, with optional min, max and above (strictly greater than).
  function num(v, path, errs, o) {
    o = o || {};
    if (typeof v !== 'number' || !isFinite(v)) return fail(errs, path, 'must be a finite number');
    var lim = o.limit !== undefined ? o.limit : LIMIT;
    if (Math.abs(v) > lim) return fail(errs, path, 'is outside the limit of plus or minus ' + lim);
    if (o.min !== undefined && v < o.min) return fail(errs, path, 'must be at least ' + o.min);
    if (o.max !== undefined && v > o.max) return fail(errs, path, 'must be at most ' + o.max);
    if (o.above !== undefined && v <= o.above) return fail(errs, path, 'must be more than ' + o.above);
    return true;
  }
  function str(v, path, errs, allowEmpty) {
    if (typeof v !== 'string') return fail(errs, path, 'must be text');
    if (!allowEmpty && v.trim() === '') return fail(errs, path, 'must not be empty');
    return true;
  }
  function bool(v, path, errs) {
    return typeof v === 'boolean' || fail(errs, path, 'must be true or false');
  }
  function point(v, path, errs) {
    if (!Array.isArray(v) || v.length !== 2) return fail(errs, path, 'must be a pair [x, y]');
    return all([num(v[0], path + '[0]', errs), num(v[1], path + '[1]', errs)]);
  }
  // A stroke point is [x, y], [x, y, pressure] or [x, y, pressure, dt].
  function strokePoint(v, path, errs) {
    if (!Array.isArray(v) || v.length < 2 || v.length > 4) return fail(errs, path, 'must be [x, y], [x, y, pressure] or [x, y, pressure, dt]');
    var ok = all([num(v[0], path + '[0]', errs), num(v[1], path + '[1]', errs)]);
    if (v.length >= 3) ok = num(v[2], path + '[2]', errs, { min: 0, max: 1 }) && ok;
    if (v.length === 4) ok = num(v[3], path + '[3]', errs, { min: 0 }) && ok;
    return ok;
  }
  function list(v, path, errs, minCount, each) {
    if (!Array.isArray(v) || v.length < minCount) return fail(errs, path, 'must be a list of at least ' + minCount + ' item(s)');
    var ok = true;
    v.forEach(function (x, i) { if (!each(x, path + '[' + i + ']', errs)) ok = false; });
    return ok;
  }
  function colour(v, path, errs) {
    if (!str(v, path, errs)) return false;
    if (v === 'ink' || /^#[0-9a-fA-F]{6}$/.test(v) || (SK.PENS && has(SK.PENS, v))) return true;
    return fail(errs, path, 'is not a known pen colour');
  }

  // Checks one field of an item or the top level. A missing required field is reported as missing.
  function field(raw, k, path, errs, check, required) {
    var p = joinPath(path, k);
    if (!has(raw, k)) {
      if (required) fail(errs, p, 'is missing');
      return !required;
    }
    return check(raw[k], p, errs);
  }

  // Each kind's checks. Every field is checked, so one bad field does not hide another.
  var CHECK = {
    stroke: function (raw, path, errs) {
      return all([
        field(raw, 't0', path, errs, function (v, p, e) { return num(v, p, e, { min: 0 }); }, false),
        field(raw, 'w', path, errs, function (v, p, e) { return num(v, p, e, { min: 0 }); }, true),
        field(raw, 'pts', path, errs, function (v, p, e) { return list(v, p, e, 1, strokePoint); }, true)
      ]);
    },
    note: function (raw, path, errs) {
      return all([
        field(raw, 'text', path, errs, function (v, p, e) { return str(v, p, e, true); }, true),
        field(raw, 'at', path, errs, point, true),
        field(raw, 'width', path, errs, function (v, p, e) { return num(v, p, e, { above: 0 }); }, true),
        field(raw, 'height', path, errs, function (v, p, e) { return v === null || num(v, p, e, { above: 0 }); }, false),
        field(raw, 'size', path, errs, function (v, p, e) { return num(v, p, e, { above: 0 }); }, false),
        field(raw, 'textHeight', path, errs, TEXT_HEIGHT, false),
        field(raw, 'justify', path, errs, function (v, p, e) { return str(v, p, e); }, false),
        field(raw, 'leaders', path, errs, function (v, p, e) {
          if (!Array.isArray(v)) return fail(e, p, 'must be a list');
          return v.map(function (ld, i) { return leaderOk(ld, p + '[' + i + ']', e); }).every(function (x) { return x; });
        }, true)
      ]);
    },
    dim: function (raw, path, errs) {
      var ok = all([
        field(raw, 'mode', path, errs, function (v, p, e) { return DIM_MODES.indexOf(v) >= 0 || fail(e, p, 'must be one of ortho, aligned, angular'); }, true),
        field(raw, 'p1', path, errs, point, true),
        field(raw, 'p2', path, errs, point, true),
        field(raw, 'at', path, errs, point, true),
        field(raw, 'vertex', path, errs, point, raw.mode === 'angular'),
        field(raw, 'orient', path, errs, function (v, p, e) { return str(v, p, e); }, false),
        field(raw, 'text', path, errs, function (v, p, e) { return v === null || str(v, p, e, true); }, false),
        field(raw, 'size', path, errs, function (v, p, e) { return num(v, p, e, { above: 0 }); }, false),
        field(raw, 'textHeight', path, errs, TEXT_HEIGHT, false),
        field(raw, 'end', path, errs, function (v, p, e) { return str(v, p, e); }, false),
        field(raw, 'roundTo', path, errs, function (v, p, e) { return v === null || num(v, p, e, { above: 0 }); }, false)
      ]);
      return ok;
    },
    hatch: function (raw, path, errs) {
      return all([
        field(raw, 'pattern', path, errs, function (v, p, e) { return str(v, p, e); }, true),
        field(raw, 'pts', path, errs, function (v, p, e) { return list(v, p, e, 3, point); }, true),
        field(raw, 'outline', path, errs, bool, false)
      ]);
    },
    block: function (raw, path, errs) {
      return all([
        field(raw, 'sourceId', path, errs, function (v, p, e) { return str(v, p, e); }, true),
        field(raw, 'at', path, errs, point, true),
        field(raw, 'k', path, errs, function (v, p, e) { return num(v, p, e, { min: 0.05, max: 20 }); }, false),
        field(raw, 'opacity', path, errs, function (v, p, e) { return num(v, p, e, { min: 0, max: 1 }); }, false),
        field(raw, 'print', path, errs, bool, false)
      ]);
    }
  };
  // A text height in real inches (portable-1 textHeight). Only read when the scale factor is known.
  var TEXT_HEIGHT = function (v, p, e) { return num(v, p, e, { above: 0 }); };

  function leaderOk(ld, path, errs) {
    if (!isObj(ld)) return fail(errs, path, 'must be an object');
    return all([
      field(ld, 'tip', path, errs, point, true),
      field(ld, 'bends', path, errs, function (v, p, e) { return list(v, p, e, 0, point); }, false),
      field(ld, 'arrow', path, errs, function (v, p, e) { return str(v, p, e); }, false)
    ]);
  }

  // Keeps every field the importer does not know, as an own property (so a name such as __proto__ stays data),
  // and reports each one as a warning. where says where it is kept: 'the detail' or 'the item'.
  function keepUnknown(raw, known, path, target, warns, where) {
    Object.keys(raw).forEach(function (k) {
      if (known.indexOf(k) >= 0) return;
      Object.defineProperty(target, k, { value: raw[k], enumerable: true, writable: true, configurable: true });
      warns.push({ path: joinPath(path, k), reason: 'unknown field, kept on ' + where + ' as it is' });
    });
  }
  function copyKnown(raw, target, names) {
    names.forEach(function (k) { if (has(raw, k) && raw[k] !== undefined) target[k] = raw[k]; });
  }

  // One item of the file. Returns the new item, or null when it has an error (the error is in errs). f is the scale's
  // factor (real inches per paper inch): a textHeight, which the file holds in real inches, is turned back into the
  // paper size the app stores, the same way the export turned it into real inches.
  function importItem(raw, path, errs, warns, f) {
    if (!isObj(raw)) { fail(errs, path, 'must be an object'); return null; }
    if (!has(raw, 'kind')) { fail(errs, path + '.kind', 'is missing'); return null; }
    if (KINDS.indexOf(raw.kind) < 0) { fail(errs, path + '.kind', 'is not a known item type'); return null; }
    var kind = raw.kind;
    var colourOk = field(raw, 'c', path, errs, colour, false);
    var grpOk = field(raw, 'grp', path, errs, function (v, p, e) { return str(v, p, e); }, false);
    var kindOk = CHECK[kind](raw, path, errs);
    if (!colourOk || !grpOk || !kindOk) return null;

    var out = { id: freshId(PREFIX[kind]), kind: kind };
    copyKnown(raw, out, COMMON_FIELDS.concat(KIND_FIELDS[kind]));
    if ((kind === 'note' || kind === 'dim') && has(raw, 'textHeight')) {
      out.size = raw.textHeight / f;
      delete out.textHeight;
    }
    if (kind === 'note') {
      out.leaders = raw.leaders.map(function (ld, j) {
        var l = { id: freshId(PREFIX.leader) };
        copyKnown(ld, l, ['tip', 'bends', 'arrow']);
        keepUnknown(ld, LEADER_FIELDS, path + '.leaders[' + j + ']', l, warns, 'the item');
        return l;
      });
    }
    keepUnknown(raw, ['id', 'kind'].concat(COMMON_FIELDS, KIND_FIELDS[kind]), path, out, warns, 'the item');
    return out;
  }

  // A parallel file (sketch/parallel.js) keeps the detail's fields in its detail block and its items at the top level.
  // Reads it as a portable-1 record, so the same checks and rules apply. Takes are passed on only to be reported.
  function fromParallel(p) {
    var out = Object.assign({}, p.detail, { schema: SCHEMA, items: p.items });
    var spec = isObj(p.spec) ? p.spec : {};
    ['name', 'scale', 'tags'].forEach(function (k) {
      if (!has(out, k) && has(spec, k)) out[k] = spec[k];
    });
    if (has(p, 'takes')) out.takes = p.takes;
    return out;
  }

  function fromJSONText(text) {
    var errs = [];
    var warns = [];
    if (typeof text !== 'string') return { ok: false, errors: [{ path: '', reason: 'input must be text' }] };
    if (text.trim() === '') return { ok: false, errors: [{ path: '', reason: 'the file is empty' }] };

    var data;
    try { data = JSON.parse(text); } catch (e) {
      return { ok: false, errors: [{ path: '', reason: 'the file is not valid JSON (' + e.message + ')' }] };
    }
    if (!isObj(data)) return { ok: false, errors: [{ path: '', reason: 'the top level must be an object' }] };

    if (data.schema === PARALLEL_SCHEMA) {
      if (!isObj(data.detail)) return { ok: false, errors: [{ path: 'detail', reason: 'is missing; a parallel file keeps the detail fields under detail' }] };
      data = fromParallel(data);
    }

    if (!has(data, 'schema')) return { ok: false, errors: [{ path: 'schema', reason: 'is missing; expected "' + SCHEMA + '"' }] };
    if (data.schema !== SCHEMA) return { ok: false, errors: [{ path: 'schema', reason: 'must be "' + SCHEMA + '"' }] };

    var detail = {};
    var fieldsOk = all([
      // An empty name is allowed here; the detail is then called DEFAULT_NAME (see below).
      field(data, 'name', '', errs, function (v, p, e) { return typeof v === 'string' || fail(e, p, 'must be text'); }, true),
      // The scale is written as an object { key, factor, note } (docs/format/portable.md); a plain key string is also accepted.
      field(data, 'scale', '', errs, function (v, p, e) {
        var key = v !== null && typeof v === 'object' && !Array.isArray(v) ? v.key : v;
        if (!str(key, p, e)) return false;
        var keys = (SK.SCALES || []).map(function (s) { return s.key; });
        return keys.indexOf(key) >= 0 || fail(e, p, 'is not a known scale');
      }, true),
      field(data, 'tags', '', errs, function (v, p, e) { return list(v, p, e, 0, function (t, tp, te) { return str(t, tp, te, true); }); }, false),
      field(data, 'created', '', errs, function (v, p, e) { return v === null || num(v, p, e, { min: 0, limit: 1e15 }); }, false),
      field(data, 'modified', '', errs, function (v, p, e) { return v === null || num(v, p, e, { min: 0, limit: 1e15 }); }, false),
      field(data, 'rating', '', errs, function (v, p, e) {
        if (v === null) return true;
        if (!num(v, p, e, { min: 0, max: 5 })) return false;
        return v === Math.floor(v) || fail(e, p, 'must be a whole number from 0 to 5');
      }, false),
      field(data, 'fireRating', '', errs, function (v, p, e) {
        return v === null || FIRE_CODES.indexOf(v) >= 0 || fail(e, p, 'must be 1hr, 2hr, 3hr, 4hr, unrated or null');
      }, false),
      field(data, 'items', '', errs, function (v, p, e) { return Array.isArray(v) || fail(e, p, 'must be a list'); }, true)
    ]);

    // Fields the import does not use, reported so the person knows. An id is replaced by a new one.
    if (data.id !== undefined && data.id !== null) {
      warns.push({ path: 'id', reason: 'not imported; the detail is made as a new detail with a new id' });
    }
    // The branch link is never kept: the detail is a new, unlinked detail. Reported only when the file had one.
    var lane = isObj(data.lane) ? data.lane : {};
    var linked = [data.parentId, data.fork, lane.parentId, lane.fork].some(function (v) { return v !== undefined && v !== null; });
    if (linked) {
      warns.push({ path: has(data, 'lane') ? 'lane' : 'parentId', reason: 'branch link not imported; the detail is a new, unlinked detail' });
    }
    if (has(data, 'takes') && data.takes !== null && !(Array.isArray(data.takes) && data.takes.length === 0)) {
      warns.push({ path: 'takes', reason: 'recordings not imported; a portable file holds the drawing only' });
    }

    // Each item is read with the scale's factor, so a textHeight can become a paper size.
    var key = data.scale !== null && typeof data.scale === 'object' ? data.scale.key : data.scale;
    var factor = SK.scaleOf(typeof key === 'string' ? key : SK.DEFAULT_SCALE).factor;
    var items = [];
    if (Array.isArray(data.items)) {
      data.items.forEach(function (raw, i) {
        var where = 'items[' + i + ']';
        // A picture is never imported: a portable file holds no pictures. The file is not rejected for it.
        if (isObj(raw) && raw.kind === 'image') {
          warns.push({ path: where, reason: 'picture not imported; a portable file holds no pictures' });
          return;
        }
        var it = importItem(raw, where, errs, warns, factor);
        if (it) items.push(it);
      });
    }

    if (!fieldsOk || errs.length) return { ok: false, errors: errs };

    detail.name = data.name.trim() === '' ? DEFAULT_NAME : data.name;
    detail.scale = key;
    detail.tags = has(data, 'tags') ? data.tags.slice() : [];
    detail.items = items;
    if (has(data, 'created') && data.created !== null) detail.created = data.created;
    if (has(data, 'modified') && data.modified !== null) detail.modified = data.modified;
    if (has(data, 'rating')) detail.rating = data.rating;
    if (has(data, 'fireRating') && data.fireRating !== null && data.fireRating !== 'unrated') detail.fireRating = data.fireRating;
    keepUnknown(data, TOP_FIELDS.concat(READ_NOT_KEPT), '', detail, warns, 'the detail');
    return { ok: true, detail: detail, warnings: warns };
  }

  // Reads a portable detail file. Never throws.
  SK.portable.fromJSON = function (text) {
    try { return fromJSONText(text); } catch (e) {
      return { ok: false, errors: [{ path: '', reason: 'the file could not be read' }] };
    }
  };
  SK.PORTABLE_SCHEMA = SCHEMA;

  root.SK = SK;
  if (typeof module !== 'undefined' && module.exports) module.exports = SK;
})(typeof window !== 'undefined' ? window : globalThis);
