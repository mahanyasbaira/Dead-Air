import React from 'react';
import { AbsoluteFill, Sequence } from 'remotion';
import { Placeholder } from './Placeholder';
import { verticalShots } from './shots';
import { colour } from './theme';

// The 30-second 1080×1920 cut. No voice lines are assigned yet, so no captions.
export const Vertical: React.FC = () => (
  <AbsoluteFill style={{ background: colour.paper }}>
    {verticalShots.map((shot) => (
      <Sequence
        key={shot.id}
        name={`Vertical ${shot.id} · ${shot.time}`}
        from={shot.startFrame}
        durationInFrames={shot.durationInFrames}
      >
        <Placeholder shot={shot} total={verticalShots.length} cut="Vertical" />
      </Sequence>
    ))}
  </AbsoluteFill>
);
