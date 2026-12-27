// node tools/em_sim/check.mjs   Runs the compiled ESP32 firmware against the physics model.
import fs from 'fs'; import { Worker, isMainThread, workerData, parentPort } from 'worker_threads';
import { fileURLToPath } from 'url'; import './physics.js';
const at = f => new URL(f, import.meta.url), { Dot, Board } = globalThis.EM;
const T = JSON.parse(fs.readFileSync(at('data.json'))), mod = new WebAssembly.Module(fs.readFileSync(at('firmware.wasm')));
const board = (p, o) => { const b = new Board(T, p, o); b.fw = new WebAssembly.Instance(mod, { env: b.env }).exports; return b; };
const show = (b, m) => { b.fw.show(m); b.run(.06); return b.mask === m && b.low === (~m & 63); };
const six = f => Array.from({ length: 6 }, (_, i) => f(i));
// largest x in [0,hi] for which test(x) holds, six values per board run
const limit = (hi, test) => { let lo = 0; for (let k = 0; k < 3; k++) { const xs = six(i => lo + (hi - lo) * (i + 1) / 6), ok = test(xs); let n = 0; while (n < 6 && ok[n]) n++; const a = n ? xs[n - 1] : lo; hi = n < 6 ? xs[n] : hi; lo = a; } return lo; };
const up = xs => p => { const b = board(xs.map(p)); b.fw.show(63); b.run(.06); return six(i => b.mask >> i & 1); };
const down = xs => p => { const b = board(xs.map(p), { up: () => true }); b.fw.show(0); b.run(.06); return six(i => b.low >> i & 1); };
const jobs = {
  letters() {
    let prev = 0, bad = 0, peak = 0; const order = Array.from({ length: 64 }, (_, i) => i * 37 % 64);
    const b = board({}, { up: i => i % 2 }); b.fw.begin(); b.run(.06); const home = b.low === 63;
    for (const m of order) { if (!show(b, m)) bad++; peak = b.peak; }
    return [['firmware homes all six dots at power-up', home], ['all 64 dot patterns, one after another', !bad, `${64 - bad}/64`], ['coil current under the DRV8833 limit', peak < 1.5, `${peak.toFixed(2)} A of 1.5 A`]];
  },
  model() {
    // no friction, coil off, released past the middle: kinetic energy must equal the magnetic work
    const d = new Dot(T, { muB: 0, muP: 0 }); d.psi = 100 * Math.PI / 180; d.y = d.cam(); let W = 0;
    while (d.psi < 145 * Math.PI / 180) { const a = d.psi; d.step(1e-6, 0, 'off'); W += d.tq * (d.psi - a); }
    const KE = .5 * T.I * d.w ** 2, e = Math.abs(KE / W - 1);
    const run = dt => { const b = board({}, { dt }); let t = 0; b.fw.show(1); return [b.d[0].heat, b.mask & 1]; };
    const [h1] = run(2e-6), [h2] = run(1e-6), c = Math.abs(h1 / h2 - 1);
    const b = board({ V: 2.5 }); b.fw.show(63); b.run(.06);
    return [['energy is conserved', e < .01, `${(e * 100).toFixed(2)} % error`], ['half the time step gives the same answer', c < .01, `${(c * 100).toFixed(2)} % change`], ['model can fail: a 2.5 V supply must not raise a dot', b.mask === 0]];
  },
  limits() {
    const r = [['raises against a finger of up to', limit(30, x => up(x)(g => ({ finger: g }))), 'g'], ['lowers against a finger of up to', limit(120, x => down(x)(g => ({ finger: g }))), 'g'],
      ['raises with friction coefficient up to', limit(1.5, x => up(x)(m => ({ muB: m, muP: m }))), ''],
      ['raises down to a supply of', 5 - limit(3, x => up(x)(v => ({ V: 5 - v }))), 'V']];
    const hold = limit(2000, xs => { const b = board(xs.map(() => ({})), { up: () => true }); b.d.forEach((d, i) => d.p.finger = xs[i]); for (let i = 0; i < 6; i++) for (let s = 0; s < 25000; s++) b.d[i].step(2e-6, 0, 'off'); return b.d.map(d => d.psi < 32 * Math.PI / 180); });
    // stray field: must neither knock an idle raised dot over nor stop it moving (no friction help)
    const bias = limit(.1, xs => { const b = board(xs.map(v => ({ bias: v, muB: 0, muP: 0 })), { up: () => true }); b.run(.02); return b.d.map(d => d.up); });
    // speaker magnet: how far a stray field may twist the cam while the firmware still works it
    const work = limit(.1, xs => { const p = xs.map(v => ({ bias: v })), a = board(p); a.fw.show(63); a.run(.06); const c = board(xs.map(v => ({ bias: -v })), { up: () => true }); c.fw.show(0); c.run(.06); return six(i => a.mask >> i & c.low >> i & 1); });
    r.push(['raises and lowers with a stray magnetic torque up to', work, 'mN.m']);
    r.push(['raised dot stays up under a finger of', hold, 'g'], ['idle raised dot, no friction, survives a stray torque of', bias, 'mN.m']);
    return r.map(([n, v, u]) => [n, true, `${v < 1 ? v.toFixed(3) : v < 10 ? v.toFixed(1) : v.toFixed(0)} ${u}`]);
  },
  mc(seed) {
    let s = seed * 7919 + 1; const R = (a, b) => { s = (s * 48271) % 2147483647; return a + (b - a) * s / 2147483647; };
    let n = 0, ok = 0; const fails = [];
    while (n < 252) {
      const p = six(() => ({ V: R(4.6, 5.1), Br: R(1.1, 1.35), gap: R(3.2, 4.0), turns: Math.round(R(230, 265)), Rcoil: R(2.2, 2.65), muB: R(.15, .5), muP: R(.15, .5), bounce: R(.2, .6), stop: R(-2, 2), bias: R(-.01, .01) }));
      const b = board(p); b.fw.show(63); b.run(.06); const u = b.mask; b.fw.show(0); b.run(.06); const l = b.low;
      p.forEach((q, i) => { n++; (u >> i & 1) && (l >> i & 1) ? ok++ : fails.push([u >> i & 1, l >> i & 1, q]); });
    }
    return { n, ok, fails };
  },
};
if (!isMainThread) parentPort.postMessage(jobs[workerData.job](workerData.arg));
else {
  const go = (job, arg) => new Promise((res, rej) => new Worker(fileURLToPath(import.meta.url), { workerData: { job, arg } }).on('message', res).on('error', rej));
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8], mcs = [];
  const three = Promise.all(['letters', 'model', 'limits'].map(j => go(j)));
  const lane = async () => { while (seeds.length) mcs.push(await go('mc', seeds.shift())); };
  await Promise.all([lane(), lane(), lane()]); let bad = 0;
  for (const g of await three) for (const [n, ok, note] of g) { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${n}${note ? '  [' + note + ']' : ''}`); }
  const n = mcs.reduce((a, m) => a + m.n, 0), ok = mcs.reduce((a, m) => a + m.ok, 0), f = mcs.flatMap(m => m.fails);
  console.log(`  ${n} dots with random build errors: ${ok} work (${(100 * ok / n).toFixed(1)} %), ${f.filter(x => !x[0]).length} fail to rise, ${f.filter(x => !x[1]).length} fail to drop`);
  if (f.length) { const avg = k => f.reduce((a, x) => a + x[2][k], 0) / f.length; console.log('  average failing dot:', ['V', 'Br', 'gap', 'turns', 'Rcoil', 'muB', 'muP', 'stop', 'bias'].map(k => `${k} ${avg(k).toFixed(3)}`).join(', ')); }
  process.exit(bad ? 1 : 0);
}
