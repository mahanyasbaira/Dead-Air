/**
 * Feature: consoles, Property 16: The reduced-motion strip holds the first drawn window.
 * Validates: Requirements 3.7
 */
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { LevelReading } from "../../../transport/types";
import { holdWindow, type HeldWindow } from "./level";

const reading: fc.Arbitrary<LevelReading | null> = fc.oneof(
  fc.constant(null),
  fc.record({ measured: fc.constant(true as const), dbfs: fc.double({ min: -120, max: 0, noNaN: true }) }),
  fc.record({ measured: fc.constant(false as const), carrier: fc.boolean() }),
);
const update = fc.record({
  label: fc.constantFrom("Line: quiet", "Line: sending", "Line: receiving"),
  readings: fc.array(reading, { maxLength: 8 }),
});
const hasReading = (w: readonly (LevelReading | null)[]) => w.some((r) => r !== null);

describe("holdWindow (Property 16)", () => {
  it("keeps the first window with a reading until the line state changes", () => {
    fc.assert(
      fc.property(fc.array(update, { maxLength: 60 }), (updates) => {
        let held: HeldWindow<LevelReading> | null = null;
        for (const u of updates) {
          const next: HeldWindow<LevelReading> = holdWindow(held, u.label, u.readings);
          if (held && held.label === u.label && hasReading(held.readings)) {
            expect(next).toBe(held);
          } else {
            expect(next).toEqual({ label: u.label, readings: u.readings });
          }
          expect(next.label).toBe(u.label);
          held = next;
        }
      }),
      { numRuns: 300, seed: 31516 },
    );
  });

  it("an empty window taken at a state change is replaced by the first window that has a reading", () => {
    const m = (dbfs: number): LevelReading => ({ measured: true, dbfs });
    let held = holdWindow<LevelReading>(null, "Line: sending", []);
    held = holdWindow(held, "Line: sending", [m(-20)]);
    expect(held.readings).toEqual([m(-20)]);
    expect(holdWindow(held, "Line: sending", [m(-20), m(-5)])).toBe(held);
  });
});
