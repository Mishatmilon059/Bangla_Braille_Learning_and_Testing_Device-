"""Magnetic sizing estimate for the electromechanical dot (enclosure/em_cell).

A permanent magnet on the cam axis sits above a cored coil. Two torques matter:
  detent : magnet attracted to the unpowered core. Holds the dot in either state.
  coil   : what the 50 ms pulse adds. Must beat detent + load over the whole swing.
Magnetostatic estimate (core split into slices, linear permeability), NOT a
measurement. psi = magnet angle from vertical; the stops limit it to 30..150 deg.
"""
import numpy as np
MU0 = 4e-7 * np.pi

def disc_pts(r, nr=4, na=12):
    p = [((i + .5) / nr * r, 2 * np.pi * (j + .5 * (i % 2)) / na, (2 * i + 1) / nr**2 / na)
         for i in range(nr) for j in range(na)]
    a = np.array(p); return np.c_[a[:, 0] * np.cos(a[:, 1]), a[:, 0] * np.sin(a[:, 1])], a[:, 2]

def h_charges(q, src, obs):
    d = obs[:, None] - src[None]; r = np.linalg.norm(d, axis=2)
    return (q[None, :, None] * d / r[..., None]**3).sum(1) / (4 * np.pi)

def h_loops(NI, radii, zs, obs, nseg=32):
    a = 2 * np.pi * (np.arange(nseg) + .5) / nseg; H = np.zeros_like(obs)
    for R in radii:
        for z in zs:
            p = np.c_[R * np.cos(a), R * np.sin(a), np.full(nseg, z)]
            dl = np.c_[-np.sin(a), np.cos(a), np.zeros(nseg)] * R * 2 * np.pi / nseg
            d = obs[:, None] - p[None]; r = np.linalg.norm(d, axis=2)
            H += (np.cross(dl[None], d) / r[..., None]**3).sum(1)
    return H * NI / (len(radii) * len(zs)) / (4 * np.pi)

def solve(mag_d, mag_t, Br, core_d, core_top, core_l, chi, coil_ri, coil_ro, coil_top, coil_l, NI, n=24, dx=0, energy=False):
    """mm in, mN.m out. Heights are distances below the cam axis."""
    k = 1e-3; a = core_d / 2 * k; L = core_l * k; dz = L / n
    zc = -core_top * k - (np.arange(n) + .5) * dz; zi = -core_top * k - np.arange(n + 1) * dz
    A = np.zeros((n, n))                       # axial self-field of the rod's end charges
    for j in range(n):
        for f, s in ((j, 1), (j + 1, -1)):
            d = zc - zi[f]; A[:, j] += s * .5 * (np.sign(d) - d / np.hypot(d, a))
    S = np.linalg.inv(np.eye(n) / chi - A)
    xy, w = disc_pts(a, 3, 8); V = np.pi * a * a * dz; chit = chi / (1 + chi / 2)
    core = np.array([[x, y, z] for z in zc for x, y in xy])
    M = Br / MU0; mr = mag_d / 2 * k; h = mag_t / 2 * k; mxy, mw = disc_pts(mr)
    # coil + core field sampled in the magnet
    rad = np.linspace(coil_ri, coil_ro, 6) * k; zz = -np.linspace(coil_top, coil_top + coil_l, 14) * k
    Mc = S @ h_loops(NI, rad, zz, np.c_[np.zeros(n), np.zeros(n), zc])[:, 2]
    qs = np.concatenate([[Mc[0]], np.diff(Mc), [-Mc[-1]]])
    csrc = np.array([[x, y, z] for z in zi for x, y in xy]); cq = np.repeat(qs, len(w)) * np.tile(w, n + 1) * np.pi * a * a
    psi = np.radians(np.arange(10, 171, 5)); Ud, Uc = [], []
    for t in psi:
        ax = np.array([np.sin(t), 0, np.cos(t)]); e1 = np.array([np.cos(t), 0, -np.sin(t)]); e2 = np.array([0, 1., 0]); o = np.array([dx * k, 0, 0])
        face = o + mxy[:, :1] * e1 + mxy[:, 1:] * e2
        q = M * mw * np.pi * mr**2
        H = h_charges(np.r_[q, -q], np.r_[face + h * ax, face - h * ax], core).reshape(n, -1, 3)
        Hm = (H * w[None, :, None]).sum(1); Mz = S @ Hm[:, 2]
        tr = (chit * (H[..., 0]**2 + H[..., 1]**2) * w).sum()
        Ud.append(-.5 * MU0 * V * (Mz @ Hm[:, 2] + tr))
        pts = np.concatenate([face + s * h * ax for s in (-.67, 0, .67)])
        Hc = h_charges(cq, csrc, pts) + h_loops(NI, rad, zz, pts)
        Uc.append(-MU0 * M * np.pi * mr**2 * 2 * h * ((Hc @ ax) * np.tile(mw, 3)).sum() / 3)
    if energy: return np.degrees(psi), np.array(Ud), np.array(Uc)
    return np.degrees(psi), -np.gradient(Ud, psi) * 1e3, -np.gradient(Uc, psi) * 1e3

def coil(ri, ro, l, wire, over, V):
    N = int(.85 * (ro - ri) * l / over**2); length = N * np.pi * (ri + ro) * 1e-3
    R = 1.72e-8 * length / (np.pi * (wire * .5e-3)**2); return N, R, V / R

# final geometry, from tools/gen_em_cell.py
NEW = dict(mag_d=4, mag_t=2, Br=1.3, core_d=4, core_top=3.5, core_l=15, coil_ri=2.65, coil_ro=4.9, coil_top=7.35, coil_l=9.0)
if __name__ == '__main__':
    # sanity: the author of the original reports about 1 W at 5-6 V
    N, R, I = coil(.5, 1.25, 4, .05, .06, 6); print(f'original coil: {R:.0f} ohm, {6*I:.2f} W at 6 V')
    for V, chi, Br in ((5, 39, 1.3), (4.5, 39, 1.17)):      # nominal; then driver drop + weaker N35 magnet
        N, R, I = coil(NEW['coil_ri'], NEW['coil_ro'], NEW['coil_l'], .15, .17, V)
        p, Td, Tc = solve(NI=N * I, chi=chi, **dict(NEW, Br=Br))
        m = (p >= 30) & (p <= 150); r = np.radians(p[m] - 35)
        net = abs(Tc[m]) - abs(Td[m])
        weight = 9.81 * .3e-3 * (1.05 * np.sin(np.maximum(r, 0)) + .3 * 3.9)    # 0.3 g pin, friction 0.3
        grams = (net / (1.05 * np.sin(np.maximum(r, 0)) + .3 * 3.9)) / 9.81e-3
        print(f'{V} V, Br {Br}: {N} turns {R:.1f} ohm {I*1e3:.0f} mA {V*I:.1f} W | hold {min(abs(Td[m][0]), abs(Td[m][-1])):.3f} mN.m | '
              f'pulse surplus min {net.min():.3f} vs pin weight+friction {weight.max():.3f} mN.m ({(net/weight).min():.0f}x) | lifts {grams.min():.0f} g at worst angle, {grams.max():.0f} g at best')
        print(f'  heat of one 50 ms pulse {V*I*50:.0f} mJ, copper rise about {V*I*.05/(N*np.pi*(NEW["coil_ri"]+NEW["coil_ro"])*1e-3*np.pi*(.075e-3)**2*8960*385):.2f} K')
