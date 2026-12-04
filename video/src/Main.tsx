import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile } from 'remotion';
import { Captions } from './Captions';
import { EndLinks, Finish, Soundtrack, Stage, Stamp, type FxPlan } from './Fx';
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
const TOTAL = shots.reduce((e, s) => Math.max(e, s.shot.startFrame + s.shot.durationInFrames), 0);
// Every cut between shots and between parts inside a shot.
const cuts = [...new Set(shots.flatMap((s) => s.parts.map((p) => p.startFrame)))].filter((f) => f > 0).sort((a, b) => a - b);
const atCapture = (sec: number) => 450 + Math.round((sec / (33.1 / 40)) * FPS);
const plan: FxPlan = {
  cuts,
  miss: atCapture(19.6),
  pops: [12, 20, 28],
  clicks: [2.2, 12.6, 26.5].map(atCapture),
  pings: [atCapture(0.6), atCapture(5.2)],
};
const STAMPS: Record<string, { word: string; n?: string }> = {
  '5:1': { word: 'One kit', n: 'TWO APPS' },
  '6:1': { word: 'Specs', n: '01' },
  '6:2': { word: 'Tasks', n: '02' },
  '6:3': { word: 'Hooks', n: '03' },
  '6:4': { word: 'Property test', n: '04' },
};
const stampFrames = shots.flatMap((s) => s.parts.flatMap((p, i) => (STAMPS[`${s.shot.id}:${i}`] ? [p.startFrame + 6] : [])));
plan.pops.push(...stampFrames);
const speech: [number, number][] = narration.clips.map((c) => [c.startFrame, c.startFrame + c.durationInFrames]);

export const Main: React.FC = () => (
  <AbsoluteFill style={{ background: colour.paper }}>
    <Stage plan={plan}>
    {shots.map(({ shot, parts }) => (
      <Sequence key={shot.id} name={`Shot ${shot.id} · ${shot.time}`} from={shot.startFrame} durationInFrames={shot.durationInFrames}>
        {parts.map((part, i) => (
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
            {STAMPS[`${shot.id}:${i}`] ? <Stamp {...STAMPS[`${shot.id}:${i}`]} /> : null}
            {shot.id === 8 ? <EndLinks /> : null}
          </Sequence>
        ))}
      </Sequence>
    ))}
    </Stage>
    {narration.clips.map((clip) => (
      <Sequence key={clip.file} name={`voice · ${clip.file}`} from={clip.startFrame} durationInFrames={clip.durationInFrames}>
        <Audio src={staticFile(clip.file)} />
      </Sequence>
    ))}
    <Captions src="captions.json" />
    <Finish />
    <Soundtrack plan={plan} speech={speech} total={TOTAL} />
  </AbsoluteFill>
);
