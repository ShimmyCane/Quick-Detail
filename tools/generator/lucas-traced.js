// LA Lucas Museum, Exposition Park: a traced AI draft, from the 2017 site plan and the street rendering.
//
//   node tools/generator/lucas-traced.js
//
// Writes (docs/examples/lucas-traced/):
//   increment-01-park-and-streets.json          site: park strip and streets, traced from the 2017 site plan
//   increment-02-buildings-plaza-and-field.json  site, cumulative: lobes, neck, plaza, oculus, pond, field, amphitheatre
//   increment-03-walks-garage-and-notes.json     site, cumulative: walks, garage zone, open conflicts
//   elevation-01-west-massing.json              street elevation, from rendering 1: silhouette and canopy
//   elevation-02-west-roof-and-trees.json       as elevation-01, with roof trees and height marks
//
// Layout: callouts sit in a left column or a right column, outside the drawing, and each arrow runs into the
// drawing. Text is set in short lines with explicit breaks.
//
// Scales: plan 2.3 ft per plan pixel (soccer pitch markings on the 2017 plan). Elevation 0.48 ft per rendering
// pixel (185 ft canopy span, 115 ft roof). Both are estimates; see docs/lucas-traced/README.md.
'use strict';
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', '..', 'docs', 'examples', 'lucas-traced');
const IN = 12;
const FT = v => v * IN;                 // real inches, as the other Quick Detail specs
const SCALE = '1/16"=1\'-0"';
const K_PLAN = 2.3;                     // feet per plan px
const K_ELEV = 0.48;                    // feet per rendering px

// ---- plan geometry, in plan pixels (481 x 1200, north up). From the V3 tracing. ----
const PARK = [162, 62, 320, 1140];
const SITE = [165, 285, 305, 685];      // dashed block, hand-drawn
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
// Walks: approximated polylines in plan px (not the exact curves).
const WALKS = [
  [[180, 300], [190, 420], [182, 560], [186, 700], [186, 1100]],
  [[206, 600], [250, 580], [296, 600]],
  [[222, 632], [256, 656], [286, 628]],
  [[214, 652], [252, 684], [290, 652]],
  [[266, 800], [292, 884]]
];

// Column positions for callouts (plan px): left boxes end before the drawing, right boxes start after it.
const LEFT_X = -215, RIGHT_X = 470;
const COL_W = 2600;                     // box width, real inches; tuned in the app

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

// A callout: lines of text in a box at boxPx (top-left), arrows to each tip (plan px).
// Takes positions already in real inches.
const callout = (lines, boxIn, tipsIn, pen, width) => ({
  kind: 'note', text: lines.join('\n'), at: boxIn, width: width || COL_W,
  tips: tipsIn, tip: tipsIn[0], arrow: 'filled', pen: pen || 'ink'
});
const L = (lines, y, tips, pen) => callout(lines, P(LEFT_X, y), tips.map(t => P(t[0], t[1])), pen, COL_W);
const R = (lines, y, tips, pen) => callout(lines, P(RIGHT_X, y), tips.map(t => P(t[0], t[1])), pen, COL_W);

const TITLE = {
  kind: 'note', text: 'LUCAS MUSEUM, EXPOSITION PARK\nTRACED DRAFT: VERIFY BEFORE USE', at: P(LEFT_X, -80), width: COL_W,
  tip: P(LEFT_X, -40), tips: [P(LEFT_X, -40)], arrow: 'filled', pen: 'ink'
};

const PLAN_TEXT = { title: 14, note: 10, small: 8, dim: 8 };
const ELEV_TEXT = { title: 8, note: 5, small: 4, dim: 4 };   // elevation callouts are smaller against the drawing
const header = (name, tags, n, text) => ({
  name: `LA Lucas Museum, traced draft, ${name} (AI draft)`,
  scale: SCALE,
  ai_inferred: true,
  tags: ['AI', 'draft', 'Lucas Museum', 'Exposition Park', 'traced', `increment ${n}`].concat(tags),
  text_scale: text || PLAN_TEXT,
  draft_note: 'Draft: traced by eye from published drawings and a rendering. Not surveyed. Scale from the soccer pitch (plan) and from the 185 ft arch and 115 ft roof (elevation). Conflicts in docs/lucas-traced/README.md.'
});

