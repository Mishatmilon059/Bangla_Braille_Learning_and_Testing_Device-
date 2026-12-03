// Bangla Braille full-text codec. One table drives encode, decode, the
// simulator UI and the tests, so a pattern is never defined twice.
//
// Every entry carries a verification status -- see STATUS. Nothing here is
// presented as verified unless a source was actually read.

export const STATUS = {
  V2: 'verified-2',   // project's image-verified map AND Wikipedia "Bengali Braille"
  V1: 'verified-1',   // Wikipedia "Bengali Braille" only
  RULE: 'rule',       // Bharati Braille (India) rule; not confirmed for Bangladesh
  PROP: 'proposed',   // no source found; design proposal
};

export const STATUS_LABEL = {
  [STATUS.V2]: 'Verified (2 sources)',
  [STATUS.V1]: 'Verified (1 source)',
  [STATUS.RULE]: 'Rule from Bharati; Bangladesh unconfirmed',
  [STATUS.PROP]: 'Proposed, unverified',
};

/** "1246" -> bitmask (bit d-1 = dot d, same order as Unicode Braille patterns). */
export const m = (dots) => [...dots].reduce((a, c) => a | (1 << (Number(c) - 1)), 0);
export const maskToDots = (mask) => [1, 2, 3, 4, 5, 6].filter((d) => mask & (1 << (d - 1)));
export const maskToGlyph = (mask) => String.fromCharCode(0x2800 + mask);
export const popcount = (x) => { let c = 0; while (x) { c += x & 1; x >>= 1; } return c; };

export const SPACE = 0;
export const ENTER = -1;
export const HASANTA = m('4');
export const NUMBER_SIGN = m('3456');
const SEP_A = m('1'); // independent-vowel separator after a consonant (Bharati rule)

// ---------------------------------------------------------------- tables --

const PRE_RRA = 'ড়', PRE_RHA = 'ঢ়', PRE_YYA = 'য়'; // ড় ঢ় য়

export const VOWELS = [
  { ch: 'অ', matra: '',  cells: [m('1')] },
  { ch: 'আ', matra: 'া', cells: [m('345')] },
  { ch: 'ই', matra: 'ি', cells: [m('24')] },
  { ch: 'ঈ', matra: 'ী', cells: [m('35')] },
  { ch: 'উ', matra: 'ু', cells: [m('136')] },
  { ch: 'ঊ', matra: 'ূ', cells: [m('1256')] },
  { ch: 'ঋ', matra: 'ৃ', cells: [m('5'), m('1235')] },
  { ch: 'এ', matra: 'ে', cells: [m('15')] },
  { ch: 'ঐ', matra: 'ৈ', cells: [m('34')] },
  { ch: 'ও', matra: 'ো', cells: [m('135')] },
  { ch: 'ঔ', matra: 'ৌ', cells: [m('246')] },
];

const CONS_RAW = [
  ['ক', '13'], ['খ', '1346'], ['গ', '1245'], ['ঘ', '126'], ['ঙ', '346'],
  ['চ', '14'], ['ছ', '16'], ['জ', '245'], ['ঝ', '1356'], ['ঞ', '25'],
  ['ট', '23456'], ['ঠ', '2456'], ['ড', '1246'], ['ঢ', '123456'], ['ণ', '3456'],
  ['ত', '2345'], ['থ', '1456'], ['দ', '145'], ['ধ', '2346'], ['ন', '1345'],
  ['প', '1234'], ['ফ', '235'], ['ব', '12'], ['ভ', '1236'], ['ম', '134'],
  ['য', '13456'], ['র', '1235'], ['ল', '123'],
  ['শ', '146'], ['ষ', '12346'], ['স', '234'], ['হ', '125'],
  [PRE_RRA, '12456'], [PRE_RHA, '12356'], [PRE_YYA, '26'],
  ['ক্ষ', '12345'], ['জ্ঞ', '156'],
];
export const CONSONANTS = CONS_RAW.map(([ch, d]) => ({ ch, cells: [m(d)] }));
// ৎ is a two-cell letter: dot-5 prefix + the ত cell (Bangladesh row).
export const KHANDA_TA = { ch: 'ৎ', cells: [m('5'), m('2345')] };

export const CODAS = [
  { ch: 'ং', cells: [m('56')] },
  { ch: 'ঃ', cells: [m('6')] },
  { ch: 'ঁ', cells: [m('3')] },
];

