// Node tests for annotations: a note's text lines, its box height, its leaders, several leaders,
// its justify setting, an empty note, and a note made from a spec (sketch/annot.js, sketch/author.js).
// Run from the project folder:  node tests/annotation.js
// Text is measured with a fixed rule (each character is half the text height wide), so every expected value is worked out by hand.
// Lines that say WAIT are not failures: they are rules the owner has to decide (see docs/tickets/QD-TEST-014.md).
'use strict';
require('../sketch/core.js');
require('../sketch/units.js');
require('../sketch/hatch.js');
require('../sketch/annot.js');
require('../sketch/author.js');
var SK = globalThis.SK;
var failures = 0, waits = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : ''));
  if (!ok) failures++;
}
// A rule the app does not meet yet, and that the owner must decide: printed as WAIT, not counted as a failure.
function wait(name, ok, info) {
  if (ok) { console.log('ok   ' + name + (info ? '  ' + info : '')); return; }
  console.log('WAIT ' + name + (info ? '  ' + info : ''));
  waits++;
}
function near(a, b) { return typeof a === 'number' && Math.abs(a - b) <= 1e-9; }
function samePt(p, q) { return !!p && !!q && near(p[0], q[0]) && near(p[1], q[1]); }
function throws(fn, text) {
  try { fn(); return false; } catch (e) { return String(e.message).indexOf(text) >= 0; }
}

// Each character is half the text height wide. Text height is the size passed in, in world inches.
function measure(text, size) { return text.length * size * 0.5; }
// Factor 1: paper inches are world inches. Sizes below are given in inches.
var ac = { factor: 1, caps: false, measure: measure, roundTo: 1 };

// A note with text size 1 inch (line height 1.5 inch), at the top-left (0, 0), width 3 inches.
// Up to 6 characters fit on a line ("aa bb" is 2.5 inches, "aa bb cc" is 4 inches).
function note(extra) {
  return Object.assign({
    id: 'n1', kind: 'note', text: 'aa bb cc dd ee', at: [0, 0], width: 3, height: null, size: 1, justify: 'auto',
    leaders: [{ id: 'l1', tip: [-5, 2], bends: [], arrow: 'filled' }]
  }, extra);
}
function textLines(lay) { return lay.prims.filter(function (p) { return p.k === 'text'; }); }
function textOf(lay) { return textLines(lay).map(function (p) { return p.text; }); }

// ---------------- text lines ----------------
var base = SK.noteLayout(note(), ac);
check('text breaks into lines at the set width', JSON.stringify(textOf(base)) === JSON.stringify(['aa bb', 'cc dd', 'ee']), JSON.stringify(textOf(base)));
var again = SK.noteLayout(note(), ac);
check('the same text always gives the same lines', JSON.stringify(textOf(again)) === JSON.stringify(textOf(base)));
var fits = SK.noteLayout(note({ text: 'aa bb cc', width: 4 }), ac);
check('a line exactly as wide as the box is kept whole', JSON.stringify(textOf(fits)) === JSON.stringify(['aa bb cc']), JSON.stringify(textOf(fits)));
var tight = SK.noteLayout(note({ text: 'aa bb cc', width: 3.5 }), ac);
check('one word too wide for the box moves to the next line', JSON.stringify(textOf(tight)) === JSON.stringify(['aa bb', 'cc']), JSON.stringify(textOf(tight)));
// Wrap by letters (owner decision Q3, DEC-001): a word wider than the box is broken at the box edge. Width 3 holds 6 characters.
var longWord = SK.noteLayout(note({ text: 'supercalifragilistic x' }), ac);
check('a word wider than the box is broken by letters at the box edge, and the next word follows on the last piece', JSON.stringify(textOf(longWord)) === JSON.stringify(['superc', 'alifra', 'gilist', 'ic x']), JSON.stringify(textOf(longWord)));
check('every wrapped line fits inside the box width', textOf(longWord).every(function (ln) { return measure(ln, 1) <= 3; }));
check('no text is lost when a long word is wrapped', textOf(longWord).join('').replace(/ /g, '') === 'supercalifragilisticx');
var exactWord = SK.noteLayout(note({ text: 'aaaaaa' }), ac);
check('a word exactly as wide as the box is not broken', JSON.stringify(textOf(exactWord)) === JSON.stringify(['aaaaaa']), JSON.stringify(textOf(exactWord)));
var overWord = SK.noteLayout(note({ text: 'aaaaaaa' }), ac);
check('a word one character wider than the box is broken after six characters', JSON.stringify(textOf(overWord)) === JSON.stringify(['aaaaaa', 'a']), JSON.stringify(textOf(overWord)));
var capsLay = SK.noteLayout(note({ text: 'aa bb' }), Object.assign({}, ac, { caps: true }));
check('caps setting turns the text into capitals', JSON.stringify(textOf(capsLay)) === JSON.stringify(['AA BB']), JSON.stringify(textOf(capsLay)));

