// LA Lucas Museum, Exposition Park: a traced AI draft, from the 2017 site plan and the street rendering.
//
//   node tools/generator/lucas-traced.js
//
// Writes (docs/examples/lucas-traced/):
//   increment-01-park-and-streets.json          site: park strip and streets, traced from the 2017 site plan
//   increment-02-buildings-plaza-and-field.json  site, cumulative: lobes, oculus, pond, field
//   increment-03-not-traced-and-conflicts.json   site, cumulative: amphitheatre arcs, dashed site block, white walks, not-traced list, open conflicts
//   increment-04-floors-beside-site.json         as increment 3, with the five floor outlines in a row to the east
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

// ---- plan geometry, in plan pixels (481 x 1200, north up), measured from the 2017 plan ----
// See docs/lucas-traced/trace-plan.json: colour profiles for roads and park edges, OpenCV contours for the pond,
// field and upper lobe, an ellipse fit for the lower lobe, and the oculus from the white disc.
const TRACE = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'lucas-traced', 'trace-plan.json'), 'utf8'));
const PARK = TRACE.park;                // x0, y0, x1, y1
const ROADS = TRACE.roads;              // name -> x0, y0, x1, y1
const POND = TRACE.pond;                // polygon
const FIELD = TRACE.field;              // polygon
const UPPER_LOBE = TRACE.upper_lobe;    // polygon
const LOWER_LOBE = TRACE.lower_lobe;    // polygon (ellipse fit)
const OCULUS = TRACE.oculus;            // cx, cy, r
const DASHED_BLOCK = TRACE.dashed_site_block;     // polygon, from the dashed lines (4x read)
const AMPHI_ARCS = TRACE.amphitheatre_arcs;       // polylines, the dark tier arcs (4x read)
const WHITE_WALKS = TRACE.white_walks;           // polygons, white strokes in the park (partial)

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
  draft_note: 'Draft: measured from pixels of published drawings and a rendering. Not surveyed. Scale from the soccer pitch (plan) and from the 185 ft arch and 115 ft roof (elevation). Conflicts in docs/lucas-traced/README.md.'
});

// Polygon helper (plan px, closed).
const polyPx = (pts, weight, pen) => ({ kind: 'line', pts: pts.concat([pts[0]]).map(p => P(p[0], p[1])), weight, pen });

// ---- increment 1: park and streets, measured edges ----
const inc1 = () => {
  const items = [];
  items.push(rectPx(PARK, 'w2', 'green'));
  Object.keys(ROADS).forEach(k => items.push(rectPx(ROADS[k], 'w1', 'grey')));
  items.push(L(['EXPOSITION BLVD', 'north edge of the park'], 0, [[240, 40]]));
  items.push(L(['VERMONT AVE', 'west edge of the park'], 300, [[148, 400]]));
  items.push(R(['BILL ROBERTSON LN', 'east edge of the park'], 300, [[331, 400]]));
  items.push(L(['PARK STRIP', 'measured edges:', 'x 158 to 321, y 61 to 1146', 'about 375 ft by 2,500 ft at scale B'], 720, [[200, 800]], 'green'));
  items.push(L(['MLK JR BLVD', 'south edge'], 1080, [[240, 1172]]));
  return items;
};

// ---- increment 2: buildings, pond, field (cumulative) ----
const inc2 = () => {
  const items = inc1();
  items.push(polyPx(POND, 'w1', 'blue'));
  items.push(polyPx(FIELD, 'w2', 'green'));
  items.push(polyPx(UPPER_LOBE, 'w3', 'ink'));
  items.push(polyPx(LOWER_LOBE, 'w3', 'ink'));
  items.push(circPx(OCULUS, 'w2', 'ink'));
  items.push(L(['POND', 'north hill, outline from the plan'], 150, [[220, 262]], 'blue'));
  items.push(R(['MUSEUM, UPPER LOBE', 'traced outline', 'about 195 ft wide at scale B'], 150, [[288, 400]]));
  items.push(R(['MUSEUM, LOWER LOBE', 'round lobby, fitted ellipse'], 330, [[283, 534]]));
  items.push(R(['OCULUS', 'central opening in the neck'], 480, [[256, 477]], 'blue'));
  items.push(R(['SOCCER FIELD', 'pitch markings used for the scale', 'outline from the plan'], 640, [[300, 1000]], 'green'));
  return items;
};

