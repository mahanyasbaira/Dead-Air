/**
 * Level strip (consoles 3.7): one thin ink line while the line is busy.
 *
 * Draws `levelTrace` of the readings it is given and nothing else. Measured
 * readings (sound) draw the level; a simulated line draws only carrier on or
 * off. Under reduced motion it draws the first window with a reading after
 * `label` (the line state) last changed and holds it (`holdWindow`); it does
 * not redraw per reading.
 *
 * Where the line state is printed beside it, pass `named={false}`: the SVG is
 * then hidden from assistive technology, so the state is announced once.
 *
 * The row keeps its height when `visible` is false, so nothing below it moves.
 */
import { useRef } from "react";
import type { LevelReading } from "../../../transport/types";
import { LEVEL_STRIP_HEIGHT, holdWindow, levelTrace, type HeldWindow } from "./level";
import "./level-strip.css";
const WIDTH = 320;
export interface LevelStripProps {
  readings: readonly (LevelReading | null)[];
  /** The line state in words, e.g. "Line: sending". Also the accessible name. */
  label: string;
  visible: boolean;
  reducedMotion: boolean;
  /** False where the line state is already printed beside the strip. Default true. */
  named?: boolean;
}
export function LevelStrip({ readings, label, visible, reducedMotion, named = true }: LevelStripProps) {
  const held = useRef<HeldWindow<LevelReading> | null>(null);
  held.current = reducedMotion ? holdWindow(held.current, label, readings) : { label, readings };
  const shown = held.current.readings;
  const traced = levelTrace(shown, WIDTH, LEVEL_STRIP_HEIGHT);
  // One reading (a simulated carrier reports once per change) holds across the strip.
  const points = traced.length === 1 ? [{ x: 0, y: traced[0].y }, { x: WIDTH, y: traced[0].y }] : traced;
  return (
    <div className="level-strip" data-visible={visible ? "true" : "false"}>
      {visible && (
        <svg
          {...(named ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
          viewBox={`0 0 ${WIDTH} ${LEVEL_STRIP_HEIGHT}`}
          preserveAspectRatio="none"
          width="100%"
          height={LEVEL_STRIP_HEIGHT}
        >
          {points.length > 0 && (
            // Half a pixel down, so a flat 1 px line lands on one pixel row, not two.
            <polyline
              transform="translate(0 0.5)"
              points={points.map((p) => `${round(p.x)},${round(p.y)}`).join(" ")}
              fill="none"
              stroke="currentColor"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
            />
          )}
        </svg>
      )}
    </div>
  );
}
function round(n: number): number {
  return Math.round(n * 10) / 10;
}
