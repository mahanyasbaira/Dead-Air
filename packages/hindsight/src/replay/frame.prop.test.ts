import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { layoutOptionsArb, worldlineInputArb } from "./arbitraries";
import { axisFrame, figureScale, MIN_SCALE, PHONE_WIDTH } from "./frame";
import { layoutWorldlines } from "./worldlines";

const formatArb = fc.oneof(
  fc.constant((t: number) => String(t)),
  fc.constant((t: number) => `Minute ${t}`),
  fc.constant((t: number) => `${t} minutes`),
  fc.constant((t: number) => `sim-minute ${t}`),
  fc.constant((t: number) => `${11 + Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")} pm`),
  fc.string({ minLength: 1, maxLength: 24 }).map((s) => (t: number) => `${s}${t}`.slice(0, 24)),
);

// Feature: seance-replay, Property 16: Every tick label lies inside the view box
// **Validates: Requirements 2.6, 2.7**
describe("Property 16: every tick label lies inside the view box", () => {
  it("keeps every tick label inside, ticks whole, numbers alone under a unit title", () => {
    fc.assert(
      fc.property(worldlineInputArb, layoutOptionsArb, formatArb, (input, options, format) => {
        const layout = layoutWorldlines(input, options);
        const f = axisFrame(layout, format);
        for (const k of f.ticks) {
          expect(Number.isInteger(k.t)).toBe(true);
          expect(k.x0).toBeGreaterThanOrEqual(f.minX);
          expect(k.x1).toBeLessThanOrEqual(f.minX + f.width);
          expect(k.y).toBeGreaterThanOrEqual(0);
          expect(k.y).toBeLessThanOrEqual(f.height);
          if (f.title !== null) expect(k.text).toMatch(/^-?\d+$/);
        }
      }),
      { numRuns: 200 },
    );
  });
});

// Feature: seance-replay, Property 17: The diagram is never drawn below its floor scale
// **Validates: Requirements 2.9**
describe("Property 17: the diagram is never drawn below its floor scale", () => {
  it("is full scale under 720 px and between 0.85 and 1 otherwise; scrolls below the floor", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 300, max: 2400 }),
        fc.integer({ min: 320, max: 1920 }),
        fc.integer({ min: 0, max: 160 }),
        (viewWidth, viewport, margins) => {
          const available = Math.max(1, viewport - margins);
          const { scale, scrolls } = figureScale(viewWidth, available, viewport);
          if (viewport < PHONE_WIDTH) expect(scale).toBe(1);
          else {
            expect(scale).toBeGreaterThanOrEqual(MIN_SCALE);
            expect(scale).toBeLessThanOrEqual(1);
          }
          expect(scrolls).toBe(viewport < PHONE_WIDTH ? viewWidth > available : available / viewWidth < MIN_SCALE);
        },
      ),
      { numRuns: 200 },
    );
  });
});
