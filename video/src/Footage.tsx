import React, { useEffect, useState } from 'react';
import {
  AbsoluteFill,
  Easing,
  Img,
  OffthreadVideo,
  continueRender,
  delayRender,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { colour, font, size } from './theme';

// Real footage for the Main cut: a title card, the two app captures (public/capture/, made by
// scripts/capture-apps.mjs), real repository files (public/code/) and a committed Kiro screenshot
// (public/evidence/). Nothing here is invented: every pixel comes from the app or the repository.

const fade = (frame: number, total: number, edge = 8) =>
  interpolate(frame, [0, edge, total - edge, total], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

const Label: React.FC<{ kicker: string; title: string; note?: string }> = ({ kicker, title, note }) => (
  <div style={{ position: 'absolute', top: 120, left: 120, width: 1000, fontFamily: font.sans, color: colour.ink }}>
    <div style={{ fontFamily: font.mono, fontSize: size.s, color: colour.grey1, marginBottom: 20 }}>{kicker}</div>
    <div style={{ fontSize: size.l, fontWeight: 500, lineHeight: 1.1 }}>{title}</div>
    {note ? <div style={{ fontSize: 30, color: colour.grey1, marginTop: 24, lineHeight: 1.4, maxWidth: 900 }}>{note}</div> : null}
  </div>
);

export const TitleCard: React.FC<{ kicker: string; title: string }> = ({ kicker, title }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const ease = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.25, 0.8, 0.25, 1) } as const;
  const kick = interpolate(frame, [0, 18], [0, 1], ease);
  const rule = interpolate(frame, [20, 60], [0, 1], { ...ease, easing: Easing.bezier(0.45, 0, 0.1, 1) });
  return (
    <AbsoluteFill style={{ background: colour.paper, opacity: fade(frame, durationInFrames, 10) }}>
      <div style={{ position: 'absolute', top: 360, left: 120, fontFamily: font.sans, color: colour.ink }}>
        <div style={{ fontFamily: font.mono, fontSize: 30, color: colour.grey1, marginBottom: 28, opacity: kick, transform: `translateY(${(1 - kick) * 12}px)` }}>
          {kicker}
        </div>
        <div style={{ fontSize: 112, fontWeight: 500, lineHeight: 1.05, letterSpacing: '-0.02em', display: 'flex', gap: '0.26em' }}>
          {title.split(' ').map((word, i) => {
            const k = interpolate(frame, [6 + i * 3, 30 + i * 3], [0, 1], ease);
            return (
              <span key={i} style={{ display: 'inline-block', overflow: 'hidden', paddingBottom: 8 }}>
                <span style={{ display: 'inline-block', transform: `translateY(${(1 - k) * 110}%)`, opacity: k }}>{word}</span>
              </span>
            );
          })}
        </div>
        <div style={{ marginTop: 40, height: 3, width: 760 * rule, background: colour.loss }} />
      </div>
    </AbsoluteFill>
  );
};

type CaptureProps = {
  src: string;
  from: number;
  seconds: number;
  frame: 'phone' | 'screen';
  kicker: string;
  title: string;
  note?: string;
  callout?: { at: number; text: string };
  /** Punch-ins on the phone: capture second, seconds held, scale, and the point (0..1 of the screen height) to centre. */
  zooms?: { at: number; hold: number; scale: number; y: number }[];
};
const ARRIVE = Easing.bezier(0.25, 0.8, 0.25, 1);

