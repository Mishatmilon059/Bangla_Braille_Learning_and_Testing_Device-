// Round-trip tests for the Bangla Braille codec. Run: node tools/test_braille_codec.mjs
import { buildTable, freeChords, knownCollisions, CONSONANTS } from '../webapp/public/simulator/braille_codec.js';
import { runSelfTest } from '../webapp/public/simulator/selftest.js';

const r = runSelfTest();
let dup = 0;
const seen = new Map();
for (const c of CONSONANTS) {
  if (seen.has(c.cells[0])) { dup++; console.log('duplicate letter cell', c.ch, seen.get(c.cells[0])); }
  seen.set(c.cells[0], c.ch);
}

console.log(`round-trip checks: ${r.pass}/${r.total} passed, ${r.fail} failed, ${r.knownAmbiguous.length} known-ambiguous`);
for (const [g, v] of Object.entries(r.groups)) console.log(`  ${g}: ${v.pass} ok${v.fail ? `, ${v.fail} FAILED` : ''}`);
console.log('known-ambiguous (same cells, different text):', r.knownAmbiguous.join('  |  '));
for (const f of r.failures) console.log('  FAIL', f);
const { used, free } = freeChords();
console.log(`distinct cells used: ${used} / 63, spare chords: ${free.length}`);
console.log(`table rows: ${buildTable().length}`);
console.log('cells with two meanings in the standard:');
for (const c of knownCollisions()) console.log(`  cell ${c.cell}: ${c.a} vs ${c.b}`);
process.exit(r.fail || dup ? 1 : 0);
