import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { appendSamples, BurstCapture, LevelMeter } from "./acoustic-capture";
import { rmsOf, toDbfs } from "./acoustic-metadata";

/**
 * Feature: consoles, Property 13 (capture half): the level meter gives one reading
 * per whole window however the blocks are split, and the samples handed on while
 * a burst is open are a prefix of that burst.
 * **Validates: Requirements 3.6, 3.7.**
 */

/** Split `whole` into consecutive blocks with the given sizes (the last takes the rest). */
function split(whole: Float32Array, sizes: number[]): Float32Array[] {
  const out: Float32Array[] = [];
  let at = 0;
  for (const n of sizes) {
    if (at >= whole.length) break;
    out.push(whole.slice(at, at + n));
    at += n;
  }
  if (at < whole.length) out.push(whole.slice(at));
  return out;
}

const signal = fc.float32Array({ minLength: 0, maxLength: 600, min: -1, max: 1, noNaN: true });
const sizes = fc.array(fc.integer({ min: 1, max: 130 }), { maxLength: 40 });

describe("LevelMeter", () => {
  it("gives one reading per whole window, equal to that window's dBFS, for any block split", () => {
    fc.assert(
      fc.property(signal, sizes, fc.integer({ min: 1, max: 97 }), (whole, cuts, windowSamples) => {
        const meter = new LevelMeter(windowSamples, 1);
        const readings = split(whole, cuts).flatMap((b) => meter.push(b));
        const n = Math.floor(whole.length / windowSamples);
        expect(readings.length).toBe(n);
        for (let i = 0; i < n; i++) {
          const want = toDbfs(rmsOf(whole.subarray(i * windowSamples, (i + 1) * windowSamples)));
          expect(Math.abs(readings[i] - want)).toBeLessThan(1e-3);
        }
      }),
      { numRuns: 200 },
    );
  });

  it("uses a 20 ms window by default", () => {
    expect(new LevelMeter(48000).windowSamples).toBe(960);
    expect(new LevelMeter(44100).windowSamples).toBe(882);
  });
});

describe("BurstCapture.takeNew", () => {
  it("hands on, in order, a prefix of the burst push finally returns", () => {
    const blockArb = fc.oneof(
      fc.constant("quiet" as const),
      fc.constant("loud" as const),
    );
    fc.assert(
      fc.property(fc.array(blockArb, { minLength: 1, maxLength: 60 }), fc.array(fc.boolean(), { maxLength: 60 }), (kinds, takes) => {
        const capture = new BurstCapture({ sampleRate: 1000, hangoverSeconds: 0.01, maxSeconds: 1 });
        let taken: Float32Array = new Float32Array(0);
        let counter = 0;
        kinds.forEach((kind, i) => {
          const block = new Float32Array(4).map(() => (kind === "loud" ? 0.5 : 0) + (counter++ % 7) * 1e-4);
          const burst = capture.push(block);
          if (burst) {
            expect(Array.from(burst.subarray(0, taken.length))).toEqual(Array.from(taken));
            taken = new Float32Array(0);
          } else if (takes[i]) {
            taken = appendSamples(taken, capture.takeNew());
            expect(taken.length).toBe(capture.collected);
          }
        });
      }),
      { numRuns: 200 },
    );
  });

  it("is empty when no burst is open", () => {
    const capture = new BurstCapture({ sampleRate: 1000 });
    capture.push(new Float32Array(4));
    expect(capture.takeNew().length).toBe(0);
  });
});

describe("appendSamples", () => {
  it("holds a then b", () => {
    fc.assert(
      fc.property(signal, signal, (a, b) => {
        const out = appendSamples(a, b);
        expect(Array.from(out)).toEqual([...Array.from(a), ...Array.from(b)]);
      }),
      { numRuns: 100 },
    );
  });
});
