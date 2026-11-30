import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { LEVEL_STRIP_HEIGHT, levelTrace } from "./level";
import type { LevelReading } from "../../../transport/types";

/**
 * Feature: consoles, Property 12: The level strip draws only what was measured.
 * **Validates: Requirements 3.7, 3.8.**
 */
const reading: fc.Arbitrary<LevelReading | null> = fc.oneof(
  fc.constant(null),
  fc.record({ measured: fc.constant(true as const), dbfs: fc.double() }),
  fc.record({ measured: fc.constant(false as const), carrier: fc.boolean() }),
);

describe("levelTrace (Property 12)", () => {
  it("gives finite points inside the strip, one per window with a reading, in window order", () => {
    fc.assert(
      fc.property(
        fc.array(reading, { maxLength: 200 }),
        fc.oneof(fc.double(), fc.integer({ min: 0, max: 2000 })),
        fc.oneof(fc.constant(LEVEL_STRIP_HEIGHT), fc.integer({ min: 0, max: 64 }), fc.double()),
        (readings, width, height) => {
          const points = levelTrace(readings, width, height);
          const w = Number.isFinite(width) ? Math.max(0, width) : 0;
          const h = Number.isFinite(height) ? Math.max(0, height) : 0;
          expect(points.length).toBe(readings.filter((r) => r !== null).length);
          let lastX = -Infinity;
          for (const p of points) {
            expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
            expect(p.x).toBeGreaterThanOrEqual(0);
            expect(p.x).toBeLessThanOrEqual(w + 1e-9);
            expect(p.y).toBeGreaterThanOrEqual(0);
            expect(p.y).toBeLessThanOrEqual(h + 1e-9);
            expect(p.x).toBeGreaterThanOrEqual(lastX);
            lastX = p.x;
          }
        },
      ),
      { numRuns: 300 },
    );
  });

  it("draws an unmeasured reading only as a flat on or off level", () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ measured: fc.constant(false as const), carrier: fc.boolean() }), { minLength: 1, maxLength: 100 }),
        fc.integer({ min: 1, max: 1000 }),
        fc.integer({ min: 2, max: 64 }),
        (readings, width, height) => {
          const points = levelTrace(readings, width, height);
          points.forEach((p, i) => expect(p.y).toBe(readings[i].carrier ? height / 2 : height));
        },
      ),
      { numRuns: 200 },
    );
  });

  it("puts a louder measured window higher (smaller y), never lower", () => {
    fc.assert(
      fc.property(fc.double({ min: -120, max: 0, noNaN: true }), fc.double({ min: -120, max: 0, noNaN: true }), (a, b) => {
        const [pa, pb] = levelTrace([{ measured: true, dbfs: a }, { measured: true, dbfs: b }], 100);
        if (a > b) expect(pa.y).toBeLessThanOrEqual(pb.y);
        if (a < b) expect(pa.y).toBeGreaterThanOrEqual(pb.y);
      }),
      { numRuns: 200 },
    );
  });

  it("keeps points finite for a huge width (counterexample, seed 836821594)", () => {
    const off = { measured: false as const, carrier: false };
    const points = levelTrace([off, off, off], 8.98846567431158e307, 0);
    for (const p of points) expect(Number.isFinite(p.x)).toBe(true);
  });

  it("spreads windows across the width and skips windows with no reading", () => {
    const points = levelTrace(
      [{ measured: true, dbfs: 0 }, null, { measured: true, dbfs: -60 }],
      200,
      16,
    );
    expect(points).toEqual([
      { x: 0, y: 0 },
      { x: 200, y: 16 },
    ]);
  });
});
