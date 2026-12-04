import plan from './edit.json';
import { mainShots, type Shot } from './shots';

// The edit of the Main composition, read from src/edit.json (also read by
// scripts/stills.mjs). A deck part plays frames of the PNG sequence in
// public/deck/<scene>/; a placeholder part stays a labelled slot until a
// committed file proves the footage it stands for ran.

export type DeckRange = { from: number; to: number; step?: number };
type Region = { x: number; y: number; w: number };
export type Part =
  | { kind: 'deck'; scene: string; ranges: DeckRange[] }
  | { kind: 'placeholder'; frames: number; shot: string; source: string }
  | { kind: 'title'; frames: number; kicker: string; title: string }
  | { kind: 'capture'; frames: number; src: string; from: number; seconds: number; frame: 'phone' | 'screen'; kicker: string; title: string; note?: string; callout?: { at: number; text: string }; zooms?: { at: number; hold: number; scale: number; y: number }[] }
  | { kind: 'code'; frames: number; file: string; path: string; kicker: string; lines?: number; scroll?: number }
  | { kind: 'evidence'; frames: number; src: string; imgW: number; imgH: number; from: Region; to: Region; kicker: string; title: string };

type PlanShot = { note: string; parts: Part[] | 'placeholder' };
const planShots = plan.shots as unknown as Record<string, PlanShot>;

export const rangeFrames = (r: DeckRange): number => Math.ceil((r.to - r.from) / (r.step ?? 1));
export const partFrames = (p: Part): number =>
  p.kind === 'deck' ? p.ranges.reduce((n, r) => n + rangeFrames(r), 0) : p.frames;

export type PlacedPart = Part & { startFrame: number; durationInFrames: number; label: string };
export type EditedShot = { shot: Shot; parts: PlacedPart[] };

const pad = (n: number) => String(n).padStart(2, '0');
const clock = (frame: number, fps: number) => {
  const tenths = Math.round((frame / fps) * 10);
  const s = Math.floor(tenths / 10);
  return `${Math.floor(s / 60)}:${pad(s % 60)}${tenths % 10 ? `.${tenths % 10}` : ''}`;
};

export const editedShots = (fps: number): EditedShot[] =>
  mainShots.map((shot) => {
    const entry = planShots[String(shot.id)];
    const parts: Part[] =
      !entry || entry.parts === 'placeholder'
        ? [{ kind: 'placeholder', frames: shot.durationInFrames, shot: shot.shot, source: shot.source }]
        : entry.parts;
    const total = parts.reduce((n, p) => n + partFrames(p), 0);
    if (total !== shot.durationInFrames) {
      throw new Error(`Shot ${shot.id}: src/edit.json fills ${total} frames, SHOTS.md gives ${shot.durationInFrames}`);
    }
    let at = shot.startFrame;
    const placed = parts.map((p) => {
      const durationInFrames = partFrames(p);
      const label = `${clock(at, fps)}–${clock(at + durationInFrames, fps)}`;
      const out = { ...p, startFrame: at, durationInFrames, label };
      at += durationInFrames;
      return out;
    });
    return { shot, parts: placed };
  });
