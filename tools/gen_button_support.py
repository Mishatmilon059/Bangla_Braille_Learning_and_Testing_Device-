"""Button frame, pillars and caps: a press goes switch -> frame -> pillars -> base -> table,
and never bends the top panel. The printed panel is used as it is.

    python tools/gen_button_support.py [--check]   needs numpy, scipy, matplotlib, manifold3d

z = 0 is the top face of the panel. All mm. Two frames share one base:
  mx    keyboard switch (Cherry MX size) hanging just under the panel, only the cap stem passes the hole
  tact  the 12 x 12 x 7.3 push button under the panel, in a snug pocket on a solid seat

The button holes in top_panel.stl are really 11.4 mm square, not the 12.4 of the drawing: the
corner arcs are wound backwards. A 12 mm body cannot enter, so both switches sit below the panel.
"""
import base64, json, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from manifold3d import CrossSection, Manifold, Mesh
from gen_em_cell import ROOT, PANEL_T, INNER_DEPTH, MOTOR_POS, box, cyl, read_stl, tri, write_stl
import gen_servo_cell as sv

OUT = ROOT / 'enclosure' / 'button_support'
BTN = [(143, 114), (143, 84), (143, 54), (173, 114), (173, 84), (173, 54), (158, 24)]
W, H, CORNER = 210, 140, 8
FLOOR = -PANEL_T - INNER_DEPTH                        # inside face of the base
GAP = .2                                              # left for thin double-sided tape under the panel
TOP, BOT = -PANEL_T - GAP, -14.8                      # frame, upper and lower face
X0, X1, Y0, Y1 = 128, 188, 10, 133                    # frame outline
# --- Cherry MX size switch: MEASURE yours --------------------------------------
MX_HOLE, MX_PLATE, MX_UP, MX_DOWN, MX_FL, MX_STEM, MX_TRAVEL = 14.0, 1.5, 6.6, 5.0, 15.6, 10.2, 4.0
PL = -PANEL_T - MX_UP - .6                            # plate top; housing ends .6 under the panel
TACT_H = 6.0                                          # body height without the plunger: MEASURE yours
SEAT = -PANEL_T - TACT_H - .2
# --- pillars --------------------------------------------------------------------
PIL = [(132.5, 128), (183.5, 128), (132.5, 99), (183.5, 99), (132.5, 69), (183.5, 69), (132.5, 39), (183.5, 39), (144, 14.5), (172, 14.5)]
PIL_R, PEG_R, PEG_H = 4.0, 2.0, 4.0
POST, POST_R = [(105, 62), (105, 92), (105, 122), (52, 99), (52, 69), (52, 36)], 3.5     # hold up the rest of the panel
SCREW = [(8, 132), (202, 132), (8, 8), (202, 8)]

def rrect(x0, x1, y0, y1, r, z0, z1):
    return CrossSection.square([x1 - x0 - 2 * r, y1 - y0 - 2 * r], True).offset(r, quality=48).extrude(z1 - z0).translate([(x0 + x1) / 2, (y0 + y1) / 2, z0])
def add(ms):
    ms = list(ms); s = ms[0]
    for m in ms[1:]: s += m
    return s
def sq(p, w, z0, z1, h=None): return box(p[0] - w / 2, p[0] + w / 2, p[1] - (h or w) / 2, p[1] + (h or w) / 2, z0, z1)
OUTLINE = lambda z0, z1, d=0: rrect(X0 + d, X1 - d, Y0 + d, Y1 - d, 4, z0, z1)
SOCKETS = add(cyl(PEG_R + .15, BOT - 1, BOT + PEG_H + .5, *p) for p in PIL)
def ribs(z0, z1, t=3):                                # rim plus a grid between the switches
    r = OUTLINE(z0, z1) - OUTLINE(z0 - 1, z1 + 1, t)
    for y in (39, 69, 99): r += box(X0 + 1, X1 - 1, y - t / 2, y + t / 2, z0, z1)
    return r + box(158 - t / 2, 158 + t / 2, 39, Y1 - 1, z0, z1)

