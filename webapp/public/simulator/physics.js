// Vibration crosstalk model for a 6-motor Braille device.
//
// This is a MODEL, not a measurement. It uses two textbook relations --
//   * mass-spring isolation:   T = sqrt(1+(2 z r)^2) / sqrt((1-r^2)^2+(2 z r)^2),  r = f/fn
//   * surface-wave spreading:  A(d) = (r0/d)^n * exp(-alpha (d - r0))
// -- with placeholder constants (DEFAULTS). The trend between layouts follows
// the physics; the absolute dB values must be replaced by accelerometer
// measurements on the built prototype (calibration steps in docs/DEVICE_DESIGN.md).

export const DEFAULTS = {
  f: 200,        // motor vibration frequency, Hz (coin ERM / LRA)
  fn: 40,        // mount natural frequency, Hz (soft pod); only used when isolated
  zeta: 0.1,     // mount damping ratio
  alpha: 0.010,  // shell attenuation, 1/mm (rigid ABS shell ~ 0.01; slotted/damped ~ 0.05)
  n: 0.5,        // geometric spreading exponent (0.5 = surface wave on a plate)
  r0: 5,         // motor pod radius, mm
  targetDb: -20, // design target: a neighbour must feel at most this much of the active motor
};

export function transmissibility(f, fn, zeta) {
  const r = f / fn;
  const a = 1 - r * r;
  const b = 2 * zeta * r;
  return Math.sqrt(1 + b * b) / Math.sqrt(a * a + b * b);
}

// Positions in mm. Dot numbering: 1,2,3 = left column top-down, 4,5,6 = right column.
export const LAYOUTS = {
  A: {
    key: 'A',
    name: 'A. 2x3 cell under one fingertip',
    W: 60, H: 60, isolated: false,
    motors: [[24, 18], [24, 30], [24, 42], [36, 18], [36, 30], [36, 42]],
    fingers: [{ x: 30, y: 30, r: 11 }],
    note: 'Classic Braille cell. Six coin motors cannot sit closer than about 12 mm, so they share one rigid board.',
  },
  B: {
    key: 'B',
    name: 'B. One motor per finger, rigid shell',
    W: 200, H: 70, isolated: false,
    motors: [[64, 35], [42, 35], [20, 35], [136, 35], [158, 35], [180, 35]],
    fingers: [64, 42, 20, 136, 158, 180].map((x) => ({ x, y: 35, r: 9 })),
    note: 'Dots 1-3 under the left index/middle/ring, 4-6 under the right. Same fingers as the keys.',
  },
  C: {
    key: 'C',
    name: 'C. One motor per finger, isolated pods',
    W: 200, H: 70, isolated: true,
    motors: [[64, 35], [42, 35], [20, 35], [136, 35], [158, 35], [180, 35]],
    fingers: [64, 42, 20, 136, 158, 180].map((x) => ({ x, y: 35, r: 9 })),
    note: 'Layout B with each motor and key in its own soft-mounted pod. Recommended.',
  },
};

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function spread(d, p) {
  const dd = Math.max(d, p.r0);
  return Math.pow(p.r0 / dd, p.n) * Math.exp(-p.alpha * (dd - p.r0));
}

/** Amplitude of motor i felt at the finger over motor j, relative to the finger over i. */
export function leak(layout, p, i, j) {
  if (i === j) return 1;
  const T = layout.isolated ? transmissibility(p.f, p.fn, p.zeta) : 1;
  return T * spread(dist(layout.motors[i], layout.motors[j]), p);
}

const db = (x) => 20 * Math.log10(Math.max(x, 1e-6));

/** 6x6 matrix of leakage in dB (row = driven motor, column = felt at). */
export function xtMatrix(layout, p) {
  return layout.motors.map((_, i) => layout.motors.map((__, j) => (i === j ? 0 : db(leak(layout, p, i, j)))));
}

export function summary(layout, p) {
  const mx = xtMatrix(layout, p);
  let worst = -Infinity, wi = 0, wj = 0;
  let worstSameHand = -Infinity, worstCrossHand = -Infinity;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) {
    if (i === j) continue;
    const v = mx[i][j];
    if (v > worst) { worst = v; wi = i; wj = j; }
    const sameHand = (i < 3) === (j < 3);
    if (sameHand) worstSameHand = Math.max(worstSameHand, v); else worstCrossHand = Math.max(worstCrossHand, v);
  }
  const T = layout.isolated ? transmissibility(p.f, p.fn, p.zeta) : 1;
  return {
    worst, wi, wj, worstSameHand, worstCrossHand, T,
    isolationDb: db(T),
    pass: worst <= p.targetDb,
    margin: p.targetDb - worst,
  };
}

/** For an active dot pattern: leakage (dB, RMS over active motors) felt at each quiet finger. */
export function ghostLevels(layout, p, activeMask) {
  const out = [];
  for (let j = 0; j < 6; j++) {
    if (activeMask & (1 << j)) { out.push(null); continue; }
    let s = 0;
    for (let i = 0; i < 6; i++) if (activeMask & (1 << i)) s += leak(layout, p, i, j) ** 2;
    out.push(activeMask ? db(Math.sqrt(s)) : -Infinity);
  }
  return out;
}

/** Amplitude field over the device surface (pods excluded) for a heat map. */
export function field(layout, p, activeMask, step = 2) {
  const cols = Math.ceil(layout.W / step), rows = Math.ceil(layout.H / step);
  const data = new Float32Array(cols * rows);
  const T = layout.isolated ? transmissibility(p.f, p.fn, p.zeta) : 1;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const pt = [x * step + step / 2, y * step + step / 2];
    let s = 0;
    for (let i = 0; i < 6; i++) if (activeMask & (1 << i)) s += (T * spread(dist(pt, layout.motors[i]), p)) ** 2;
    data[y * cols + x] = Math.sqrt(s);
  }
  return { data, cols, rows, step };
}

/** Distance from one motor at which its shell amplitude falls to the target level. */
export function localizationRadius(layout, p) {
  const T = layout.isolated ? transmissibility(p.f, p.fn, p.zeta) : 1;
  const target = Math.pow(10, p.targetDb / 20);
  for (let d = p.r0; d < 400; d += 0.5) if (T * spread(d, p) <= target) return d;
  return Infinity;
}