// ---------------- box height ----------------
check('box height is the number of lines times the line height', near(base.box.h, 3 * 1.5) && near(base.lineH, 1.5), 'box h ' + base.box.h);
var one = SK.noteLayout(note({ text: 'aa' }), ac);
check('a one-line note is one line high', near(one.box.h, 1.5), 'box h ' + one.box.h);
check('box width is the set width and top-left is the set point', near(base.box.w, 3) && near(base.box.x, 0) && near(base.box.y, 0));
var tall = SK.noteLayout(note({ height: 10 }), ac);
check('a set height is used for the box', near(tall.box.h, 10), 'box h ' + tall.box.h);
check('a set height that fits all lines shows every line', JSON.stringify(textOf(tall)) === JSON.stringify(['aa bb', 'cc dd', 'ee']), JSON.stringify(textOf(tall)));
var short = SK.noteLayout(note({ height: 3 }), ac);
check('a set height too small for the lines cuts them with an ellipsis', near(short.box.h, 3) && JSON.stringify(textOf(short)) === JSON.stringify(['aa bb', 'cc dd\u2026']), JSON.stringify(textOf(short)));

// ---------------- leader ----------------
var lp = base.leaderPaths[0];
check('leader starts at the tip', samePt(lp[0], [-5, 2]), JSON.stringify(lp[0]));
check('leader ends beside the box, half a text height out from its left edge, at 0.6 of the text height down', samePt(lp[lp.length - 1], [-0.5, 0.6]), JSON.stringify(lp[lp.length - 1]));
check('leader has a horizontal shoulder of one eighth inch before the box', samePt(lp[1], [-0.625, 0.6]), JSON.stringify(lp[1]));
var headPrims = SK.arrowPrims([-5, 2], [-4, 2], 'filled', 1)[0];
check('a filled arrowhead has its point at the tip and its back one eighth inch along the leader', samePt(headPrims.pts[0], [-5, 2]) && near((headPrims.pts[1][0] + headPrims.pts[2][0]) / 2, -4.875) && headPrims.fill === true, JSON.stringify(headPrims.pts));
var arrows = base.prims.filter(function (p) { return p.k === 'path' && p.fill; });
check('a filled arrowhead sits at the tip', arrows.length === 1 && samePt(arrows[0].pts[0], [-5, 2]), JSON.stringify(arrows.map(function (p) { return p.pts[0]; })));
var right = SK.noteLayout(note({ at: [10, 2], leaders: [{ id: 'l1', tip: [20, 3], bends: [], arrow: 'filled' }] }), ac);
var rp = right.leaderPaths[0];
check('a leader from the right ends beside the right edge', samePt(rp[0], [20, 3]) && samePt(rp[rp.length - 1], [13.5, 2.6]) && samePt(rp[1], [13.625, 2.6]), JSON.stringify(rp));
var bent = SK.noteLayout(note({ leaders: [{ id: 'l1', tip: [-5, 2], bends: [[-3, 4]], arrow: 'filled' }] }), ac);
check('a bent leader passes its bend point, then the shoulder and the box', bent.leaderPaths[0].length === 4 && samePt(bent.leaderPaths[0][1], [-3, 4]) && samePt(bent.leaderPaths[0][3], [-0.5, 0.6]), JSON.stringify(bent.leaderPaths[0]));