def frame_mx():                                       # prints as it stands, flat face down
    f = OUTLINE(BOT, PL) + ribs(PL - .5, TOP) + add(cyl(PIL_R + 1, BOT, TOP, *p) for p in PIL) ^ OUTLINE(BOT, TOP)
    for p in BTN: f -= sq(p, MX_HOLE, BOT - 1, 0) + sq(p, 15.6, BOT - 1, PL - MX_PLATE) + sq(p, MX_FL + 1, PL, 0)
    return f - SOCKETS
def frame_tact():                                     # prints as it stands
    f = OUTLINE(BOT, SEAT) + ribs(SEAT - .5, TOP) + add(cyl(PIL_R + 1, BOT, TOP, *p) for p in PIL) ^ OUTLINE(BOT, TOP)
    for p in BTN: f = f + sq(p, 16.4, SEAT - .5, TOP) - sq(p, 12.4, SEAT, 0)                         # pocket stops sideways play
    for p in BTN:
        for a in (-1, 1): f -= sq((p[0] + a * 6.4, p[1]), 2.6, BOT - 1, SEAT + 2, 8)                 # legs and wires
    return f - SOCKETS

def pillar(p, foot=0):
    z0 = FLOOR if foot else FLOOR - .5
    m = cyl(PIL_R, z0, BOT, *p) + cyl(PEG_R, BOT - .5, BOT + PEG_H - .6, *p) + cyl(PEG_R, BOT + PEG_H - .6, BOT + PEG_H, *p, r2=PEG_R - .5) + cyl(PIL_R + 2, z0, FLOOR + 3, *p, r2=PIL_R)
    return m + cyl(9, FLOOR, FLOOR + 1.6, *p) if foot else m
def post(p, foot=0):
    z0 = FLOOR if foot else FLOOR - .5
    m = cyl(POST_R, z0, TOP, *p) + cyl(POST_R + 1.5, z0, FLOOR + 3, *p, r2=POST_R)
    return m + cyl(9, FLOOR, FLOOR + 1.6, *p) if foot else m
def make_base():
    b = rrect(0, W, 0, H, CORNER, FLOOR - 2.8, FLOOR)
    for p in SCREW: b += cyl(3.5, FLOOR - .5, FLOOR + 10, *p) - cyl(1.3, FLOOR, FLOOR + 11, *p)
    return b + add(pillar(p) for p in PIL) + add(post(p) for p in POST)

CAP_Z = MX_TRAVEL + .4                                # underside of the cap at rest: .4 left when fully pressed
STEM_TOP = PL + MX_STEM
def cap(kind):
    """Post like a keycap's; flat top for a glued rubber pad. Submit is square, so a finger can tell."""
    top = cyl(9, CAP_Z, CAP_Z + 2, r2=8.4) if kind == 'dot' else rrect(-9, 9, -9, 9, 2.5, CAP_Z, CAP_Z + 2)
    zb = STEM_TOP - 3.5
    c = top + cyl(2.75, zb, CAP_Z + .5) + cyl(2.75, STEM_TOP + .5, CAP_Z + .1, r2=4.5)
    return c - box(-2.05, 2.05, -.65, .65, zb - 1, STEM_TOP + .3) - box(-.6, .6, -2.05, 2.05, zb - 1, STEM_TOP + .3)

def mx_switch(p, press=0):                            # simplified, on the large side
    s = sq(p, 13.9, PL - MX_DOWN, PL) + sq(p, MX_FL, PL, PL + 1) + sq(p, 14.4, PL + 1, PL + MX_UP)
    s += cyl(1.95, PL - MX_DOWN - 3.3, PL - MX_DOWN + .1, *p) + cyl(.75, PL - MX_DOWN - 3.3, PL, p[0] - 3.8, p[1] + 2.5) + cyl(.75, PL - MX_DOWN - 3.3, PL, p[0] + 2.5, p[1] + 5.1)
    z = STEM_TOP - press
    return s, sq(p, 4, z - 3.6, z, 1.15) + sq(p, 1.05, z - 3.6, z, 4)
def tact_switch(p):
    s = sq(p, 12, SEAT, SEAT + TACT_H) + cyl(3.5, SEAT + TACT_H, SEAT + TACT_H + 1.3, *p)
    for a in (-1, 1):
        for b in (-1, 1): s += box(p[0] + a * 6.25 - .2, p[0] + a * 6.25 + .2, p[1] + b * 2.5 - .5, p[1] + b * 2.5 + .5, SEAT - 3.5, SEAT + 1)
    return s

