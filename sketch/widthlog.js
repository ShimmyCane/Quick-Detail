// Quick Detail — a small count of how often note widths change: notes made by dragging their width, notes made
// with a tap (the default width), and drags of a selected note's width handle. The counts stay on this device only,
// in localStorage under 'qd.widthLog', one object per day: {"YYYY-MM-DD": {kind: count}}. Nothing is sent anywhere.
// Pure: no DOM. Loaded in the page and in Node tests. If localStorage is missing or throws, nothing happens.
(function (root) {
  'use strict';

  var SK = root.SK || {};

  var KEY = 'qd.widthLog';
  var KEEP_DAYS = 90;          // days kept on the device
  var WINDOW_DAYS = 30;        // days the Settings line reports
  var KINDS = ['created-drag', 'created-tap', 'handle'];

  // The clock returns a Date. Tests replace it so their results do not depend on the day they run.
  var WidthLog = {};
  WidthLog.clock = function () { return new Date(); };

  // A calendar day as YYYY-MM-DD, in local time.
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dayKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  // The date n days after d (n may be negative), as a new Date at local noon, so daylight saving never moves the day.
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12, 0, 0); }

  function storage() {
    try { return root.localStorage || null; } catch (e) { return null; }
  }

  function readAll() {
    try {
      var ls = storage();
      if (!ls) return {};
      var raw = ls.getItem(KEY);
      var o = raw ? JSON.parse(raw) : {};
      return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
    } catch (e) { return {}; }
  }

  function writeAll(o) {
    try {
      var ls = storage();
      if (ls) ls.setItem(KEY, JSON.stringify(o));
    } catch (e) { /* quota or a blocked store: drop this count, keep drawing */ }
  }

  // Keys are YYYY-MM-DD, so comparing them as text compares the days.
  function trim(o, today) {
    var cutoff = dayKey(addDays(today, 1 - KEEP_DAYS));
    Object.keys(o).forEach(function (k) { if (k < cutoff) delete o[k]; });
    return o;
  }

  // Adds one to today's count for kind. Unknown kinds are ignored.
  WidthLog.record = function (kind) {
    if (KINDS.indexOf(kind) < 0) return;
    try {
      if (!storage()) return;
      var today = WidthLog.clock();
      var key = dayKey(today);
      var o = trim(readAll(), today);
      o[key] = o[key] && typeof o[key] === 'object' ? o[key] : {};
      o[key][kind] = (o[key][kind] || 0) + 1;
      writeAll(o);
    } catch (e) { /* never break drawing */ }
  };

  // Totals per kind for the last `days` days, today included, and how many of those days have any record.
  WidthLog.summary = function (days) {
    var n = days || WINDOW_DAYS;
    var today = WidthLog.clock();
    var first = dayKey(addDays(today, 1 - n));
    var last = dayKey(today);
    var out = { days: n, 'created-drag': 0, 'created-tap': 0, handle: 0, daysWithRecords: 0 };
    var o = readAll();
    Object.keys(o).forEach(function (k) {
      if (k < first || k > last || !o[k] || typeof o[k] !== 'object') return;
      var any = false;
      KINDS.forEach(function (kind) {
        var c = +o[k][kind] || 0;
        if (c > 0) { out[kind] += c; any = true; }
      });
      if (any) out.daysWithRecords++;
    });
    return out;
  };

  // The day the owner reviews the counts. Fixed by the owner at 16 January 2027: it does not move with the clock.
  var REVIEW_DATE = '2027-01-16';
  WidthLog.reviewDate = function () { return REVIEW_DATE; };

  // The one line shown under Settings → Drawing.
  WidthLog.settingsText = function () {
    var s = WidthLog.summary(WINDOW_DAYS);
    return 'Note width changes, last ' + WINDOW_DAYS + ' days: ' + s['created-drag'] + ' created by drag, ' +
      s['created-tap'] + ' created by tap, ' + s.handle + ' width-handle drags. ' +
      'Kept on this device only; review on ' + WidthLog.reviewDate() + '.';
  };

  WidthLog.KEY = KEY;
  WidthLog.KEEP_DAYS = KEEP_DAYS;
  WidthLog.WINDOW_DAYS = WINDOW_DAYS;

  SK.WidthLog = WidthLog;
  root.SK = SK;
  if (typeof module !== 'undefined' && module.exports) module.exports = SK;
})(typeof window !== 'undefined' ? window : globalThis);
