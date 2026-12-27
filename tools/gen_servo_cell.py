"""Servo-driven braille dot: pushes up under a resting finger, one per motor hole.

An SG90 stands upright below the panel and turns a ring cam. Two feet under the
pin ride on two identical ramps, so the push is centred and it works whichever
way the servo turns. Collar and panel fit are those of gen_em_cell.py.

    python tools/gen_servo_cell.py [--check]      needs numpy, manifold3d

z = 0 is the top face of the panel, the servo shaft is the z axis, the long end
of the servo points to +x. All mm.
"""
import json, math, sys
import numpy as np
from manifold3d import CrossSection, Manifold, Mesh
import gen_em_cell as em
from gen_em_cell import ROOT, PANEL_T, INNER_DEPTH, MOTOR_POS, RIM_T, COLLAR_BOT, COLLAR_R, PIN_R, box, cyl, read_stl, tri

OUT = ROOT / 'enclosure' / 'servo_cell'
# --- SG90, nominal; clones differ by a few tenths, so MEASURE yours -----------
SV_L, SV_W, SV_H, SV_OFF = 22.7, 12.0, 22.7, 5.9      # case; shaft to the near end
EAR_L, EAR_T, EAR_Z, EAR_HOLE = 32.3, 2.5, 15.9, 27.8 # ears: length, thickness, underside from the base, hole pitch
BOSS_H, SPL_D, SPL_H = 4.0, 4.7, 3.2                  # round boss, splined shaft
# --- mechanism ----------------------------------------------------------------
LIFT, DWELL, RAMP = 2.0, 45.0, 45.0                   # low 45, up 45, high 45, down 45: twice round
TURN = DWELL + RAMP                                   # servo travel between the two states
RI, RO, FOOT_R, FOOT_H, FOOT_A = 3.9, 6.4, 5.2, 2.4, 8.0
FL_R, FL_T, TAB_R, TAB_W = 6.4, 1.6, 8.0, 2.4
ZT = -12.8                                            # low part of the cam track
ZS = -13.7                                            # top of the servo shaft
Z_CASE = ZS - SPL_H - BOSS_H; Z_BASE = Z_CASE - SV_H; Z_EAR = Z_BASE + EAR_Z + EAR_T
CH_R, CEIL = 7.0, -6.4
X0, X1, HW = -(EAR_L - SV_L) / 2 - SV_OFF - .7, EAR_L - (EAR_L - SV_L) / 2 - SV_OFF + .7, 9.5
XC = SV_L / 2 - SV_OFF                                # middle of the servo case

def prof(t):                                          # cam height against angle, period 180
    t = t % 180
    if t < DWELL / 2 or t >= 180 - DWELL / 2: return 0.
    if t < DWELL / 2 + RAMP: return LIFT * (t - DWELL / 2) / RAMP
    if t < 1.5 * DWELL + RAMP: return LIFT
    return LIFT * (180 - DWELL / 2 - t) / RAMP

def pin_height(turn):                                 # flat foot rests on the highest point under it
    return max(prof(turn + a) for a in np.linspace(-FOOT_A, FOOT_A, 33))

def make_cam():
    """Local z = 0 is the low track. At turn 0 the low flats face +-y, under the feet."""
    s = ZS - ZT; b = s - SPL_H + .3                   # shaft top and flat underside in this frame
    a = np.arange(0, 360, 1.5); n = len(a); v, t = [], []
    for d in a:
        c, s_, h = math.cos(math.radians(d)), math.sin(math.radians(d)), prof(90 - d)
        v += [(RI * c, RI * s_, b), (RO * c, RO * s_, b), (RO * c, RO * s_, h), (RI * c, RI * s_, h)]
    for i in range(n):
        p, q = 4 * i, 4 * ((i + 1) % n)
        for k in range(4):
            j = (k + 1) % 4; t += [(p + k, p + j, q + j), (p + k, q + j, q + k)]
    ring = Manifold(Mesh(vert_properties=np.array(v, np.float32), tri_verts=np.array(t, np.uint32)))
    if ring.volume() < 0: ring = Manifold(Mesh(vert_properties=np.array(v, np.float32), tri_verts=np.array(t, np.uint32)[:, ::-1]))
    hub = cyl(RI + .3, b, s + 1.2) - cyl(SPL_D / 2, -20, s) - cyl(1.25, -20, 5)
    return ring + hub - box(-RO - 1, -RO + .7, -.5, .5, -5, 0)      # notch: marks the end away from the cable