export const DIGITS = '০১২৩৪৫৬৭৮৯';
export const DIGIT_CELLS = ['245', '1', '12', '14', '145', '15', '124', '1245', '125', '24'].map(m);

// Punctuation: [char, cells]. Group A/B cells from Wikipedia "Bengali Braille";
// the printed row there has one more cell than characters, so the pairing of
// dash/hyphen is the least certain. Parentheses are NOT on that page.
export const PUNCT = [
  [',', [m('2')]], [';', [m('23')]], [':', [m('25')]], ['?', [m('236')]],
  ['!', [m('235')]], ['।', [m('256')]], ['-', [m('36')]], ['/', [m('456'), m('34')]],
  ['‘', [m('6'), m('236')]], ['’', [m('356'), m('3')]],
  ['“', [m('236')]], ['”', [m('356')]],
  ['[', [m('6'), m('2356')]], [']', [m('2356'), m('3')]],
  ['(', [m('5'), m('126')]], [')', [m('5'), m('345')]],
];
const PUNCT_STATUS = { '(': STATUS.PROP, ')': STATUS.PROP };

/** Flat table for display: one row per symbol with its verification status. */
export function buildTable() {
  const rows = [];
  const base50 = new Set('অআইঈউঊঋএঐওঔকখগঘঙচছজঝঞটঠডঢণতথদধনপফবভমযরলশষসহ'.split('').concat(
    [PRE_RRA, PRE_RHA, PRE_YYA, 'ৎ', 'ং', 'ঃ', 'ঁ']));
  for (const v of VOWELS) {
    rows.push({ ch: v.ch, name: 'স্বরবর্ণ', group: 'Vowel', cells: v.cells, status: STATUS.V2 });
    if (v.matra) {
      rows.push({
        ch: v.matra, name: 'কার-চিহ্ন (' + v.ch + ')', group: 'Vowel sign (kar)',
        cells: v.cells, status: STATUS.RULE,
        note: 'Bharati: vowel sign = the full vowel cell written after the consonant',
      });
    }
  }
  for (const c of CONSONANTS) {
    const special = c.ch.length > 1;
    rows.push({
      ch: c.ch, name: special ? 'যুক্তাক্ষর (এক cell)' : 'ব্যঞ্জনবর্ণ',
      group: special ? 'Conjunct cell' : 'Consonant', cells: c.cells,
      status: special || base50.has(c.ch) ? STATUS.V2 : STATUS.V1,
    });
  }
  rows.push({ ch: 'ৎ', name: 'খণ্ড ত (দুই cell)', group: 'Consonant', cells: KHANDA_TA.cells, status: STATUS.V2 });
  for (const c of CODAS) rows.push({ ch: c.ch, name: 'চিহ্ন', group: 'Sign', cells: c.cells, status: STATUS.V2 });
  rows.push({
    ch: '্', name: 'হসন্ত', group: 'Sign', cells: [HASANTA], status: STATUS.V1,
    note: 'Cell verified. Placement (before the dead consonant) is the Bharati rule; Bangladesh unconfirmed',
  });
  rows.push({ ch: '#', name: 'সংখ্যা-চিহ্ন', group: 'Number', cells: [NUMBER_SIGN], status: STATUS.V1,
    note: 'Same cell as ণ; context decides' });
  for (let i = 0; i < 10; i++) {
    rows.push({ ch: DIGITS[i], name: 'অঙ্ক', group: 'Number', cells: [DIGIT_CELLS[i]], status: STATUS.V1,
      note: 'written after the number sign' });
  }
  for (const [ch, cells] of PUNCT) {
    rows.push({ ch, name: 'যতিচিহ্ন', group: 'Punctuation', cells, status: PUNCT_STATUS[ch] || STATUS.V1 });
  }
  rows.push({ ch: '␣', name: 'শব্দের ফাঁক', group: 'Space', cells: [SPACE], status: STATUS.PROP,
    note: 'Blank cell; standard practice, no Bangla-specific source read' });
  return rows;
}

// ---------------------------------------------------------------- lookups --

