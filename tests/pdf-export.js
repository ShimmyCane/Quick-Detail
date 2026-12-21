// Node tests for the PDF writer (sketch/pdf-export.js). Run from the project folder:  node tests/pdf-export.js
// No PDF parser is used. The checks read the bytes: header, xref offsets, trailer, startxref, stream lengths,
// page count and the embedded image bytes. The JPEG is a 16 x 12 picture made by Chromium's canvas (base64 below).
// Each expected value is written out by hand, not copied from the writer's output.
'use strict';
var zlib = require('zlib');
require('../sketch/pdf-export.js');
var SK = globalThis.SK;
var failures = 0;
function check(name, ok, info) {
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || info === undefined ? '' : '  got ' + JSON.stringify(info)));
  if (!ok) failures++;
}

// 16 x 12 RGB JPEG: red top-left, blue bottom-right, white elsewhere.
var JPG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdC' +
  'IFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAA' +
  'AADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlk' +
  'ZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAA' +
  'ABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAA' +
  'AAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAA' +
  'AABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEA' +
  'AAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAA' +
  'ACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAAYEBQYFBAYGBQYHBwYI' +
  'ChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcH' +
  'BwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgo' +
  'KCgoKCj/wAARCAAMABADASIAAhEBAxEB/8QAFwAAAwEAAAAAAAAAAAAAAAAAAgYHCP/EABoQAAEF' +
  'AQAAAAAAAAAAAAAAAAADBhdVpNL/xAAVAQEBAAAAAAAAAAAAAAAAAAADBf/EAB0RAAAGAwEAAAAA' +
  'AAAAAAAAAAABAwUSYREhUQT/2gAMAwEAAhEDEQA/ADip502pHstctsi7yL8D2YTKDI0IrTkZ6xy6' +
  'CPLyv6ISItZ7Vj//2Q=='
, 'base64');