def make_pin():
    """Origin at the underside of the feet."""
    h, f = RIM_T - .1 - ZT, 1.0
    top = [(PIN_R - f + f * math.cos(x), h - f + f * math.sin(x)) for x in np.linspace(0, math.pi / 2, 13)]
    m = em.revolve([(0, FOOT_H), (FL_R, FOOT_H), (FL_R, FOOT_H + FL_T), (PIN_R, FOOT_H + FL_T)] + top + [(0, h)])
    m += box(-TAB_R, TAB_R, -TAB_W / 2, TAB_W / 2, FOOT_H, FOOT_H + FL_T)
    w = math.radians(FOOT_A)
    for s in (90, 270):
        c = math.radians(s); arc = lambda r, k: [(r * math.cos(c + k * x), r * math.sin(c + k * x)) for x in np.linspace(-w, w, 9)]
        m += CrossSection([arc(FL_R - .2, 1) + arc(RI + .3, -1)]).extrude(FOOT_H + .2)
    return m

def make_housing():
    c = CrossSection.square([X1 - X0 - 3, 2 * HW - 3], True).offset(1.5, quality=48)
    h = c.extrude(-PANEL_T - Z_EAR).translate([(X0 + X1) / 2, 0, Z_EAR])
    h -= cyl(COLLAR_R + .1, COLLAR_BOT - .1, 0) + cyl(PIN_R + .4, CEIL - 1, 0)
    h -= cyl(CH_R, Z_EAR - 1, CEIL)
    h -= box(-TAB_R - .3, TAB_R + .3, -TAB_W / 2 - .2, TAB_W / 2 + .2, Z_EAR - 1, CEIL)     # stops the pin turning
    h -= box(-SV_OFF - .3, SV_L - SV_OFF + .3, -SV_W / 2 - .3, SV_W / 2 + .3, Z_EAR - 1, Z_CASE + .4)
    for s in (-1, 1): h -= cyl(.8, Z_EAR - 1, Z_EAR + 9, XC + s * EAR_HOLE / 2)
    return h

def make_servo():
    s = box(-SV_OFF, SV_L - SV_OFF, -SV_W / 2, SV_W / 2, Z_BASE, Z_CASE)
    ear = box(XC - EAR_L / 2, XC + EAR_L / 2, -SV_W / 2, SV_W / 2, Z_EAR - EAR_T, Z_EAR)
    for k in (-1, 1): ear -= cyl(1.0, Z_BASE, 0, XC + k * EAR_HOLE / 2)
    return s + ear + cyl(5.9, Z_CASE, Z_CASE + BOSS_H) + cyl(SPL_D / 2, Z_CASE, ZS)

screws = Manifold()
for k in (-1, 1): screws += cyl(1.0, Z_EAR - EAR_T, Z_EAR + 6, XC + k * EAR_HOLE / 2) + cyl(1.9, Z_EAR - EAR_T - 1.4, Z_EAR - EAR_T, XC + k * EAR_HOLE / 2)
PRINT = dict(cam=make_cam(), pin=make_pin(), collar=em.make_collar(), housing=make_housing())
BOUGHT = dict(servo=make_servo(), screws=screws, camscrew=cyl(1.0, ZS - 3, ZS + 1.2) + cyl(2.2, ZS + 1.2, ZS + 2.8))
PARTS = {**PRINT, **BOUGHT}

def pose(n, turn=0., press=0.):
    m = PARTS[n]
    if n == 'cam': return m.rotate([0, 0, turn]).translate([0, 0, ZT])
    if n == 'pin': return m.translate([0, 0, ZT + pin_height(turn) + press])
    return m

def side(i): return 180 if i < 3 else 0               # long end faces outwards

