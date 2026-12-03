import React from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { steps, timeline, FULL_TEXT, STATS, INTRO, TYPING_END, HOLD } from './timeline';

const GREEN = '#16a34a';
const GREEN_D = '#166534';
const INK = '#14231a';
const MUTED = '#5b6b61';
const LINE = '#dfe8e2';
const BG = '#f6faf7';
const FONT = '"Nirmala UI","Noto Sans Bengali","Vrinda","Segoe UI",sans-serif';
const BN = (n: number) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
const dotsOf = (mask: number) => [1, 2, 3, 4, 5, 6].filter((d) => mask & (1 << (d - 1)));

// ------------------------------------------------------------------ cells --

const Cell: React.FC<{ mask: number; live?: boolean; space?: boolean }> = ({ mask, live, space }) => {
  const W = 64, H = 88;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <rect x={1} y={1} width={W - 2} height={H - 2} rx={12} fill={space ? 'none' : '#fff'} stroke={live ? GREEN : LINE} strokeWidth={live ? 3 : 2} strokeDasharray={space ? '5 5' : undefined} />
      {!space && [1, 2, 3, 4, 5, 6].map((d) => {
        const x = d <= 3 ? 20 : 44;
        const y = 17 + ((d - 1) % 3) * 27;
        const on = mask & (1 << (d - 1));
        return <circle key={d} cx={x} cy={y} r={8.5} fill={on ? (live ? GREEN : GREEN_D) : '#eef3f0'} />;
      })}
    </svg>
  );
};

// ----------------------------------------------------------------- device --

const KEY_W = 150, KEY_H = 130, KEY_GAP = 16;
const LEFT: number[] = [3, 2, 1];
const RIGHT: number[] = [4, 5, 6];

const Key: React.FC<{ label: string; down: boolean; w?: number; h?: number }> = ({ label, down, w = KEY_W, h = KEY_H }) => (
  <div style={{
    width: w, height: h, borderRadius: 18, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center',
    border: `3px solid ${down ? GREEN_D : LINE}`, background: down ? GREEN : '#fff', color: down ? '#fff' : GREEN_D,
    fontSize: 34, fontWeight: 700, transform: down ? 'translateY(6px)' : 'none', boxShadow: down ? 'none' : `0 6px 0 ${LINE}`,
  }}>{label}</div>
);

