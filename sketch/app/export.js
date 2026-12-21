// Quick Detail app — Exports.
// The printable sheet canvas, PNG and JPEG (with metadata), scene series, data JSON, parallel JSON, and element tagging.
// Part of the app split across sketch/app/*.js. The parts share the page's global scope, so load order matters:
// see the <script> list in index.html and docs/code-map/index.html.
'use strict';

// ---- exports ----

// A white sheet at 150 dpi of paper, cropped to the drawing, with the detail title under it.
function sheetCanvas(items, b, d, opts) {
  opts = opts || {};
  var dpi = 150, f = factorOf(d);
  var z = dpi / f;
  var margin = 0.4 * dpi, titleH = 1.0 * dpi;
  var bw = (b.maxx - b.minx) * z, bh = (b.maxy - b.miny) * z;
  var k = Math.min(1, 7000 / Math.max(bw + 2 * margin, bh + 2 * margin + titleH));
  z *= k;
  // The sheet is at least wide enough for its title lines, so a long name is not cut off at the edge.
  var probe = document.createElement('canvas').getContext('2d');
  var name = (d.name || 'Untitled detail').toUpperCase();
  probe.font = 'bold ' + Math.round(0.16 * dpi) + 'px ' + SK.FONT;
  var titleW = probe.measureText(name).width;
  probe.font = Math.round(0.11 * dpi) + 'px ' + SK.FONT;
  var lines = [d.scale === 'NTS' ? 'NOT TO SCALE' : 'SCALE: ' + SK.scaleOf(d.scale).label];
  if (d.tags && d.tags.length) lines.push('TAGS: ' + d.tags.join(', ').toUpperCase());
  lines.forEach(function (t) { titleW = Math.max(titleW, probe.measureText(t).width); });
  var w = Math.ceil(Math.max(bw * k + 2 * margin, 3.2 * dpi, titleW + 2 * margin)), h = Math.ceil(bh * k + 2 * margin + titleH);
  var cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  var c = cv.getContext('2d');
  var v = { x: b.minx - margin / z, y: b.miny - margin / z, z: z };
  SK.paint(c, visible(SK.printable(items)), v, { ac: acFor(d), ink: '#000', paper: '#fff', bg: '#ffffff', fill: !opts.transparent, w: w, h: h, print: true });
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#000';
  c.textAlign = 'left';
  c.font = 'bold ' + Math.round(0.16 * dpi) + 'px ' + SK.FONT;
  var ty = h - titleH + 0.3 * dpi;
  c.fillText(name, margin, ty);
  c.fillRect(margin, ty + 0.06 * dpi, Math.max(c.measureText(name).width, 1.5 * dpi), Math.max(2, 0.012 * dpi));
  c.font = Math.round(0.11 * dpi) + 'px ' + SK.FONT;
  c.fillText(d.scale === 'NTS' ? 'NOT TO SCALE' : 'SCALE: ' + SK.scaleOf(d.scale).label, margin, ty + 0.25 * dpi);
  if (d.tags && d.tags.length) c.fillText('TAGS: ' + d.tags.join(', ').toUpperCase(), margin, ty + 0.42 * dpi);
  return cv;
}

// Current analysis of the open detail, with every element's tags and every scene's transcript.
function analysis() { return SK.analyze(detail, sessions, ac()); }

// The one-line summary shown under Metadata in Info.
function metadataPreview() {
  if (!detail.items.length) return 'Nothing to describe yet. Draw, talk, then tag the elements.';
  return SK.detailMetadata(detail, analysis()).summary;
}

// Tags each element from its shape and from what was said while it was drawn. Stored on the element as meta.
function tagElements() {
  var an = analysis();
  var element = {};
  an.elements.forEach(function (e) { element[e.id] = e; });
  detail.items = detail.items.map(function (it) {
    var e = element[it.id];
    if (!e) return it;
    var n = clone(it);
    n.meta = SK.itemMeta(e);
    return n;
  });
  detail.modified = Date.now();
  saveNow().then(function () {
    toast('Tagged ' + an.elements.length + (an.elements.length === 1 ? ' element.' : ' elements.'));
    if (panelKind === 'project') {
      var body = $('panelBody');
      body.innerHTML = '';
      renderProject(body);
    }
  }).catch(function (e) { fail(e, 'Could not save the tags: '); });
}

