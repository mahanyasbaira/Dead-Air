import React, { useEffect, useState } from 'react';
import type { Caption } from '@remotion/captions';
import { AbsoluteFill, Easing, cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { colour, font, size } from './theme';

export type CaptionLine = { text: string; startMs: number; endMs: number; speaker?: string };

const MAX_CHARS = 84;
const GAP_MS = 600;
const HOLD_MS = 200;
const ARRIVE = Easing.bezier(0.25, 0.8, 0.25, 1);

type SpokenCaption = Caption & { speaker?: string };

// Groups captions into on-screen lines. A caption with a speaker is one spoken line and stays whole.
// Word-level captions from faster-whisper (text with leading spaces) are joined: a new line starts after
// a sentence end, a pause, a page break or MAX_CHARS.
export const toLines = (captions: SpokenCaption[]): CaptionLine[] => {
  const sorted = [...captions].sort((a, b) => a.startMs - b.startMs);
  if (sorted.every((c) => c.speaker)) {
    return sorted.map((c) => ({ text: c.text.trim(), startMs: c.startMs, endMs: c.endMs, speaker: c.speaker }));
  }
  const lines: CaptionLine[] = [];
  let current: CaptionLine | null = null;
  let breakNext = false;
  for (const c of sorted) {
    const text = c.text;
    const joined: string = current ? current.text + text : text.trimStart();
    const startNew =
      current === null || breakNext || c.startMs - current.endMs > GAP_MS || joined.trim().length > MAX_CHARS;
    if (startNew) {
      if (current) lines.push(current);
      current = { text: text.trim(), startMs: c.startMs, endMs: c.endMs };
    } else if (current) {
      current = { text: joined, startMs: current.startMs, endMs: c.endMs };
    }
    breakNext = Boolean(c.pageBreakAfter) || /[.?!]["”]?$/.test(text.trim());
  }
  if (current) lines.push(current);
  return lines.map((l) => ({ ...l, text: l.text.trim() }));
};

type Props = { src?: string };

// Reads public/<src> and shows the line being spoken, with who is speaking. Each line arrives with a
// short rise and fade, and leaves with a quick fade.
export const Captions: React.FC<Props> = ({ src = 'captions.json' }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const [lines, setLines] = useState<CaptionLine[] | null>(null);
  const [handle] = useState(() => delayRender(`Loading ${src}`));

  useEffect(() => {
    fetch(staticFile(src))
      .then(async (res) => {
        if (res.status === 404) {
          setLines([]);
          return;
        }
        if (!res.ok) throw new Error(`${src}: HTTP ${res.status}`);
        const data: unknown = await res.json();
        if (!Array.isArray(data)) throw new Error(`${src} must be an array of captions`);
        setLines(toLines(data as SpokenCaption[]));
      })
      .then(() => continueRender(handle))
      .catch((err: unknown) => cancelRender(err));
  }, [handle, src]);

  if (!lines) return null;
  const ms = (frame / fps) * 1000;
  const line = lines.find((l) => ms >= l.startMs && ms < l.endMs + HOLD_MS);
  if (!line) return null;

  const since = ms - line.startMs;
  const left = line.endMs + HOLD_MS - ms;
  const arrive = interpolate(since, [0, 320], [0, 1], { extrapolateRight: 'clamp', easing: ARRIVE });
  const leave = interpolate(left, [0, 160], [0, 1], { extrapolateRight: 'clamp' });
  const opacity = Math.min(arrive, leave);
  const portrait = width < 1200;
  const theo = line.speaker === 'Theo';

  return (
    // Left-aligned on the 120 px margin and at most 1180 px wide, so the line never covers the
    // bottom-right corner, where the agenda slide puts the message the viewer is meant to miss.
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'flex-start', paddingBottom: portrait ? 360 : 72, paddingLeft: portrait ? 80 : 120 }}>
      <div style={{ maxWidth: portrait ? 920 : 1180, opacity, transform: `translateY(${(1 - arrive) * 14}px)` }}>
        {line.speaker ? (
          <div
            style={{
              display: 'inline-block',
              marginBottom: 10,
              padding: '4px 14px',
              fontFamily: font.mono,
              fontSize: size.s,
              color: theo ? colour.ink : colour.paper,
              background: theo ? colour.paper : colour.loss,
              border: `2px solid ${theo ? colour.ink : colour.loss}`,
            }}
          >
            {line.speaker}
          </div>
        ) : null}
        <div style={{ fontFamily: font.sans, fontSize: size.m, lineHeight: 1.6, textAlign: 'left', textWrap: 'balance' }}>
          {/* Inline box so the ink background hugs each wrapped line. */}
          <span
            style={{
              background: colour.ink,
              color: colour.paper,
              padding: '6px 20px',
              boxShadow: '0 0 0 2px rgba(245,242,234,0.28)',
              boxDecorationBreak: 'clone',
              WebkitBoxDecorationBreak: 'clone',
            }}
          >
            {line.text}
          </span>
        </div>
      </div>
    </AbsoluteFill>
  );
};
