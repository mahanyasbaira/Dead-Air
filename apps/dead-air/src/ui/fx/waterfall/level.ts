/**
 * Pure geometry for the level strip (consoles 3.7, 3.8; design "Signal side as
 * built"). The strip draws one thin line; this function gives its points.
 *
 * - One entry per analysis window, oldest first; `null` for a window with no
 *   reading, which gives no point.
 * - A measured reading maps {@link LEVEL_FLOOR_DBFS} … 0 dBFS to y = height … 0.
 * - An unmeasured reading (a simulated line) has no level: it draws only the
 *   carrier, on at half height, off on the baseline. No level is invented.
 */
import type { LevelReading } from "../../../transport/types";

/** Bottom of the strip's scale. Quieter windows sit on the baseline. */
export const LEVEL_FLOOR_DBFS = -60;

/** Default strip height in px. */
export const LEVEL_STRIP_HEIGHT = 16;

export interface LevelPoint {
  x: number;
  y: number;
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

export function levelTrace(
  readings: readonly (LevelReading | null | undefined)[],
  width: number,
  height: number = LEVEL_STRIP_HEIGHT,
): LevelPoint[] {
  const w = Math.max(0, finiteOr(width, 0));
  const h = Math.max(0, finiteOr(height, 0));
  const n = readings.length;
  const points: LevelPoint[] = [];
  for (let i = 0; i < n; i++) {
    const r = readings[i];
    if (!r) continue;
    // Divide first: i * w can overflow to Infinity for a huge width.
    const x = n === 1 ? 0 : (i / (n - 1)) * w;
    let y: number;
    if (r.measured) {
      const db = finiteOr(r.dbfs, LEVEL_FLOOR_DBFS);
      const frac = Math.min(1, Math.max(0, (db - LEVEL_FLOOR_DBFS) / -LEVEL_FLOOR_DBFS));
      y = h - frac * h;
    } else {
      y = r.carrier ? h / 2 : h;
    }
    points.push({ x, y });
  }
  return points;
}
/** Readings the strip keeps: 120 windows of 20 ms, about 2.4 s. */
export const LEVEL_WINDOW = 120;
/**
 * The newest `size` readings, oldest first, with `reading` added at the end.
 * Pure: the input window is never changed (Property 14).
 */
export function pushReading<T>(window: readonly T[], reading: T, size: number = LEVEL_WINDOW): T[] {
  const keep = Math.max(1, Math.floor(size));
  const next = window.length >= keep ? window.slice(window.length - keep + 1) : window.slice();
  next.push(reading);
  return next;
}

/** The window a reduced-motion strip holds, and the line state it was taken in. */
export interface HeldWindow<T> {
  label: string;
  readings: readonly (T | null)[];
}

/**
 * Reduced motion (consoles 3.7, Property 16). After each change of line state
 * the strip takes the first window that holds a reading and keeps it until the
 * state changes again. Pure: returns `held` itself when nothing changes.
 */
export function holdWindow<T>(
  held: HeldWindow<T> | null,
  label: string,
  readings: readonly (T | null)[],
): HeldWindow<T> {
  if (held && held.label === label && held.readings.some((r) => r !== null)) return held;
  return { label, readings };
}