// ---------------- several leaders ----------------
var three = SK.noteLayout(note({ leaders: [
  { id: 'a', tip: [-5, 2], bends: [], arrow: 'filled' },
  { id: 'b', tip: [20, 3], bends: [], arrow: 'dot' },
  { id: 'c', tip: [-2, 9], bends: [], arrow: 'filled' }
] }), ac);
check('a note with three leaders has three leader paths', three.leaderPaths.length === 3);
check('each leader starts at its own tip', samePt(three.leaderPaths[0][0], [-5, 2]) && samePt(three.leaderPaths[1][0], [20, 3]) && samePt(three.leaderPaths[2][0], [-2, 9]));
check('each leader ends at the side of the box it is on', samePt(three.leaderPaths[0][2], [-0.5, 0.6]) && samePt(three.leaderPaths[1][2], [3.5, 0.6]) && samePt(three.leaderPaths[2][2], [-0.5, 0.6]), JSON.stringify(three.leaderPaths.map(function (p) { return p[p.length - 1]; })));
check('a note with leaders on both sides is left-justified', three.align === 'left');
check('each leader gets its own arrowhead, in its own style', three.prims.filter(function (p) { return p.k === 'path' && p.fill; }).length === 2 && three.prims.some(function (p) { return p.k === 'dot'; }));

// ---------------- justify ----------------
var allRight = SK.noteLayout(note({ leaders: [{ id: 'l1', tip: [20, 3], bends: [], arrow: 'filled' }] }), ac);
check('auto with every leader on the right: text right-justified, anchored on the right edge', allRight.align === 'right' && textLines(allRight).every(function (p) { return near(p.at[0], 3) && p.align === 'right'; }));
check('auto with every leader on the left: text left-justified, anchored on the left edge', base.align === 'left' && textLines(base).every(function (p) { return near(p.at[0], 0) && p.align === 'left'; }));
var jLeft = SK.noteLayout(note({ justify: 'left', leaders: [{ id: 'l1', tip: [20, 3], bends: [], arrow: 'filled' }] }), ac);
check('justify left moves the text to the left edge, even with a right leader', jLeft.align === 'left' && textLines(jLeft).every(function (p) { return near(p.at[0], 0); }));
var jRight = SK.noteLayout(note({ justify: 'right' }), ac);
check('justify right moves the text to the right edge', jRight.align === 'right' && textLines(jRight).every(function (p) { return near(p.at[0], 3); }), JSON.stringify(textLines(jRight).map(function (p) { return p.at[0]; })));
var jCentre = SK.noteLayout(note({ justify: 'center' }), ac);
check('justify centre puts every line centred on the middle of the box', jCentre.align === 'center' && textLines(jCentre).every(function (p) { return near(p.at[0], 1.5) && p.align === 'center'; }), JSON.stringify(textLines(jCentre).map(function (p) { return p.at[0]; })));

// ---------------- empty note ----------------
var empty = SK.noteLayout(note({ text: '' }), ac);
check('an empty note gives no text lines', textLines(empty).length === 0, 'lines ' + textLines(empty).length);
check('an empty note is one line high', near(empty.box.h, 1.5), 'box h ' + empty.box.h);
check('an empty note keeps its leader', empty.leaderPaths.length === 1 && samePt(empty.leaderPaths[0][0], [-5, 2]));
var nothing = SK.noteLayout(note({ text: undefined }), ac);
check('a note with no text at all gives no text lines and no word "undefined"', textLines(nothing).length === 0, JSON.stringify(textOf(nothing)));
var eb = SK.itemBounds(note({ text: '' }), ac);
check('an empty note has finite bounds, with no error', !!eb && [eb.minx, eb.miny, eb.maxx, eb.maxy].every(isFinite));