PRINT = dict(base_with_pillars=make_base(), frame_keyboard=frame_mx(), frame_12x12=frame_tact(), cap_dot=cap('dot'), cap_submit=cap('submit'), pillar_loose=pillar((0, 0), 1), post_loose=post((0, 0), 1))

# ---------------------------------------------------------------- stiffness ----
E_PLA, NU = 2.5e3, .35                                # MPa, printed PLA, on the soft side
def panel_sag(load_at, posts, F=10.):
    """Thin-plate model of the 2.8 mm panel resting on the walls; posts only push. Holes ignored, so real sag is larger."""
    import scipy.sparse as sp, scipy.sparse.linalg as sl
    h = 2.; nx, ny = int(W / h) - 1, int(H / h) - 1
    d = lambda n: sp.diags([1., -2., 1.], [-1, 0, 1], (n, n)) / h ** 2
    L = sp.kron(d(nx), sp.eye(ny)) + sp.kron(sp.eye(nx), d(ny)); K = E_PLA * PANEL_T ** 3 / 12 / (1 - NU ** 2) * (L @ L) * h * h
    at = lambda p: (round(p[0] / h) - 1) * ny + round(p[1] / h) - 1
    f = np.zeros(nx * ny); f[at(load_at)] = F; on = {at(p) for p in posts}
    while True:
        k = np.zeros(nx * ny); k[list(on)] = 2e3      # N/mm, a 7 mm pillar 45 mm tall
        w = sl.spsolve((K + sp.diags(k)).tocsc(), f); lifted = {i for i in on if w[i] < 0}
        if not lifted: return w[at(load_at)]
        on -= lifted
