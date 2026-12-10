// Checks the traced Lucas Museum specs: node tests/lucas-traced.js
// Each spec must be tagged as an AI draft, flagged ai_inferred, use the site scale, and hold only finite numbers.
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const DIR = path.join(__dirname, '..', 'docs', 'examples', 'lucas-traced');
const files = fs.readdirSync(DIR).filter(f => f.endsWith('.json')).sort();
assert.ok(files.length >= 5, 'expected at least five traced specs, found ' + files.length);

const finite = v => Array.isArray(v) ? v.every(finite) : (typeof v === 'number' ? Number.isFinite(v) : true);

files.forEach(f => {
  const spec = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
  assert.strictEqual(spec.ai_inferred, true, f + ': ai_inferred');
  assert.ok(spec.tags.includes('AI') && spec.tags.includes('draft'), f + ': tags AI and draft');
  assert.strictEqual(spec.scale, '1/16"=1\'-0"', f + ': scale');
  assert.ok(Array.isArray(spec.items) && spec.items.length > 0, f + ': items');
  spec.items.forEach((item, i) => {
    assert.ok(['line', 'note'].includes(item.kind), f + ': item ' + i + ' kind ' + item.kind);
    if (item.pts) assert.ok(finite(item.pts), f + ': item ' + i + ' has non-finite points');
    if (item.at) assert.ok(finite(item.at), f + ': item ' + i + ' has a non-finite anchor');
  });
  console.log('ok', f, spec.items.length, 'items');
});