const LETTER_BY_MASK = new Map(CONSONANTS.map((c) => [c.cells[0], c.ch]));
const LETTER_CELLS = new Map(CONSONANTS.map((c) => [c.ch, c.cells]));
const VOWEL_BY_CH = new Map(VOWELS.map((v) => [v.ch, v]));
const VOWEL_BY_MATRA = new Map(VOWELS.filter((v) => v.matra).map((v) => [v.matra, v]));
const VOWEL_BY_MASK = new Map(VOWELS.filter((v) => v.cells.length === 1).map((v) => [v.cells[0], v]));
const CODA_BY_CH = new Map(CODAS.map((c) => [c.ch, c.cells]));
const CODA_BY_MASK = new Map(CODAS.map((c) => [c.cells[0], c.ch]));
const PUNCT_CELLS = new Map(PUNCT);
const DIGIT_BY_MASK = new Map(DIGIT_CELLS.map((c, i) => [c, DIGITS[i]]));

const isLetter = (ch) => LETTER_CELLS.has(ch) && ch.length === 1;

// ------------------------------------------------------------- normalize --

export function normalize(s) {
  return s
    .replace(/[‌‍]/g, '')
    .replace(/ড়/g, PRE_RRA)
    .replace(/ঢ়/g, PRE_RHA)
    .replace(/য়/g, PRE_YYA)
    .replace(/ো/g, 'ো')
    .replace(/ৌ/g, 'ৌ')
    .replace(/[0-9]/g, (d) => DIGITS[Number(d)]);
}

// ---------------------------------------------------------------- encode --

/**
 * Bangla Unicode -> cell stream.
 * opts.conjunct: 'prefix' (hasanta cell before the dead consonant, Bharati)
 *                or 'infix' (consonant, hasanta cell, consonant).
 * Returns { cells, unsupported }. cells: bitmask per cell, SPACE=0, ENTER=-1.
 */
export function encode(text, opts = {}) {
  const prefixStyle = (opts.conjunct || 'prefix') === 'prefix';
  const chars = [...normalize(text)];
  const cells = [];
  const unsupported = [];
  let prev = 'start'; // start | space | cons | vowel | coda | digit | punct
  let i = 0;

  const consonantAt = (k) => {
    if (chars[k] === 'ক' && chars[k + 1] === '্' && chars[k + 2] === 'ষ') return { len: 3, cells: LETTER_CELLS.get('ক্ষ') };
    if (chars[k] === 'জ' && chars[k + 1] === '্' && chars[k + 2] === 'ঞ') return { len: 3, cells: LETTER_CELLS.get('জ্ঞ') };
    if (isLetter(chars[k])) return { len: 1, cells: LETTER_CELLS.get(chars[k]) };
    return null;
  };

  while (i < chars.length) {
    const ch = chars[i];
    if (ch === ' ' || ch === '\t') { cells.push(SPACE); prev = 'space'; i++; continue; }
    if (ch === '\n' || ch === '\r') { if (ch === '\n') cells.push(ENTER); prev = 'start'; i++; continue; }

    const di = DIGITS.indexOf(ch);
    if (di >= 0) {
      if (prev !== 'digit') cells.push(NUMBER_SIGN);
      cells.push(DIGIT_CELLS[di]); prev = 'digit'; i++; continue;
    }

    const cu = consonantAt(i);
    if (cu) {
      const dead = chars[i + cu.len] === '্';
      if (dead && prefixStyle) cells.push(HASANTA, ...cu.cells);
      else if (dead) cells.push(...cu.cells, HASANTA);
      else cells.push(...cu.cells);
      i += cu.len + (dead ? 1 : 0);
      prev = 'cons';
      continue;
    }
    if (ch === 'ৎ') { cells.push(...KHANDA_TA.cells); prev = 'coda'; i++; continue; }

    if (VOWEL_BY_MATRA.has(ch)) {
      cells.push(...VOWEL_BY_MATRA.get(ch).cells); prev = 'vowel'; i++; continue;
    }
    if (VOWEL_BY_CH.has(ch)) {
      if (prev === 'cons') cells.push(SEP_A); // independent vowel right after a consonant
      cells.push(...VOWEL_BY_CH.get(ch).cells); prev = 'vowel'; i++; continue;
    }
    if (CODA_BY_CH.has(ch)) { cells.push(...CODA_BY_CH.get(ch)); prev = 'coda'; i++; continue; }
    if (ch === '্') { cells.push(HASANTA); i++; continue; }

    let p = ch;
    if (ch === '"') p = (prev === 'start' || prev === 'space' || prev === 'punct') ? '“' : '”';
    else if (ch === "'") p = (prev === 'start' || prev === 'space' || prev === 'punct') ? '‘' : '’';
    else if (ch === '.') p = '।';
    if (PUNCT_CELLS.has(p)) { cells.push(...PUNCT_CELLS.get(p)); prev = 'punct'; i++; continue; }

    unsupported.push(ch);
    i++;
  }
  return { cells, unsupported };
}

