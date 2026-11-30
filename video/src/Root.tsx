import React from 'react';
import { Composition } from 'remotion';
import { loadFonts } from './fonts';
import { Main } from './Main';
import { FPS, MAIN_FRAMES, VERTICAL_FRAMES } from './shots';
import { Vertical } from './Vertical';

loadFonts();

if (MAIN_FRAMES !== 4950) {
  throw new Error(`SHOTS.md adds up to ${MAIN_FRAMES} frames; Main must be 4950 (2:45 at 30 fps)`);
}

export const Root: React.FC = () => (
  <>
    <Composition id="Main" component={Main} width={1920} height={1080} fps={FPS} durationInFrames={MAIN_FRAMES} />
    <Composition id="Vertical" component={Vertical} width={1080} height={1920} fps={FPS} durationInFrames={VERTICAL_FRAMES} />
  </>
);
