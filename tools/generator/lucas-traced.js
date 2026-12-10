// LA Lucas Museum, Exposition Park: a traced AI draft, from the 2017 site plan and the street rendering.
//
//   node tools/generator/lucas-traced.js
//
// Writes (docs/examples/lucas-traced/):
//   increment-01-park-and-streets.json          site: park strip and streets, traced from the 2017 site plan
//   increment-02-buildings-plaza-and-field.json  site, cumulative: lobes, neck, plaza, oculus, pond, field, amphitheatre
//   increment-03-walks-garage-and-notes.json     site, cumulative: walks, garage zone, conflicts noted
//   elevation-01-west-massing.json              west street elevation, from rendering 1: silhouette and canopy
//   elevation-02-west-roof-and-trees.json       as elevation-01, with the roof trees and height marks
//
// Sources (see docs/lucas-traced/README.md): the 2017 site plan (481 x 1200 px) and rendering 1, from the
// Los Angeles Theatres blog (Bill Counter). Every element is traced by eye. Nothing is surveyed.
//
// Plan scale: the soccer pitch markings on the 2017 plan imply 2.3 ft per plan pixel (0.70 m). The
// 185 ft arch from the press material would imply 4.6 ft per pixel, so that figure is not used for the plan.
// Elevation scale: the 185 ft canopy span matched to the rendering's canopy opening, and the 115 ft roof
// checked against the lobe top. The two anchors give 0.48 ft per rendering pixel. Perspective is not corrected.
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', '..', 'docs', 'examples', 'lucas-traced');
const IN = 12;
const FT = v => v * IN;                 // real inches, as the other Quick Detail specs
const SCALE = '1/16"=1\'-0"';
const SCALE_MULT = 192 / 48;            // note text keeps its paper size (as siteplan-lucas.js)
const K_PLAN = 2.3;                     // feet per plan px (soccer-pitch scale)
const K_ELEV = 0.48;                    // feet per rendering px (elevation scale)

// ---- plan geometry, in plan pixels (481 x 1200, north up). From the V3 tracing. ----
const PARK = [162, 62, 320, 1140];
const SITE = [165, 285, 305, 685];      // dashed block: hand-drawn, 27 ac at scale A; about 7 ac at scale B
const UPPER_LOBE = [251, 407, 38, 53];  // cx, cy, rx, ry
const LOWER_LOBE = [252, 532, 37, 30];
const NECK = [232, 455, 272, 505];
const OCULUS = [248, 479, 9];
const POND = [220, 262, 30, 21];
const PLAZA = [232, 458, 268, 500];
const FIELD = [170, 960, 300, 1135];
const AMPHI = [200, 580, 300, 680];
const GARAGE = [200, 510, 292, 690];
const ROADS = {
  'EXPOSITION BLVD': [40, 22, 440, 60],
  'VERMONT AVE': [137, 60, 162, 1150],
  'BILL ROBERTSON LN': [320, 60, 340, 1150],
  '38TH ST': [40, 245, 162, 260],
  '39TH ST': [40, 448, 162, 462],
  'EXPOSITION PARK DR': [340, 452, 440, 470],
  '39TH PL': [40, 650, 162, 668],
  'LEIGHTON AVE': [40, 790, 162, 808],
  'BROWNING BLVD': [40, 955, 162, 975],
  'MLK JR BLVD': [162, 1140, 340, 1165]
};
// Walks, as polylines in plan px (approximated from the 2017 plan; the curves are not exact).
const WALKS = [
  [[180, 300], [190, 420], [182, 560], [186, 700], [186, 1100]],
  [[206, 600], [250, 580], [296, 600]],
  [[222, 632], [256, 656], [286, 628]],
  [[214, 652], [252, 684], [290, 652]],
  [[266, 800], [292, 884]]
];

const P = (x, y) => [FT(x * K_PLAN), FT(y * K_PLAN)];
const rectPx = (r, weight, pen) => ({ kind: 'line', pts: [P(r[0], r[1]), P(r[2], r[1]), P(r[2], r[3]), P(r[0], r[3]), P(r[0], r[1])], weight, pen });
const ellPx = (e, weight, pen, n = 24) => {
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; pts.push(P(e[0] + e[2] * Math.cos(a), e[1] + e[3] * Math.sin(a))); }
  return { kind: 'line', pts, weight, pen };
};
const circPx = (c, weight, pen, n = 20) => {
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; pts.push(P(c[0] + c[2] * Math.cos(a), c[1] + c[2] * Math.sin(a))); }
  return { kind: 'line', pts, weight, pen };
};
const linePx = (pts, weight, pen) => ({ kind: 'line', pts: pts.map(p => P(p[0], p[1])), weight, pen });
// Notes: text in paper size, in real inches it grows with the scale; tip is the point the arrow lands on.
const note = (text, at, tip, wrap, pen) => ({ kind: 'note', text, at, tip, width: (wrap || Math.max(300, text.length * 70)) * SCALE_MULT, arrow: 'filled', pen });
const noteAt = (text, pxAt, pxTip, wrap, pen) => note(text, P(pxAt[0], pxAt[1]), P(pxTip[0], pxTip[1]), wrap, pen);

