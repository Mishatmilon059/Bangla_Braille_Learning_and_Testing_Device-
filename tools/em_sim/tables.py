"""Magnetic torque/force tables and cam inertia for physics.js -> data.json"""
import json, pathlib, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
HERE = pathlib.Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent))
from em_cell_magnetics import NEW, MU0, coil, h_loops, solve
GAPS, WIRE, OVER, Rcore = [3.2, 3.5, 3.8, 4.2], .234, .26, 39     # 34 SWG, sold in Dhaka

def one(gap):
    g = dict(NEW, chi=Rcore, NI=1, energy=True); h = .2
    def E(dz=0, dx=0): return solve(**dict(g, core_top=gap + dz, coil_top=NEW['coil_top'] + gap - 3.5 + dz, dx=dx))
    p, U, C = E(); a, b, c, d = E(h), E(-h), E(0, h), E(0, -h); r = np.radians(p); s = 2 * h * 1e-3
    return dict(Td=-np.gradient(U, r) * 1e3, Tc=-np.gradient(C, r) * 1e3, Fz=-(a[1] - b[1]) / s, Gz=-(a[2] - b[2]) / s,
                Fx=-(c[1] - d[1]) / s, Gx=-(c[2] - d[2]) / s)

def inductance(N):
    """air coil (Wheeler) + flux the rod adds through the winding"""
    ri, ro, l = NEW['coil_ri'], NEW['coil_ro'], NEW['coil_l']; q = lambda mm: mm / 25.4
    air = .8e-6 * q((ri + ro) / 2)**2 * N * N / (6 * q((ri + ro) / 2) + 9 * q(l) + 10 * q(ro - ri))
    n = 40; k = 1e-3; a = 2 * k; dz = 15 * k / n; zc = -3.5 * k - (np.arange(n) + .5) * dz; zi = -3.5 * k - np.arange(n + 1) * dz
    A = np.zeros((n, n))
    for j in range(n):
        for f, s in ((j, 1), (j + 1, -1)): d = zc - zi[f]; A[:, j] += s * .5 * (np.sign(d) - d / np.hypot(d, a))
    H = h_loops(1, np.linspace(ri, ro, 6) * k, -np.linspace(7.35, 16.35, 30) * k, np.c_[np.zeros(n), np.zeros(n), zc])[:, 2]
    M = np.linalg.inv(np.eye(n) / Rcore - A) @ H                   # per ampere-turn
    return air, MU0 * np.pi * a * a * N * N * (M * H).sum() * dz   # reciprocity

def cam_mass():
    import gen_em_cell as g
    v, t = g.tri(g.PARTS['cam']); a, b, c = (v[t[:, i]] * 1e-3 for i in range(3))
    vol = np.einsum('ij,ij->i', a, np.cross(b, c)) / 6; rho = 1180
    com = ((a + b + c) / 4 * vol[:, None]).sum(0) / vol.sum()
    sq = lambda i: ((a[:, i]**2 + b[:, i]**2 + c[:, i]**2 + (a + b + c)[:, i]**2) / 20 * vol).sum()
    mm = 7500 * np.pi * .002**2 * .002; mc = rho * vol.sum()
    I = rho * (sq(0) + sq(2)) + mm * (3 * .002**2 + .002**2) / 12
    head = g.COLLAR_BOT - (g.ZA + g.R + g.E + g.FLANGE_T)
    return dict(I=I, mCam=mc + mm, cx=com[0] * mc / (mc + mm), cz=com[2] * mc / (mc + mm), mPin=rho * g.PARTS['pin'].volume() * 1e-9,
                headroom=head, E=g.E, R=g.R, LOBE=g.LOBE, UP=g.PSI_UP, DN=g.PSI_DN)

if __name__ == '__main__':
    with ProcessPoolExecutor(4) as ex: t = list(ex.map(one, GAPS))
    N, R, _ = coil(NEW['coil_ri'], NEW['coil_ro'], NEW['coil_l'], WIRE, OVER, 5); air, rod = inductance(N)
    out = dict(gaps=GAPS, psi0=10, dpsi=5, Br=NEW['Br'], turns=N, Rcoil=R, L=air + rod, t=[{k: [round(float(x), 9) for x in v] for k, v in d.items()} for d in t], **cam_mass())
    (HERE / 'data.json').write_text(json.dumps({k: float(v) if isinstance(v, np.floating) else v for k, v in out.items()}))
    print({k: v for k, v in out.items() if k != 't'}, 'air', air, 'rod', rod)