// ---- increment 3: what is not traced, and the conflicts that stay open (cumulative) ----
const inc3 = () => {
  const items = inc2();
  DASHED_BLOCK.length && items.push(polyPx(DASHED_BLOCK, 'w1', 'grey'));
  AMPHI_ARCS.forEach(a => items.push(linePx(a, 'w2', 'ink')));
  WHITE_WALKS.forEach(w => items.push(polyPx(w, 'w1', 'grey')));
  items.push(L(['AMPHITHEATRE', 'dark tier arcs (4x read)'], 480, [[235, 610]], 'ink'));
  items.push(L(['DASHED BLOCK, LOWER', 'traced from the dashed lines', 'about 1.7 ac at scale B', 'the upper dashed area is not traced', 'published site: 11 ac'], 640, [[205, 600]], 'grey'));
  items.push(L(['NOT TRACED', 'the grey landform mound and the neck', 'tree rows and most trees', 'garage (not on this plan)'], 820, [[220, 500]], 'grey'));
  items.push(R(['OPEN CONFLICTS', 'site: lower dashed block 1.7 ac traced vs 11 ac published', 'trees: 200 vs 300 (sources differ)', 'garage: 2,425 spaces (2018), unconfirmed', 'soccer field: identity inferred from position'], 1000, [[300, 1120]], 'red'));
  return items;
};

// ---- elevation: rendering 1 (1580 x 620 px). Elevation frame in real inches, y down on screen. ----
// docs/lucas-traced/trace-elevation.json: the top edge and the canopy arch are measured from the pixels; the nose
// underside, the right-hand underside and the right-hand top edge are estimates (flagged in that file).
const ELEV = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'lucas-traced', 'trace-elevation.json'), 'utf8'));
const E_X0 = 440, E_GROUND = 430, E_ROOF_Y = 180;      // roof clamped at 120 ft (the right end is nearer the camera)
const E = (x, y) => { const fx = (x - E_X0) * K_ELEV, fy = (E_GROUND - y) * K_ELEV; return [FT(fx), -FT(fy)]; };
const clampRoof = (p) => [p[0], Math.max(p[1], E_ROOF_Y)];
// A running median over the measured top edge removes the spikes where palms and roof trees break the skyline.
const medianY = (pts, k) => pts.map((p, i) => {
  const ys = []; for (let j = Math.max(0, i - k); j <= Math.min(pts.length - 1, i + k); j++) ys.push(pts[j][1]);
  ys.sort((a, b) => a - b); return [p[0], ys[Math.floor(ys.length / 2)]];
});
const TOP = [[440, 293]].concat(medianY(ELEV.top_edge_measured, 2)).concat(ELEV.top_edge_estimated_right).map(clampRoof);
const UNDER_LEFT = ELEV.underside_left_estimated;      // nose to the left arch foot
const ARCH = ELEV.arch_measured_and_estimated;         // left foot to right foot, along the arch crown
const UNDER_RIGHT = ELEV.underside_right_estimated;    // right foot to the right end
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
  // Open lines: the building runs past the right edge of the rendering, so the outline is not closed there.
  items.push(elevPoly(TOP, 'w3', 'ink'));
  items.push(elevPoly(UNDER_RIGHT.slice().reverse().concat(ARCH.slice().reverse()).concat(UNDER_LEFT.slice().reverse()), 'w3', 'ink'));
  items.push(elevPoly(ARCH.concat([[ARCH[ARCH.length - 1][0], E_GROUND], [ARCH[0][0], E_GROUND]]), 'w1', 'grey'));   // canopy opening, closed to grade
  PALMS.forEach(([bx, ty]) => items.push({ kind: 'line', pts: [E(bx, E_GROUND), E(bx, ty)], weight: 'w1', pen: 'grey' }));
  return items;
};
const elevNotes = (items) => {
  items.push(EL(['STREET ELEVATION', 'West side not confirmed.', 'Top edge and arch measured from rendering 1.', 'Nose and right underside estimated.', 'Perspective not corrected. About +/-10%.'], -40, [[452, 322]]));
  items.push(ER(['CANOPY OPENING', 'arch span about 185 ft (press)', 'measured from the rendering'], 62, [[1150, 347]], 'blue'));
  items.push(ER(['ROOF about 115 ft', 'right end clamped to roof height', '(nearer the camera in the rendering)'], 165, [[1200, 178]]));
  items.push(ER(['STOREYS 23 ft', 'assumed: the rendering shows no floors'], 22, [[700, 300]], 'grey'));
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

// ---- floors: outlines from the 2017 floor plans, laid out in a row east of the site ----
// docs/lucas-traced/trace-floors.json: polygons in each rotated plan's pixels, with the scale for each floor from
// its printed dimensions. The 1st floor's scale is not verified (its dimensions are not legible).
const FLOORS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'lucas-traced', 'trace-floors.json'), 'utf8')).floors;
const FLOOR_ORDER = ['1', '2', '3', '4', '5'];
const FLOOR_X_FT = { '1': 1500, '2': 1760, '3': 2020, '4': 2280, '5': 2640 };   // left edge of each column, feet
const FLOOR_TOP_FT = 0;
const GAP_FT = 90;                                                             // between stacked outlines in a column