def frame_sag(m, load, F=10., h=1.25):
    """Solid elements, frame resting on its pillars. load(x, y) picks the loaded nodes; returns their mean sag."""
    import scipy.sparse as sp, scipy.sparse.linalg as sl
    from matplotlib.path import Path
    m = m.translate([0, 0, -BOT]); zs = np.linspace(0, TOP - BOT, 11); hz = zs[1]
    xs, ys = np.arange(X0 + h / 2, X1, h), np.arange(Y0 + h / 2, Y1, h); XY = np.stack(np.meshgrid(xs, ys, indexing='ij'), -1).reshape(-1, 2)
    full = np.zeros((len(xs), len(ys), 10), bool)
    for k in range(10):
        inside = np.zeros(len(XY), int)
        for poly in m.slice(zs[k] + hz / 2).to_polygons(): inside += Path(poly).contains_points(XY)
        full[:, :, k] = (inside % 2).reshape(len(xs), len(ys))
    c = np.array([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]])
    lam, mu = E_PLA * NU / (1 + NU) / (1 - 2 * NU), E_PLA / 2 / (1 + NU)
    C = np.zeros((6, 6)); C[:3, :3] = lam; C[[0, 1, 2], [0, 1, 2]] += 2 * mu; C[[3, 4, 5], [3, 4, 5]] = mu
    Ke = np.zeros((33, 33)); g = .5 / 3 ** .5; dim = np.array([h, h, hz])
    for q in np.ndindex(2, 2, 2):                     # with bubble modes, so thin parts bend correctly
        u = np.array(q) * 2 * g + .5 - g; s = 2 * c - 1; v = 2 * u - 1
        N = np.stack([s[:, a] * np.prod([(1 + s[:, b] * v[b]) / 2 for b in range(3) if b != a], 0) for a in range(3)], 1) / dim
        G = np.vstack([N, np.diag(-4 * v / dim)]); B = np.zeros((6, 33))
        for a, (x, y, z) in enumerate(G): B[:, 3 * a:3 * a + 3] = [[x, 0, 0], [0, y, 0], [0, 0, z], [y, x, 0], [0, z, y], [z, 0, x]]
        Ke += B.T @ C @ B * np.prod(dim) / 8
    Ke = Ke[:24, :24] - Ke[:24, 24:] @ np.linalg.solve(Ke[24:, 24:], Ke[24:, :24])
    el = np.argwhere(full); nid = lambda a: a[..., 0] * (len(ys) + 1) * 11 + a[..., 1] * 11 + a[..., 2]
    n = nid(el[:, None] + c); dof = (n[..., None] * 3 + np.arange(3)).reshape(len(el), 24)
    N = (len(xs) + 1) * (len(ys) + 1) * 11 * 3
    K = sp.csr_matrix((np.tile(Ke.ravel(), len(el)), (np.repeat(dof, 24, 1).ravel(), np.tile(dof, (1, 24)).ravel())), (N, N))
    un = np.unique(n); ix = np.stack([un // ((len(ys) + 1) * 11), un // 11 % (len(ys) + 1), un % 11], 1); P = np.stack([X0 + ix[:, 0] * h, Y0 + ix[:, 1] * h, zs[ix[:, 2]] + BOT], 1)
    rest = un[(ix[:, 2] == 0) & np.any([np.hypot(P[:, 0] - p[0], P[:, 1] - p[1]) < PIL_R + .3 for p in PIL], 0)]
    hit = un[load(P)]; f = np.zeros(N); f[hit * 3 + 2] = -F / len(hit)
    free = np.setdiff1d((un[:, None] * 3 + np.arange(3)).ravel(), (rest[:, None] * 3 + np.arange(3)).ravel())
    w = np.zeros(N); A = K[free][:, free]; w[free], info = sl.cg(A, f[free], rtol=1e-7, maxiter=20000, M=sp.diags(1 / A.diagonal())); assert info == 0
    assert len(rest) and len(hit); return -w[hit * 3 + 2].mean()

def checks():
    bad = []
    def ok(name, cond, note=''):
        print(('  ok   ' if cond else '  FAIL ') + name + (f'  [{note}]' if note else ''), flush=True); cond or bad.append(name)
    solid = lambda f, dz: (lambda v, t: Manifold(Mesh(vert_properties=np.asarray(v + [0, 0, dz], np.float32), tri_verts=np.asarray(t, np.uint32))))(*read_stl(ROOT / 'enclosure' / f))
    for n, m in PRINT.items():
        v, t = tri(m); e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1)
        ok(f'{n}: watertight, one piece', (np.unique(e, axis=0, return_counts=True)[1] == 2).all() and len(m.decompose()) == 1, f'{np.round(np.ptp(v, 0), 1)} mm, {m.volume() / 1e3:.1f} cm3')
    v, _ = read_stl(ROOT / 'enclosure' / 'top_panel.stl'); panel = solid('top_panel.stl', -v[:, 2].max())
    v, _ = read_stl(ROOT / 'enclosure' / 'case_walls.stl'); walls = solid('case_walls.stl', -v[:, 2].max() - PANEL_T)
    base = PRINT['base_with_pillars']; ok('panel and walls load', panel.volume() > 5e4 and walls.volume() > 5e4)
    vol = lambda a, b: (a ^ b).volume()
    servo = add((sv.PARTS['collar'] + sv.PARTS['housing'] + sv.PARTS['servo'] + sv.PARTS['screws']).rotate([0, 0, sv.side(i)]).translate([x, y, 0]) for i, (x, y) in enumerate(MOTOR_POS))
    speaker = cyl(20, -20, -PANEL_T, 105, 28); esp = box(143.5, 172.5, 42, 98, FLOOR, FLOOR + 25); rods = add(cyl(1.5, FLOOR + 10, 3, *p) for p in SCREW)
    ok('base clears walls, panel, servo dots, speaker', max(vol(base, m) for m in (walls, panel, servo, speaker)) < .01)
    g = base.min_gap(servo, 20); ok('pillars to servo dots', g > .8, f'{g:.1f} mm')
    ok('room for an ESP32 board between the pillars', vol(base, esp) < .01, '29 x 56 mm, 25 mm tall')
    for k, fr, sws in (('keyboard', PRINT['frame_keyboard'], [mx_switch(p)[0] for p in BTN]), ('12x12', PRINT['frame_12x12'], [tact_switch(p) for p in BTN])):
        ok(f'{k}: frame clears base, panel, walls, servo dots, speaker, screws, ESP32', max(vol(fr, m) for m in (base, panel, walls, servo, speaker, rods, esp)) < .01)
        ok(f'{k}: frame rests on all {len(PIL)} pillars', all(vol(fr.translate([0, 0, -.05]), pillar(p)) > .3 for p in PIL))
        ok(f'{k}: switches fit frame and panel', max(max(vol(s, fr), vol(s, panel), vol(s, base)) for s in sws) < .01)
        ok(f'{k}: a push has something under it at every switch', all(vol(s.translate([0, 0, -.1]), fr) > 1 for s in sws))
    for i, p in enumerate(BTN):
        c = PRINT['cap_submit' if i == 6 else 'cap_dot'].translate([*p, 0])
        for d in (0, 2, MX_TRAVEL):
            if vol(c.translate([0, 0, -d]), panel) > .001 or vol(c.translate([0, 0, -d]), mx_switch(p, d)[1]) > .001: ok(f'cap {i + 1} moves freely', False, f'{d} mm')
    ok('caps go through the panel holes at rest, half way and fully pressed', True, f'cap top {CAP_Z + 2:.1f} mm up, {CAP_Z + 2 - MX_TRAVEL:.1f} pressed')
    # 10 N = a hard 1 kg push
    p = (143, 84); ring = lambda P, a, b, z: (np.maximum(abs(P[:, 0] - p[0]), abs(P[:, 1] - p[1])) < b) & (np.maximum(abs(P[:, 0] - p[0]), abs(P[:, 1] - p[1])) > a) & (abs(P[:, 2] - z) < .7)
    before = max(panel_sag(q, []) for q in BTN)
    with ThreadPoolExecutor() as ex: s1, s2 = (j.result() for j in [ex.submit(frame_sag, PRINT['frame_keyboard'], lambda P: ring(P, 6.5, 8.2, PL)), ex.submit(frame_sag, PRINT['frame_12x12'], lambda P: ring(P, -1, 5, SEAT))])
    m0, m1 = max(panel_sag(q, []) for q in MOTOR_POS), max(panel_sag(q, POST) for q in MOTOR_POS)
    ok('button sinks far less than before', max(s1, s2) < before / 5, f'1 kg push: panel alone {before:.2f} mm, keyboard frame {s1:.3f}, 12x12 frame {s2:.3f}')
    ok('dot side stiffer with the posts', m1 < m0 / 2, f'1 kg push: {m0:.2f} -> {m1:.2f} mm')
    if bad: sys.exit('FAILED: ' + ', '.join(bad))
    return dict(before=before, mx=s1, tact=s2, m0=m0, m1=m1)

def main():
    res = checks(); OUT.mkdir(exist_ok=True); flip = ('cap_dot', 'cap_submit')
    for n, m in PRINT.items(): write_stl(OUT / f'{n}.stl', m.rotate([180, 0, 0]) if n in flip else m)
    b = lambda a, d: base64.b64encode(np.asarray(a, d).tobytes()).decode(); mesh = lambda m: (lambda v, t: dict(v=b(v, '<f4'), t=b(t, '<u4')))(*tri(m))
    sw = {'mx': mx_switch((0, 0))[0], 'stem': mx_switch((0, 0))[1], 'tact': tact_switch((0, 0))}
    load = lambda f: (lambda v, t: dict(v=b(v, '<f4'), t=b(t, '<u4')))(*read_stl(ROOT / 'enclosure' / f))
    data = dict(parts={**{n: mesh(m) for n, m in {**PRINT, **sw}.items()}, 'panel': load('top_panel.stl'), 'walls': load('case_walls.stl')}, btn=BTN, pil=PIL, post=POST, res=res, travel=MX_TRAVEL)
    page = ROOT / 'tools' / 'button_support_viewer.html'; cell = (ROOT / 'tools' / 'em_cell_viewer.html').read_text(encoding='utf-8')
    if page.exists():
        h = page.read_text(encoding='utf-8').replace('/*GEOM*/null', json.dumps(data)).replace('/*GEO*/', cell[cell.index('const bytes ='):cell.index('const scene =')])
        (ROOT / 'enclosure' / 'button_support_3d.html').write_text(h, encoding='utf-8')
    print('wrote', OUT)

if __name__ == '__main__':
    checks() if '--check' in sys.argv else main()