// ---- increment 1: park and streets ----
const inc1 = () => {
  const items = [];
  items.push(rectPx(PARK, 'w2', 'green'));
  Object.keys(ROADS).forEach(k => items.push(rectPx(ROADS[k], 'w1', 'grey')));
  items.push(L(['EXPOSITION BLVD', 'north edge of the park'], 0, [[240, 40]]));
  items.push(L(['VERMONT AVE', 'west edge of the park', 'Vermont and the park walk'], 300, [[150, 400]]));
  items.push(R(['BILL ROBERTSON LN', 'east edge of the park'], 300, [[330, 400]]));
  items.push(L(['PARK STRIP', 'about 380 ft by 2,550 ft', '(scale B)', 'The 160 ac park figure covers all of Exposition Park, so it is not checked here'], 720, [[200, 800]], 'green'));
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
  items.push(L(['POND', 'at the north hill'], 150, [[196, 262]], 'blue'));
  items.push(R(['MUSEUM', 'two lobes and the neck', 'traced from the 2017 plan', 'about 60,000 sf per level at this scale'], 170, [[288, 400], [280, 528]]));
  items.push(R(['CENTRAL PLAZA', 'and oculus', 'about 185 ft span (press)'], 430, [[262, 466]], 'blue'));
  items.push(R(['DASHED SITE BLOCK', 'hand-drawn: about 7 ac at this scale', 'published: 11 ac'], 560, [[305, 520]], 'grey'));
  items.push(R(['AMPHITHEATRE', 'seating (approx.)'], 730, [[300, 640]], 'grey'));
  items.push(R(['SOCCER FIELD', '105 x 68 m markings', 'used for the scale'], 900, [[300, 1000]], 'green'));
  return items;
};

// ---- increment 3: walks, garage zone, open conflicts (cumulative) ----
const inc3 = () => {
  const items = inc2();
  WALKS.forEach(w => items.push(linePx(w, 'w1', 'ink')));
  items.push(rectPx(GARAGE, 'w1', 'grey'));
  items.push(L(['WALKS', 'approximate, not the exact curves'], 440, [[186, 740]]));
  items.push(L(['GARAGE ZONE', 'under the south garden', 'three levels (2025 blog)', 'capacity unconfirmed'], 560, [[200, 600]], 'grey'));
  items.push(R(['OPEN CONFLICTS', 'site area: 7 ac vs 11 ac', 'trees: 200 vs 300', 'garage: 2,425 spaces (2018, unconfirmed)', 'soccer field: identity inferred'], 1080, [[300, 1120]], 'red'));
  return items;
};

// ---- elevation: rendering 1, traced by eye (rendering px). Elevation frame in real inches, y down on screen. ----
const E_X0 = 440, E_GROUND = 430, E_ROOF_Y = 178;
const E = (x, y) => { const fx = (x - E_X0) * K_ELEV, fy = (E_GROUND - y) * K_ELEV; return [FT(fx), -FT(fy)]; };
const TOP = [[450, 330], [480, 305], [520, 290], [600, 268], [700, 255], [800, 245], [900, 235], [1000, 218], [1060, 200], [1110, 182],
  [1200, E_ROOF_Y], [1300, E_ROOF_Y], [1400, E_ROOF_Y], [1500, E_ROOF_Y], [1580, E_ROOF_Y]];
const UNDER = [[1580, 300], [1450, 330], [1330, 345], [1250, 388], [1180, 362], [1100, 338], [1020, 350], [950, 372], [880, 395],
  [800, 385], [700, 380], [600, 386], [530, 370], [470, 352]];
const ARCH = [[880, 430], [900, 395], [960, 360], [1065, 338], [1170, 360], [1230, 395], [1250, 430]];
const ROOF_TREES = [[1010, 185, 14], [1050, 175, 16], [1095, 178, 13], [1290, 172, 10], [1350, 168, 9]];
const PALMS = [[500, 300], [552, 230], [575, 250], [1440, 300], [1500, 280]];

