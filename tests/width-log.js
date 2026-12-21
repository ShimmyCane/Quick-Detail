// The note width counter (sketch/widthlog.js): record, the 30-day window, the 90-day trim, the Settings line,
// and no errors when localStorage is missing or broken. Fake localStorage and a fake clock; nothing is written to disk.
// Run from the project folder:  node tests/width-log.js
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var failures = 0;
function check(name, ok, info) { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : '')); if (!ok) failures++; }

var src = fs.readFileSync(path.join(__dirname, '..', 'sketch', 'widthlog.js'), 'utf8');

// A fake localStorage: a plain object behind getItem and setItem.
function fakeStore() {
  var data = {};
  return {
    data: data,
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null; },
    setItem: function (k, v) { data[k] = String(v); },
    removeItem: function (k) { delete data[k]; }
  };
}

// A fresh page: the module loaded into its own context, with the given localStorage (or none).
function freshPage(ls) {
  var ctx = { SK: {} };
  ctx.window = ctx;
  if (ls !== undefined) ctx.localStorage = ls;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  var now = new Date(2026, 11, 17, 10, 0, 0);          // 17 December 2026, local time
  ctx.SK.WidthLog.clock = function () { return now; };
  return {
    SK: ctx.SK, ctx: ctx,
    setDay: function (y, m, d) { now = new Date(y, m - 1, d, 10, 0, 0); },
    stored: function () { return JSON.parse(ctx.localStorage.getItem('qd.widthLog') || 'null'); }
  };
}

// 1. record and summary
var p = freshPage(fakeStore());
var W = p.SK.WidthLog;
W.record('created-drag');
W.record('created-tap');
W.record('handle');
W.record('handle');
var s = W.summary(30);
check('record: the three kinds are counted for today', s['created-drag'] === 1 && s['created-tap'] === 1 && s.handle === 2, JSON.stringify(s));
check('summary: one day has records', s.daysWithRecords === 1, 'days ' + s.daysWithRecords);
check('record: stored under qd.widthLog by day', JSON.stringify(p.stored()) === JSON.stringify({ '2026-12-17': { 'created-drag': 1, 'created-tap': 1, handle: 2 } }), JSON.stringify(p.stored()));
W.record('bogus-kind');
check('record: an unknown kind is ignored', JSON.stringify(p.stored()) === JSON.stringify({ '2026-12-17': { 'created-drag': 1, 'created-tap': 1, handle: 2 } }));
check('summary: default window is 30 days', W.summary().days === 30 && W.summary().handle === 2);

// 2. the 30-day window: today and the 29 days before it count. A record 31 days old is not counted (the case the
// ticket asks for), and neither is one 30 days old.
// (Months here are 1 to 12, so 16 November is setDay(2026, 11, 16) and 17 December is setDay(2026, 12, 17).)
p = freshPage(fakeStore()); W = p.SK.WidthLog;
p.setDay(2026, 11, 16); W.record('created-tap');     // 31 days before 17 Dec
p.setDay(2026, 12, 17); W.record('created-drag');    // today, so the summary below has one counted record
check('window: a record 31 days old is not counted in summary(30)', W.summary(30)['created-tap'] === 0, 'counted ' + W.summary(30)['created-tap']);
check('window: the same record is counted in summary(60)', W.summary(60)['created-tap'] === 1, 'counted ' + W.summary(60)['created-tap']);
check('window: the record today is counted', W.summary(30)['created-drag'] === 1);

p = freshPage(fakeStore()); W = p.SK.WidthLog;
p.setDay(2026, 11, 18); W.record('handle');          // 29 days before 17 Dec: the oldest day in the window
p.setDay(2026, 12, 17);
check('window: a record 29 days old is counted in summary(30)', W.summary(30).handle === 1, 'counted ' + W.summary(30).handle);
p = freshPage(fakeStore()); W = p.SK.WidthLog;
p.setDay(2026, 11, 17); W.record('handle');          // 30 days before 17 Dec: just outside the window
p.setDay(2026, 12, 17);
check('window: a record 30 days old is not counted in summary(30)', W.summary(30).handle === 0, 'counted ' + W.summary(30).handle);

// 3. trim to 90 days: a write keeps today and the 89 days before, and drops older days
p = freshPage(fakeStore()); W = p.SK.WidthLog;
p.setDay(2026, 9, 18); W.record('handle');           // 90 days before 17 Dec: must go
p.setDay(2026, 9, 19); W.record('handle');           // 89 days before 17 Dec: must stay
p.setDay(2026, 12, 17); W.record('created-tap');     // a write on today trims
var keys = Object.keys(p.stored()).sort();
check('trim: the day 90 days back is dropped', keys.indexOf('2026-09-18') < 0, 'keys ' + keys.join(','));
check('trim: the day 89 days back is kept', keys.indexOf('2026-09-19') >= 0);
check('trim: today is kept', keys.indexOf('2026-12-17') >= 0);

// 4. no localStorage, or one that throws: nothing breaks
var threw = false;
try {
  p = freshPage(undefined); W = p.SK.WidthLog;
  W.record('created-drag'); W.record('handle');
  var none = W.summary(30);
  check('no localStorage: record does not throw and the counts are zero', none['created-drag'] === 0 && none.handle === 0 && none.daysWithRecords === 0);
} catch (e) { threw = true; }
check('no localStorage: nothing throws', !threw);

threw = false;
try {
  var throwing = { getItem: function () { throw new Error('denied'); }, setItem: function () { throw new Error('quota'); } };
  p = freshPage(throwing); W = p.SK.WidthLog;
  W.record('created-tap');
  var z = W.summary(30);
  check('localStorage that throws: record and summary do not throw', z['created-tap'] === 0);
} catch (e) { threw = true; }
check('localStorage that throws: nothing escapes', !threw);

// 5. damaged stored data is replaced, not fatal
p = freshPage(fakeStore()); W = p.SK.WidthLog;
p.ctx.localStorage.setItem('qd.widthLog', '{not json');
threw = false;
try { W.record('handle'); } catch (e) { threw = true; }
check('damaged stored JSON: record does not throw and starts again', !threw && W.summary(30).handle === 1);

// 6. the Settings line, with the day it shows
p = freshPage(fakeStore()); W = p.SK.WidthLog;
p.setDay(2026, 12, 17);
W.record('created-drag'); W.record('created-drag'); W.record('created-drag');
W.record('created-tap'); W.record('handle'); W.record('handle');
var line = W.settingsText();
var want = 'Note width changes, last 30 days: 3 created by drag, 1 created by tap, 2 width-handle drags. Kept on this device only; review on 2027-01-16.';
check('settings line: the exact text, with the review date 30 days on', line === want, line);
check('review date: fixed at 16 January 2027 on 17 December 2026', W.reviewDate() === '2027-01-16', W.reviewDate());
p.setDay(2027, 3, 1);                                  // a later day: the review date does not move with the page's day
check('review date: stays 16 January 2027 on a later day', W.reviewDate() === '2027-01-16', W.reviewDate());
p.setDay(2026, 12, 21);
check('review date: the same on 21 December 2026 (today)', W.reviewDate() === '2027-01-16', W.reviewDate());
p = freshPage(undefined); W = p.SK.WidthLog;
check('settings line: still shown with no localStorage', /width-handle drags\. Kept on this device only; review on 2027-01-16\.$/.test(W.settingsText()));

console.log(failures === 0 ? 'all width-log checks passed' : failures + ' width-log check(s) failed');
process.exit(failures ? 1 : 0);