// ---------------------------------------------------------------- decode --

/**
 * Cell stream -> Bangla Unicode, with the context rules the standard relies on.
 * opts.conjunct as in encode. Returns { text, warnings, ambiguities }.
 * ambiguities lists cells where the standard itself reuses a cell for two
 * meanings and the decoder had to guess (letter vs punctuation).
 */
export function decode(cells, opts = {}) {
  const prefixStyle = (opts.conjunct || 'prefix') === 'prefix';
  const warnings = [];
  const ambiguities = [];
  let out = '';
  let prev = 'start';
  let pendingDead = false;
  let sepPending = false;
  const n = cells.length;

  const wordEnd = (k) => k >= n || cells[k] === SPACE || cells[k] === ENTER;
  const isVowelAt = (k) => (k < n && VOWEL_BY_MASK.has(cells[k])) || (cells[k] === m('5') && cells[k + 1] === m('1235'));
  const startish = () => prev === 'start' || prev === 'space' || prev === 'punct';

  let i = 0;
  while (i < n) {
    const c = cells[i];
    if (c === SPACE) { out += ' '; prev = 'space'; i++; continue; }
    if (c === ENTER) { out += '\n'; prev = 'start'; i++; continue; }

    // two-cell sequences that start with the dot-5 prefix
    if (c === m('5') && i + 1 < n) {
      const nx = cells[i + 1];
      if (nx === m('1235')) { out += (prev === 'cons' && !sepPending) ? 'ৃ' : 'ঋ'; sepPending = false; prev = 'vowel'; i += 2; continue; }
      if (nx === m('2345')) { out += 'ৎ'; prev = 'coda'; i += 2; continue; }
      if (nx === m('126')) { out += '('; prev = 'punct'; i += 2; continue; }
      if (nx === m('345')) { out += ')'; prev = 'punct'; i += 2; continue; }
    }
    if (c === m('6') && cells[i + 1] === m('236') && startish()) { out += '‘'; prev = 'punct'; i += 2; continue; }
    if (c === m('6') && cells[i + 1] === m('2356') && startish()) { out += '['; prev = 'punct'; i += 2; continue; }
    if (c === m('356') && cells[i + 1] === m('3')) { out += '’'; prev = 'punct'; i += 2; continue; }
    if (c === m('2356') && cells[i + 1] === m('3')) { out += ']'; prev = 'punct'; i += 2; continue; }
    if (c === m('456') && cells[i + 1] === m('34')) { out += '/'; prev = 'punct'; i += 2; continue; }

    // hasanta
    if (c === HASANTA) {
      if (prefixStyle) {
        const nx = cells[i + 1];
        if (nx !== undefined && LETTER_BY_MASK.has(nx)) { pendingDead = true; i++; continue; }
        out += '্'; i++; continue;
      }
      out += '্'; i++; continue; // infix: marks the preceding consonant dead
    }

    // number sign vs ণ
    if (c === NUMBER_SIGN && !pendingDead && startish() && DIGIT_BY_MASK.has(cells[i + 1])) {
      i++;
      while (i < n && (DIGIT_BY_MASK.has(cells[i]) || (cells[i] === NUMBER_SIGN && DIGIT_BY_MASK.has(cells[i + 1])))) {
        if (cells[i] !== NUMBER_SIGN) out += DIGIT_BY_MASK.get(cells[i]);
        i++;
      }
      prev = 'digit';
      continue;
    }

    // letters, with the two letter/punctuation collisions
    if (LETTER_BY_MASK.has(c)) {
      let ch = LETTER_BY_MASK.get(c);
      if (!pendingDead) {
        if (c === m('25') && wordEnd(i + 1) && prev !== 'start' && prev !== 'space' && !out.endsWith('্')) {
          ch = ':'; ambiguities.push({ at: i, cell: c, chose: ':', other: 'ঞ' });
        } else if (c === m('235') && wordEnd(i + 1)) {
          if (prev === 'start' || prev === 'space') { ch = '!'; }
          else if (prev === 'vowel' || prev === 'coda') {
            ch = '!'; ambiguities.push({ at: i, cell: c, chose: '!', other: 'ফ' });
          }
        }
        if (ch === ':' || ch === '!') { out += ch; prev = 'punct'; i++; continue; }
      }
      out += ch + (pendingDead ? '্' : '');
      pendingDead = false;
      prev = 'cons';
      i++;
      continue;
    }
    if (pendingDead) { out += '্'; pendingDead = false; }

    // vowels
    if (VOWEL_BY_MASK.has(c)) {
      const v = VOWEL_BY_MASK.get(c);
      if (c === SEP_A && prev === 'cons' && isVowelAt(i + 1)) { sepPending = true; i++; continue; }
      out += (prev === 'cons' && !sepPending && v.matra) ? v.matra : v.ch;
      sepPending = false;
      prev = 'vowel';
      i++;
      continue;
    }

    if (CODA_BY_MASK.has(c)) { out += CODA_BY_MASK.get(c); prev = 'coda'; i++; continue; }

    if (c === m('236')) { out += startish() ? '“' : '?'; prev = 'punct'; i++; continue; }
    if (c === m('356')) { out += '”'; prev = 'punct'; i++; continue; }
    const punct = { [m('2')]: ',', [m('23')]: ';', [m('256')]: '।', [m('36')]: '-' }[c];
    if (punct) { out += punct; prev = 'punct'; i++; continue; }

    warnings.push({ at: i, cell: c });
    out += '�';
    i++;
  }
  return { text: out, warnings, ambiguities };
}

