// Sketch v6 — PDF export for architectural review and Bluebeam. A small PDF 1.4 writer with no library behind it.
// Each page is one picture (JPEG or 8-bit PNG bytes) drawn to fill the page, with optional text lines in a band
// along the bottom. Text uses the standard Helvetica font, so nothing is embedded. Pure: no DOM, no network.
//
// SK.pdf.build(pages) -> Uint8Array
//   pages: array of { width, height, image, lines }
//     width, height  page size in points (72 per inch), above 0 and at most 14400 (the PDF limit)
//     image          Uint8Array of JPEG bytes (FFD8) or PNG bytes (8-bit gray or RGB, not interlaced)
//     lines          optional array of strings, drawn in a white band at the bottom of the page
//   The picture fills the page above the band; a picture is stretched to the page, so pass a size that
//   matches its aspect ratio. Text longer than the page width is cut at the page edge.
(function (root) {
  'use strict';

  var SK = root.SK || {};
  var pdf = {};

  var MAX_SIZE = 14400;       // PDF page size limit, in points
  var FONT_SIZE = 9;
  var LEADING = 12;
  var MARGIN = 8;

  function latin1(s) {
    var out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
    return out;
  }

  function u16(d, i) { return (d[i] << 8) | d[i + 1]; }
  function u32(d, i) { return d[i] * 16777216 + (d[i + 1] << 16) + (d[i + 2] << 8) + d[i + 3]; }

  // Number as PDF text: at most 3 decimals, never exponent form.
  function num(n) { return String(Math.round(n * 1000) / 1000 || 0); }

  // A PDF literal string. Printable ASCII passes through; Latin-1 uses octal escapes (WinAnsi); the rest becomes '?'.
  function pdfString(s) {
    var out = '(';
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c === 0x28 || c === 0x29 || c === 0x5c) out += '\\' + s.charAt(i);
      else if (c >= 0x20 && c < 0x7f) out += s.charAt(i);
      else if (c >= 0xa0 && c <= 0xff) out += '\\' + c.toString(8);
      else out += '?';
    }
    return out + ')';
  }

  // Reads the size and colour parts of a JPEG from its start-of-frame marker.
  function jpegInfo(d) {
    if (d.length < 4 || d[0] !== 0xff || d[1] !== 0xd8) return null;
    var i = 2;
    while (i + 4 <= d.length) {
      if (d[i] !== 0xff) { i++; continue; }
      var m = d[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      if (m === 0xd9) break;
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        if (i + 10 > d.length) break;
        var comps = d[i + 9];
        return {
          height: u16(d, i + 5),
          width: u16(d, i + 7),
          space: comps === 1 ? '/DeviceGray' : comps === 4 ? '/DeviceCMYK' : '/DeviceRGB'
        };
      }
      i += 2 + u16(d, i + 2);
    }
    return null;
  }

  // Reads a PNG header and joins its IDAT chunks. The joined data is a zlib stream, which PDF's FlateDecode reads as is.
  function pngInfo(d) {
    var sig = [137, 80, 78, 71, 13, 10, 26, 10];
    if (d.length < 33) return null;
    for (var k = 0; k < 8; k++) if (d[k] !== sig[k]) return null;
    var width = u32(d, 16), height = u32(d, 20), depth = d[24], ctype = d[25], interlace = d[28];
    var colors = ctype === 0 ? 1 : ctype === 2 ? 3 : 0;
    if (!colors || depth !== 8 || interlace !== 0) {
      throw new Error('pdf.build: PNG must be 8-bit gray or RGB and not interlaced (alpha and palette PNGs are not supported; use JPEG)');
    }
    var parts = [], total = 0, i = 8;
    while (i + 12 <= d.length) {
      var len = u32(d, i);
      var type = String.fromCharCode(d[i + 4], d[i + 5], d[i + 6], d[i + 7]);
      if (type === 'IDAT') { parts.push(d.subarray(i + 8, i + 8 + len)); total += len; }
      if (type === 'IEND') break;
      i += 12 + len;
    }
    var data = new Uint8Array(total), off = 0;
    for (var p = 0; p < parts.length; p++) { data.set(parts[p], off); off += parts[p].length; }
    return { width: width, height: height, colors: colors, data: data };
  }

  // Works out the image object for one page: its dictionary entries (without /Length) and its stream bytes.
  function imageOf(bytes, index) {
    if (!bytes || typeof bytes.length !== 'number') throw new Error('pdf.build: page ' + index + ' has no image bytes');
    var j = jpegInfo(bytes);
    if (j) {
      if (!(j.width > 0 && j.height > 0)) throw new Error('pdf.build: page ' + index + ' JPEG has no size');
      return {
        dict: '/Width ' + j.width + ' /Height ' + j.height + ' /ColorSpace ' + j.space +
              ' /BitsPerComponent 8 /Filter /DCTDecode',
        data: bytes
      };
    }
    var p = pngInfo(bytes);
    if (p) {
      if (!(p.width > 0 && p.height > 0)) throw new Error('pdf.build: page ' + index + ' PNG has no size');
      return {
        dict: '/Width ' + p.width + ' /Height ' + p.height + ' /ColorSpace ' +
              (p.colors === 1 ? '/DeviceGray' : '/DeviceRGB') + ' /BitsPerComponent 8 /Filter /FlateDecode' +
              ' /DecodeParms << /Predictor 15 /Colors ' + p.colors + ' /BitsPerComponent 8 /Columns ' + p.width + ' >>',
        data: p.data
      };
    }
    throw new Error('pdf.build: page ' + index + ' is neither JPEG nor PNG');
  }

  // Checks one page and returns its numbers and image. Throws on anything the file cannot show.
  function preparePage(page, index) {
    if (!page || typeof page !== 'object') throw new Error('pdf.build: page ' + index + ' is not an object');
    var w = page.width, h = page.height;
    if (!(typeof w === 'number' && w > 0 && w <= MAX_SIZE && typeof h === 'number' && h > 0 && h <= MAX_SIZE)) {
      throw new Error('pdf.build: page ' + index + ' size must be 0 < size <= ' + MAX_SIZE + ' points');
    }
    var lines = page.lines && page.lines.length ? page.lines : [];
    var band = lines.length ? 2 * MARGIN + lines.length * LEADING : 0;
    if (band >= h) throw new Error('pdf.build: page ' + index + ' is too short for its text lines');
    return { width: w, height: h, band: band, lines: lines, image: imageOf(page.image, index) };
  }

  // Content stream: the picture above the band, then the white band and its text.
  function contentOf(p) {
    var s = 'q\n' + num(p.width) + ' 0 0 ' + num(p.height - p.band) + ' 0 ' + num(p.band) + ' cm\n/Im0 Do\nQ\n';
    if (p.band) {
      s += '1 g\n0 0 ' + num(p.width) + ' ' + num(p.band) + ' re f\n0 g\n';
      s += 'BT\n/F1 ' + FONT_SIZE + ' Tf\n';
      for (var i = 0; i < p.lines.length; i++) {
        var y = p.band - MARGIN - (i + 1) * LEADING + 3;
        s += '1 0 0 1 ' + MARGIN + ' ' + num(y) + ' Tm ' + pdfString(String(p.lines[i])) + ' Tj\n';
      }
      s += 'ET\n';
    }
    return s;
  }

  // Builds the whole file. Object numbers: 1 catalog, 2 page tree, 3 font, then per page: page, content, image.
  pdf.build = function (pages) {
    if (!Array.isArray(pages)) throw new Error('pdf.build: pages must be an array');
    var prepared = [];
    for (var i = 0; i < pages.length; i++) prepared.push(preparePage(pages[i], i));

    var chunks = [], pos = 0;
    function emit(x) {
      var b = typeof x === 'string' ? latin1(x) : x;
      chunks.push(b);
      pos += b.length;
    }

    var offsets = [];
    function object(n, dict, stream) {
      offsets[n] = pos;
      if (stream) {
        emit(n + ' 0 obj\n<< ' + dict + ' /Length ' + stream.length + ' >>\nstream\n');
        emit(stream);
        emit('\nendstream\nendobj\n');
      } else {
        emit(n + ' 0 obj\n' + dict + '\nendobj\n');
      }
    }

    var kids = [];
    for (var k = 0; k < prepared.length; k++) kids.push((4 + 3 * k) + ' 0 R');
    var count = 3 + 3 * prepared.length;

    emit('%PDF-1.4\n');
    emit(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));   // binary comment: tells tools the file is binary

    object(1, '<< /Type /Catalog /Pages 2 0 R >>');
    object(2, '<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + prepared.length + ' >>');
    object(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');

    for (var q = 0; q < prepared.length; q++) {
      var p = prepared[q];
      var pn = 4 + 3 * q, cn = pn + 1, inn = pn + 2;
      object(pn, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + num(p.width) + ' ' + num(p.height) + '] ' +
        '/Resources << /XObject << /Im0 ' + inn + ' 0 R >> /Font << /F1 3 0 R >> >> /Contents ' + cn + ' 0 R >>');
      var content = latin1(contentOf(p));
      object(cn, '', content);
      object(inn, '/Type /XObject /Subtype /Image ' + p.image.dict, p.image.data);
    }

    var xrefAt = pos;
    var xref = 'xref\n0 ' + (count + 1) + '\n0000000000 65535 f\r\n';
    for (var n = 1; n <= count; n++) {
      var off = String(offsets[n]);
      xref += ('0000000000' + off).slice(-10) + ' 00000 n\r\n';
    }
    emit(xref);
    emit('trailer\n<< /Size ' + (count + 1) + ' /Root 1 0 R >>\nstartxref\n' + xrefAt + '\n%%EOF\n');

    var out = new Uint8Array(pos), at = 0;
    for (var c = 0; c < chunks.length; c++) { out.set(chunks[c], at); at += chunks[c].length; }
    return out;
  };

  SK.pdf = pdf;
  root.SK = SK;
  if (typeof module !== 'undefined' && module.exports) module.exports = SK;
})(typeof window !== 'undefined' ? window : globalThis);
