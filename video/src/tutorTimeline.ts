import data from './tutor.json';

export const FPS = 30;
const S = (sec: number) => Math.round(sec * FPS);

export type Step = { mask: number; text: string };
export type WordData = { word: string; steps: Step[] };
export const LEARN: WordData = data.learn;
export const TEST: WordData = data.test;

export const dotsOf = (mask: number) => [1, 2, 3, 4, 5, 6].filter((d) => mask & (1 << (d - 1)));
const BN = (n: number) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
const dotLabel = (mask: number) => dotsOf(mask).map((d) => `D${d}`).join(' + ');

export type Hl = 'buttons' | 'motors' | 'speaker' | 'esp';

// Everything the picture needs at one moment. Exactly one segment is active at a frame.
export type Props = {
  stage: 'intro' | 'tour' | 'learn' | 'test' | 'credit';
  cap: string;                 // main instruction line
  sub?: string;                // smaller line under it
  card?: { title: string; sub: string };          // full-screen title card
  hl?: Hl;                     // highlighted block (tour)
  word: 'learn' | 'test';      // which word the bottom row is about
  done: number;                // cells already correct
  speak?: boolean;             // speaker emitting sound
  motors?: number;             // dot mask the motors are driving
  vibEnd?: number;             // motors stop at this progress fraction (default 1)
  pressed?: number;            // dot mask held down on the buttons
  pressWin?: [number, number]; // progress window in which `pressed` is held
  bad?: boolean;               // wrong attempt (red)
  cursor?: number;             // cell being taught / answered
  show?: boolean;              // reveal the spoken word text
  banner?: { text: string; kind: 'ok' | 'bad' };
  tourCycle?: 'buttons' | 'motors'; // cycle D1..D6 through the buttons / motors
  ending?: boolean;
};
export type Seg = Props & { s: number; e: number };
export type Aud = { f: number; src: string; vol: number; dur?: number };

export const segs: Seg[] = [];
export const audio: Aud[] = [];
let t = 0;
const seg = (sec: number, p: Props) => {
  const s = t;
  segs.push({ ...p, s, e: t + S(sec) });
  t += S(sec);
  return s;
};
const snd = (at: number, src: string, vol = 0.8, durSec?: number) => audio.push({ f: at, src, vol, dur: durSec ? S(durSec) : undefined });
const voice = (at: number, name: string, vol = 1) => snd(at, `voice/${name}.mp3`, vol);

export let PRESSES = 0;
export const STAGE_PRESSES = { learn: 0, test: 0 };

// ---- intro ------------------------------------------------------------------
seg(4, { stage: 'intro', cap: '', word: 'learn', done: 0, card: { title: 'বাংলা Braille শেখা ও পরীক্ষার ডিভাইস', sub: 'শোনো · অনুভব করো · চাপো' } });

// ---- tour of the hardware ---------------------------------------------------
const tour = (hl: Hl, cap: string, sub: string, extra: Partial<Props> = {}, sec = 3.6) =>
  seg(sec, { stage: 'tour', word: 'learn', done: 0, hl, cap, sub, ...extra });
tour('buttons', 'এক পাশে ৬টি push button', 'বোতামগুলো Braille cell-এর ৬টি dot (D1–D6)। তুমি এগুলো চেপে উত্তর দাও।', { tourCycle: 'buttons' }, 4.2);
tour('motors', 'অন্য পাশে ৬টি কম্পন motor', 'প্রতিটি motor একটি dot। যে dot চালু, সেই motor কাঁপে, আঙুলে অনুভব করা যায়।', { tourCycle: 'motors' }, 4.2);
tour('speaker', 'Speaker শব্দ বলে', 'কোন শব্দ শিখতে বা লিখতে হবে, speaker তা বলে দেয়।', { speak: true });
tour('esp', 'ESP32 সব মিলিয়ে দেখে', 'সঠিক হলে "সঠিক", ভুল হলে আবার চেষ্টা।');

// ---- stage 1 : learning -----------------------------------------------------
const L = LEARN.steps;
const n = L.length;
seg(2.4, { stage: 'learn', word: 'learn', done: 0, cap: '', card: { title: 'ধাপ ১ · শেখা', sub: 'শোনো → কম্পন অনুভব করো → বোতাম চাপো' } });

let at = seg(3.8, { stage: 'learn', word: 'learn', done: 0, cap: 'শোনো, আর কম্পন অনুভব করো' });
voice(at + 6, 'listen');

at = seg(2.8, { stage: 'learn', word: 'learn', done: 0, speak: true, show: true, cap: 'Speaker বলছে: "' + LEARN.word + '"', sub: 'এবার প্রতিটি অক্ষরের কম্পন আসবে' });
voice(at + 6, 'amar');