const Motor: React.FC<{ on: boolean; t: number; label: string }> = ({ on, t, label }) => (
  <div style={{ width: KEY_W, height: 70, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    {on && [0, 1].map((k) => {
      const p = Math.min(1, t + k * 0.3);
      return <div key={k} style={{ position: 'absolute', width: 52 + p * 70, height: 52 + p * 70, borderRadius: '50%', border: `3px solid ${GREEN}`, opacity: (1 - p) * 0.7 }} />;
    })}
    <div style={{ width: 52, height: 52, borderRadius: '50%', background: on ? GREEN : '#fff', border: `3px solid ${on ? GREEN_D : LINE}`, color: on ? '#fff' : MUTED, fontSize: 20, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: on ? `scale(${1 + 0.08 * Math.sin(t * 30)})` : 'none' }}>{label}</div>
  </div>
);

const Device: React.FC<{ pressed: number; spacePressed: boolean; motors: number; motorT: number }> = ({ pressed, spacePressed, motors, motorT }) => {
  const group = (ds: number[]) => (
    <div style={{ display: 'flex', gap: KEY_GAP, flexDirection: 'column' }}>
      <div style={{ display: 'flex', gap: KEY_GAP }}>{ds.map((d) => <Motor key={d} on={!!(motors & (1 << (d - 1)))} t={motorT} label={`D${d}`} />)}</div>
      <div style={{ display: 'flex', gap: KEY_GAP }}>{ds.map((d) => <Key key={d} label={`D${d}`} down={!!(pressed & (1 << (d - 1)))} />)}</div>
    </div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      <div style={{ display: 'flex', gap: 296 }}>{group(LEFT)}{group(RIGHT)}</div>
      <Key label="Space" down={spacePressed} w={560} h={74} />
    </div>
  );
};

// ------------------------------------------------------------------ video --

export const BrailleWriter: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();

  let committed = -1, pressed = 0, spacePressed = false, motors = 0, motorT = 1, livePreview = -1;
  for (let i = 0; i < steps.length; i++) {
    const tl = timeline[i];
    if (f >= tl.commit) committed = i;
    if (f >= tl.start && f < tl.commit + 1) {
      if (steps[i].mask === 0) spacePressed = true; else { pressed = steps[i].mask; }
      livePreview = i;
    }
    if (steps[i].mask !== 0 && f >= tl.commit && f < tl.commit + 10) { motors = steps[i].mask; motorT = (f - tl.commit) / 10; }
  }

  const text = committed >= 0 ? steps[committed].text : '';
  const typing = f >= INTRO - 5 && f < TYPING_END + HOLD;
  const deviceOpacity = interpolate(f, [INTRO - 10, INTRO + 10], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const introOpacity = interpolate(f, [0, 15, INTRO - 15, INTRO], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const done = f >= TYPING_END;
  const bump = done ? spring({ frame: f - TYPING_END, fps, config: { damping: 12 } }) : 0;
  const cursorOn = Math.floor(f / 8) % 2 === 0 && !done;
  const creditStart = TYPING_END + HOLD;
  const creditOpacity = interpolate(f, [creditStart, creditStart + 15], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const capMask = livePreview >= 0 && (pressed || spacePressed) ? (spacePressed ? 0 : pressed) : committed >= 0 ? steps[committed].mask : 0;
  const capText = livePreview >= 0 && (pressed || spacePressed)
    ? (spacePressed ? 'Space' : dotsOf(pressed).map((d) => `D${d}`).join(' + '))
    : committed >= 0 && steps[committed].mask !== 0 ? dotsOf(steps[committed].mask).map((d) => `D${d}`).join(' + ') : '';

  return (
    <AbsoluteFill style={{ background: BG, fontFamily: FONT, color: INK }}>
      {/* intro title */}
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', opacity: introOpacity, textAlign: 'center' }}>
        <div style={{ fontSize: 40, color: GREEN_D, letterSpacing: 2, marginBottom: 18 }}>Bangla Braille Writing Device</div>
        <div style={{ fontSize: 96, fontWeight: 700 }}>বাংলা Braille লেখা</div>
        <div style={{ fontSize: 40, color: MUTED, marginTop: 20 }}>৬টি dot key + ১টি Space key</div>
      </AbsoluteFill>

      {/* header */}
      <div style={{ position: 'absolute', left: 80, right: 80, top: 28, display: 'flex', justifyContent: 'space-between', alignItems: 'center', opacity: deviceOpacity, fontSize: 30, color: GREEN_D, fontWeight: 600 }}>
        <span>বাংলা Braille লেখার ডিভাইস</span>
        <span style={{ color: MUTED, fontWeight: 400 }}>৬ dot key + ১ Space key</span>
      </div>

      {/* decoded text */}
      <div style={{ position: 'absolute', left: 150, right: 150, top: 100, height: 200, opacity: deviceOpacity, background: '#fff', border: `2px solid ${LINE}`, borderRadius: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `scale(${1 + bump * 0.03})` }}>
        <span style={{ fontSize: 76, fontWeight: 600, whiteSpace: 'pre' }}>{done ? FULL_TEXT : text}</span>
        <span style={{ width: 6, height: 84, marginLeft: 6, background: cursorOn ? GREEN : 'transparent' }} />
      </div>

      {/* braille strip: two rows of 18 slots */}
      <div style={{ position: 'absolute', left: 150, top: 328, width: 1620, opacity: deviceOpacity }}>
        {[0, 1].map((row) => (
          <div key={row} style={{ display: 'flex', height: 112 }}>
            {steps.slice(row * 18, row * 18 + 18).map((s, k) => {
              const i = row * 18 + k;
              const isCommitted = i <= committed;
              const isLive = i === livePreview && !isCommitted && s.mask !== 0;
              return (
                <div key={i} style={{ width: 90, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
                  {(isCommitted || isLive) ? <Cell mask={s.mask} live={isLive} space={s.mask === 0} /> : <Cell mask={0} space />}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* device */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 570, display: 'flex', justifyContent: 'center', opacity: deviceOpacity }}>
        <Device pressed={pressed} spacePressed={spacePressed} motors={motors} motorT={motorT} />
      </div>

      {/* caption */}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 965, textAlign: 'center', opacity: deviceOpacity, fontSize: 38, color: MUTED }}>
        {done
          ? <span><b style={{ color: GREEN_D }}>{BN(STATS.cells)} cell</b> · {BN(STATS.presses)} বার key চাপা · {BN(STATS.spaces)} Space</span>
          : capText
            ? <span><b style={{ color: GREEN_D }}>{capText}</b>{capMask ? <span> → {String.fromCharCode(0x2800 + capMask)}</span> : null}</span>
            : <span>আঙুল একসাথে চেপে ছেড়ে দিলে একটি cell বসে</span>}
      </div>

      {/* credit */}
      {f >= creditStart - 1 && (
        <AbsoluteFill style={{ background: BG, alignItems: 'center', justifyContent: 'center', opacity: creditOpacity, textAlign: 'center' }}>
          <div style={{ fontSize: 84, fontWeight: 700 }}>{FULL_TEXT}</div>
          <div style={{ fontSize: 40, color: GREEN_D, marginTop: 36 }}>বাংলা Braille লেখার সিমুলেশন</div>
          <div style={{ fontSize: 30, color: MUTED, marginTop: 70 }}>This app is developed for the EEE 416 course by</div>
          <div style={{ fontSize: 36, marginTop: 14, fontWeight: 600 }}>Mishat Hasan Milon · Khalid Mehebub · Md. Adib Hasan Audhi · Santu Nag</div>
          <div style={{ fontSize: 24, color: MUTED, marginTop: 56, maxWidth: 1400 }}>সিমুলেশন। কার-চিহ্ন ও যুক্তাক্ষরের নিয়ম বাংলাদেশের Braille চার্টের সাথে চূড়ান্ত যাচাই বাকি।</div>
        </AbsoluteFill>
      )}

      {/* sound: a click when the keys go down, a buzz when the motors fire */}
      {steps.map((s, i) => s.mask !== 0 && (
        <React.Fragment key={i}>
          <Sequence from={timeline[i].start} durationInFrames={6}><Audio src={staticFile('tick.wav')} volume={0.5} /></Sequence>
          <Sequence from={timeline[i].commit} durationInFrames={10}><Audio src={staticFile('buzz.wav')} volume={0.35} /></Sequence>
        </React.Fragment>
      ))}
      <Sequence from={TYPING_END} durationInFrames={30}><Audio src={staticFile('ding.wav')} volume={0.5} /></Sequence>
    </AbsoluteFill>
  );
};