// The metadata to put inside a JPEG. Tries the full record first, then a slim copy (short element records), then
// the same copy with its element lists halved until it fits, and last with no lists. The picture is always written.
function jpegMetaBytes(bytes, meta) {
  var slim = clone(meta);
  slim.scenes = (slim.scenes || []).map(function (sc) { return { index: sc.index, at: sc.at, said: (sc.said || '').slice(0, 160) }; });
  slim.elements = (slim.elements || []).map(function (e) { return { type: e.type, label: e.label, tags: e.tags }; });
  if (slim.elementsOnSheet) slim.elementsOnSheet = slim.elementsOnSheet.map(function (e) { return { type: e.type, label: e.label, tags: e.tags }; });
  slim.truncated = true;
  var tries = [meta, slim];
  var keep = Math.max(slim.elements.length, (slim.elementsOnSheet || []).length);
  while (keep > 0) {
    keep = Math.floor(keep / 2);
    var part = clone(slim);
    part.elements = part.elements.slice(0, keep);
    if (part.elementsOnSheet) part.elementsOnSheet = part.elementsOnSheet.slice(0, keep);
    tries.push(part);
  }
  var none = clone(slim);
  none.elements = [];
  if (none.elementsOnSheet) none.elementsOnSheet = [];
  tries.push(none);
  for (var i = 0; i < tries.length; i++) {
    try { return SK.jpegWithComment(bytes, JSON.stringify(tries[i])); } catch (err) { /* too long: try the next, smaller copy */ }
  }
  throw new Error('metadata too long for a JPEG comment');
}

// A JPEG with its metadata inside it (a JPEG comment), and the same metadata as a sidecar file.
// If the metadata is too big for a comment, the picture gets a smaller copy of it (see jpegMetaBytes).
function jpegWithMeta(cv, name, meta, tabs) {
  return new Promise(function (resolve, reject) {
    cv.toBlob(function (blob) {
      blob.arrayBuffer().then(function (buf) {
        var tagged = jpegMetaBytes(new Uint8Array(buf), meta);
        var t = tabs || {};
        showExport(t.image, new Blob([tagged], { type: 'image/jpeg' }), name);
        showExport(t.meta, new Blob([JSON.stringify(meta, null, 1)], { type: 'application/json' }), name.replace(/\.jpg$/, '.metadata.json'));
        resolve();
      }).catch(reject);
    }, 'image/jpeg', 0.92);
  });
}

// Exports open in a new tab. The tab is opened now, while the tap is still a user action, so the browser does not block it.
// Its file is set in when the file is ready. If the tab was blocked, the file is downloaded instead.
function exportTab() {
  try { return window.open('', '_blank'); } catch (e) { return null; }
}
function showExport(tab, blob, name) {
  if (!tab || tab.closed) { download(blob, name); return; }
  var url = URL.createObjectURL(blob);
  tab.location.href = url;
  setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
}

// Info → PNG: the printable sheet, transparent, with the title.
function exportPng() {
  var b = SK.itemsBounds(visible(SK.printable(detail.items)), ac());
  if (!b) { toast('Nothing to export yet.'); return; }
  var tab = exportTab();
  sheetCanvas(detail.items, b, detail, { transparent: true }).toBlob(function (blob) {
    showExport(tab, blob, slug(detail.name) + '.png');
  }, 'image/png');
}

// Info → JPEG: the sheet with its metadata inside, and the metadata as a file beside it. Each opens in its own tab.
function exportJpeg() {
  var b = SK.itemsBounds(visible(SK.printable(detail.items)), ac());
  if (!b) { toast('Nothing to export yet.'); return; }
  var an = analysis();
  var meta = SK.detailMetadata(detail, an);
  var tabs = { image: exportTab(), meta: exportTab() };
  jpegWithMeta(sheetCanvas(detail.items, b, detail), slug(detail.name) + '.jpg', meta, tabs).catch(fail);
}

// One image per scene, each with the scene's own metadata and the elements on the sheet by then.
function exportSeries() {
  var an = analysis();
  if (!an.scenes.length) { toast('No scenes to export yet.'); return; }
  var bySession = {};
  sessions.forEach(function (s) { bySession[s.id] = s; });
  var frames = an.scenes.map(function (sc) {
    var items = SK.stateAt(bySession[sc.sessionId], sc.end);
    return { items: items, sc: sc, ids: items.map(function (it) { return it.id; }) };
  });
  var pts = [];
  sessions.forEach(function (s) {
    var sb = sessionBounds(s);
    if (sb) pts.push([sb.minx, sb.miny], [sb.maxx, sb.maxy]);
  });
  var b = SK.boundsOf(pts) || SK.itemsBounds(visible(detail.items), ac());
  if (!b) { toast('Nothing to export yet.'); return; }
  toast('Exporting ' + frames.length + ' images, each in its own tab. Allow pop-ups for this page if the browser asks.');
  var i = 0;
  (function next() {
    if (i >= frames.length) return;
    var f = frames[i];
    i++;
    var name = slug(detail.name) + '-scene-' + (i < 10 ? '0' : '') + i + '.jpg';
    var meta = SK.sceneMetadata(detail, an, f.sc, f.ids);
    jpegWithMeta(sheetCanvas(f.items, b, detail), name, meta, { image: exportTab(), meta: exportTab() })
      .then(function () { setTimeout(next, 500); })
      .catch(fail);
  })();
}

