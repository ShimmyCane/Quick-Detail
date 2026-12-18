// Node tests: a version saved in an older format is not opened for editing. It is shown as its pictures only.
// Run from the project folder:  node tests/version-old-format.js
'use strict';
var fs = require('fs');
var path = require('path');
require('../sketch/core.js');
require('../sketch/versions.js');
var SK = globalThis.SK;
var failures = 0;
function check(name, ok, info) { console.log((ok ? 'ok   ' : 'FAIL ') + name + (info ? '  ' + info : '')); if (!ok) failures++; }
var enc = new TextEncoder();

function zipOf(stateSchema, manifestSchema) {
  var state = { schema: stateSchema, lanes: [] };
  var manifest = { schema: manifestSchema, saved: 0, version: 1 };
  return SK.makeZip([
    { name: 'state.json', data: enc.encode(JSON.stringify(state)) },
    { name: 'manifest.json', data: enc.encode(JSON.stringify(manifest)) },
    { name: 'points/0-1-1.png', data: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]) }
  ]);
}

var current = SK.openVersionFiles(zipOf(SK.VERSION_SCHEMA, SK.VERSION_SCHEMA));
check('a current version is opened for editing (old is false)', current.old === false && current.state !== null);

var oldFormat = SK.openVersionFiles(zipOf('quick-detail/version-0', 'quick-detail/version-0'));
check('a version in an older format is marked old', oldFormat.old === true);
check('an old version keeps its pictures', Object.keys(oldFormat.files).filter(function (n) { return /^points\/.*\.png$/.test(n); }).length === 1);

var half = SK.openVersionFiles(zipOf(SK.VERSION_SCHEMA, 'quick-detail/version-0'));
check('a version whose manifest is in another format is also old', half.old === true);

// Q13: an old version with NO pictures is refused with one plain sentence, not shown as an empty page.
var REFUSAL = 'This version was saved in an older format and has no pictures, so it cannot be shown.';
function zipNoPictures() {
  return SK.makeZip([
    { name: 'state.json', data: enc.encode(JSON.stringify({ schema: 'quick-detail/version-0', lanes: [] })) },
    { name: 'manifest.json', data: enc.encode(JSON.stringify({ schema: 'quick-detail/version-0', saved: 0, version: 1 })) }
  ]);
}
var noPics = SK.openVersionFiles(zipNoPictures());
check('an old version with no pictures is marked old', noPics.old === true);
check('the refusal sentence is the decided one', SK.OLD_VERSION_REFUSAL === REFUSAL, SK.OLD_VERSION_REFUSAL);
check('an old version with no pictures is refused with that sentence', SK.oldVersionRefusal(noPics.files) === REFUSAL, String(SK.oldVersionRefusal(noPics.files)));
check('an old version with a picture is not refused', SK.oldVersionRefusal(oldFormat.files) === null);
check('a current version is not refused', SK.oldVersionRefusal(current.files) === null);

var viewerSrc = fs.readFileSync(path.join(__dirname, '..', 'sketch', 'viewer.js'), 'utf8');
check('the viewer shows the decided sentence for old versions',
  viewerSrc.indexOf('This version was saved in an older format. It is shown as pictures only, and its history is not kept.') >= 0);
check('the viewer does not draw from the state of an old version', /if \(opened\.old\) renderOldVersion\(v, opened\.files\);\s*else renderVersion/.test(viewerSrc));
check('the viewer refuses an old version with no pictures through the shared check, not an empty page',
  viewerSrc.indexOf('SK.oldVersionRefusal(files)') >= 0 && viewerSrc.indexOf('No pictures were kept') < 0);

console.log(failures ? failures + ' check(s) failed' : 'all old-format version checks passed');
process.exit(failures ? 1 : 0);
