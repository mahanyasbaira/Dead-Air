import React from 'react';
import { AbsoluteFill, Audio, Easing, Sequence, interpolate, random, staticFile, useCurrentFrame } from 'remotion';
import { colour } from './theme';

// Film-wide motion and sound. Cuts get a punch (incoming shot settles from a slight zoom and blur, with a
// whoosh); the missed message gets one glitch and a hit; everything drifts a few pixels like a handheld camera.

const OUT = Easing.bezier(0.25, 0.8, 0.25, 1);

export type FxPlan = { cuts: number[]; miss: number; pops: number[]; clicks: number[]; pings: number[] };

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

// Smooth pseudo-noise from seeded random, so drift needs no extra package.
const smooth = (key: string, t: number) => {
  const i = Math.floor(t);
  const f = t - i;
  const a = random(`${key}${i}`) * 2 - 1;
  const b = random(`${key}${i + 1}`) * 2 - 1;
  const s = f * f * (3 - 2 * f);
  return a + (b - a) * s;
};

export const Stage: React.FC<{ plan: FxPlan; children: React.ReactNode }> = ({ plan, children }) => {
  const f = useCurrentFrame();
  // Cut punch: the 10 frames after each cut.
  let punch = 0;
  for (const c of plan.cuts) {
    const k = f - c;
    if (k >= 0 && k < 14) punch = Math.max(punch, interpolate(k, [0, 14], [1, 0], { ...clamp, easing: OUT }));
  }
  // Glitch: 10 frames from the miss, strongest at the start.
  const g = f - plan.miss;
  const glitching = g >= 0 && g < 10;
  const split = glitching ? 6 + random(`s${g}`) * 10 : 0;
  const gx = glitching ? (random(`x${g}`) - 0.5) * 40 : 0;
  const gy = glitching ? (random(`y${g}`) - 0.5) * 16 : 0;
  const skew = glitching && g % 3 === 0 ? (random(`k${g}`) - 0.5) * 8 : 0;
  // Handheld drift.
  const t = f / 50;
  const dx = smooth('dx', t) * 4;
  const dy = smooth('dy', t + 9) * 3;
  const rot = smooth('dr', t + 17) * 0.15;
  const scale = 1.02 + punch * 0.07;
  const blur = punch * 9;
  const filters = [blur > 0.3 ? `blur(${blur.toFixed(2)}px)` : '', glitching ? 'url(#fx-rgb)' : ''].filter(Boolean).join(' ');
  return (
    <AbsoluteFill style={{ overflow: 'hidden', background: colour.paper }}>
      <svg width={0} height={0} style={{ position: 'absolute' }}>
        <filter id="fx-rgb" colorInterpolationFilters="sRGB" x="-5%" y="0" width="110%" height="100%">
          <feColorMatrix in="SourceGraphic" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
          <feColorMatrix in="SourceGraphic" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
          <feColorMatrix in="SourceGraphic" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
          <feOffset in="r" dx={split} result="ro" />
          <feOffset in="b" dx={-split} result="bo" />
          <feBlend in="ro" in2="g" mode="screen" result="rg" />
          <feBlend in="rg" in2="bo" mode="screen" />
        </filter>
      </svg>
      <AbsoluteFill
        style={{
          transform: `translate(${dx + gx}px, ${dy + gy}px) rotate(${rot}deg) skewX(${skew}deg) scale(${scale})`,
          filter: filters || undefined,
        }}
      >
        {children}
      </AbsoluteFill>
      {/* Flash on each cut and a red flash on the miss */}
      {plan.cuts.map((c) => {
        const k = f - c;
        if (k < 0 || k > 6) return null;
        return <AbsoluteFill key={c} style={{ background: colour.paper, opacity: interpolate(k, [0, 6], [0.55, 0], clamp) }} />;
      })}
      {g >= 0 && g < 8 ? <AbsoluteFill style={{ background: colour.loss, opacity: interpolate(g, [0, 8], [0.35, 0], clamp), mixBlendMode: 'multiply' }} /> : null}
      {glitching
        ? [0, 1, 2].map((i) => (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: `${random(`bar${g}-${i}`) * 100}%`,
                height: 4 + random(`bh${g}-${i}`) * 26,
                background: i === 1 ? colour.loss : colour.ink,
                opacity: 0.18 + random(`bo${g}-${i}`) * 0.25,
                transform: `translateX(${(random(`bx${g}-${i}`) - 0.5) * 120}px)`,
              }}
            />
          ))
        : null}
    </AbsoluteFill>
  );
};