// Info → Data: the detail and every recording as one JSON file.
function exportData() {
  var data = {
    app: 'wall-sketch',
    version: 3,
    exported: new Date().toISOString(),
    detail: detail,
    recordings: sessions.map(function (s) {
      return {
        id: s.id, created: new Date(s.created).toISOString(), duration: s.duration, scale: s.scale,
        hasAudio: !!s.audio, audioOffset: s.audioOffset, speech: s.speech, voice: s.voice,
        scenes: SK.segment(s).map(function (m) { return { start: m.start, end: m.end, text: m.text, items: m.ids, marked: m.marked }; }),
        base: s.base, events: s.events
      };
    })
  };
  showExport(exportTab(), new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), slug(detail.name) + '.json');
}

// Info → Parallel: the stored JSON parallel of the detail.
function exportParallel() {
  var tab = exportTab();
  saveNow().then(function () {
    return SK.DB.get('parallels', detail.id);
  }).then(function (p) {
    showExport(tab, new Blob([JSON.stringify(p, null, 1)], { type: 'application/json' }), slug(detail.name) + '.parallel.json');
  }).catch(function (e) { fail(e, 'Could not export: '); });
}

// Info → PDF: the printable sheet as one picture on one page (a PDF for review and Bluebeam). Picture-based, by decision.
function exportPdf() {
  var b = SK.itemsBounds(visible(SK.printable(detail.items)), ac());
  if (!b) { toast('Nothing to export yet.'); return; }
  var tab = exportTab();
  var cv = sheetCanvas(detail.items, b, detail);
  cv.toBlob(function (blob) {
    blob.arrayBuffer().then(function (buf) {
      // The sheet is 150 dpi; a PDF page is 72 points to the inch.
      var pdf = SK.pdf.build([{ width: cv.width * 72 / 150, height: cv.height * 72 / 150, image: new Uint8Array(buf) }]);
      showExport(tab, new Blob([pdf], { type: 'application/pdf' }), slug(detail.name) + '.pdf');
    }).catch(fail);
  }, 'image/jpeg', 0.92);
}

// Info → SVG: the drawing as vectors, in real inches. Images and block references are left out (by decision).
function exportSvg() {
  var items = visible(SK.printable(detail.items));
  if (!items.length) { toast('Nothing to export yet.'); return; }
  var tab = exportTab();
  var skipped = [];
  var svg = SK.svg.fromItems(items, { factor: factorOf(detail), scaleKey: detail.scale, skipped: skipped });
  showExport(tab, new Blob([svg], { type: 'image/svg+xml' }), slug(detail.name) + '.svg');
  if (skipped.length) toast(skipped.length + ' picture or block item(s) were left out of the SVG.');
}

// Info → DXF: the drawing as an AutoCAD R12 file, inches, lines and text on named layers.
function exportDxf() {
  var items = visible(SK.printable(detail.items));
  if (!items.length) { toast('Nothing to export yet.'); return; }
  var tab = exportTab();
  var report = [];
  var dxf = SK.dxf.fromItems(items, { factor: factorOf(detail), roundTo: settings.roundTo, measure: SK.measure, report: report });
  // The file is written as single bytes (Windows-1252, with \U+XXXX escapes for other characters) and the header says
  // ANSI_1252. SK.dxf.toBytes makes the bytes; the Blob takes them as they are. No TextEncoder: that would write UTF-8.
  showExport(tab, new Blob([SK.dxf.toBytes(dxf)], { type: 'application/dxf' }), slug(detail.name) + '.dxf');
  if (report.length) toast(report.length + ' value(s) could not be written to the DXF and were left out.');
}

// Info → Portable: the drawing of the detail as a portable JSON file, which Import JSON reads back. Drawing only: pictures
// and recordings are left out, and the toast says how many pictures were left out.
function exportPortable() {
  var tab = exportTab();
  var skipped = [];
  var text = JSON.stringify(SK.portable.toJSON(detail, { skipped: skipped }), null, 1);
  showExport(tab, new Blob([text], { type: 'application/json' }), slug(detail.name) + '.portable.json');
  if (skipped.length) toast(skipped.length + ' picture(s) were left out of the Portable file.');
}