const header = (name, tags, n) => ({
  name: `LA Lucas Museum, traced draft, ${name} (AI draft)`,
  scale: SCALE,
  ai_inferred: true,
  tags: ['AI', 'draft', 'Lucas Museum', 'Exposition Park', 'traced', `increment ${n}`].concat(tags),
  text_scale: { title: 14, note: 10, small: 8, dim: 8 },
  draft_note: 'Draft: traced by eye from published drawings and a rendering. Not surveyed. Scale from the soccer pitch (plan) and from the 185 ft arch and 115 ft roof (elevation). Conflicts in docs/lucas-traced/README.md.'
});

const TITLE = (text) => note(text, P(-90, -90), P(0, 0), 1100);   // placed above the plan's north-west corner

// ---- increment 1: park and streets ----
const inc1 = () => {
  const items = [];
  items.push(rectPx(PARK, 'w2', 'green'));
  Object.keys(ROADS).forEach(k => items.push(rectPx(ROADS[k], 'w1', 'grey')));
  items.push(noteAt('EXPOSITION BLVD (north edge)', [60, 8], [240, 40], 380, 'ink'));
  items.push(noteAt('VERMONT AVE (west)', [20, 400], [150, 400], 220, 'ink'));
  items.push(noteAt('BILL ROBERTSON LN (east)', [350, 320], [330, 400], 240, 'ink'));
  items.push(noteAt('PARK STRIP, about 380 ft wide, about 2,550 ft long (scale B). The 160 ac park figure covers all of Exposition Park, so it is not checked against this strip.', [60, 1180], [240, 1100], 500, 'green'));
  return items;
};

// ---- increment 2: buildings, plaza, field, pond, amphitheatre (cumulative) ----
const inc2 = () => {
  const items = inc1();
  items.push(rectPx(SITE, 'w1', 'grey'));
  items.push(ellPx(UPPER_LOBE, 'w3', 'ink'));
  items.push(ellPx(LOWER_LOBE, 'w3', 'ink'));
  items.push(rectPx(NECK, 'w2', 'ink'));
  items.push(rectPx(PLAZA, 'w1', 'blue'));
  items.push(circPx(OCULUS, 'w2', 'ink'));
  items.push(ellPx(POND, 'w1', 'blue'));
  items.push(rectPx(FIELD, 'w2', 'green'));
  items.push(rectPx(AMPHI, 'w1', 'grey'));
  items.push(noteAt('MUSEUM: two lobes and the neck, traced from the 2017 plan. About 60,000 sf per level at this scale.', [330, 300], [300, 420], 380, 'ink'));
  items.push(noteAt('CENTRAL PLAZA and oculus (about 185 ft span, per the press material)', [330, 470], [300, 470], 360, 'blue'));
  items.push(noteAt('SOCCER FIELD: 105 x 68 m markings, used for the scale', [210, 1000], [170, 1000], 300, 'green'));
  items.push(noteAt('POND (drawn at the north hill)', [60, 245], [190, 262], 200, 'blue'));
  items.push(noteAt('AMPHITHEATRE seating (approx.)', [120, 610], [200, 620], 200, 'grey'));
  items.push(noteAt('DASHED SITE BLOCK: hand-drawn; about 7 ac at this scale, published 11 ac', [60, 280], [165, 300], 280, 'grey'));
  return items;
};

// ---- increment 3: walks, garage zone, and the conflicts that stay open (cumulative) ----
const inc3 = () => {
  const items = inc2();
  WALKS.forEach(w => items.push(linePx(w, 'w1', 'ink')));
  items.push(rectPx(GARAGE, 'w1', 'grey'));
  items.push(noteAt('GARAGE ZONE under the south garden (3 levels, from the 2025 blog; capacity unconfirmed)', [60, 560], [200, 600], 280, 'grey'));
  items.push(noteAt('OPEN CONFLICTS: site area 7 ac vs 11 ac; tree count 200 vs 300; garage 2,425 spaces (2018, unconfirmed); soccer field identity inferred', [60, 1180], [240, 1100], 420, 'red'));
  return items;
};

// ---- elevation: rendering 1, traced by eye (rendering pixels, 1580 x 620) ----
const E_X0 = 440, E_GROUND = 430, E_ROOF_Y = 178;
const E = (x, y) => [FT((x - E_X0) * K_ELEV), FT((E_GROUND - y) * K_ELEV)];   // y up is positive in feet; flipped below
const EP = (x, y) => { const q = E(x, y); return [q[0], -q[1]]; };           // screen: y down
const TOP = [[450, 330], [480, 305], [520, 290], [600, 268], [700, 255], [800, 245], [900, 235], [1000, 218], [1060, 200], [1110, 182],
  [1200, E_ROOF_Y], [1300, E_ROOF_Y], [1400, E_ROOF_Y], [1500, E_ROOF_Y], [1580, E_ROOF_Y]];
