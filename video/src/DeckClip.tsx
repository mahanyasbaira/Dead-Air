import React from 'react';
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from 'remotion';
import { rangeFrames, type DeckRange } from './edit';

// Plays frames of the deck PNG sequence in public/deck/<scene>/.
export const deckFrameAt = (ranges: DeckRange[], frame: number): number => {
  let left = frame;
  for (const r of ranges) {
    const n = rangeFrames(r);
    if (left < n) return r.from + left * (r.step ?? 1);
    left -= n;
  }
  const last = ranges[ranges.length - 1];
  return last.to - 1;
};

type Props = { scene: string; ranges: DeckRange[] };

export const DeckClip: React.FC<Props> = ({ scene, ranges }) => {
  const frame = useCurrentFrame();
  const n = deckFrameAt(ranges, frame);
  return (
    <AbsoluteFill>
      <Img src={staticFile(`deck/${scene}/${String(n).padStart(5, '0')}.png`)} style={{ width: '100%', height: '100%' }} />
    </AbsoluteFill>
  );
};