for (let i = 0; i < n; i++) {
  at = seg(2.6, {
    stage: 'learn', word: 'learn', done: 0, show: true, cursor: i, motors: L[i].mask, vibEnd: 0.68,
    cap: `অক্ষর ${BN(i + 1)}: motor কাঁপছে`, sub: `${dotLabel(L[i].mask)} চালু`,
  });
  snd(at + 3, 'buzz_long.wav', 0.5, 1.75);
}

at = seg(3.2, { stage: 'learn', word: 'learn', done: 0, show: true, cap: 'এবার তুমি বোতাম চাপো', sub: 'যে motor কেঁপেছিল, সেই বোতামগুলো একসাথে চাপো' });
voice(at + 6, 'press');

const press = (stageKey: 'learn' | 'test', word: 'learn' | 'test', steps: Step[], i: number, extra: Partial<Props> = {}) => {
  const m = steps[i].mask;
  STAGE_PRESSES[stageKey] += dotsOf(m).length;
  const a = seg(1.7, { stage: stageKey, word, done: i, cursor: i, pressed: m, pressWin: [0.12, 0.85], cap: `তুমি চাপছ: ${dotLabel(m)}`, ...extra });
  snd(a + 4, 'tick.wav', 0.9, 0.3);
  const b = seg(1.0, { stage: stageKey, word, done: i + 1, cursor: i, cap: 'সঠিক!', banner: { text: '✓ সঠিক', kind: 'ok' }, ...extra });
  snd(b, 'ding.wav', 0.8);
};

for (let i = 0; i < n; i++) {
  if (i === 1) {
    // one wrong attempt: the device says so, then replays the correct dots on the motors
    const m = L[i].mask;
    const wrong = m & (m - 1); // drop the lowest dot
    STAGE_PRESSES.learn += dotsOf(wrong).length;
    const a = seg(1.7, { stage: 'learn', word: 'learn', show: true, done: i, cursor: i, pressed: wrong, pressWin: [0.12, 0.85], cap: `তুমি চাপছ: ${dotLabel(wrong)}` });
    snd(a + 4, 'tick.wav', 0.9, 0.3);
    const b = seg(3.6, { stage: 'learn', word: 'learn', show: true, done: i, cursor: i, bad: true, pressed: wrong, pressWin: [0, 0.12], cap: 'ভুল হয়েছে', sub: 'একটি dot বাদ পড়েছে। মেশিন আবার কম্পন দেবে।', banner: { text: '✗ ভুল', kind: 'bad' } });
    snd(b, 'bad.wav', 0.7);
    voice(b + 8, 'wrong');
    const c = seg(2.6, { stage: 'learn', word: 'learn', show: true, done: i, cursor: i, motors: m, vibEnd: 0.7, cap: 'সঠিক dot আবার অনুভব করো', sub: `${dotLabel(m)} চালু` });
    snd(c + 3, 'buzz_long.wav', 0.5, 1.8);
  }
  press('learn', 'learn', L, i, { show: true });
}

at = seg(3.4, { stage: 'learn', word: 'learn', show: true, done: n, cursor: n - 1, cap: 'শেখা সম্পূর্ণ', sub: `"${LEARN.word}" পুরোটা সঠিক`, banner: { text: '✓ সঠিক হয়েছে', kind: 'ok' } });
voice(at + 4, 'ok');

// ---- stage 2 : test ---------------------------------------------------------
const T = TEST.steps;
const m2 = T.length;
seg(2.4, { stage: 'test', word: 'test', done: 0, cap: '', card: { title: 'ধাপ ২ · পরীক্ষা', sub: 'শুধু speaker বলবে। কোনো কম্পন নেই, কোনো hint নেই' } });

at = seg(5.8, { stage: 'test', word: 'test', done: 0, cap: 'শুধু শোনো, আর বোতাম চাপো', sub: 'এবার motor কাঁপবে না' });
voice(at + 6, 'test');

at = seg(2.8, { stage: 'test', word: 'test', done: 0, speak: true, cap: 'Speaker বলছে: "' + TEST.word + '"', sub: 'শব্দটি স্ক্রিনে দেখানো হচ্ছে না, শুধু শুনতে হবে' });
voice(at + 6, 'valo');

for (let i = 0; i < m2; i++) press('test', 'test', T, i);

at = seg(4.6, { stage: 'test', word: 'test', done: m2, cursor: m2 - 1, show: true, ending: true, cap: `পরীক্ষা শেষ: ${m2}/${m2} সঠিক`, sub: `speaker বলেছিল: "${TEST.word}"`, banner: { text: `✓ ${m2}/${m2} সঠিক`, kind: 'ok' } });
voice(at + 6, 'done');

// ---- credit -----------------------------------------------------------------
seg(8, { stage: 'credit', cap: '', word: 'test', done: m2, card: { title: 'credit', sub: '' } });

PRESSES = STAGE_PRESSES.learn + STAGE_PRESSES.test;
export const TOTAL_FRAMES = t;
export const CREDIT_START = segs[segs.length - 1].s;
