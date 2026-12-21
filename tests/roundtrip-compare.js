// Tests for the round-trip comparer (tests/support/roundtrip-compare.js), using hand-made details only.
// Run from the project folder:  node tests/roundtrip-compare.js   (exit 0 = all pass)
// No browser, no sketch code. Every expected result is written out by hand.
'use strict';
var path = require('path');
var compareDetails = require(path.join(__dirname, 'support', 'roundtrip-compare.js')).compareDetails;

var failures = 0, count = 0;
function check(name, ok, info) {
  count++;
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
function clone(o) { return JSON.parse(JSON.stringify(o)); }
function paths(res) { return res.differences.map(function (d) { return d.path; }); }
function hasPath(res, p) { return paths(res).indexOf(p) >= 0; }

// The base fixture: one stroke, one hatch, one note, one dim, a name, scale, tags, rating and fire rating.
function fixture() {
  return {
    name: 'Wall head at parapet', scale: 0.25, tags: ['wall', 'roof'], rating: 3, fireRating: 'fr2',
    items: [
      { id: 's1', kind: 'stroke', t0: 0, w: 0.02, c: 'ink', pts: [[0, 0, 0.5, 0], [4, 0, 0.5, 10], [4, 2, 0.5, 20]] },
      { id: 'h1', kind: 'hatch', pattern: 'brick', pts: [[0, 2], [4, 2], [4, 3], [0, 3]], outline: true },
      { id: 'n1', kind: 'note', text: 'Sealant at joint', at: [1, 1], width: 3, height: null, size: 0.25, justify: 'auto',
        leaders: [{ id: 'l1', tip: [0, 0], bends: [], arrow: 'filled' }] },
      { id: 'd1', kind: 'dim', mode: 'ortho', p1: [0, 0], p2: [4, 0], vertex: null, at: [2, -0.5], orient: 'h', text: null, size: 0.25, end: 'tick', roundTo: 0.125 }
    ]
  };
}

// A detail with one stroke whose first point is at (x, 0). Used for the tolerance tests.
function withPt(x) {
  return { name: 'pt', scale: 1, tags: [], items: [{ id: 's', kind: 'stroke', pts: [[x, 0]] }] };
}

// 1. Identical details
var base = fixture();
var r1 = compareDetails(fixture(), fixture());
check('1 identical details are the same', r1.same === true && r1.differences.length === 0);

// 2. Same content, items and tags in another order
var shuffled = fixture();
shuffled.items.reverse();
shuffled.tags = ['roof', 'wall'];
var r2 = compareDetails(base, shuffled);
check('2 item and tag order do not matter', r2.same === true, 'differences: ' + paths(r2).join(', '));

// 3. A moved point is a difference, reported at its path
var moved = fixture();
moved.items[0].pts[1][0] = 4.5;
var r3 = compareDetails(base, moved);
check('3 moved point is a difference at its path', r3.same === false && hasPath(r3, 'items[s1].pts[1][0]'), paths(r3).join(', '));

// 4. A move smaller than the default tolerance (1e-6) is the same
var tiny = fixture();
tiny.items[0].pts[1][0] = 4 + 1e-7;
check('4 move of 1e-7 is within the default tolerance', compareDetails(base, tiny).same === true);

// 5. Tolerance boundary: a difference equal to the tolerance is the same, a bigger one is not
// (1.25 - 1 = 0.25 exactly in binary, so the boundary is exact)
check('5 difference equal to tolerance (0.25) is the same', compareDetails(withPt(1), withPt(1.25), 0.25).same === true);
check('6 difference above tolerance (0.5 against 0.25) is a difference', compareDetails(withPt(1), withPt(1.5), 0.25).same === false);

// 7. Default tolerance: 1e-5 is bigger than 1e-6, so it is a difference
check('7 difference of 1e-5 with default tolerance is a difference', compareDetails(withPt(1), withPt(1 + 1e-5)).same === false);

// 8. Extra item in b
var extra = fixture();
extra.items.push({ id: 'h2', kind: 'hatch', pattern: 'solid', pts: [[0, 0], [1, 0], [1, 1]], outline: false });
var r8 = compareDetails(base, extra);
check('8 extra item in b is a difference (count and id)', r8.same === false && hasPath(r8, 'items.count') && hasPath(r8, 'items[h2]'), paths(r8).join(', '));

// 9. Missing item in b (item in a only)
var missing = fixture();
missing.items = missing.items.filter(function (it) { return it.id !== 'd1'; });
var r9 = compareDetails(base, missing);
check('9 item missing in b is a difference (count and id)', r9.same === false && hasPath(r9, 'items[d1]') && hasPath(r9, 'items.count'), paths(r9).join(', '));

// 10. Changed note text: an added letter
var noteText = fixture();
noteText.items[2].text = 'Sealant at joints';
var r10 = compareDetails(base, noteText);
check('10 changed note text is a difference at items[n1].text', r10.same === false && hasPath(r10, 'items[n1].text') && paths(r10).length === 1, paths(r10).join(', '));

// 11. Note text compared exactly: a trailing space or a case change counts
var trailing = fixture();
trailing.items[2].text = 'Sealant at joint ';
var caseChange = fixture();
caseChange.items[2].text = 'sealant at joint';
check('11 trailing space in note text is a difference', compareDetails(base, trailing).same === false);
check('12 case change in note text is a difference', compareDetails(base, caseChange).same === false);

// 13. Missing tag in b
var missingTag = fixture();
missingTag.tags = ['wall'];
var r13 = compareDetails(base, missingTag);
check('13 missing tag is a difference at tags', r13.same === false && hasPath(r13, 'tags'), paths(r13).join(', '));

// 14. Extra tag in b
var extraTag = fixture();
extraTag.tags = ['wall', 'roof', 'AI'];
check('14 extra tag is a difference at tags', compareDetails(base, extraTag).same === false);

// 15. Rating changed
var rating = fixture();
rating.rating = 4;
var r15 = compareDetails(base, rating);
check('15 changed rating is a difference at rating', r15.same === false && hasPath(r15, 'rating'), paths(r15).join(', '));

// 16. Fire rating changed
var fire = fixture();
fire.fireRating = 'fr3';
var r16 = compareDetails(base, fire);
check('16 changed fire rating is a difference at fireRating', r16.same === false && hasPath(r16, 'fireRating'), paths(r16).join(', '));

// 17. Absent fire rating and 'unrated' are the same (absent means Unrated)
var noFire = fixture();
delete noFire.fireRating;
var unrated = fixture();
unrated.fireRating = 'unrated';
var noFire2 = fixture();
delete noFire2.fireRating;
check('17 absent fire rating and unrated are the same', compareDetails(noFire, unrated).same === true && compareDetails(noFire2, base).same === false);

// 18. Name and scale differences
var nameScale = fixture();
nameScale.name = 'Wall head';
nameScale.scale = 0.125;
var r18 = compareDetails(base, nameScale);
check('18 changed name and scale are differences at name and scale', r18.same === false && hasPath(r18, 'name') && hasPath(r18, 'scale'), paths(r18).join(', '));

// 19. NaN in the same place on both sides is the same
var nanA = withPt(NaN), nanB = withPt(NaN);
check('19 NaN against NaN in the same place is the same', compareDetails(nanA, nanB).same === true);

// 20. NaN against a number is a difference
check('20 NaN against a number is a difference', compareDetails(withPt(NaN), withPt(1)).same === false && compareDetails(withPt(1), withPt(NaN)).same === false);

// 21. Infinity: same sign is the same, opposite sign is a difference
check('21 Infinity against Infinity is the same', compareDetails(withPt(Infinity), withPt(Infinity)).same === true);
check('22 Infinity against -Infinity is a difference', compareDetails(withPt(Infinity), withPt(-Infinity)).same === false);

// 23. Kind changed on the same id
var kind = fixture();
kind.items[0].kind = 'hatch';
var r23 = compareDetails(base, kind);
check('23 changed kind is a difference at items[s1].kind', r23.same === false && hasPath(r23, 'items[s1].kind'), paths(r23).join(', '));

// 24. Note position changed (geometry on a note)
var notePos = fixture();
notePos.items[2].at[0] = 1.5;
var r24 = compareDetails(base, notePos);
check('24 moved note is a difference at items[n1].at[0]', r24.same === false && hasPath(r24, 'items[n1].at[0]'), paths(r24).join(', '));

// 25. Dim point moved by less than the default tolerance is the same
var dimTiny = fixture();
dimTiny.items[3].p1[1] = 1e-8;
check('25 dim point moved by 1e-8 is the same', compareDetails(base, dimTiny).same === true);

// 26. Leader arrow changed inside a note
var arrow = fixture();
arrow.items[2].leaders[0].arrow = 'open';
var r26 = compareDetails(base, arrow);
check('26 changed leader arrow is a difference deep in the note', hasPath(r26, 'items[n1].leaders[0].arrow'), paths(r26).join(', '));

// 27. Point list length changed
var lenChange = fixture();
lenChange.items[0].pts.pop();
var r27 = compareDetails(base, lenChange);
check('27 shorter point list is a difference at pts.length', r27.same === false && hasPath(r27, 'items[s1].pts.length'), paths(r27).join(', '));

// 28. Number and string with the same look are different
var typed = fixture();
typed.items[0].w = '0.02';
check('28 string "0.02" against number 0.02 is a difference', compareDetails(base, typed).same === false);

// 29. null rating and absent rating are the same
var nullRating = fixture();
nullRating.rating = null;
var noRating = fixture();
delete noRating.rating;
check('29 null rating and absent rating are the same', compareDetails(nullRating, noRating).same === true);

// 30. Both details with no items field are the same
check('30 two details with no items are the same', compareDetails({ name: 'a', scale: 1, tags: [] }, { name: 'a', scale: 1, tags: [] }).same === true);

// 31. A detail that is not an object is a difference at detail
var r31 = compareDetails(base, null);
check('31 null detail is a difference at detail', r31.same === false && hasPath(r31, 'detail'));

// 32. Each difference has path, a and b
var r32 = compareDetails(base, moved);
check('32 each difference has path, a and b', r32.differences.length > 0 && r32.differences.every(function (d) {
  return typeof d.path === 'string' && 'a' in d && 'b' in d;
}));

// 33. The inputs are not changed by the comparison
var snapA = JSON.stringify(base), snapB = JSON.stringify(moved);
compareDetails(base, moved, 0.1);
check('33 inputs are not changed by the comparison', JSON.stringify(base) === snapA && JSON.stringify(moved) === snapB);

// 34. A result from a JSON round trip of the fixture is the same (the real use case: export, then import)
var viaJson = JSON.parse(JSON.stringify(fixture()));
check('34 a JSON copy of the fixture is the same', compareDetails(base, viaJson).same === true);

// 35. Duplicate ids: one copy on each side is the same, a second copy on b only is a difference
var dupA = fixture();
var dupB = fixture();
dupA.items.push({ id: 's1', kind: 'stroke', pts: [[9, 9]] });
dupB.items.push({ id: 's1', kind: 'stroke', pts: [[9, 9]] });
var dupC = fixture();
dupC.items.push({ id: 's1', kind: 'stroke', pts: [[9, 9]] });
dupC.items.push({ id: 's1', kind: 'stroke', pts: [[9, 9]] });
check('35 duplicate ids that match are the same', compareDetails(dupA, dupB).same === true);
var r36 = compareDetails(dupA, dupC);
// The fixture has one s1, dupA adds a second, dupC adds a third: so the extra copy on b is index 2 (items[s1#2]).
check('36 an extra copy of a duplicate id on b only is a difference at items[s1#2]', r36.same === false && hasPath(r36, 'items[s1#2]') && hasPath(r36, 'items.count'), paths(r36).join(', '));

console.log('');
console.log(failures === 0 ? 'All ' + count + ' cases pass.' : failures + ' of ' + count + ' cases FAILED.');
process.exitCode = failures === 0 ? 0 : 1;
