"""Electromechanical braille dot that replaces one coin motor in the printed top panel.

Same mechanism as Vijay's Hackaday project 191181 (eccentric cam + magnet over a
cored coil), re-drawn from scratch at 4x so it fits the panel's 10.4 mm holes.

    python tools/gen_em_cell.py          needs: pip install numpy manifold3d

Writes enclosure/em_cell/*.stl and enclosure/em_cell_3d.html, and refuses to
write anything if a check fails. All mm. z = 0 is the top face of the panel.
"""
import base64, json, math, pathlib, struct, sys
import numpy as np
from manifold3d import CrossSection, Manifold, Mesh

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'enclosure' / 'em_cell'
SEG = 96

# --- the panel that is already printed -------------------------------------
PANEL_T, PANEL_HOLE, PITCH = 2.8, 10.4, 30.0
MOTOR_POS = [(37, 114), (37, 84), (37, 54), (67, 114), (67, 84), (67, 54)]
INNER_DEPTH = 45.2                       # panel underside to base cover

# --- bought parts (original part x 4) ---------------------------------------
MAG_D, MAG_T = 4.0, 2.0                  # NdFeB disc          (1.0 x 0.5)
CORE_D, CORE_L = 4.0, 15.0               # ferrite rod         (1.0 x 10)
SCREW_L = 25.0                           # M2 x 25, two per module

# --- moving parts -----------------------------------------------------------
E, R = 1.05, 3.5                         # cam eccentricity, cam disc radius
PSI_UP, PSI_DN, LOBE = 30.0, 150.0, -35  # magnet angle at each stop; lobe vs magnet
HUB_R, HUB_Y, DISC_W = 2.7, 2.7, 1.4
STUB_R, STUB_Y, FIN_R = 1.3, 5.9, 5.9
PIN_R, FLANGE_R, FLANGE_T = 2.5, 4.2, 1.2
# --- fixed parts ------------------------------------------------------------
COLLAR_R, RIM_R, RIM_T, COLLAR_BOT = 5.0, 7.0, 0.8, -5.9
W, D = 21.0, 15.0                        # module body, x and y
ZA = -12.0                               # cam axis, also the split plane
Z_LOW, PCB_T = -29.0, 1.6                # underside of the lower body
SCREW_X, PEG = 8.2, (7.2, -5.6)
CORE_TOP = ZA - 3.5
CH_R, CH_TOP = 5.3, ZA - 6.7             # coil chamber
BOB_R, BOB_TOP, BOB_L, BOB_T = 5.0, CH_TOP - 0.05, 10.2, 0.6
CLR = 0.35                               # clearance around moving parts


def cyl(r, z0, z1, x=0, y=0, r2=None):
    return Manifold.cylinder(z1 - z0, r, r if r2 is None else r2, SEG).translate([x, y, z0])

def ycyl(r, y0, y1, x=0, z=0):
    return Manifold.cylinder(y1 - y0, r, r, SEG).rotate([90, 0, 0]).translate([x, y1, z])

def box(x0, x1, y0, y1, z0, z1):
    return Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0])

def block(z0, z1, r=1.5):
    c = CrossSection.square([W - 2 * r, D - 2 * r], True)
    pts = [(sx * (W / 2 - r) + r * math.cos(a), sy * (D / 2 - r) + r * math.sin(a))
           for sx, sy, q in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3))
           for a in [math.pi / 2 * (q + i / 12) for i in range(13)]]
    return CrossSection([pts]).extrude(z1 - z0).translate([0, 0, z0])

def revolve(profile):
    return CrossSection([profile]).revolve(SEG)

def lobe_height(psi):                    # cam top above its axis, under a flat follower
    return R + E * math.cos(math.radians(psi + LOBE))

LIFT = lobe_height(PSI_UP) - lobe_height(PSI_DN)
PIN_LOW_TOP = RIM_T - 0.1


def make_cam():
    """Local frame: axis on y, magnet pointing +z at psi = 0."""
    a = math.radians(LOBE); cx, cz = E * math.sin(a), E * math.cos(a)
    cam = ycyl(HUB_R, -HUB_Y, HUB_Y) + ycyl(STUB_R, -STUB_Y, STUB_Y)
    for s in (-1, 1):
        y0, y1 = sorted((s * (HUB_Y - .01), s * (HUB_Y + DISC_W)))
        cam += ycyl(R, y0, y1, cx, cz)
    half = math.radians((180 - (PSI_DN - PSI_UP)) / 2)   # wedge: its edges ARE the stops
    arc = [(FIN_R * math.cos(t), FIN_R * math.sin(t)) for t in np.linspace(-half, half, 25)]
    cam += CrossSection([[(0, 0)] + arc]).extrude(DISC_W).rotate([90, 0, 0]).translate([0, HUB_Y + DISC_W, 0])
    return cam - cyl(MAG_D / 2 + .05, -MAG_T / 2 - .05, HUB_R + 5)