const elevPoly = (pts, weight, pen) => ({ kind: 'line', pts: pts.map(p => E(p[0], p[1])), weight, pen });
const elevCirc = (cx, cy, r, weight, pen, n = 20) => {
  const pts = [];
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; pts.push(E(cx + r * Math.cos(a), cy + r * Math.sin(a))); }
  return { kind: 'line', pts, weight, pen };
};
// Elevation callouts: the box is placed by height above grade (ft); tips are rendering px.
const EL = (lines, h, tips, pen) => callout(lines, [FT(-330), -FT(h)], tips.map(t => E(t[0], t[1])), pen, FT(190));
const ER = (lines, h, tips, pen) => callout(lines, [FT(600), -FT(h)], tips.map(t => E(t[0], t[1])), pen, FT(190));
const elevBase = () => {
  const items = [];
  items.push({ kind: 'line', pts: [[FT(-260), 0], [FT(640), 0]], weight: 'w3', pen: 'ink' });   // grade
  items.push(elevPoly(TOP.concat(UNDER), 'w3', 'ink'));
  items.push(elevPoly(ARCH, 'w2', 'grey'));
  PALMS.forEach(([bx, ty]) => items.push({ kind: 'line', pts: [E(bx, E_GROUND), E(bx, ty)], weight: 'w1', pen: 'grey' }));
  return items;
};
const elevNotes = (items) => {
  items.push(EL(['STREET ELEVATION', 'West side not confirmed.', 'Traced by eye from rendering 1.', 'Perspective not corrected. About +/-10%.'], -40, [[470, 330]]));
  items.push(ER(['CANOPY OPENING', 'arch span about 185 ft (press)', 'matched to the rendering'], 62, [[1065, 320]], 'blue'));
  items.push(ER(['ROOF about 115 ft', 'right end clamped to roof height', '(nearer the camera in the rendering)'], 165, [[1200, 178]]));
  items.push(ER(['STOREYS 23 ft', 'assumed: the rendering shows no floors'], 22, [[330, 350]], 'grey'));
  return items;
};

const elevation1 = () => elevNotes(elevBase());
const elevation2 = () => {
  const items = elevation1();
  ROOF_TREES.forEach(([cx, cy, r]) => items.push(elevCirc(cx, cy, r, 'w1', 'green')));
  [[0, 'GRADE'], [23, 'L1 +23 FT'], [46, 'L2 +46 FT'], [69, 'L3 +69 FT'], [92, 'L4 +92 FT'], [115, 'ROOF +115 FT']].forEach(([h, label]) => {
    items.push({ kind: 'line', pts: [[FT(-60), -FT(h)], [FT(-30), -FT(h)]], weight: 'w1', pen: 'ink' });
    items.push({ kind: 'note', text: label, at: [FT(-150), -FT(h) - FT(2)], width: 1400, tip: [FT(-30), -FT(h)], tips: [[FT(-30), -FT(h)]], arrow: 'filled', pen: 'ink' });
  });
  items.push(ER(['TREES on the roof edge', 'indicative circles, not a count'], 112, [[1050, 175]], 'green'));
  return items;
};

// ---- write ----
const SPECS = [
  ['increment-01-park-and-streets.json', header('park and streets', ['site'], 1), inc1],
  ['increment-02-buildings-plaza-and-field.json', header('buildings, plaza and field', ['site'], 2), inc2],
  ['increment-03-walks-garage-and-notes.json', header('walks, garage and open conflicts', ['site'], 3), inc3],
  ['elevation-01-west-massing.json', header('street elevation, first pass', ['elevation'], 1, ELEV_TEXT), elevation1],
  ['elevation-02-west-roof-and-trees.json', header('street elevation, roof and trees', ['elevation'], 2, ELEV_TEXT), elevation2]
];

fs.mkdirSync(OUT, { recursive: true });
SPECS.forEach(([file, spec, fn]) => {
  const items = fn();
  const full = Object.assign({}, spec, { items: [TITLE].concat(items) });
  fs.writeFileSync(path.join(OUT, file), JSON.stringify(full, null, 1) + '\n');
  console.log('wrote', path.join(OUT, file), full.items.length, 'items');
});