// Plays `seconds` of a capture starting at `from` seconds, stretched or squeezed to fill the part.
export const Capture: React.FC<CaptureProps> = ({ src, from, seconds, frame: kind, kicker, title, note, callout, zooms }) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const playbackRate = (seconds * fps) / durationInFrames;
  const enter = interpolate(frame, [0, 27], [0, 1], { extrapolateRight: 'clamp', easing: ARRIVE });
  const push = interpolate(frame, [0, durationInFrames], [1, 1.035]);
  // The callout appears when the capture reaches `at` seconds.
  const calloutFrame = callout ? ((callout.at - from) * fps) / playbackRate : Infinity;
  const show = interpolate(frame - calloutFrame, [0, 24], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ARRIVE });
  const video = (
    <OffthreadVideo src={staticFile(src)} startFrom={Math.round(from * fps)} playbackRate={playbackRate} muted style={{ width: '100%', height: '100%' }} />
  );
  if (kind === 'phone') {
    const w = 390 * 1.12;
    const h = 844 * 1.12;
    // Strongest active punch-in; each eases in over 12 frames and out over 14.
    let zoom = { p: 0, scale: 1, y: 0.5 };
    for (const z of zooms ?? []) {
      const a = ((z.at - from) * fps) / playbackRate;
      const b = a + z.hold * fps;
      const p = Math.min(
        interpolate(frame, [a, a + 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ARRIVE }),
        interpolate(frame, [b, b + 14], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.45, 0, 0.1, 1) }),
      );
      if (p > zoom.p) zoom = { p, scale: z.scale, y: z.y };
    }
    const top0 = (1080 - h) / 2 - 14;
    const focusY = top0 + 14 + zoom.y * h;
    const zs = 1 + (zoom.scale - 1) * zoom.p;
    const shiftY = (540 - focusY) * zoom.p;
    const shiftX = -480 * zoom.p * (1 - show);
    return (
      <AbsoluteFill style={{ background: colour.paper, opacity: fade(frame, durationInFrames) }}>
        <div style={{ opacity: 1 - zoom.p * (1 - show) * 0.9 }}>
          <Label kicker={kicker} title={title} note={note} />
        </div>
        {callout && show > 0 ? (
          <div style={{ position: 'absolute', right: 200 + w + 28 + 24, top: 470, display: 'flex', alignItems: 'center', gap: 0, opacity: show }}>
            <div
              style={{
                maxWidth: 420,
                padding: '14px 20px',
                background: colour.loss,
                color: colour.paper,
                fontFamily: font.sans,
                fontSize: 28,
                lineHeight: 1.35,
                transform: `translateX(${(1 - show) * -16}px)`,
              }}
            >
              {callout.text}
            </div>
            <div style={{ width: 120 * show, height: 3, background: colour.loss }} />
            <div style={{ width: 14, height: 14, borderRadius: 7, background: colour.loss, marginLeft: -4 }} />
          </div>
        ) : null}
        <div
          style={{
            position: 'absolute',
            right: 200,
            transform: `translate(${shiftX}px, ${(1 - enter) * 60 + shiftY}px) scale(${push * zs})`,
            transformOrigin: `50% ${zoom.y * 100}%`,
            opacity: enter,
            top: top0,
            width: w + 28,
            height: h + 28,
            borderRadius: 56,
            background: colour.ink,
            padding: 14,
            boxShadow: '0 30px 80px rgba(26,25,22,0.22)',
          }}
        >
          <div style={{ width: w, height: h, borderRadius: 44, overflow: 'hidden', background: colour.paper, position: 'relative' }}>
            {video}
            <div
              style={{
                position: 'absolute',
                top: '-10%',
                bottom: '-10%',
                width: '35%',
                left: `${interpolate(frame, [18, 52], [-60, 160], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.45, 0, 0.1, 1) })}%`,
                transform: 'skewX(-18deg)',
                background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.45), transparent)',
                pointerEvents: 'none',
              }}
            />
          </div>
        </div>
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ background: colour.paper, opacity: fade(frame, durationInFrames) }}>
      <div style={{ position: 'absolute', top: 64, left: 120, fontFamily: font.sans, color: colour.ink, display: 'flex', alignItems: 'baseline', gap: 28 }}>
        <span style={{ fontSize: 52, fontWeight: 500, letterSpacing: '-0.02em' }}>{title}</span>
        <span style={{ fontFamily: font.mono, fontSize: size.s, color: colour.grey1 }}>{kicker}</span>
      </div>
      <div
        style={{
          position: 'absolute',
          left: 240,
          top: 170,
          width: 1440,
          height: 810,
          borderRadius: 20,
          overflow: 'hidden',
          border: `2px solid ${colour.grey3}`,
          boxShadow: '0 2px 6px rgba(26,25,22,0.06), 0 30px 80px rgba(26,25,22,0.16)',
          transform: `translateY(${(1 - enter) * 50}px) scale(${push})`,
          opacity: enter,
        }}
      >
        {video}
      </div>
    </AbsoluteFill>
  );
};

