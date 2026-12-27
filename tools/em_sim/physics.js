// ESP32 pins -> DRV8833 -> coil current -> magnet torque -> cam -> pin.
// Runs in node (check.mjs) and in the browser page. SI units inside.
(function (root) {
const G = 9.81, rad = Math.PI / 180;
// What one physical dot is like. Tolerances are varied in check.mjs.
const NOMINAL = {
  V: 5, Vdiode: .8, Rds: .36, turns: 254, Rcoil: 2.4,
  gap: 3.5, Br: 1.3,          // mm axis-to-core; magnet remanence
  muB: .3, muP: .3, rB: 1.3,  // friction in the axle bearings and under the pin; axle radius mm
  bounce: .4, stop: 0,        // restitution at the stops; stop angle error, deg
  bias: 0,                    // stray torque from neighbours / speaker, mN.m
  finger: 0,                  // weight pressing on the pin, grams
};
function lerpT(T, gap) {      // tables for this axis-to-core gap
  const g = T.gaps; let i = 0; while (i < g.length - 2 && gap > g[i + 1]) i++;
  const f = (gap - g[i]) / (g[i + 1] - g[i]), o = {};
  for (const k in T.t[0]) o[k] = T.t[i][k].map((v, j) => v + f * (T.t[i + 1][k][j] - v));
  return o;
}
class Dot {
  constructor(T, p = {}, up = false) {
    this.T = T; this.p = p = { ...NOMINAL, ...p }; this.k = lerpT(T, p.gap);
    const b = p.Br / T.Br; this.kd = b * b; this.kc = b * p.turns;
    this.L = T.L * (p.turns / T.turns) ** 2;
    this.lo = (T.UP + p.stop) * rad; this.hi = (T.DN + p.stop) * rad;
    this.psi = up ? this.lo : this.hi; this.w = 0; this.i = 0;
    this.y = this.cam(); this.v = 0; this.t = 0; this.heat = 0;
  }
  cam() { return (this.T.R + this.T.E * Math.cos(this.psi + this.T.LOBE * rad)) * 1e-3; }
  get lift() { return this.y * 1e3 - this.T.R - this.T.E * Math.cos((this.T.DN + this.T.LOBE) * rad); }
  at(a) { const x = (this.psi / rad - this.T.psi0) / this.T.dpsi, j = Math.max(0, Math.min(a.length - 2, Math.floor(x))); return a[j] + (x - j) * (a[j + 1] - a[j]); }
  // u: fraction of the step the bridge drives, sign = direction; mode: how it idles otherwise
  step(dt, u, mode) {
    const p = this.p, T = this.T, k = this.k;
    // --- electrical
    const kt = this.at(k.Tc) * 1e-3 * this.kc, i = this.i, s = Math.sign(i);
    const drive = u ? Math.sign(u) * p.V - i * p.Rds : 0;
    const idle = mode === 'brake' ? -i * p.Rds : s ? -s * (p.V + 2 * p.Vdiode) : 0;   // off: body diodes
    const f = Math.abs(u), R = p.Rcoil;
    let ni = i + dt / this.L * (f * drive + (1 - f) * idle - i * R - kt * this.w);
    if (mode !== 'brake' && f === 0 && ni * i <= 0) ni = 0;                          // diodes block reversal
    this.i = ni; this.heat += ni * ni * R * dt;
    // --- pin: free body resting on the cam, stopped above by the collar
    const a = this.psi + T.LOBE * rad, camY = this.cam(), dh = -T.E * 1e-3 * Math.sin(a);
    const pen = camY - this.y, load = p.finger * 1e-3 * G;
    const N = pen > 0 ? Math.max(0, 2e4 * pen + 1.2 * (dh * this.w - this.v)) : 0;
    const top = this.y - (T.R + T.E) * 1e-3 - T.headroom * 1e-3;
    const C = top > 0 ? Math.max(0, 2e4 * top + 1.2 * this.v) : 0;
    this.v += dt * ((N - C - load) / T.mPin - G); this.y += dt * this.v;
    // --- cam
    const At = ni * this.kc, Fz = this.at(k.Fz) * this.kd + this.at(k.Gz) * At - N - T.mCam * G;
    const Fx = this.at(k.Fx) * this.kd + this.at(k.Gx) * At;
    const tq = kt * ni + this.at(k.Td) * 1e-3 * this.kd + p.bias * 1e-3 - N * dh
             + T.mCam * G * (T.cx * Math.cos(this.psi) + T.cz * Math.sin(this.psi));
    const fr = p.muB * p.rB * 1e-3 * Math.hypot(Fz, Fx) + p.muP * N * camY;
    this.tq = tq; this.fr = fr;
    let w = this.w + dt * tq / T.I; const df = dt * fr / T.I;
    w = Math.abs(w) <= df ? 0 : w - Math.sign(w) * df;                                // Coulomb friction, sticks
    this.psi += dt * w;
    for (const [lim, sg] of [[this.lo, -1], [this.hi, 1]]) if ((this.psi - lim) * sg > 0) {
      this.psi = lim; if (w * sg > 0) w = w * sg < 3 ? 0 : -p.bounce * w;
    }
    this.w = w; this.t += dt;
  }
  // at rest AND nothing is able to move it: held by friction or pressed into a stop
  get held() { return Math.abs(this.tq) <= this.fr || (this.psi <= this.lo && this.tq < 0) || (this.psi >= this.hi && this.tq > 0); }
  get up() { return this.psi < this.lo + 3 * rad && this.lift > 1.2; }       // past top-dead-centre: a finger cannot push it down
  get down() { return this.lift < .15; }
  get settled() { return this.held && this.i === 0 && this.w === 0 && Math.abs(this.v) < .003 && Math.abs(this.y - this.cam()) < 2e-5; }
}
// Board: takes Arduino calls from the firmware, steps the six dots on delay().
class Board {
  constructor(T, params = [], opt = {}) {
    this.d = Array.from({ length: 6 }, (_, i) => new Dot(T, Array.isArray(params) ? params[i] : params, opt.up && opt.up(i)));
    this.pin = {}; this.awake = {}; this.t = 0; this.dt = opt.dt || 2e-6; this.rec = opt.record ? [] : null; this.every = opt.every || 2.5e-4;
    this.next = 0; this.peak = 0;
    const self = this;
    this.env = {
      pinMode() {}, ledcAttach(p) { self.pin[p] = 0; },
      digitalWrite(p, v) { if (v && !self.pin[p]) self.awake[p] = self.t; self.pin[p] = v ? 1 : 0; },
      ledcWrite(p, d) { self.pin[p] = d >= 1023 ? 1 : d / 1024; },
      delay(ms) { self.run(ms * 1e-3); },
    };
  }
  bridge(i) {                                    // DRV8833 truth table for dot i -> [drive, idle mode]
    const slp = [21, 22, 4][i >> 1], g = p => this.pin[p] || 0;
    if (!g(slp) || this.t - this.awake[slp] < 1e-3) return [0, 'off'];
    const a = g(i & 1 ? 15 : 13), b = g(2);      // b is never PWMed
    return b ? [-(1 - a), 'brake'] : [a, 'off'];
  }
  run(T) {
    const n = Math.round(T / this.dt), br = this.d.map(() => [0, 'off']); let chk = 0;
    for (let s = 0; s < n; s++) {
      if (chk-- <= 0) { for (let i = 0; i < 6; i++) br[i] = this.bridge(i); chk = Math.round(1e-4 / this.dt); }
      for (let i = 0; i < 6; i++) { const d = this.d[i], b = br[i]; if (b[0] || b[1] === 'brake' || !d.settled) d.step(this.dt, b[0], b[1]); if (Math.abs(d.i) > this.peak) this.peak = Math.abs(d.i); }
      this.t += this.dt;
      if (this.rec && this.t >= this.next) {
        this.next += this.every;
        this.rec.push({ t: this.t, pin: [21, 22, 4, 13, 15, 2].map(p => this.pin[p] || 0), psi: this.d.map(d => d.psi / rad), y: this.d.map(d => d.lift), i: this.d.map(d => d.i) });
      }
    }
  }
  get mask() { return this.d.reduce((m, d, i) => m | (d.up && d.settled ? 1 << i : 0), 0); }
  get low() { return this.d.reduce((m, d, i) => m | (d.down && d.settled ? 1 << i : 0), 0); }
}
root.EM = { Dot, Board, NOMINAL };
})(typeof globalThis !== 'undefined' ? globalThis : window);