// ------------------------------------------------------------ statistics --

/** Key-press statistics for a cell stream on a 6-dot + Space keyboard. */
export function keyStats(cells) {
  const dotUse = [0, 0, 0, 0, 0, 0];
  let chords = 0, spaces = 0, presses = 0, wide = 0, enters = 0;
  for (const c of cells) {
    if (c === SPACE) { spaces++; presses++; continue; }
    if (c === ENTER) { enters++; presses += 2; continue; } // Space+D6
    chords++;
    const dots = maskToDots(c);
    presses += dots.length;
    if (dots.length >= 4) wide++;
    for (const d of dots) dotUse[d - 1]++;
  }
  return { cells: cells.length, chords, spaces, enters, presses, wide, dotUse };
}

/** Cells (1..63) not used by any symbol -- spare chords. */
export function freeChords() {
  const used = new Set();
  for (const r of buildTable()) for (const c of r.cells) used.add(c);
  for (const c of [m('5'), m('6'), m('356'), m('2356'), m('236'), m('456'), m('34')]) used.add(c);
  const free = [];
  for (let c = 1; c <= 63; c++) if (!used.has(c)) free.push(c);
  return { used: used.size, free };
}

/** Cells that carry two meanings in the standard (letter vs punctuation/number). */
export function knownCollisions() {
  return [
    { cell: NUMBER_SIGN, a: 'ণ', b: 'সংখ্যা-চিহ্ন', rule: 'শব্দের শুরুতে + পরে অঙ্ক-cell থাকলে সংখ্যা, নইলে ণ' },
    { cell: m('25'), a: 'ঞ', b: 'কোলন (:)', rule: 'শব্দের শেষে হলে কোলন' },
    { cell: m('235'), a: 'ফ', b: 'বিস্ময় (!)', rule: 'স্বরান্ত শব্দের শেষে হলে !, নইলে ফ (লাফ বনাম লা! অস্পষ্ট)' },
    { cell: m('236'), a: '?', b: 'উদ্ধৃতি খোলা (“)', rule: 'শব্দের শুরুতে হলে উদ্ধৃতি' },
    { cell: m('3'), a: 'ঁ', b: 'উদ্ধৃতি/বন্ধনীর দ্বিতীয় cell', rule: 'আগে ⠴ বা ⠶ থাকলে বন্ধ-চিহ্ন' },
    { cell: m('1'), a: 'অ', b: 'স্বরবর্ণ-বিভাজক / ১ (সংখ্যায়)', rule: 'ব্যঞ্জনের পরে + এরপর স্বর থাকলে বিভাজক' },
  ];
}
