import React, { useEffect, useState } from 'react';
import type { Caption } from '@remotion/captions';
import { AbsoluteFill, cancelRender, continueRender, delayRender, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { colour, font, size } from './theme';

export type CaptionLine = { text: string; startMs: number; endMs: number };

const MAX_CHARS = 84;
const GAP_MS = 600;
const HOLD_MS = 200;

// Groups captions into on-screen lines. Works for one caption per spoken line
// and for word-level captions from faster-whisper (text with leading spaces):
// a new line starts after a sentence end, a pause, a page break or MAX_CHARS.
export const toLines = (captions: Caption[]): CaptionLine[] => {
  const lines: CaptionLine[] = [];
  let current: CaptionLine | null = null;
  let breakNext = false;
  for (const c of [...captions].sort((a, b) => a.startMs - b.startMs)) {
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

// Reads public/<src> (an array of @remotion/captions Caption objects) and shows
// the line being spoken at the current frame.
export const Captions: React.FC<Props> = ({ src = 'captions.json' }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const [lines, setLines] = useState<CaptionLine[] | null>(null);
  const [handle] = useState(() => delayRender(`Loading ${src}`));

  useEffect(() => {
    fetch(staticFile(src))
      .then(async (res) => {
        if (res.status === 404) {
          console.warn(`${src} not found; no captions shown`);
          setLines([]);
          return;
        }
        if (!res.ok) throw new Error(`${src}: HTTP ${res.status}`);
        const data: unknown = await res.json();
        if (!Array.isArray(data)) throw new Error(`${src} must be an array of captions`);
        setLines(toLines(data as Caption[]));
      })
      .then(() => continueRender(handle))
      .catch((err: unknown) => cancelRender(err));
  }, [handle, src]);

  if (!lines) return null;
  const ms = (frame / fps) * 1000;
  const line = lines.find((l) => ms >= l.startMs && ms < l.endMs + HOLD_MS);
  if (!line) return null;

  const portrait = width < 1200;
  return (
    // Left-aligned on the 120 px margin and at most 1180 px wide, so the line
    // never covers the bottom-right corner, where the agenda slide puts the
    // message the viewer is meant to miss.
    <AbsoluteFill
      style={{
        justifyContent: 'flex-end',
        alignItems: 'flex-start',
        paddingBottom: portrait ? 360 : 72,
        paddingLeft: portrait ? 80 : 120,
      }}
    >
      <div
        style={{
          maxWidth: portrait ? 920 : 1180,
          fontFamily: font.sans,
          fontSize: size.m,
          lineHeight: 1.6,
          textAlign: 'left',
          textWrap: 'balance',
        }}
      >
        {/* Inline box so the ink background hugs each wrapped line. */}
        <span
          style={{
            background: colour.ink,
            color: colour.paper,
            padding: '6px 20px',
            boxDecorationBreak: 'clone',
            WebkitBoxDecorationBreak: 'clone',
          }}
        >
          {line.text}
        </span>
      </div>
    </AbsoluteFill>
  );
};
