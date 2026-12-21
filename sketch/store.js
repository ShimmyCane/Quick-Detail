// Sketch v3 — storage in IndexedDB. Details, recordings (with their audio) and small settings.
// Its own database ('wallsketch'), so the archived v2 page keeps its data untouched.
(function (root) {
  'use strict';

  var SK = root.SK || {};
  var opened = null;

  function open() {
    if (!opened) opened = new Promise(function (resolve, reject) {
      var req = indexedDB.open('wallsketch', 2);
      req.onupgradeneeded = function (e) {
        var db = req.result;
        if (e.oldVersion < 1) {
          db.createObjectStore('details', { keyPath: 'id' });
          db.createObjectStore('sessions', { keyPath: 'id' }).createIndex('detailId', 'detailId');
          db.createObjectStore('kv');
        }
        if (e.oldVersion < 2) db.createObjectStore('parallels');   // one JSON parallel per detail, keyed by detail id
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return opened;
  }

  function run(store, mode, action) {
    return open().then(function (db) {
      return new Promise(function (resolve, reject) {
        var t = db.transaction(store, mode);
        var req = action(t.objectStore(store));
        var out;
        if (req) req.onsuccess = function () { out = req.result; };
        t.oncomplete = function () { resolve(out); };
        t.onerror = t.onabort = function () { reject(t.error || new Error('Storage failed')); };
      });
    });
  }

  // The format of a saved detail record. Every detail written from now on carries it as its schema field.
  // Records saved before this field existed have none, and open unchanged; they are not rewritten on open.
  SK.DETAIL_SCHEMA = 'quick-detail/detail-1';

  // Every write to the details store, from any module, is stamped here (a copy, so the caller's object is not changed).
  function stamp(store, value) {
    return store === 'details' && value && typeof value === 'object' ? Object.assign({}, value, { schema: SK.DETAIL_SCHEMA }) : value;
  }

  SK.DB = {
    put: function (store, value, key) {
      value = stamp(store, value);
      return run(store, 'readwrite', function (s) { return key === undefined ? s.put(value) : s.put(value, key); });
    },
    // Several writes, to any stores, in ONE transaction: all of them are stored, or none is. writes: [{ store, value, key }].
    putMany: function (writes) {
      return open().then(function (db) {
        return new Promise(function (resolve, reject) {
          var names = [];
          writes.forEach(function (w) { if (names.indexOf(w.store) < 0) names.push(w.store); });
          var t = db.transaction(names, 'readwrite');
          t.oncomplete = function () { resolve(); };
          t.onerror = t.onabort = function () { reject(t.error || new Error('Storage failed')); };
          try {
            writes.forEach(function (w) {
              var value = stamp(w.store, w.value), s = t.objectStore(w.store);
              if (w.key === undefined) s.put(value); else s.put(value, w.key);
            });
          } catch (err) {
            // A write that throws must not let the writes before it commit: abort the whole transaction.
            try { t.abort(); } catch (ignore) { /* already finished */ }
            reject(err);
          }
        });
      });
    },
    // Several deletes, from any stores, in ONE transaction: all are removed, or none. deletes: [{ store, key }].
    delMany: function (deletes) {
      return open().then(function (db) {
        return new Promise(function (resolve, reject) {
          var names = [];
          deletes.forEach(function (d) { if (names.indexOf(d.store) < 0) names.push(d.store); });
          if (!names.length) { resolve(); return; }
          var t = db.transaction(names, 'readwrite');
          t.oncomplete = function () { resolve(); };
          t.onerror = t.onabort = function () { reject(t.error || new Error('Storage failed')); };
          deletes.forEach(function (d) { t.objectStore(d.store).delete(d.key); });
        });
      });
    },
    get: function (store, key) { return run(store, 'readonly', function (s) { return s.get(key); }); },
    all: function (store) { return run(store, 'readonly', function (s) { return s.getAll(); }); },
    del: function (store, key) { return run(store, 'readwrite', function (s) { return s.delete(key); }); },
    sessionsOf: function (detailId) {
      return run('sessions', 'readonly', function (s) { return s.index('detailId').getAll(detailId); });
    }
  };

  root.SK = SK;
})(window);
