// node tools/servo_sim/check.mjs   The tutor's own dot-by-dot routine, on simulated servos with fingers resting on the pins.
import fs from 'fs'; import './physics.js';
const at = f => new URL(f, import.meta.url), { Board } = globalThis.SD, M = JSON.parse(fs.readFileSync(at('geom.json')));
const mod = new WebAssembly.Module(fs.readFileSync(at('firmware.wasm')));
let bad = 0; const ok = (n, c, note = '') => { if (!c) bad++; console.log(`  ${c ? 'ok  ' : 'FAIL'} ${n}${note ? '  [' + note + ']' : ''}`); };
const board = (p, o) => { const b = new Board(M, p, o); b.fw = new WebAssembly.Instance(mod, { env: b.env }).exports; return b; };
// plays a pattern; returns the pushes felt, in order, and the most dots up at once
function play(b, mask, top = 1.8) {
  const up = Array(6).fill(false), felt = []; let most = 0, maxs = Array(6).fill(0), rise = [];
  b.watch = (y, t) => { y.forEach((h, i) => { maxs[i] = Math.max(maxs[i], h); if (!up[i] && h >= top) { up[i] = true; felt.push(i); rise.push(t); } if (up[i] && h < .1) up[i] = false; }); most = Math.max(most, y.filter(h => h > .1).length); };
  const t0 = b.t; b.fw.sequential(mask, 500, 500); b.watch = null;
  return { felt, most, maxs, flush: b.d.every(d => d.y < .1), first: rise[0] - t0 };
}
const want = m => [0, 1, 2, 3, 4, 5].filter(i => m >> i & 1), good = (r, m) => r.felt.join() === want(m).join() && r.most <= 1 && r.flush;
{ const b = board({}); b.fw.begin(); ok('all dots go flush at power-up', b.d.every(d => d.y < .01));
  let n = 0, first = 0; for (let m = 1; m < 64; m++) { const r = play(b, m); if (good(r, m)) n++; first = Math.max(first, r.first); }
  ok('63 patterns: right dots, right order, one at a time, 50 g finger', n === 63, `${n}/63`); ok('a push is complete soon after its signal', first < .25, `${(first * 1e3).toFixed(0)} ms`); ok('supply current', b.peak < 1.5, `peak ${b.peak.toFixed(2)} A`); }
{ const b = board({ dir: -1 }); b.fw.begin(); ok('also works with a servo that turns the other way', good(play(b, 63), 63)); }
{ let last = 0; for (let g = 250; g <= 20000; g *= 1.1) { const b = board({ finger: g, stall: .6 }); b.fw.begin(); if (!good(play(b, 1), 1)) break; last = g; } ok('pushes up against, with a servo of only half the rated torque', last > 500, `${(last / 1e3).toFixed(1)} kg, ignoring plastic strength`); }
{ const f = dt => { const b = board({ finger: 200 }, { dt }); b.fw.begin(); return play(b, 1).first; }; const a = f(1e-4), c = f(5e-5); ok('half the time step gives the same answer', Math.abs(a - c) <= .0051, `${(a * 1e3).toFixed(0)} / ${(c * 1e3).toFixed(0)} ms`); }
{ const b = board({ stall: .002 }); b.fw.begin(); ok('model can fail: a servo with almost no torque must not lift', !good(play(b, 63), 63)); }
{ let s = 7; const R = (a, b) => { s = (s * 48271) % 2147483647; return a + (b - a) * s / 2147483647; }; let n = 0, g = 0, low = 9;
  while (n < 1998) { const p = Array.from({ length: 6 }, () => ({ stall: R(.6, 1.8), speed: R(350, 650), V: R(4.5, 5.2), mu: R(.15, .6), finger: R(0, 200), zero: R(-8.6, 8.6), gain: R(.94, 1.06), dir: R(0, 1) < .5 ? -1 : 1 }));
    const b = board(p); b.fw.begin(); const r = play(b, 63); p.forEach((_, i) => { n++; low = Math.min(low, r.maxs[i]); if (r.felt.filter(k => k === i).length === 1 && b.d[i].y < .1) g++; }); }
  ok('random servos, friction, mounting errors, 0-200 g fingers', g === n, `${g}/${n} dots, least travel ${low.toFixed(2)} mm`); }
process.exit(bad ? 1 : 0);