def make_pin():
    """Origin at the underside of the flange."""
    h, f = PIN_LOW_TOP - (ZA + lobe_height(PSI_DN)), 1.0
    top = [(PIN_R - f + f * math.cos(t), h - f + f * math.sin(t)) for t in np.linspace(0, math.pi / 2, 13)]
    return revolve([(0, 0), (FLANGE_R, 0), (FLANGE_R, FLANGE_T), (PIN_R, FLANGE_T)] + top + [(0, h)])

def make_collar():
    b = PIN_R + .2
    return revolve([(b, COLLAR_BOT), (COLLAR_R - .3, COLLAR_BOT), (COLLAR_R, COLLAR_BOT + .3), (COLLAR_R, 0),
                    (RIM_R, 0), (RIM_R, .3), (RIM_R - .5, RIM_T), (b + .3, RIM_T), (b, RIM_T - .3)])

def make_upper():
    u = block(ZA, -PANEL_T)
    u -= cyl(COLLAR_R + .1, COLLAR_BOT - .1, 0)
    u -= cyl(FLANGE_R + .3, ZA - 1, COLLAR_BOT + 1)
    xs = [E * math.sin(math.radians(a)) for a in np.linspace(PSI_UP + LOBE, PSI_DN + LOBE, 60)]
    y = HUB_Y + DISC_W + CLR
    u -= box(min(xs) - R - CLR, max(xs) + R + CLR, -y, y, ZA - 1, ZA + R + E + CLR)
    u -= ycyl(STUB_R + .15, -STUB_Y - .2, STUB_Y + .2, 0, ZA)
    for s in (-1, 1): u -= cyl(.85, ZA - 1, -4.4, s * SCREW_X)
    return u

def make_lower():
    l = block(Z_LOW, ZA)
    y = HUB_Y + DISC_W + CLR
    l -= ycyl(R + E + CLR, -y, HUB_Y - .1, 0, ZA) + ycyl(FIN_R + .3, HUB_Y - .2, y, 0, ZA)
    l -= ycyl(STUB_R + .15, -STUB_Y - .2, STUB_Y + .2, 0, ZA)
    l -= cyl(CORE_D / 2 + .1, CH_TOP - 1, ZA) + cyl(CH_R, Z_LOW - 1, CH_TOP)
    l -= box(-9.6, -4.9, -8, -4.7, Z_LOW - 1, Z_LOW + 1.2)      # room for the header solder joints
    for s in (-1, 1):
        l -= cyl(1.15, Z_LOW - 1, ZA + 1, s * SCREW_X)
        l += cyl(.8, Z_LOW - 1.3, Z_LOW + .5, s * PEG[0], s * PEG[1])
    return l

def make_bobbin():
    z1, z0 = BOB_TOP, BOB_TOP - BOB_L
    b = cyl(CORE_D / 2 + .65, z0, z1) + cyl(BOB_R, z0, z0 + BOB_T) + cyl(BOB_R, z1 - BOB_T, z1)
    b -= cyl(CORE_D / 2 + .1, z0 - 1, z1 + 1)
    for x in (-1.6, 1.6): b -= box(x - .4, x + .4, -6, -3.6, z0 - 1, z0 + BOB_T + .01)   # wire exits
    return b

def make_pcb():
    p = block(Z_LOW - PCB_T, Z_LOW) - cyl(CORE_D / 2 + .1, Z_LOW - 9, 0)
    for x, y, r in [(SCREW_X, 0, 1.15), (-SCREW_X, 0, 1.15), (*PEG, .9), (-PEG[0], -PEG[1], .9),
                    (-1.6, -4.5, .5), (1.6, -4.5, .5), (-6, -5.9, .5), (-8.54, -5.9, .5)]:
        p -= cyl(r, Z_LOW - 9, 0, x, y)
    return p


