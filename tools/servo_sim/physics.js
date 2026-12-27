// ESP32 servo pulses -> SG90 -> ring cam -> pin -> finger. Used by node and the page.
(function (root) {
const PINS = [21, 13, 22, 2, 15, 4], G = 9.81;
const NOMINAL = {
  stall: 1.2, speed: 600,   // kgf.cm and deg/s at 4.8 V: the weaker of the published SG90 figures
  V: 5, mu: .3, finger: 50, // supply, friction, weight resting on the pin in grams
  zero: 0, gain: 1, dir: 1, // cam mounted off by zero deg; pulse-to-angle error; which way the servo turns
};
class Dot {
  constructor(M, p) { this.M = M; this.p = { ...NOMINAL, ...p }; this.a = -30 * this.p.dir + this.p.zero; this.w = 0; this.goal = null; this.amp = 0; }
  prof(t) { const { DWELL: D, RAMP: R, LIFT: L } = this.M; t = ((t % 180) + 180) % 180; return t < D / 2 || t >= 180 - D / 2 ? 0 : t < D / 2 + R ? L * (t - D / 2) / R : t < 1.5 * D + R ? L : L * (180 - D / 2 - t) / R; }
  get y() { let h = 0; for (let k = -2; k <= 2; k++) h = Math.max(h, this.prof(this.a + k * this.M.FOOT_A / 2)); return h; }
  frame(us) { this.goal = us ? this.p.dir * (us - 1025) / 950 * 90 * this.p.gain + this.p.zero : null; }      // once per 20 ms pulse
  step(dt) {
    const p = this.p, M = this.M, Ts = p.stall * .0980665 * p.V / 4.8, w0 = p.speed * p.V / 4.8;
    let e = this.goal === null ? 0 : this.goal - this.a; if (Math.abs(e) < 1) e = 0;
    const u = Math.max(-1, Math.min(1, e / 8)), drive = u * Ts; this.amp = this.goal === null ? 0 : .01 + .65 * Math.abs(u - this.w / w0);
    // load of the cam: slope pushes back, friction opposes motion
    const h = .25, s = (this.prof(this.a + h) - this.prof(this.a - h)) / (2 * h * Math.PI / 180) / M.FOOT_R;      // rise per arc length
    const N = (p.finger * 1e-3 + M.pinMass) * G, r = M.FOOT_R * 1e-3, slope = -N * r * s, fr = N * r * p.mu * (1 + s * s) / Math.max(.2, 1 - p.mu * Math.abs(s));
    // J in N.m per deg/s2: 15 ms to reach speed at the nominal torque
    const gear = .05 * Ts, J = 2.9e-6, tq = drive - Ts * this.w / w0 + slope; this.load = Math.abs(slope) + fr;
    let w = this.w + dt * tq / J; const df = dt * (fr + gear) / J; w = Math.abs(w) <= df ? 0 : w - Math.sign(w) * df;
    this.w = w; this.a += w * dt;
  }
}
class Board {
  constructor(M, params, opt = {}) {
    this.d = PINS.map((_, i) => new Dot(M, Array.isArray(params) ? params[i] : params)); this.us = PINS.map(() => 0);
    this.t = 0; this.n = 0; this.dt = opt.dt || 1e-4; this.rec = opt.record ? [] : null; this.peak = 0; this.events = [];
    const self = this;
    this.env = {
      pinMode() {}, digitalWrite() {}, ledcAttach(p, hz, bits) { if (hz !== 50 || bits !== 14) throw Error('servo PWM must be 50 Hz, 14 bit'); },
      ledcWrite(p, d) { self.us[PINS.indexOf(p)] = d / 16384 * 20000; }, millis() { return Math.round(self.t * 1e3); }, delay(ms) { self.run(ms * 1e-3); },
    };
  }
  run(T) {
    const per = Math.round(.02 / this.dt), rc = Math.round(.005 / this.dt);
    for (let s = Math.round(T / this.dt); s--;) {
      if (this.n % per === 0) this.d.forEach((d, i) => d.frame(this.us[i]));
      let A = 0; for (const d of this.d) { if (d.goal !== null || d.w) d.step(this.dt); else d.amp = 0; A += d.amp; }
      if (A > this.peak) this.peak = A; this.n++; this.t = this.n * this.dt;
      if (this.n % rc === 0) { const y = this.d.map(d => d.y); if (this.rec) this.rec.push({ t: this.t, us: [...this.us], a: this.d.map(d => d.a), y, A }); if (this.watch) this.watch(y, this.t); }
    }
  }
}
root.SD = { Board, Dot, NOMINAL, PINS };
})(typeof globalThis !== 'undefined' ? globalThis : window);
