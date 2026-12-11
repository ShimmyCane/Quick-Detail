# Axonometric of the traced Lucas Museum: the five floor plates stacked at their levels.
#
#   python3 tools/generator/lucas-axo.py
#
# Reads docs/lucas-traced/trace-floors.json (outer envelopes, scale per floor) and trace-floor-linework.json (walls,
# classed by line weight). Each plate is placed at its level from the plan labels: 1st ground 0 ft, 2nd +15, 3rd +30,
# 4th +49, 5th +71.5. Plates are centred on the origin by their own envelope, so the stack is approximate: the floor
# plans come from separate images and are not registered to one site grid. Writes docs/lucas-traced/axo.png.
import json, math, os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
FL = json.load(open(os.path.join(ROOT, 'docs', 'lucas-traced', 'trace-floors.json')))['floors']
LW = json.load(open(os.path.join(ROOT, 'docs', 'lucas-traced', 'trace-floor-linework.json')))['floors']
LEVEL = {'1': 0.0, '2': 15.0, '3': 30.0, '4': 49.0, '5': 71.5}
CLS_W = {'envelope': 4, 'wall': 2, 'detail': 1}
SS = 2                                   # supersampling for smooth lines
COS30, SIN30 = math.cos(math.radians(30)), 0.5
FT_PX = 2.4                             # output pixels per foot (before supersampling)

def envelope_of(k):
    polys = FL[k]['polys']
    return max(polys, key=lambda p: abs(sum(p[i][0]*p[i-1][1]-p[i-1][0]*p[i][1] for i in range(len(p)))))

def floor_plan(k):
    """Return (envelope polygon, linework list) in feet, centred on the envelope's centre, north up."""
    s = FL[k]['scale_ft_per_px']
    env = envelope_of(k)
    xs = [p[0] for p in env]; ys = [p[1] for p in env]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    def T(p):
        return ((p[0] - cx) * s, -(p[1] - cy) * s)     # feet; y north = up
    envf = [T(p) for p in env]
    def inside(pt):
        # ray casting: keep line pieces whose midpoints lie inside the envelope
        x, y = pt; c = False; n = len(envf)
        for i in range(n):
            x1, y1 = envf[i]; x2, y2 = envf[i - 1]
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1 + 1e-12) + x1:
                c = not c
        return c
    lines = []
    for l in LW[k]['lines']:
        pts = [T(q) for q in l['pts']]
        # keep consecutive pieces whose midpoints are inside the envelope
        for a, b in zip(pts, pts[1:]):
            m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            if inside(m):
                lines.append({'cls': l['cls'], 'pts': [a, b]})
    return envf, lines

Z_EXAG = 7.0                             # vertical exaggeration so the stacked plates read as separate levels
def iso(x, y, z):
    return ((x - y) * COS30 * FT_PX * SS, ((x + y) * SIN30 - z * Z_EXAG) * FT_PX * SS)

plates = {k: floor_plan(k) for k in ['1', '2', '3', '4', '5']}
# image extent
pts = []
for k, (env, lines) in plates.items():
    for p in env: pts.append(iso(p[0], p[1], LEVEL[k]))
    for l in lines:
        for p in l['pts']: pts.append(iso(p[0], p[1], LEVEL[k]))
minx = min(p[0] for p in pts) - 80; maxx = max(p[0] for p in pts) + 80
miny = min(p[1] for p in pts) - 120; maxy = max(p[1] for p in pts) + 140
W, H = int(maxx - minx), int(maxy - miny)
img = Image.new('RGB', (W, H), (247, 247, 245))
d = ImageDraw.Draw(img)
def P(p): return (p[0] - minx, p[1] - miny)

# level labels and vertical guides at the envelope corners
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 26 * SS)
except Exception:
    font = ImageFont.load_default()
# draw plates from the ground up; each plate: pale fill of its envelope, then the line classes on top
for k in ['1', '2', '3', '4', '5']:
    env, lines = plates[k]
    z = LEVEL[k]
    ep = [P(iso(p[0], p[1], z)) for p in env]
    d.polygon(ep, fill=(232, 236, 240))
    d.line(ep + [ep[0]], fill=(40, 40, 40), width=CLS_W['envelope'] * SS)
    for l in lines:
        if l['cls'] == 'detail': continue     # short details are left out of the exploded stack
        q = [P(iso(p[0], p[1], z)) for p in l['pts']]
        if len(q) > 1:
            d.line(q, fill=(40, 40, 40) if l['cls'] != 'detail' else (110, 110, 110), width=CLS_W[l['cls']] * SS)
    # label at the plate's first corner
    lx, ly = P(iso(env[0][0], env[0][1], z))
    cxs = sum(q[0] for q in ep) / len(ep); cys = sum(q[1] for q in ep) / len(ep)
    maxx_k = max(q[0] for q in ep)
    d.text((maxx_k + 30 * SS, cys - 14 * SS), f'{k} floor  +{LEVEL[k]:g} ft', fill=(30, 60, 120), font=font)
# stacking guides between the bean's and the others' extreme points
img = img.resize((W // SS, H // SS), Image.LANCZOS)
out = os.path.join(ROOT, 'docs', 'lucas-traced', 'axo.png')
img.save(out, optimize=True)
print('wrote', os.path.normpath(out), img.size)
