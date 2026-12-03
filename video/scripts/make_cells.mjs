// Builds src/cells.json from the simulator's codec, so the video shows exactly what the device would type.
import { writeFileSync } from 'node:fs';
import { encode, decode, normalize, keyStats } from '../../webapp/public/simulator/braille_codec.js';

const TEXT = 'আমার সোনার বাংলা, আমি তোমায় ভালোবাসি';
const { cells, unsupported } = encode(TEXT);
if (unsupported.length) throw new Error('unsupported characters: ' + unsupported.join(''));
const full = decode(cells).text;
if (full !== normalize(TEXT)) throw new Error('round trip mismatch: ' + full);

const steps = cells.map((mask, i) => ({ mask, text: decode(cells.slice(0, i + 1)).text }));
writeFileSync(new URL('../src/cells.json', import.meta.url), JSON.stringify({ text: full, steps, stats: keyStats(cells) }, null, 1));
console.log(`cells.json: ${cells.length} cells, text "${full}"`);