// ---------------- automatic size ----------------
// A note with no width gets the width a single tap gives: 2 inches on paper, times the factor (owner decision Q2, DEC-001).
var noWidthNote = note({ width: undefined });
var noWidth = SK.noteLayout(noWidthNote, ac);
check('a note with no width gets the tap width: 2 inches at factor 1', near(noWidth.box.w, 2) && near(noWidth.box.x, 0), 'box width ' + noWidth.box.w);
check('a note with no width wraps its text at that width', JSON.stringify(textOf(noWidth)) === JSON.stringify(['aa', 'bb', 'cc', 'dd', 'ee']), JSON.stringify(textOf(noWidth)));
var noWidthScaled = SK.noteLayout(noWidthNote, Object.assign({}, ac, { factor: 2 }));
check('a note with no width gets the tap width times the factor: 4 inches at factor 2', near(noWidthScaled.box.w, 4), 'box width ' + noWidthScaled.box.w);
check('laying out a note with no width does not change the saved note: it still has no width', noWidthNote.width === undefined, 'width ' + noWidthNote.width);
// Decided (item 4): a part that cannot be read is reported, not refused. This note is left out and reported.
var noWidthSpec = SK.authorDetail({ items: [{ kind: 'note', text: 'x', at: [0, 0], tip: [1, 1] }] });
check('a spec note with no width is reported as a part that did not import', noWidthSpec.items.length === 0 && noWidthSpec.skipped.length === 1 && /positive width/.test(noWidthSpec.skipped[0].reason), noWidthSpec.skipped.length ? noWidthSpec.skipped[0].reason : 'nothing reported');

// ---------------- a note made from a spec ----------------
var made = SK.authorDetail({ items: [{ kind: 'note', text: 'aa bb', at: [1, 2], width: 3, tip: [0, 0], tips: [[5, 5], [7, 8]] }] });
var mn = made.items[0];
check('a spec note keeps its text, place, width and auto height', mn.kind === 'note' && mn.text === 'aa bb' && samePt(mn.at, [1, 2]) && mn.width === 3 && mn.height === null && mn.justify === 'auto');
check('a spec note text size is the paper text size', mn.size === 3 / 32, 'size ' + mn.size);
check('a spec note gets one leader per tip, tips first then tip', mn.leaders.length === 3 && samePt(mn.leaders[0].tip, [5, 5]) && samePt(mn.leaders[1].tip, [7, 8]) && samePt(mn.leaders[2].tip, [0, 0]), JSON.stringify(mn.leaders.map(function (l) { return l.tip; })));
check('a spec note gives each leader its own id and a filled arrow', mn.leaders.map(function (l) { return l.id; }).join(',') === 'j1l0,j1l1,j1l2' && mn.leaders.every(function (l) { return l.arrow === 'filled'; }));
var specAc = Object.assign({}, ac, { factor: SK.scaleOf(SK.DEFAULT_SCALE).factor });
var madeLay = SK.noteLayout(mn, specAc);
check('a spec note lays out its text at the set width', JSON.stringify(textOf(madeLay)) === JSON.stringify(['aa bb']), JSON.stringify(textOf(madeLay)));
var madeEmpty = SK.authorDetail({ items: [{ kind: 'note', text: '', at: [0, 0], width: 3, tip: [1, 1] }] }).items[0];
var emptyLay = SK.noteLayout(madeEmpty, specAc);
check('an empty spec note gives no text lines and one line of box height', textLines(emptyLay).length === 0 && near(emptyLay.box.h, 1.5 * 3 / 32 * 4), 'box h ' + emptyLay.box.h);

console.log('');
console.log(failures ? 'annotation checks: ' + failures + ' failed' : 'all annotation checks passed');
if (waits) console.log(waits + ' WAIT: the owner must decide (see the WAIT lines above)');
process.exit(failures ? 1 : 0);