def checks():
    bad = []
    def ok(name, cond, note=''):
        print(('  ok   ' if cond else '  FAIL ') + name + (f'  [{note}]' if note else '')); cond or bad.append(name)
    for n, m in PRINT.items():
        v, t = tri(m); e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1)
        ok(f'{n}: watertight, one piece', (np.unique(e, axis=0, return_counts=True)[1] == 2).all() and len(m.decompose()) == 1, f'{len(t)} triangles, {m.volume():.0f} mm3')
    fixed = ['collar', 'housing', 'servo', 'screws']; hit = 0; touch = 0; gaps = {}
    for d in np.arange(-TURN - 14, TURN + 14.1, 4):    # both directions, plus servo error
        c, p = pose('cam', d), pose('pin', d, .02)
        hit = max(hit, (c ^ p).volume(), *[(c ^ PARTS[f]).volume() for f in fixed if f != 'servo'], *[(p ^ PARTS[f]).volume() for f in fixed + ['camscrew']])
        touch = max(touch, c.min_gap(p, 3))
        if round(d) % 5: continue                      # distances are slow: every 20 degrees is enough
        for a, m, f in (('cam-housing', c, 'housing'), ('pin-housing', p, 'housing'), ('pin-collar', p, 'collar'), ('pin-cam screw', p, 'camscrew')): gaps[a] = min(gaps.get(a, 9), m.min_gap(PARTS[f], 5))
    ok('nothing collides, either direction, with 14 deg servo error', hit < 1e-3, f'{hit:.1e} mm3')
    ok('feet stay on the cam', touch < .06, f'gap <= {touch:.3f} mm')
    for k, g in gaps.items(): ok(f'clearance {k}', g >= .12, f'{g:.2f} mm')
    bore = (pose('cam') ^ PARTS['servo']).volume(); ok('cam clears the servo except its shaft', bore < 1e-2, f'{bore:.1e} mm3')
    ok('full travel despite 14 deg servo error', all(pin_height(x) < 1e-6 for x in (-14, 14)) and all(pin_height(TURN + x) > LIFT - 1e-6 for x in (-14, 14)), f'{LIFT} mm, {RIM_T - .1 + LIFT - RIM_T:.1f} mm above the rim')
    a = PARTS['housing'] ^ PARTS['servo']; ok('servo fits the housing', a.volume() < 1e-3); ok('collar fits the housing', (PARTS['housing'] ^ PARTS['collar']).volume() < 1e-3)
    # real printed parts
    v, t = read_stl(ROOT / 'enclosure' / 'top_panel.stl'); v = v - [0, 0, v[:, 2].max()]
    panel = Manifold(Mesh(vert_properties=np.asarray(v, np.float32), tri_verts=np.asarray(t, np.uint32)))
    body = PARTS['collar'] + PARTS['housing'] + PARTS['servo'] + PARTS['screws']
    mods = [body.rotate([0, 0, side(i)]).translate([x, y, 0]) for i, (x, y) in enumerate(MOTOR_POS)]
    ok('six modules clear the printed panel', max((m ^ panel).volume() for m in mods) < 1e-2)
    ok('modules clear each other', (g := min(mods[i].min_gap(mods[j], 40) for i in range(6) for j in range(i))) > 2, f'{g:.1f} mm')
    ok('modules clear the speaker', (g := min(m.min_gap(cyl(20, -20, -PANEL_T, 105, 28), 60) for m in mods)) > 1, f'{g:.1f} mm')
    wv, wt = read_stl(ROOT / 'enclosure' / 'case_walls.stl'); print('  walls bbox', wv.min(0), wv.max(0))
    walls = Manifold(Mesh(vert_properties=np.asarray(wv - [0, 0, wv[:, 2].max() + PANEL_T], np.float32), tri_verts=np.asarray(wt, np.uint32)))
    ok('case walls load', walls.volume() > 1e4, f'{walls.volume():.0f} mm3')
    ok('modules clear the printed walls', (g := min(m.min_gap(walls, 60) for m in mods)) > 1, f'{g:.1f} mm')
    bv, bt = read_stl(ROOT / 'enclosure' / 'case_base.stl')           # cover 2.8 mm thick, bosses up into the box
    base = Manifold(Mesh(vert_properties=np.asarray(bv - [0, 0, PANEL_T + INNER_DEPTH + 2.8], np.float32), tri_verts=np.asarray(bt, np.uint32)))
    ok('modules clear the base cover and its bosses', base.volume() > 1e4 and (g := min(m.min_gap(base, 60) for m in mods)) > 1, f'{g:.1f} mm')
    low = -Z_BASE - PANEL_T; ok('fits above the base cover', low < INNER_DEPTH - 3, f'{low:.1f} of {INNER_DEPTH} mm, {INNER_DEPTH - low:.1f} free')
    if bad: sys.exit('FAILED: ' + ', '.join(bad))
    return v, t

def main():
    pv, pt = checks(); OUT.mkdir(exist_ok=True)
    for n, m in PRINT.items(): em.write_stl(OUT / f'{n}.stl', m.rotate([180, 0, 0]) if n in ('collar', 'housing') else m)   # flat side on the bed
    import base64
    b = lambda a, d: base64.b64encode(np.asarray(a, d).tobytes()).decode(); mesh = lambda v, t: dict(v=b(v, '<f4'), t=b(t, '<u4'))
    data = dict(parts={n: mesh(*tri(m)) for n, m in PARTS.items()}, panel=mesh(pv, pt), pos=MOTOR_POS, side=[side(i) for i in range(6)],
                ZT=ZT, LIFT=LIFT, DWELL=DWELL, RAMP=RAMP, TURN=TURN, FOOT_A=FOOT_A, FOOT_R=FOOT_R, pinMass=PRINT['pin'].volume() * 1.18e-6)
    (ROOT / 'tools' / 'servo_sim' / 'geom.json').write_text(json.dumps(data)); print('wrote', OUT)

if __name__ == '__main__':
    checks() if '--check' in sys.argv else main()