PRINT = dict(cam=make_cam(), pin=make_pin(), collar=make_collar(), upper=make_upper(), lower=make_lower(), bobbin=make_bobbin())
z1, z0 = BOB_TOP - BOB_T, BOB_TOP - BOB_L + BOB_T
screws = Manifold()
for s in (-1, 1):
    screws += cyl(1.0, Z_LOW - PCB_T, Z_LOW - PCB_T + SCREW_L, s * SCREW_X) + cyl(1.9, Z_LOW - PCB_T - 1.3, Z_LOW - PCB_T, s * SCREW_X)
header = box(-9.81, -4.73, -7.17, -4.63, Z_LOW - PCB_T - 2.5, Z_LOW - PCB_T)
for x in (-6, -8.54): header += box(x - .32, x + .32, -6.22, -5.58, Z_LOW - PCB_T - 8.5, Z_LOW + .9)
BOUGHT = dict(magnet=cyl(MAG_D / 2, -MAG_T / 2, MAG_T / 2), core=cyl(CORE_D / 2, CORE_TOP - CORE_L, CORE_TOP),
              coil=cyl(BOB_R - .1, z0, z1) - cyl(CORE_D / 2 + .65, z0 - 1, z1 + 1), pcb=make_pcb(), screws=screws, header=header)
PARTS = {**PRINT, **BOUGHT}
MOVING = ('cam', 'magnet', 'pin')

def pose(name, psi, press=0.0):
    m = PARTS[name]
    if name in ('cam', 'magnet'): return m.rotate([0, psi, 0]).translate([0, 0, ZA])
    if name == 'pin': return m.translate([0, 0, ZA + lobe_height(psi) + press])
    return m


# ------------------------------------------------------------------- checks --
def read_stl(path):
    b = path.read_bytes(); n = struct.unpack_from('<I', b, 80)[0]
    t = np.frombuffer(b, np.dtype([('n', '<3f4'), ('v', '<9f4'), ('a', '<u2')]), n, 84)['v'].reshape(-1, 3)
    v, i = np.unique(np.round(t, 4), axis=0, return_inverse=True)
    return v, i.reshape(-1, 3)

def tri(m):
    g = m.to_mesh(); return np.asarray(g.vert_properties)[:, :3], np.asarray(g.tri_verts)

