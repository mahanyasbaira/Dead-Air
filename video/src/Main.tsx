import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile } from 'remotion';
import { Captions } from './Captions';
import { DeckClip } from './DeckClip';
import { editedShots } from './edit';
import narration from './narration.json';
import { Capture, CodeView, EvidenceZoom, TitleCard } from './Footage';
import { Placeholder } from './Placeholder';
import { FPS, mainShots } from './shots';
import { colour } from './theme';

// One Sequence per row of video/SHOTS.md; src/edit.ts says what fills it.
// Replace a placeholder with real footage only when a committed file proves
// the feature ran. Narration timing comes from video/NARRATION.md via
// scripts/narration-from-md.mjs.
const shots = editedShots(FPS);

export const Main: React.FC = () => (
  <AbsoluteFill style={{ background: colour.paper }}>
    {shots.map(({ shot, parts }) => (
      <Sequence key={shot.id} name={`Shot ${shot.id} · ${shot.time}`} from={shot.startFrame} durationInFrames={shot.durationInFrames}>
        {parts.map((part) => (
          <Sequence
            key={part.startFrame}
            name={part.kind === 'deck' ? `deck ${part.scene}` : part.kind}
            from={part.startFrame - shot.startFrame}
            durationInFrames={part.durationInFrames}
          >
            {part.kind === 'deck' ? (
              <DeckClip scene={part.scene} ranges={part.ranges} />
            ) : part.kind === 'title' ? (
              <TitleCard kicker={part.kicker} title={part.title} />
            ) : part.kind === 'capture' ? (
              <Capture {...part} />
            ) : part.kind === 'code' ? (
              <CodeView {...part} />
            ) : part.kind === 'evidence' ? (
              <EvidenceZoom {...part} />
            ) : (
              <Placeholder
                shot={{
                  ...shot,
                  time: part.label,
                  startFrame: part.startFrame,
                  durationInFrames: part.durationInFrames,
                  shot: part.shot,
                  source: part.source,
                }}
                total={mainShots.length}
                cut="Main"
              />
            )}
          </Sequence>
        ))}
      </Sequence>
    ))}
    {narration.clips.map((clip) => (
      <Sequence key={clip.file} name={`voice · ${clip.file}`} from={clip.startFrame} durationInFrames={clip.durationInFrames}>
        <Audio src={staticFile(clip.file)} />
      </Sequence>
    ))}
    <Captions src="captions.json" />
  </AbsoluteFill>
);
