// DEC-007 (owner decision F1): the fire rating of a detail. Node checks. Run from the project folder:  node tests/fire-rating.js
//   1  the five codes and labels, exactly,
//   2  the label of undefined, of null, of a damaged value and of an unknown code is "Unrated" (an unknown code is printed,
//      not hidden),
//   3  SK.setFireRating writes the code when it is not Unrated, and removes the field when it is Unrated,
//   4  the parallel's detail block carries fireRating when set, and null when Unrated or absent,
//   5  the cloud planner's detail row carries fire_rating in its metadata (null when Unrated),
//   6  the format doc names fireRating in its section 2 table, and the versioning doc names it in rule 8.
'use strict';
var fs = require('fs');
var path = require('path');
require('../sketch/core.js');
require('../sketch/units.js');
require('../sketch/annot.js');
require('../sketch/analyze.js');
require('../sketch/parallel.js');
require('../sketch/cloud.js');
var SK = globalThis.SK;
var ROOT = path.join(__dirname, '..');
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function note(line) { console.log('note ' + line); }

// 1: the codes and labels
var want = [['unrated', 'Unrated'], ['1hr', '1 hour'], ['2hr', '2 hour'], ['3hr', '3 hour'], ['4hr', '4 hour']];
var got = SK.FIRE_RATINGS.map(function (f) { return [f.code, f.label]; });
check('the five fire ratings are the codes and labels the owner chose', JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got));
want.forEach(function (w) {
  check('fireRatingLabel("' + w[0] + '") is "' + w[1] + '"', SK.fireRatingLabel(w[0]) === w[1], 'got "' + SK.fireRatingLabel(w[0]) + '"');
});

// 2: unrated, and anything that is not a code
check('fireRatingLabel(undefined) is "Unrated"', SK.fireRatingLabel(undefined) === 'Unrated');
check('fireRatingLabel(null) is "Unrated"', SK.fireRatingLabel(null) === 'Unrated');
[5, {}, true].forEach(function (v) {
  check('a damaged value ' + JSON.stringify(v) + ' reads as Unrated', SK.fireRatingLabel(v) === 'Unrated' && SK.fireRatingCode(v) === 'unrated');
});
['5hr', '2 hour', '2HR'].forEach(function (v) {
  var label = SK.fireRatingLabel(v);
  check('an unknown code "' + v + '" gives "Unrated"', label === 'Unrated', 'got "' + label + '"');
  note('unknown fire rating code "' + v + '" is shown as Unrated (reported, not hidden)');
});

// 3: setting a code
var rec = { id: 'd1', name: 'x' };
SK.setFireRating(rec, '2hr');
check('setting 2hr writes the code on the record', rec.fireRating === '2hr', 'fireRating=' + rec.fireRating);
check('a set rating survives a JSON round trip', JSON.parse(JSON.stringify(rec)).fireRating === '2hr');
SK.setFireRating(rec, 'unrated');
check('setting Unrated removes the field (absent means Unrated)', !('fireRating' in rec), JSON.stringify(rec));
var fresh = { id: 'd2', name: 'y' };
SK.setFireRating(fresh, 'unrated');
check('setting Unrated on a record with no field leaves it with no field', !('fireRating' in fresh));

// 4: the parallel detail block
var detail = { id: 'd1', name: 'Wall', scale: '3"=1\'-0"', tags: [], items: [], parentId: null, created: 1700000000000, modified: 1700000123000, rating: 4 };
var setBlock = SK.parallelOf(Object.assign({}, detail, { fireRating: '2hr' }), [], 0).detail;
check('the parallel detail block carries fireRating when it is set', setBlock.fireRating === '2hr', 'fireRating=' + setBlock.fireRating);
var text = JSON.parse(JSON.stringify(SK.parallelOf(Object.assign({}, detail, { fireRating: '4hr' }), [], 0))).detail;
check('the JSON text carries the fire rating code', text.fireRating === '4hr');
var unratedBlock = SK.parallelOf(Object.assign({}, detail), [], 0).detail;
check('a detail with no fire rating writes null in the parallel block', unratedBlock.fireRating === null, 'fireRating=' + unratedBlock.fireRating);
var damagedBlock = SK.parallelOf(Object.assign({}, detail, { fireRating: 'bogus' }), [], 0).detail;
check('a damaged fire rating is written as null in the parallel block', damagedBlock.fireRating === null);
check('the star rating in the parallel block is unchanged', setBlock.rating === 4 && unratedBlock.rating === 4);

// 5: the cloud planner row
var ac = { factor: 4, caps: true, roundTo: 1 / 16, measure: function (t, s) { return t.length * s * 0.6; } };
var an = SK.analyze(detail, [], ac);
var planRow = function (extra) { return SK.cloudPlan(Object.assign({}, detail, extra), [], an).detail; };
check('the planner row carries fire_rating for a set rating', planRow({ fireRating: '3hr' }).metadata.fire_rating === '3hr',
  'fire_rating=' + planRow({ fireRating: '3hr' }).metadata.fire_rating);
check('the planner row carries fire_rating null when Unrated', planRow({}).metadata.fire_rating === null);
check('the planner row keeps the star rating beside it', planRow({ fireRating: '1hr' }).metadata.rating === 4);
check('the planner row adds no top-level fire_rating column', !('fire_rating' in planRow({ fireRating: '1hr' })));

// 6: the docs name the field
var docPath = path.join(ROOT, 'docs', 'format', 'detail-format.md');
var docLines = fs.readFileSync(docPath, 'utf8').split('\n');
var row = docLines.filter(function (l) { return /^\| `fireRating` \|/.test(l); });
check('the format doc names fireRating in its section 2 table', row.length === 1, 'rows=' + row.length);
var versioning = fs.readFileSync(path.join(ROOT, 'docs', 'format', 'versioning.md'), 'utf8');
var rule8 = versioning.split('\n').filter(function (l) { return /^8\. /.test(l); })[0] || '';
check('versioning rule 8 names fireRating', rule8.indexOf('`fireRating`') >= 0);

console.log(failures ? failures + ' failed' : 'all passed');
process.exit(failures ? 1 : 0);
