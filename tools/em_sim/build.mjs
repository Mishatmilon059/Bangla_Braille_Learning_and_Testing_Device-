// node tools/em_sim/build.mjs -> enclosure/em_dot_sim.html
// Rebuild first if the inputs changed:  python tools/gen_em_cell.py ; python tools/em_sim/tables.py ;
//   python -m ziglang c++ -target wasm32-freestanding -Os -nostdlib -Wl,--no-entry -Wl,--strip-all tools/em_sim/firmware_wasm.cpp -o tools/em_sim/firmware.wasm
import fs from 'fs';
const at = f => new URL(f, import.meta.url), rd = f => fs.readFileSync(at(f), 'utf8');
const cell = rd('../../enclosure/em_cell_3d.html'), g = JSON.parse(cell.match(/const D = (\{.*\});/)[1]);
g.parts = Object.fromEntries(['cam', 'magnet', 'pin', 'core', 'collar', 'upper', 'lower', 'coil'].map(k => [k, g.parts[k]]));
const geo = cell.slice(cell.indexOf('const bytes ='), cell.indexOf('const scene ='));
const put = { '/*PHYSICS*/': rd('physics.js'), '/*GEOM*/null': JSON.stringify(g), '/*TABLES*/null': rd('data.json'), '/*WASM*/': fs.readFileSync(at('firmware.wasm')).toString('base64'), '/*GEO*/': geo };
let h = rd('page.html'); for (const k in put) h = h.replace(k, () => put[k]);
fs.writeFileSync(at('../../enclosure/em_dot_sim.html'), h); console.log('enclosure/em_dot_sim.html', (h.length / 1024).toFixed(0) + ' kB');