// Place each floor's polygons in a column, stacked. Returns line items and the callout anchors.
const floorItems = () => {
  const items = [];
  FLOOR_ORDER.forEach(k => {
    const f = FLOORS[k];
    let yCursor = FLOOR_TOP_FT;
    const xBase = FLOOR_X_FT[k];
    const anchors = [];
    f.polys.forEach((poly, idx) => {
      const minx = Math.min(...poly.map(p => p[0])), miny = Math.min(...poly.map(p => p[1]));
      const maxy = Math.max(...poly.map(p => p[1]));
      const pts = poly.map(p => [FT(xBase + (p[0] - minx) * f.scale_ft_per_px), FT(yCursor + (p[1] - miny) * f.scale_ft_per_px)]);
      items.push({ kind: 'line', pts: pts.concat([pts[0]]), weight: 'w2', pen: k === '1' ? 'grey' : 'ink' });
      anchors.push({ x: FT(xBase + (poly[0][0] - minx) * f.scale_ft_per_px), y: FT(yCursor + (poly[0][1] - miny) * f.scale_ft_per_px) });
      yCursor += (maxy - miny) * f.scale_ft_per_px + GAP_FT;
    });
    const scaleNote = f.scale_ft_per_px === 0.69 && k === '1' ? 'SCALE NOT VERIFIED' : 'scale from printed dims';
    items.push(callout([f.name, f.level, scaleNote], [FT(xBase), FT(-150)], [[FT(xBase + 10), FT(-30)]], k === '1' ? 'grey' : 'blue', FT(190)));
  });
  return items;
};

// ---- floor linework: every traced line on the five plans, placed in the same columns ----
// docs/lucas-traced/trace-floor-linework.json: polylines in each rotated plan's pixels, classed by length.
// Line weights: envelope w3, wall w2, detail w1. Same scale and column origin as the floor outlines.
const LINEWORK = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'docs', 'lucas-traced', 'trace-floor-linework.json'), 'utf8')).floors;
const CLASS_WEIGHT = { envelope: 'w3', wall: 'w2', detail: 'w1' };
const floorLinework = () => {
  const items = [];
  FLOOR_ORDER.forEach(k => {
    const f = FLOORS[k];
    const lines = LINEWORK[k].lines;
    if (!lines.length) return;
    const allPts = lines.flatMap(l => l.pts);
    const minx = Math.min(...allPts.map(q => q[0])), miny = Math.min(...allPts.map(q => q[1]));
    lines.forEach(l => {
      const pts = l.pts.map(q => [FT(FLOOR_X_FT[k] + (q[0] - minx) * f.scale_ft_per_px), FT(FLOOR_TOP_FT + (q[1] - miny) * f.scale_ft_per_px)]);
      items.push({ kind: 'line', pts, weight: CLASS_WEIGHT[l.cls], pen: k === '1' ? 'grey' : 'ink' });
    });
  });
  return items;
};
const floorLabels = () => FLOOR_ORDER.map(k => {
  const f = FLOORS[k];
  const scaleNote = k === '1' ? 'SCALE NOT VERIFIED' : 'scale from printed dims';
  return callout([f.name, f.level, scaleNote], [FT(FLOOR_X_FT[k]), FT(-150)], [[FT(FLOOR_X_FT[k] + 10), FT(-30)]], k === '1' ? 'grey' : 'blue', FT(190));
});

// ---- write ----
const SPECS = [
  ['increment-01-park-and-streets.json', header('park and streets', ['site'], 1), inc1],
  ['increment-02-buildings-plaza-and-field.json', header('buildings, plaza and field', ['site'], 2), inc2],
  ['increment-03-not-traced-and-conflicts.json', header('amphitheatre, dashed block, not traced and open conflicts', ['site'], 3), inc3],
  ['increment-04-floors-beside-site.json', header('floors beside the site', ['site', 'floors'], 4), () => inc3().concat(floorItems())],
  ['increment-05-floors-full-linework.json', header('floors, all linework', ['site', 'floors', 'linework'], 5), () => inc3().concat(floorLinework(), floorLabels())],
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
