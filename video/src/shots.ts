import data from './shots.json';

export type Shot = {
  id: number;
  time: string;
  startSec: number;
  endSec: number;
  startFrame: number;
  durationInFrames: number;
  shot: string;
  source: string;
  voice: string | null;
};

export const FPS = data.fps;

// Generated from video/SHOTS.md by scripts/shots-from-md.mjs. Do not edit by hand.
export const mainShots: Shot[] = data.shots;

export const MAIN_FRAMES = mainShots.reduce((end, s) => Math.max(end, s.startFrame + s.durationInFrames), 0);

// The 30-second vertical cut. SHOTS.md says it comes from the same footage;
// each slot names the main shot it is cut from.
const vertical = (
  id: number,
  startSec: number,
  endSec: number,
  fromShot: number,
  shot: string,
): Shot => ({
  id,
  time: `0:${String(startSec).padStart(2, '0')}–0:${String(endSec).padStart(2, '0')}`,
  startSec,
  endSec,
  startFrame: startSec * FPS,
  durationInFrames: (endSec - startSec) * FPS,
  shot,
  source: `Cut from main shot ${fromShot}, reframed to 1080×1920.`,
  voice: null,
});

export const verticalShots: Shot[] = [
  vertical(1, 0, 5, 1, 'One device plays tones; the other prints the message.'),
  vertical(2, 5, 15, 3, 'Night Desk at phone width: a message arrives while you are away and expires.'),
  vertical(3, 15, 24, 4, 'Dead Air: a collision garbles both messages.'),
  vertical(4, 24, 30, 8, 'Live URL, repo link, "Kiroween 2026 · Skeleton Crew".'),
];

export const VERTICAL_FRAMES = 30 * FPS;

export const plain = (markdown: string): string => markdown.replace(/[*`]/g, '');
