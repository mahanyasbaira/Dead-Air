import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { plain, type Shot } from './shots';
import { colour, font, size } from './theme';

type Props = { shot: Shot; total: number; cut: 'Main' | 'Vertical' };

// A labelled empty slot: which shot, when, and where its footage comes from.
export const Placeholder: React.FC<Props> = ({ shot, total, cut }) => {
  const frame = useCurrentFrame();
  const { width, durationInFrames } = useVideoConfig();
  const portrait = width < 1200;
  const margin = portrait ? 80 : 120;
  const progress = durationInFrames > 1 ? frame / (durationInFrames - 1) : 1;
  const lastFrame = shot.startFrame + shot.durationInFrames - 1;

  return (
    <AbsoluteFill style={{ background: colour.paper, color: colour.ink, fontFamily: font.sans }}>
      <div style={{ position: 'absolute', top: 0, left: 0, height: 2, width: `${progress * 100}%`, background: colour.ink }} />
      <div
        style={{
          position: 'absolute',
          top: margin,
          left: margin,
          right: margin,
          display: 'flex',
          flexDirection: 'column',
          gap: 32,
        }}
      >
        <div style={{ fontFamily: font.mono, fontSize: size.s, color: colour.grey1, display: 'flex', gap: 32, flexWrap: 'wrap' }}>
          <span>Placeholder</span>
          <span>
            {cut} shot {shot.id} of {total}
          </span>
          <span>{shot.time}</span>
          <span>
            frames {shot.startFrame}–{lastFrame}
          </span>
        </div>
        <div style={{ height: 1, background: colour.grey3 }} />
        <div style={{ fontSize: portrait ? size.m : size.l, fontWeight: 500, letterSpacing: '-0.02em', lineHeight: 1.15, maxWidth: '62ch' }}>
          {plain(shot.shot)}
        </div>
        <div style={{ fontSize: size.m * 0.75, lineHeight: 1.4, color: colour.grey1, maxWidth: '62ch' }}>{plain(shot.source)}</div>
        {shot.voice === null ? (
          <div style={{ fontSize: size.s, color: colour.grey1 }}>No voice line.</div>
        ) : null}
      </div>
      <div
        style={{
          position: 'absolute',
          right: margin,
          top: portrait ? undefined : margin,
          bottom: portrait ? margin : undefined,
          fontFamily: font.mono,
          fontSize: size.s,
          color: colour.grey2,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {String(frame).padStart(4, '0')} / {durationInFrames}
      </div>
    </AbsoluteFill>
  );
};
