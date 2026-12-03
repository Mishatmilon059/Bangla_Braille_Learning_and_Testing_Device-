// Builds src/tutor.json (cells of the two demo words) from the simulator codec.
import { writeFileSync } from 'node:fs';
import { encode, decode, normalize } from '../../webapp/public/simulator/braille_codec.js';

const WORDS = { learn: 'আমার', test: 'ভালো' };
const out = {};
for (const [k, w] of Object.entries(WORDS)) {
  const { cells, unsupported } = encode(w);
  if (unsupported.length) throw new Error('unsupported: ' + unsupported.join(''));
  if (decode(cells).text !== normalize(w)) throw new Error('round trip mismatch for ' + w);
  out[k] = { word: w, steps: cells.map((mask, i) => ({ mask, text: decode(cells.slice(0, i + 1)).text })) };
}
writeFileSync(new URL('../src/tutor.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(Object.entries(out).map(([k, v]) => `${k}: ${v.word} (${v.steps.length} cells)`).join(', '));