// Build a PNG by hand: signature, IHDR, IDAT split in two, IEND. Chunk CRCs are computed; the PDF reader never checks them.
var CRC_TABLE = (function () {
  var t = [];
  for (var n = 0; n < 256; n++) {
    var c = n;
    for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  var c = 0xffffffff;
  for (var i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  var len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  var body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  var crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function makePng(w, h, colorType, depth, interlace, rawRows, split) {
  var ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = depth; ihdr[9] = colorType; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = interlace;
  var z = zlib.deflateSync(rawRows);
  var cut = split ? Math.floor(z.length / 2) : z.length;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', z.subarray(0, cut)),
    pngChunk('IDAT', z.subarray(cut)),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}
// 3 x 2 RGB, each row: filter byte 0 then 9 bytes of colour.
var RGB_RAW = Buffer.from([0,  255,0,0, 0,255,0, 0,0,255,
                           0,  0,0,0, 255,255,255, 128,128,128]);
var PNG_RGB = makePng(3, 2, 2, 8, 0, RGB_RAW, true);
// 2 x 2 gray, each row: filter byte then 2 bytes.
var GRAY_RAW = Buffer.from([0, 0, 255, 0, 128, 64]);
var PNG_GRAY = makePng(2, 2, 0, 8, 0, GRAY_RAW, false);

var build = SK.pdf.build;
function latin(buf) { return Buffer.from(buf).toString('latin1'); }

// Structural check of a whole file. Returns the list of problems found (empty means fine).
function structureProblems(buf) {
  var t = latin(buf), bad = [];
  if (t.indexOf('%PDF-1.4\n') !== 0) bad.push('no %PDF-1.4 header');
  if (buf[9] !== 0x25 || buf[10] !== 0xe2) bad.push('no binary comment line');
  if (!/%%EOF\n$/.test(t)) bad.push('does not end with %%EOF');
  var sx = /startxref\n(\d+)\n%%EOF\n$/.exec(t);
  if (!sx) return bad.concat(['no startxref before %%EOF']);
  var xrefAt = Number(sx[1]);
  if (t.substr(xrefAt, 5) !== 'xref\n') return bad.concat(['startxref does not point at xref']);
  var head = /^xref\n0 (\d+)\n/.exec(t.substr(xrefAt, 40));
  if (!head) return bad.concat(['xref subsection header missing']);
  var size = Number(head[1]);                       // object count including the free entry 0
  var entries = xrefAt + head[0].length;
  var trailerAt = t.indexOf('trailer\n');
  if (trailerAt !== entries + 20 * size) bad.push('xref table length wrong: trailer at ' + trailerAt + ', expected ' + (entries + 20 * size));
  if (t.substr(entries, 20) !== '0000000000 65535 f\r\n') bad.push('entry 0 is not the free head');
  for (var i = 1; i < size; i++) {
    var e = t.substr(entries + 20 * i, 20);
    var m = /^(\d{10}) 00000 n\r\n$/.exec(e);
    if (!m) { bad.push('entry ' + i + ' malformed: ' + JSON.stringify(e)); continue; }
    var off = Number(m[1]);
    if (t.substr(off, (i + ' 0 obj').length) !== i + ' 0 obj') bad.push('entry ' + i + ' offset ' + off + ' is not "' + i + ' 0 obj"');
  }
  var trailer = /trailer\n<< \/Size (\d+) \/Root 1 0 R >>\nstartxref\n/.exec(t.substr(trailerAt));
  if (!trailer) bad.push('trailer missing /Size or /Root 1 0 R');
  else if (Number(trailer[1]) !== size) bad.push('trailer /Size ' + trailer[1] + ' is not ' + size);
  // Every stream's /Length must match the bytes between "stream\n" and "\nendstream".
  var re = /(\d+) 0 obj\n<< ([\s\S]*?) \/Length (\d+) >>\nstream\n/g, sm;
  var streams = 0;
  while ((sm = re.exec(t))) {
    streams++;
    var len = Number(sm[3]), start = sm.index + sm[0].length;
    if (t.substr(start + len, 10) !== '\nendstream') bad.push('stream of object ' + sm[1] + ' has the wrong /Length');
  }
  if (streams === 0 && t.indexOf('/Count 0') < 0) bad.push('no streams found');
  return bad;
}

function pageCount(t) { return (t.match(/\/Type \/Page(?!s)/g) || []).length; }
function pagesCount(t) { var m = /\/Type \/Pages \/Kids \[[^\]]*\] \/Count (\d+)/.exec(t); return m ? Number(m[1]) : -1; }

// ---------------- 1. One JPEG page ----------------
var one = build([{ width: 612, height: 792, image: JPG }]);
check('build returns a Uint8Array', one instanceof Uint8Array);
check('the bytes start with %PDF-', latin(one).slice(0, 5) === '%PDF-');
var t1 = latin(one);
var p1 = structureProblems(one);
check('one JPEG page: header, xref offsets, trailer, startxref and stream lengths are right', p1.length === 0, p1);
check('one JPEG page: page count is 1', pageCount(t1) === 1 && pagesCount(t1) === 1, [pageCount(t1), pagesCount(t1)]);
check('one JPEG page: MediaBox is 612 x 792 points', t1.indexOf('/MediaBox [0 0 612 792]') >= 0);
check('one JPEG page: image dictionary has the JPEG size and filter', t1.indexOf('/Width 16 /Height 12 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode') >= 0);
check('one JPEG page: the JPEG bytes are embedded unchanged', Buffer.from(one).indexOf(JPG) >= 0);
check('one JPEG page: the file ends after %%EOF with no extra bytes', t1.slice(-6) === '%%EOF\n');

// ---------------- 2. Several pages, mixed images and text ----------------
var many = build([
  { width: 612, height: 792, image: JPG },
  { width: 432, height: 300, image: PNG_RGB },
  { width: 300, height: 200, image: JPG, lines: ['Detail 1 - wall section', 'Scale (1/4) \\ A'] }
]);
var t2 = latin(many);
var p2 = structureProblems(many);
check('three pages: xref, trailer and stream lengths are right', p2.length === 0, p2);
check('three pages: page count is 3 and /Count is 3', pageCount(t2) === 3 && pagesCount(t2) === 3, [pageCount(t2), pagesCount(t2)]);
check('three pages: the page tree lists the three pages in order', t2.indexOf('/Kids [4 0 R 7 0 R 10 0 R] /Count 3') >= 0);
check('three pages: each MediaBox is its own size', t2.indexOf('/MediaBox [0 0 612 792]') >= 0 && t2.indexOf('/MediaBox [0 0 432 300]') >= 0 && t2.indexOf('/MediaBox [0 0 300 200]') >= 0);
check('three pages: text band lines are written as escaped PDF strings',
  t2.indexOf('(Detail 1 - wall section) Tj') >= 0 && t2.indexOf(String.raw`(Scale \(1/4\) \\ A) Tj`) >= 0);
check('three pages: the text band has a white box behind it', t2.indexOf('0 0 300 40 re f') >= 0);

// ---------------- 3. PNG pages ----------------
var pngOut = build([{ width: 100, height: 60, image: PNG_RGB }]);
var tp = latin(pngOut);
check('PNG RGB page: xref and stream lengths are right', structureProblems(pngOut).length === 0, structureProblems(pngOut));
check('PNG RGB page: dictionary has FlateDecode with the PNG predictor and size 3 x 2',
  tp.indexOf('/Width 3 /Height 2 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 3 /BitsPerComponent 8 /Columns 3 >>') >= 0);
var zStart = Buffer.from(pngOut).indexOf(Buffer.concat([Buffer.from('stream\n'), zlib.deflateSync(RGB_RAW).subarray(0, 2)]));
check('PNG RGB page: the IDAT zlib data is copied as one stream', zStart > 0);
var zLen = Number(/\/Length (\d+) >>\nstream\n/.exec(tp.slice(tp.indexOf('/Predictor 15 /Colors 3')))[1]);
var zData = Buffer.from(pngOut).subarray(zStart + 7, zStart + 7 + zLen);
check('PNG RGB page: the copied stream inflates to the picture rows (2 rows of 1 + 9 bytes)', zlib.inflateSync(zData).length === 20 && zlib.inflateSync(zData).equals(RGB_RAW));

var grayOut = build([{ width: 50, height: 50, image: PNG_GRAY }]);
check('PNG gray page: dictionary uses DeviceGray with Colors 1', latin(grayOut).indexOf('/Width 2 /Height 2 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors 1 /BitsPerComponent 8 /Columns 2 >>') >= 0);
check('PNG gray page: xref and stream lengths are right', structureProblems(grayOut).length === 0, structureProblems(grayOut));

// ---------------- 4. Empty document ----------------
var empty = build([]);
var te = latin(empty);
check('no pages: still a valid file with /Count 0 and an empty Kids list', te.indexOf('/Kids [] /Count 0') >= 0 && structureProblems(empty).length === 0, structureProblems(empty));

// ---------------- 5. Refusals ----------------
function throws(fn, pattern) {
  try { fn(); return 'no error'; } catch (e) { return pattern.test(e.message) ? true : e.message; }
}
check('pages that are not an array are refused', throws(function () { build('x'); }, /must be an array/) === true);
check('a page with width 0 is refused', throws(function () { build([{ width: 0, height: 10, image: JPG }]); }, /size must be/) === true);
check('a page larger than the 14400 point limit is refused', throws(function () { build([{ width: 14401, height: 10, image: JPG }]); }, /size must be/) === true);
check('a page with no image is refused', throws(function () { build([{ width: 10, height: 10 }]); }, /has no image bytes/) === true);
check('bytes that are neither JPEG nor PNG are refused', throws(function () { build([{ width: 10, height: 10, image: Buffer.from('GIF89a') }]); }, /neither JPEG nor PNG/) === true);
check('a PNG with alpha is refused, with advice to use JPEG', throws(function () { build([{ width: 10, height: 10, image: makePng(1, 1, 6, 8, 0, Buffer.from([0, 1, 2, 3, 4]), false) }]); }, /not supported; use JPEG/) === true);
check('a text band taller than the page is refused', throws(function () { build([{ width: 100, height: 20, image: JPG, lines: ['a', 'b', 'c'] }]); }, /too short for its text lines/) === true);

console.log(failures ? failures + ' failed' : 'all passed');
process.exit(failures ? 1 : 0);