const UNDER = [[1580, 300], [1450, 330], [1330, 345], [1250, 388], [1180, 362], [1100, 338], [1020, 350], [950, 372], [880, 395],
  [800, 385], [700, 380], [600, 386], [530, 370], [470, 352]];
const ARCH = [[880, 430], [900, 395], [960, 360], [1065, 338], [1170, 360], [1230, 395], [1250, 430]];
const ROOF_TREES = [[1010, 185, 14], [1050, 175, 16], [1095, 178, 13], [1290, 172, 10], [1350, 168, 9]];
const PALMS = [[500, 300], [552, 230], [575, 250], [1440, 300], [1500, 280]];

const elevPoly = (pts, weight, pen) => ({ kind: 'line', pts: pts.map(p => EP(p[0], p[1])), weight, pen });
const elevCirc = (cx, cy, r, weight, pen, n = 20) => {
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; pts.push(EP(cx + r * Math.cos(a), cy + r * Math.sin(a))); }
  return { kind: 'line', pts, weight, pen };
};
const elevBase = () => {
  const items = [];
  items.push({ kind: 'line', pts: [[FT(-200), 0], [FT(1500 * K_ELEV), 0]], weight: 'w3', pen: 'ink' });   // grade
  items.push(elevPoly(TOP.concat(UNDER), 'w3', 'ink'));
  items.push(elevPoly(ARCH, 'w2', 'grey'));
  PALMS.forEach(([bx, ty]) => items.push({ kind: 'line', pts: [EP(bx, E_GROUND), EP(bx, ty)], weight: 'w1', pen: 'grey' }));
  return items;
};
const elevNotes = (items) => {
  // Notes sit below the grade line, clear of the height marks (screen y is down).
  items.push(note('STREET ELEVATION (west side not confirmed), traced by eye from rendering 1. Perspective not corrected. About +/-10%.', [FT(-190), FT(30)], [FT(40), FT(-4)], 620, 'ink'));
  items.push(note('CANOPY OPENING: arch span about 185 ft (press material), matched to the rendering', EP(1065, 300), EP(1065, 340), 320, 'blue'));
  items.push(note('ROOF about 115 ft above grade (2025 blog); right end clamped to roof height (nearer the camera in the rendering)', EP(1200, 120), EP(1200, 178), 380, 'ink'));
  items.push(note('STOREY LINES at 23 ft are assumed; the rendering shows no floors', [FT(-190), FT(42)], [FT(40), FT(-2)], 420, 'grey'));
  return items;
};

const elevation1 = () => elevNotes(elevBase());
const elevation2 = () => {
  const items = elevation1();
  ROOF_TREES.forEach(([cx, cy, r]) => items.push(elevCirc(cx, cy, r, 'w1', 'green')));
  [[0, 'GRADE'], [23, 'L1 +23 FT'], [46, 'L2 +46 FT'], [69, 'L3 +69 FT'], [92, 'L4 +92 FT'], [115, 'ROOF +115 FT']].forEach(([h, label]) => {
    items.push({ kind: 'line', pts: [[FT(-60), -FT(h)], [FT(-30), -FT(h)]], weight: 'w1', pen: 'ink' });
    items.push(note(label, [FT(-60), -FT(h) - FT(3)], [FT(-30), -FT(h)], 160, 'ink'));
  });
  return items;
};

// ---- write ----
const SPECS = [
  ['increment-01-park-and-streets.json', header('park and streets', ['site'], 1), inc1],
  ['increment-02-buildings-plaza-and-field.json', header('buildings, plaza and field', ['site'], 2), inc2],
  ['increment-03-walks-garage-and-notes.json', header('walks, garage and open conflicts', ['site'], 3), inc3],
  ['elevation-01-west-massing.json', header('street elevation, first pass', ['elevation'], 1), elevation1],
  ['elevation-02-west-roof-and-trees.json', header('street elevation, roof and trees', ['elevation'], 2), elevation2]
];

fs.mkdirSync(OUT, { recursive: true });
SPECS.forEach(([file, spec, fn]) => {
  const items = fn();
  const full = Object.assign({}, spec, { items: [TITLE('LUCAS MUSEUM, EXPOSITION PARK. TRACED DRAFT, VERIFY BEFORE USE.')].concat(items) });
  fs.writeFileSync(path.join(OUT, file), JSON.stringify(full, null, 1) + '\n');
  console.log('wrote', path.join(OUT, file), full.items.length, 'items');
});
