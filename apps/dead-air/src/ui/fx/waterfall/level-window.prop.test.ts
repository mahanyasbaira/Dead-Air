/**
 * Feature: consoles, Property 14: The level window keeps the newest readings in order.
 * Validates: Requirements 3.7
 */
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { LevelReading } from "../../../transport/types";
import { pushReading } from "./level";
const reading: fc.Arbitrary<LevelReading | null> = fc.oneof(
  fc.constant(null),
  fc.record({ measured: fc.constant(true as const), dbfs: fc.double({ min: -120, max: 0, noNaN: true }) }),
  fc.record({ measured: fc.constant(false as const), carrier: fc.boolean() }),
);
describe("pushReading (Property 14)", () => {
  it("keeps the last min(size, n) readings in order and never changes its input", () => {
    fc.assert(
      fc.property(fc.array(reading, { maxLength: 600 }), fc.integer({ min: 1, max: 500 }), (seq, size) => {
        let window: (LevelReading | null)[] = [];
        for (const r of seq) {
          const before = window.slice();
          const next = pushReading(window, r, size);
          expect(window).toEqual(before);
          expect(next.length).toBeLessThanOrEqual(size);
          window = next;
        }
        expect(window).toEqual(seq.slice(Math.max(0, seq.length - size)));
      }),
      { numRuns: 200 },
    );
  });
});
