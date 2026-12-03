// Round-trip self-test shared by the simulator page and tools/test_braille_codec.mjs.
import { encode, decode, normalize, CONSONANTS, VOWELS, CONSONANTS as C } from './braille_codec.js';

// Inputs whose cell stream is identical to a different valid text: the standard itself
// reuses the cell, so a decoder cannot tell them apart without a language model.
const KNOWN_AMBIGUOUS = new Set(['ফ', 'ণি', 'ণে', 'কী সুন্দর আকাশ!']);

export const SAMPLE_PARAGRAPH =
  'আমি তোমাকে ভালোবাসি। বাংলাদেশ আমাদের প্রিয় মাতৃভূমি। বিদ্যালয়ে শিক্ষার্থীরা ব্রেইল পড়ে ও লেখে। ' +
  'অন্ধ মানুষের জন্য শিক্ষা একটি বড় সুযোগ, তাই প্রযুক্তি সবার কাছে পৌঁছাতে হবে! ' +
  '১২৩ জন শিক্ষার্থী ২০২৫ সালে ভর্তি হয়েছে।';

const WORDS = `
  আমি তোমাকে ভালোবাসি
  বাংলাদেশ আমাদের প্রিয় মাতৃভূমি
  বিদ্যালয়ে শিক্ষার্থীরা ব্রেইল পড়ে ও লেখে
  অন্ধ মানুষের জন্য শিক্ষা একটি বড় সুযোগ
  প্রযুক্তি সবার কাছে পৌঁছাতে হবে
  সম্পূর্ণ উজ্জ্বল বিজ্ঞান ক্ষমা ধন্যবাদ স্বাধীনতা অন্তর্ভুক্ত যুদ্ধ দুঃখ চাঁদ সংখ্যা ঋতু কৃষক ঐতিহ্য ঔষধ ওই কই কি
  অনবরতই জটিলতা ঘণ্টা অঞ্জন মিঞা বর্ষা কর্ণফুলী সূর্য রাষ্ট্র সন্ধ্যা দ্বন্দ্ব পদ্ম বিশ্ব মধ্যে উদ্দেশ্য
  হয়েছে করেছিলাম যাচ্ছি খাচ্ছে গাইছে ভর্তি বর্তমান ভবিষ্যৎ আত্মা ধর্ম কর্ম শব্দ
`.split(/\s+/).filter(Boolean);

export function runSelfTest() {
  let pass = 0, fail = 0, total = 0;
  const failures = [];
  const knownAmbiguous = new Set();
  const groups = {};

  const check = (group, input, style) => {
    total++;
    const g = (groups[group] = groups[group] || { pass: 0, fail: 0 });
    const { cells, unsupported } = encode(input, { conjunct: style });
    const { text } = decode(cells, { conjunct: style });
    const want = normalize(input);
    if (unsupported.length === 0 && text === want) { pass++; g.pass++; }
    else if (KNOWN_AMBIGUOUS.has(want)) knownAmbiguous.add(`${want} -> ${text}`);
    else {
      fail++; g.fail++;
      if (failures.length < 40) failures.push(`[${style}] ${group}: ${want} -> ${text}`);
    }
  };

  const letters = C.map((c) => c.ch).filter((c) => c.length === 1);
  const matras = VOWELS.filter((v) => v.matra).map((v) => v.matra);
  const tri = ['ক', 'র', 'ত', 'ন', 'স', 'ম', 'ষ', 'ণ', 'ঞ', 'ফ'];

  for (const style of ['prefix', 'infix']) {
    for (const c of letters) {
      check('letter', c, style);
      for (const k of matras) check('letter + kar', c + k, style);
      for (const k of ['ং', 'ঃ', 'ঁ']) check('letter + sign', c + k, style);
    }
    for (const a of letters) for (const b of letters) {
      check('two-letter conjunct', a + '্' + b, style);
      check('conjunct + kar', a + '্' + b + 'া', style);
    }
    for (const a of tri) for (const b of tri) for (const c of tri) check('three-letter conjunct', a + '্' + b + '্' + c + 'ি', style);
    for (const v of VOWELS) {
      check('independent vowel', v.ch, style);
      check('independent vowel', 'ক' + v.ch, style);
      check('independent vowel', 'কা' + v.ch, style);
    }
    for (const w of ['ঋতু', 'কৃষক', 'মাতৃভূমি', 'উৎসব', 'সৎ', 'ক্ষমা', 'শিক্ষা', 'বিজ্ঞান', 'যজ্ঞ', 'লক্ষ্মী', 'ক্ষ্ণ']) check('special cells', w, style);
    for (const w of ['১২৩', '২০২৫', '০', '৯৮৭৬৫৪৩২১০', '১ম', '৫টি', 'সাল ১৯৭১ এ']) check('digits', w, style);
    for (const w of WORDS) check('words', w, style);
    for (const s of [
      'আমি তোমাকে ভালোবাসি।', 'তুমি কেমন আছো? আমি ভালো আছি, ধন্যবাদ।',
      'সে বলল, “আমি যাব” এবং চলে গেল।', 'কী সুন্দর হয়েছে! সবাই আসো!',
      'কী সুন্দর আকাশ!', 'প্রথম\nদ্বিতীয়', SAMPLE_PARAGRAPH,
    ]) check('sentences', s, style);
  }
  return { total, pass, fail, failures, knownAmbiguous: [...knownAmbiguous], groups };
}