const useText = (file: string): string | null => {
  const [text, setText] = useState<string | null>(null);
  const [handle] = useState(() => delayRender(`Loading ${file}`));
  useEffect(() => {
    fetch(staticFile(file))
      .then((r) => r.text())
      .then((t) => {
        setText(t);
        continueRender(handle);
      })
      .catch(() => continueRender(handle));
  }, [file, handle]);
  return text;
};

// A real file from the repository, scrolling slowly.
export const CodeView: React.FC<{ file: string; path: string; kicker: string; lines?: number; scroll?: number }> = ({
  file,
  path,
  kicker,
  lines = 40,
  scroll = 0,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const text = useText(file);
  const y = interpolate(frame, [0, durationInFrames], [0, -scroll], { extrapolateRight: 'clamp' });
  const rows = (text ?? '').split('\n').slice(0, lines);
  return (
    <AbsoluteFill style={{ background: colour.ink, opacity: fade(frame, durationInFrames) }}>
      <div style={{ position: 'absolute', top: 56, left: 120, right: 120, display: 'flex', justifyContent: 'space-between', fontFamily: font.mono, fontSize: size.s }}>
        <span style={{ color: '#DCD8CF' }}>{path}</span>
        <span style={{ color: '#9d9a92' }}>{kicker}</span>
      </div>
      <div
        style={{
          position: 'absolute',
          top: 130,
          left: 120,
          right: 120,
          bottom: 250,
          overflow: 'hidden',
          maskImage: 'linear-gradient(to bottom, black 75%, transparent)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 75%, transparent)',
        }}
      >
        <pre style={{ margin: 0, transform: `translateY(${y}px)`, fontFamily: font.mono, fontSize: 26, lineHeight: 1.55, color: '#DCD8CF' }}>
          {rows.map((r, i) => (
            <div key={i} style={{ display: 'flex', gap: 32 }}>
              <span style={{ color: '#6B6861', width: 48, flexShrink: 0, textAlign: 'right' }}>{i + 1}</span>
              <span style={{ color: r.trimStart().startsWith('//') ? '#9d9a92' : '#DCD8CF', whiteSpace: 'pre' }}>{r}</span>
            </div>
          ))}
        </pre>
      </div>
    </AbsoluteFill>
  );
};

// A committed screenshot, zooming from one region to another. Regions are fractions of the image.
type Region = { x: number; y: number; w: number };
export const EvidenceZoom: React.FC<{ src: string; imgW: number; imgH: number; from: Region; to: Region; kicker: string; title: string }> = ({
  src,
  imgW,
  imgH,
  from,
  to,
  kicker,
  title,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = interpolate(frame, [0, durationInFrames], [0, 1], { extrapolateRight: 'clamp' });
  const ease = t * t * (3 - 2 * t);
  const r = { x: from.x + (to.x - from.x) * ease, y: from.y + (to.y - from.y) * ease, w: from.w + (to.w - from.w) * ease };
  const scale = 1920 / (r.w * imgW);
  return (
    <AbsoluteFill style={{ background: colour.ink, overflow: 'hidden', opacity: fade(frame, durationInFrames) }}>
      <Img
        src={staticFile(src)}
        style={{
          position: 'absolute',
          width: imgW,
          height: imgH,
          transformOrigin: '0 0',
          transform: `scale(${scale}) translate(${-r.x * imgW}px, ${-r.y * imgH}px)`,
        }}
      />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 330, background: 'linear-gradient(to bottom, rgba(26,25,22,0), rgba(26,25,22,0.92) 55%)' }} />
      <div style={{ position: 'absolute', top: 36, left: 48, padding: '10px 20px', background: colour.ink, fontFamily: font.sans }}>
        <span style={{ fontFamily: font.mono, fontSize: size.s, color: '#9d9a92', marginRight: 20 }}>{kicker}</span>
        <span style={{ fontSize: 30, color: colour.paper }}>{title}</span>
      </div>
    </AbsoluteFill>
  );
};