const tile = (seed: number) =>
  `url("data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='256' height='256'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' seed='${seed}' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .1  0 0 0 0 .1  0 0 0 0 .09  0 0 0 .55 0'/></filter><rect width='256' height='256' filter='url(%23n)'/></svg>`,
  )}")`;
const TILES = [tile(1), tile(7), tile(13)];

export const Finish: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <>
      <AbsoluteFill
        style={{
          pointerEvents: 'none',
          backgroundImage: TILES[f % 3],
          opacity: 0.07,
          mixBlendMode: 'multiply',
          backgroundPosition: `${Math.floor(random(`gx${f}`) * 256)}px ${Math.floor(random(`gy${f}`) * 256)}px`,
        }}
      />
      <AbsoluteFill style={{ pointerEvents: 'none', background: 'radial-gradient(ellipse at center, transparent 58%, rgba(26,25,22,0.13) 100%)' }} />
    </>
  );
};

// Music ducks under dialogue; sound effects sit on their frames.
export const Soundtrack: React.FC<{ plan: FxPlan; speech: [number, number][]; total: number }> = ({ plan, speech, total }) => {
  const duck = (f: number) => {
    let v = 1;
    for (const [s, e] of speech) {
      v = Math.min(v, interpolate(f, [s - 8, s + 2, e, e + 16], [1, 0.32, 0.32, 1], clamp));
    }
    const fadeOut = interpolate(f, [total - 60, total], [1, 0], clamp);
    return 0.55 * v * fadeOut;
  };
  const sfx = (name: string, frames: number[], volume: number, len = 40) =>
    frames.map((fr) => (
      <Sequence key={`${name}${fr}`} from={Math.max(0, fr)} durationInFrames={len} layout="none">
        <Audio src={staticFile(`sfx/${name}.wav`)} volume={volume} />
      </Sequence>
    ));
  return (
    <>
      <Audio src={staticFile('music/bed.wav')} volume={duck} />
      {sfx('whoosh', plan.cuts.map((c) => c - 6), 0.35, 20)}
      {sfx('impact', [plan.miss], 0.8, 40)}
      {sfx('glitch', [plan.miss], 0.35, 16)}
      {sfx('pop', plan.pops, 0.3, 6)}
      {sfx('click', plan.clicks, 0.45, 4)}
      {sfx('ping', plan.pings, 0.4, 22)}
    </>
  );
};

// A big word that pops in over dense footage so a viewer knows what they are looking at.
export const Stamp: React.FC<{ word: string; n?: string }> = ({ word, n }) => {
  const f = useCurrentFrame();
  const pop = interpolate(f, [4, 10, 14], [0, 1.12, 1], { ...clamp, easing: OUT });
  const line = interpolate(f, [10, 24], [0, 1], { ...clamp, easing: OUT });
  return (
    <div style={{ position: 'absolute', right: 96, top: 84, textAlign: 'right', transform: `scale(${pop})`, transformOrigin: 'right top', opacity: Math.min(1, pop * 2) }}>
      {n ? <div style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 26, color: colour.loss, letterSpacing: '0.08em' }}>{n}</div> : null}
      <div style={{ fontFamily: '"IBM Plex Sans", sans-serif', fontWeight: 700, fontSize: 96, letterSpacing: '-0.03em', color: colour.ink, lineHeight: 1, background: colour.paper, padding: '6px 14px' }}>{word}</div>
      <div style={{ height: 8, background: colour.loss, width: `${line * 100}%`, marginLeft: 'auto' }} />
    </div>
  );
};

// The end card's links, large enough to read on a phone.
export const EndLinks: React.FC = () => {
  const f = useCurrentFrame();
  const a = interpolate(f, [20, 38], [0, 1], { ...clamp, easing: OUT });
  const b = interpolate(f, [30, 48], [0, 1], { ...clamp, easing: OUT });
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top: 682, display: 'flex', flexDirection: 'column', alignItems: 'center', background: colour.paper, paddingBottom: 12 }}>
      <div style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 60, color: colour.ink, opacity: a, transform: `translateY(${(1 - a) * 24}px)` }}>dead-air-src.vercel.app</div>
      <div style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 32, color: colour.grey1, marginTop: 14, opacity: b, transform: `translateY(${(1 - b) * 18}px)` }}>github.com/mahanyasbaira/Dead-Air</div>
    </div>
  );
};
