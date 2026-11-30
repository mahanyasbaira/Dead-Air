// The time axis and the view box around a layout. Pure, no DOM.
// The time format belongs to the app, so the axis is placed here, after formatting,
// in a gutter left of x = 0. The layout's own coordinates are never moved.
// Internal to the replay folder; not exported from the kit's entries.
import { timeToY } from "./worldlines";
import { MONO_CHAR, SANS_CHAR } from "./labels";
import type { WorldlineLayout } from "./types";

export interface AxisTick {
  t: number;
  y: number;
  text: string;
  /** Box of the label, right-aligned at `TEXT_X`. */
  x0: number;
  x1: number;
}

export interface AxisFrame {
  /** View box: x from `minX`, `width` wide, y from 0, `height` high. */
  minX: number;
  width: number;
  height: number;
  /** The unit word, capitalised, when every tick label is a word and a number; otherwise null. */
  title: string | null;
  /** The same word in lower case, for durations ("4 minutes"). */
  unit: string | null;
  ticks: readonly AxisTick[];
}

/** Right edge of the tick labels and the two ends of a tick mark. */
export const TEXT_X = -14;
export const TICK_X0 = -10;
export const TICK_X1 = -4;
const PAD = 8;

const WORD_FIRST = /^([A-Za-z][A-Za-z-]*)\s+(-?\d+)$/;
const NUMBER_FIRST = /^(-?\d+)\s+([A-Za-z][A-Za-z-]*)$/;

/** The shared unit word of a set of labels, and each label's number, or null. */
export function unitOf(labels: readonly string[]): { word: string; numbers: string[] } | null {
  if (labels.length === 0) return null;
  for (const [re, wi, ni] of [
    [WORD_FIRST, 1, 2],
    [NUMBER_FIRST, 2, 1],
  ] as const) {
    const ms = labels.map((l) => re.exec(l.trim()));
    if (ms.some((m) => m === null)) continue;
    const words = new Set(ms.map((m) => (m as RegExpExecArray)[wi]!.toLowerCase()));
    if (words.size !== 1) continue;
    let word = [...words][0] as string;
    if (re === NUMBER_FIRST && word.length > 3 && word.endsWith("s")) word = word.slice(0, -1);
    return { word, numbers: ms.map((m) => (m as RegExpExecArray)[ni] as string) };
  }
  return null;
}

/** The unit of a time format, read from the axis ticks (or 0 and 1 when there are none). */
export function unitOfFormat(format: (t: number) => string, ticks: readonly number[]): string | null {
  const ts = ticks.length > 0 ? ticks : [0, 1];
  return unitOf(ts.map(format))?.word ?? null;
}

export function axisFrame(layout: WorldlineLayout, format: (t: number) => string): AxisFrame {
  const { time, view } = layout;
  const raw = time.ticks.map((t) => format(t));
  const unit = unitOf(raw);
  const texts = unit === null ? raw : unit.numbers;
  const title = unit === null ? null : unit.word.charAt(0).toUpperCase() + unit.word.slice(1);
  const ticks: AxisTick[] = time.ticks.map((t, i) => {
    const text = texts[i] as string;
    return { t, y: timeToY(time, t), text, x0: TEXT_X - text.length * MONO_CHAR, x1: TEXT_X };
  });
  const widest = Math.max(
    0,
    ...ticks.map((k) => k.text.length * MONO_CHAR),
    title === null ? 0 : title.length * SANS_CHAR,
  );
  const minX = Math.floor(TEXT_X - widest - PAD);
  return { minX, width: view.width - minX, height: view.height, title, unit: unit?.word ?? null, ticks };
}

/** Below this the figure is drawn at full scale inside a sideways-scrolling frame. */
export const PHONE_WIDTH = 720;
/** The figure is never drawn smaller than this fraction of full scale. */
export const MIN_SCALE = 0.85;

/**
 * The scale the inline style draws the figure at, given the view box width, the width
 * available to the figure and the viewport width (all in px). Mirrors the CSS rules.
 */
export function figureScale(viewWidth: number, available: number, viewport: number): { scale: number; scrolls: boolean } {
  if (viewport < PHONE_WIDTH) return { scale: 1, scrolls: viewWidth > available };
  const fit = available / viewWidth;
  return { scale: Math.min(1, Math.max(MIN_SCALE, fit)), scrolls: fit < MIN_SCALE };
}
