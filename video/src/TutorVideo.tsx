import React from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { segs, audio, LEARN, TEST, STAGE_PRESSES, PRESSES, dotsOf, Props } from './tutorTimeline';

const GREEN = '#16a34a';
const GREEN_D = '#166534';
const GREEN_L = '#dcfce7';
const RED = '#dc2626';
const RED_L = '#fee2e2';
const INK = '#14231a';
const MUTED = '#5b6b61';
const LINE = '#dfe8e2';
const BG = '#f6faf7';
const AMBER = '#d97706';
const FONT = '"Nirmala UI","Noto Sans Bengali","Vrinda","Segoe UI",sans-serif';
const BN = (n: number) => String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

// ----------------------------------------------------------------- cell ---

type CellState = 'pending' | 'feel' | 'ok' | 'bad';
const Cell: React.FC<{ mask: number; state: CellState }> = ({ mask, state }) => {
  const W = 84, H = 116;
  const border = state === 'ok' ? GREEN : state === 'feel' ? GREEN : state === 'bad' ? RED : LINE;
  const fill = state === 'ok' ? GREEN_L : state === 'bad' ? RED_L : '#fff';
  const dot = state === 'bad' ? RED : state === 'ok' ? GREEN_D : GREEN;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ overflow: 'visible' }}>
      <rect x={2} y={2} width={W - 4} height={H - 4} rx={16} fill={state === 'pending' ? 'none' : fill} stroke={border} strokeWidth={state === 'pending' ? 2 : 4} strokeDasharray={state === 'pending' ? '6 6' : undefined} />
      {state !== 'pending' && [1, 2, 3, 4, 5, 6].map((d) => {
        const x = d <= 3 ? 27 : 57;
        const y = 24 + ((d - 1) % 3) * 34;
        const on = mask & (1 << (d - 1));
        return <circle key={d} cx={x} cy={y} r={11} fill={on ? dot : '#e8efea'} />;
      })}
      {state === 'ok' && (
        <g transform={`translate(${W - 8}, 6)`}>
          <circle r={14} fill={GREEN} />
          <path d="M-6 0 L-2 5 L7 -5" stroke="#fff" strokeWidth={3.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
};

// ---------------------------------------------------------------- panels ---

const Panel: React.FC<{ x: number; w: number; title: string; sub: string; glow: boolean; children: React.ReactNode }> = ({ x, w, title, sub, glow, children }) => (
  <div style={{
    position: 'absolute', left: x, top: 140, width: w, height: 604, boxSizing: 'border-box', borderRadius: 32, background: '#fff',
    border: `3px solid ${glow ? GREEN : LINE}`, boxShadow: glow ? `0 0 0 10px ${GREEN_L}` : '0 4px 0 #e6eee9',
    display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '18px 0 16px',
  }}>
    <div style={{ fontSize: 38, fontWeight: 700, color: GREEN_D }}>{title}</div>
    <div style={{ fontSize: 26, color: MUTED, marginTop: 4 }}>{sub}</div>
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', width: '100%' }}>{children}</div>
  </div>
);

const Btn: React.FC<{ d: number; down: boolean; bad: boolean }> = ({ d, down, bad }) => (
  <div style={{
    width: 170, height: 96, borderRadius: 24, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center',
    border: `4px solid ${down ? (bad ? '#991b1b' : GREEN_D) : LINE}`, background: down ? (bad ? RED : GREEN) : '#fff', color: down ? '#fff' : GREEN_D,
    fontSize: 42, fontWeight: 800, transform: down ? 'translateY(8px)' : 'none', boxShadow: down ? 'none' : `0 8px 0 ${LINE}`,
  }}>D{d}</div>
);

const Motor: React.FC<{ d: number; on: boolean; f: number }> = ({ d, on, f }) => {
  const dx = on ? Math.sin(f * 2.1) * 4 : 0;
  const dy = on ? Math.cos(f * 2.7) * 3 : 0;
  return (
    <div style={{ width: 170, height: 108, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      {on && [0, 1, 2].map((k) => {
        const p = ((f + k * 6) % 18) / 18;
        return <div key={k} style={{ position: 'absolute', width: 84 + p * 90, height: 84 + p * 90, borderRadius: '50%', border: `4px solid ${GREEN}`, opacity: (1 - p) * 0.75 }} />;
      })}
      <div style={{
        width: 84, height: 84, borderRadius: '50%', background: on ? GREEN : '#fff', border: `5px solid ${on ? GREEN_D : LINE}`,
        color: on ? '#fff' : MUTED, fontSize: 30, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center',
        transform: `translate(${dx}px, ${dy}px)`,
      }}>D{d}</div>
    </div>
  );
};

const Speaker: React.FC<{ on: boolean; f: number; glow: boolean }> = ({ on, f, glow }) => (
  <svg width={190} height={150} viewBox="0 0 190 150" style={{ overflow: 'visible' }}>
    {glow && <rect x={-12} y={-6} width={214} height={162} rx={34} fill="none" stroke={GREEN} strokeWidth={5} opacity={0.5} />}
    <rect x={10} y={42} width={44} height={66} rx={8} fill={on ? GREEN : GREEN_D} />
    <path d="M54 42 L104 8 V142 L54 108 Z" fill={on ? GREEN : GREEN_D} />
    {[0, 1, 2].map((k) => {
      const pulse = on ? 0.35 + 0.65 * Math.abs(Math.sin((f + k * 5) / 5)) : 0.15;
      const r = 26 + k * 24;
      return <path key={k} d={`M${112 + k * 6} ${75 - r} A${r} ${r} 0 0 1 ${112 + k * 6} ${75 + r}`} fill="none" stroke={on ? GREEN : MUTED} strokeWidth={8} strokeLinecap="round" opacity={pulse} />;
    })}
  </svg>
);

const Esp: React.FC<{ glow: boolean; active: boolean; f: number }> = ({ glow, active, f }) => (
  <div style={{ position: 'relative', width: 300, height: 190 }}>
    {[0, 1, 2, 3, 4, 5].map((k) => (
      <React.Fragment key={k}>
        <div style={{ position: 'absolute', left: -22, top: 22 + k * 26, width: 22, height: 8, background: '#9aa8a0', borderRadius: 3 }} />
        <div style={{ position: 'absolute', right: -22, top: 22 + k * 26, width: 22, height: 8, background: '#9aa8a0', borderRadius: 3 }} />
      </React.Fragment>
    ))}
    <div style={{
      position: 'absolute', inset: 0, borderRadius: 22, background: glow ? GREEN_L : '#eef3f0', border: `4px solid ${glow ? GREEN : '#9aa8a0'}`,
      boxShadow: glow ? `0 0 0 10px ${GREEN_L}` : 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
    }}>
      <div style={{ fontSize: 50, fontWeight: 800, color: GREEN_D, letterSpacing: 2 }}>ESP32</div>
      <div style={{ fontSize: 24, color: MUTED, marginTop: 4 }}>মস্তিষ্ক</div>
      <div style={{ width: 16, height: 16, borderRadius: '50%', marginTop: 12, background: active && Math.floor(f / 6) % 2 === 0 ? GREEN : '#c8d3cc' }} />
    </div>
  </div>
);

// Dashed line with moving dashes: data flowing.
const Flow: React.FC<{ x1: number; y1: number; x2: number; y2: number; on: boolean; f: number }> = ({ x1, y1, x2, y2, on, f }) => {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const ah = 16;
  return (
    <g opacity={on ? 1 : 0.35}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={on ? GREEN : '#9aa8a0'} strokeWidth={6} strokeDasharray="14 12" strokeDashoffset={on ? -f * 2.2 : 0} strokeLinecap="round" />
      <polygon points={`${x2},${y2} ${x2 - ah * Math.cos(ang - 0.5)},${y2 - ah * Math.sin(ang - 0.5)} ${x2 - ah * Math.cos(ang + 0.5)},${y2 - ah * Math.sin(ang + 0.5)}`} fill={on ? GREEN : '#9aa8a0'} />
    </g>
  );
};

// ----------------------------------------------------------------- video ---

export const BrailleTutor: React.FC = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const seg = segs.find((s) => f >= s.s && f < s.e) ?? segs[segs.length - 1];
  const p = (f - seg.s) / (seg.e - seg.s);
  const sp: Props = seg;
  const data = sp.word === 'learn' ? LEARN : TEST;
  const steps = data.steps;

  // what the hardware is doing right now
  let pressed = 0;
  if (sp.tourCycle === 'buttons') pressed = 1 << Math.min(5, Math.floor(p * 6));
  else if (sp.pressed && (!sp.pressWin || (p >= sp.pressWin[0] && p <= sp.pressWin[1]))) pressed = sp.pressed;
  let motors = 0;
  if (sp.tourCycle === 'motors') motors = 1 << Math.min(5, Math.floor(p * 6));
  else if (sp.motors && p < (sp.vibEnd ?? 1)) motors = sp.motors;
  const speaking = !!sp.speak && p > 0.12 && p < 0.9;
  const inStage = sp.stage === 'learn' || sp.stage === 'test';

  const glow = (h: string) => sp.hl === h;
  const typedText = sp.done > 0 ? steps[Math.min(sp.done, steps.length) - 1].text : '';
  const spokenShown = sp.show || sp.stage === 'tour';

  const cellState = (i: number): CellState => {
    if (i < sp.done) return 'ok';
    if (sp.cursor === i && sp.bad) return 'bad';
    if (sp.cursor === i && motors) return 'feel';
    if (sp.cursor === i && sp.word === 'learn' && sp.motors) return 'feel';
    return 'pending';
  };

  const fade = (a: number, b: number) => interpolate(f, [a, a + 10, b - 10, b], [0, 1, 1, 0], clamp);
  const cardOpacity = sp.card && sp.stage !== 'credit' ? fade(seg.s, seg.e) : 0;
  const creditOpacity = sp.stage === 'credit' ? interpolate(f, [seg.s, seg.s + 14], [0, 1], clamp) : 0;
  const bannerScale = sp.banner ? spring({ frame: f - seg.s, fps, config: { damping: 11, stiffness: 160 } }) : 0;
  const stageChip = sp.stage === 'learn' ? ['ধাপ ১ · শেখা', GREEN] : sp.stage === 'test' ? ['ধাপ ২ · পরীক্ষা', AMBER] : sp.stage === 'tour' ? ['ডিভাইস পরিচিতি', GREEN_D] : ['', GREEN];

  return (
    <AbsoluteFill style={{ background: BG, fontFamily: FONT, color: INK }}>
      {/* header: stage + instruction */}
      <div style={{ position: 'absolute', left: 60, right: 60, top: 22, height: 112, display: 'flex', alignItems: 'center', gap: 30, opacity: sp.stage === 'intro' || sp.stage === 'credit' ? 0 : 1 }}>
        <div style={{ background: stageChip[1] as string, color: '#fff', fontSize: 34, fontWeight: 700, padding: '10px 28px', borderRadius: 999, whiteSpace: 'nowrap' }}>{stageChip[0]}</div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 48, fontWeight: 700, lineHeight: 1.15 }}>{sp.cap}</div>
          {sp.sub && <div style={{ fontSize: 28, color: MUTED, marginTop: 4 }}>{sp.sub}</div>}
        </div>
      </div>

      {/* three blocks: buttons | brain + speaker | motors */}
      <Panel x={60} w={560} title="Push button" sub="তুমি চাপো" glow={glow('buttons') || (inStage && pressed > 0)}>
        <div style={{ display: 'grid', gridTemplateColumns: '170px 170px', gap: '18px 28px' }}>
          {[1, 4, 2, 5, 3, 6].map((d) => <Btn key={d} d={d} down={!!(pressed & (1 << (d - 1)))} bad={!!sp.bad} />)}
        </div>
        <div style={{ marginTop: 24, width: 368, height: 56, borderRadius: 20, border: `3px solid ${LINE}`, background: '#fff', boxShadow: `0 6px 0 ${LINE}`, color: MUTED, fontSize: 30, fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>Space</div>
      </Panel>

      <Panel x={1300} w={560} title="কম্পন motor" sub={inStage && sp.stage === 'test' ? 'পরীক্ষায় বন্ধ' : 'আঙুলে অনুভব করো'} glow={glow('motors') || (inStage && motors > 0)}>
        <div style={{ display: 'grid', gridTemplateColumns: '170px 170px', gap: '18px 28px' }}>
          {[1, 4, 2, 5, 3, 6].map((d) => <Motor key={d} d={d} on={!!(motors & (1 << (d - 1)))} f={f} />)}
        </div>
        <div style={{ marginTop: 12, fontSize: 30, fontWeight: 700, color: motors ? GREEN_D : sp.stage === 'test' ? AMBER : MUTED }}>
          {motors ? `কাঁপছে: ${dotsOf(motors).map((d) => `D${d}`).join(' + ')}` : sp.stage === 'test' ? 'কম্পন নেই' : 'অপেক্ষা'}
        </div>
      </Panel>

      <div style={{ position: 'absolute', left: 660, top: 150, width: 600, height: 590 }}>
        <svg width={600} height={590} style={{ position: 'absolute', left: 0, top: 0 }}>
          <Flow x1={-34} y1={330} x2={96} y2={330} on={pressed > 0} f={f} />
          <Flow x1={504} y1={330} x2={636} y2={330} on={motors > 0} f={f} />
          <Flow x1={300} y1={236} x2={300} y2={190} on={speaking || glow('speaker')} f={f} />
        </svg>
        <div style={{ position: 'absolute', left: 205, top: 18, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <Speaker on={speaking || (glow('speaker') && Math.floor(f / 10) % 2 === 0)} f={f} glow={glow('speaker')} />
        </div>
        <div style={{ position: 'absolute', left: 150, top: 240 }}>
          <Esp glow={glow('esp')} active={pressed > 0 || motors > 0 || speaking} f={f} />
        </div>

        {/* verdict banner */}
        {sp.banner && (
          <div style={{
            position: 'absolute', left: 40, right: 40, top: 470, height: 100, borderRadius: 28, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: sp.banner.kind === 'ok' ? GREEN : RED, color: '#fff', fontSize: 52, fontWeight: 800, transform: `scale(${bannerScale})`,
            boxShadow: '0 10px 30px rgba(0,0,0,0.18)',
          }}>{sp.banner.text}</div>
        )}
      </div>

      {/* bottom row: what was said, what the user wrote, the cells */}
      {inStage && (
        <div style={{ position: 'absolute', left: 60, right: 60, top: 770, height: 270, display: 'flex', gap: 40, alignItems: 'center' }}>
          <div style={{ flex: 1, height: 250, borderRadius: 32, background: '#fff', border: `3px solid ${LINE}`, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
            <div style={{ fontSize: 30, color: MUTED }}>Speaker যা বলেছে</div>
            <div style={{ fontSize: 76, fontWeight: 700, marginTop: 2, color: spokenShown ? INK : '#b3c0b8' }}>{spokenShown ? data.word : '? ? ?'}</div>
            <div style={{ fontSize: 30, color: MUTED, marginTop: 8 }}>তোমার লেখা: <b style={{ color: GREEN_D, fontSize: 40 }}>{typedText || '…'}</b></div>
          </div>
          <div style={{ display: 'flex', gap: 28, justifyContent: 'center', alignItems: 'center', flex: 1.1 }}>
            {steps.map((s, i) => (
              <div key={i} style={{ transform: sp.cursor === i && (cellState(i) === 'feel' || cellState(i) === 'bad') ? `translateX(${Math.sin(f * 2.4) * 3}px)` : 'none' }}>
                <Cell mask={cellState(i) === 'bad' && sp.pressed ? sp.pressed : s.mask} state={cellState(i)} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* title cards */}
      {sp.card && sp.stage !== 'credit' && (
        <AbsoluteFill style={{ background: BG, alignItems: 'center', justifyContent: 'center', textAlign: 'center', opacity: cardOpacity }}>
          <div style={{ fontSize: sp.stage === 'intro' ? 88 : 120, fontWeight: 800, color: sp.stage === 'test' ? AMBER : sp.stage === 'learn' ? GREEN : INK, padding: '0 100px' }}>{sp.card.title}</div>
          <div style={{ fontSize: 44, color: MUTED, marginTop: 30 }}>{sp.card.sub}</div>
        </AbsoluteFill>
      )}

      {/* credit */}
      {sp.stage === 'credit' && (
        <AbsoluteFill style={{ background: BG, alignItems: 'center', justifyContent: 'center', textAlign: 'center', opacity: creditOpacity }}>
          <div style={{ fontSize: 68, fontWeight: 800 }}>বাংলা Braille শেখা ও পরীক্ষা</div>
          <div style={{ display: 'flex', gap: 40, marginTop: 50 }}>
            {[
              ['ধাপ ১ · শেখা', 'শোনো → কম্পন → চাপো', `${BN(LEARN.steps.length)}টি অক্ষর · ${BN(STAGE_PRESSES.learn)} বার চাপা`, GREEN],
              ['ধাপ ২ · পরীক্ষা', 'শুধু শোনো → চাপো', `${BN(TEST.steps.length)}টি অক্ষর · ${BN(STAGE_PRESSES.test)} বার চাপা`, AMBER],
            ].map(([a, b, c, col]) => (
              <div key={a} style={{ width: 640, padding: '30px 20px', borderRadius: 28, background: '#fff', border: `3px solid ${LINE}` }}>
                <div style={{ fontSize: 40, fontWeight: 800, color: col as string }}>{a}</div>
                <div style={{ fontSize: 34, marginTop: 10 }}>{b}</div>
                <div style={{ fontSize: 30, color: MUTED, marginTop: 8 }}>{c}</div>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 30, color: MUTED, marginTop: 56 }}>This app is developed for the EEE 416 course by</div>
          <div style={{ fontSize: 38, marginTop: 14, fontWeight: 600 }}>Mishat Hasan Milon · Khalid Mehebub · Md. Adib Hasan Audhi · Santu Nag</div>
          <div style={{ fontSize: 24, color: MUTED, marginTop: 44, maxWidth: 1500 }}>সিমুলেশন। কার-চিহ্ন ও যুক্তাক্ষরের নিয়ম বাংলাদেশের Braille চার্টের সাথে চূড়ান্ত যাচাই বাকি। বাংলা voice: Microsoft Edge neural TTS (বাংলাদেশ)।</div>
        </AbsoluteFill>
      )}

      {/* sound */}
      {audio.map((a, i) => (
        <Sequence key={i} from={a.f} durationInFrames={a.dur ?? 240}>
          <Audio src={staticFile(a.src)} volume={a.vol} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