def checks():
    bad = []
    def ok(name, cond, note=''):
        print(('  ok   ' if cond else '  FAIL ') + name + (f'  [{note}]' if note else '')); cond or bad.append(name)
    print('parts')
    for n, m in PRINT.items():
        v, t = tri(m); e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1)
        cnt = np.unique(e, axis=0, return_counts=True)[1]
        ok(f'{n}: watertight, one piece', (cnt == 2).all() and len(m.decompose()) == 1, f'{len(t)} triangles, {m.volume():.0f} mm3')
    print('mechanism, overlap every 2 degrees between the stops, clearance every 10')
    fixed = [n for n in PARTS if n not in MOVING]
    hit, gap = {}, {}
    for psi in np.arange(PSI_UP, PSI_DN + .1, 2):
        # stops touch exactly at the ends and the pin rides on the cam: shrink both by 0.02 there
        for a in MOVING:
            for b in fixed:
                if a == 'magnet' and b != 'core': continue
                A = pose(a, psi, .01)
                if a == 'cam' and b == 'upper': A = pose(a, min(max(psi, PSI_UP + .3), PSI_DN - .3))
                k = f'{a}-{b}'; hit[k] = max(hit.get(k, 0), (A ^ PARTS[b]).volume())
                if psi % 10 == 0 and b in ('core', 'collar', 'lower'): gap[k] = min(gap.get(k, 9), A.min_gap(PARTS[b], 5))
        hit['cam-pin'] = max(hit.get('cam-pin', 0), (pose('cam', psi) ^ pose('pin', psi, .01)).volume())
        if psi % 10 == 0: gap['cam-pin contact'] = max(gap.get('cam-pin contact', 0), pose('cam', psi).min_gap(pose('pin', psi, .01), 5))
    ok('no moving part cuts into anything', max(hit.values()) < 1e-3, f'worst overlap {max(hit.values()):.1e} mm3')
    ok('pin rests on the cam the whole way', gap['cam-pin contact'] < .03, f'gap <= {gap["cam-pin contact"]:.3f} mm')
    for k in ('cam-lower', 'cam-core', 'pin-collar'): ok(f'clearance {k}', gap[k] >= .12, f'{gap[k]:.2f} mm')
    for psi, n in ((PSI_UP - 2, 'up'), (PSI_DN + 2, 'down')):
        ok(f'stop works in the {n} state', (pose('cam', psi) ^ PARTS['upper']).volume() > .01, 'fin meets the upper body 2 deg past the end')
    ok('raised dot is over-centre', PSI_UP + LOBE < 0, f'lobe {PSI_UP + LOBE:.0f} deg past top, a finger pushes it into the stop')
    ok('dot travel', 1.2 <= LIFT <= 1.8, f'{LIFT:.2f} mm; sits {PIN_LOW_TOP - RIM_T:+.2f} / {PIN_LOW_TOP - RIM_T + LIFT:+.2f} mm from the rim')
    print('fixed parts')
    n = [x for x in PARTS if x not in MOVING]
    over = {f'{a}-{b}': (PARTS[a] ^ PARTS[b]).volume() for i, a in enumerate(n) for b in n[i + 1:]}
    screw = over.pop('upper-screws')
    ok('no fixed parts overlap', max(over.values()) < 1e-3, max(over, key=over.get) + f' {max(over.values()):.1e} mm3')
    ok('screws bite only their threads', 0 < screw < 2 * math.pi * (1 - .85**2) * 8, f'{screw:.1f} mm3 of thread')
    print('fit in the printed box')
    v, t = read_stl(ROOT / 'enclosure' / 'top_panel.stl'); v = v - [0, 0, v[:, 2].max()]
    panel = Manifold(Mesh(vert_properties=np.asarray(v, np.float32), tri_verts=np.asarray(t, np.uint32)))
    ok('top_panel.stl loads', panel.volume() > 7e4, f'{panel.volume():.0f} mm3')
    body = sum((PARTS[x] for x in n), Manifold())
    mods = [body.translate([x, y, 0]) for x, y in MOTOR_POS]
    ok('six modules clear the real panel mesh', max((m ^ panel).volume() for m in mods) < 1e-2)
    ok('modules clear each other', mods[0].min_gap(mods[3], 20) > 5, f'{mods[0].min_gap(mods[3], 20):.1f} mm side, {mods[0].min_gap(mods[1], 20):.1f} mm front')
    spk = cyl(20, -20, -PANEL_T, 105, 28); ok('modules clear the speaker', min(m.min_gap(spk, 60) for m in mods) > 3)
    low = -min(PARTS[x].bounding_box()[2] for x in n) - PANEL_T
    ok('fits above the base cover', low < INNER_DEPTH - 5, f'{low:.1f} of {INNER_DEPTH} mm used, {INNER_DEPTH - low:.1f} free')
    if bad: sys.exit('FAILED: ' + ', '.join(bad))
    return v, t


def write_stl(path, m):
    v, t = tri(m); v = v - [0, 0, v[:, 2].min()]; p = v[t].astype('<f4')
    nr = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]); nr /= np.maximum(np.linalg.norm(nr, axis=1), 1e-12)[:, None]
    r = np.zeros(len(t), np.dtype([('n', '<3f4'), ('v', '<9f4'), ('a', '<u2')])); r['n'] = nr; r['v'] = p.reshape(-1, 9)
    path.write_bytes(b'em_cell'.ljust(80, b' ') + struct.pack('<I', len(t)) + r.tobytes())

def main():
    pv, pt = checks()
    OUT.mkdir(exist_ok=True)
    for n, m in PRINT.items():
        o = m.rotate([90, 0, 0]) if n == 'cam' else m.rotate([180, 0, 0]) if n in ('collar', 'lower') else m
        write_stl(OUT / f'{n}.stl', o)
    b64 = lambda a, d: base64.b64encode(np.asarray(a, d).tobytes()).decode()
    mesh = lambda v, t: dict(v=b64(v, '<f4'), t=b64(t, '<u4'))
    data = dict(parts={n: mesh(*tri(m)) for n, m in PARTS.items()}, panel=mesh(pv, pt), pos=MOTOR_POS,
                E=E, R=R, ZA=ZA, LOBE=LOBE, UP=PSI_UP, DN=PSI_DN)
    tpl = (ROOT / 'tools' / 'em_cell_viewer.html').read_text(encoding='utf-8')
    (ROOT / 'enclosure' / 'em_cell_3d.html').write_text(tpl.replace('/*DATA*/null', json.dumps(data)), encoding='utf-8')
    print(f'wrote {OUT} and enclosure/em_cell_3d.html')

if __name__ == '__main__':
    checks() if '--check' in sys.argv else main()
