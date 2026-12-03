import data from './cells.json';

export const FPS = 30;
export const INTRO = 75;
export const HOLD = 90;
export const CREDIT = 105;

export type Step = { mask: number; text: string };
export const steps: Step[] = data.steps;
export const FULL_TEXT: string = data.text;
export const STATS = data.stats;

export type Slot = { start: number; commit: number; end: number };
export const timeline: Slot[] = (() => {
  let t = INTRO + 15;
  return steps.map((s) => {
    const space = s.mask === 0;
    const slot = { start: t, commit: t + (space ? 5 : 6), end: t + (space ? 8 : 10) };
    t = slot.end;
    return slot;
  });
})();

export const TYPING_END = timeline.length ? timeline[timeline.length - 1].end : INTRO;
export const TOTAL_FRAMES = TYPING_END + HOLD + CREDIT;
