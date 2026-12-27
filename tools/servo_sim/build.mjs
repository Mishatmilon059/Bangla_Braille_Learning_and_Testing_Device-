// node tools/servo_sim/build.mjs -> enclosure/servo_dot_sim.html
// After changing the geometry:  python tools/gen_servo_cell.py
// After changing the firmware:  node tools/servo_sim/build.mjs ;
//   python -m ziglang c++ -target wasm32-freestanding -Os -nostdlib -Wl,--no-entry -Wl,--strip-all tools/servo_sim/firmware_wasm.cpp -o tools/servo_sim/firmware.wasm ;
//   node tools/servo_sim/build.mjs ; node tools/servo_sim/check.mjs
import fs from 'fs';
const at = f => new URL(f, import.meta.url), rd = f => fs.readFileSync(at(f), 'utf8');
const hw = rd('../../firmware/t12_ml_complete/hardware.h');
fs.writeFileSync(at('motors.inc'), hw.slice(hw.indexOf('static void motors_begin()'), hw.indexOf('static void motors_buzz_all')));
const cell = rd('../em_cell_viewer.html'), geo = cell.slice(cell.indexOf('const bytes ='), cell.indexOf('const scene ='));
const put = { '/*PHYSICS*/': rd('physics.js'), '/*GEOM*/null': rd('geom.json'), '/*WASM*/': fs.readFileSync(at('firmware.wasm')).toString('base64'), '/*GEO*/': geo };
let h = rd('page.html'); for (const k in put) h = h.replace(k, () => put[k]);
fs.writeFileSync(at('../../enclosure/servo_dot_sim.html'), h); console.log('enclosure/servo_dot_sim.html', (h.length / 1024).toFixed(0) + ' kB');
