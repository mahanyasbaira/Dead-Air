import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createHearIt, extendsPrefix, markDamage } from "./hear-it";
import type { HearItProgress } from "./hear-it-types";

/**
 * Feature: consoles, Property 11: Hear it decodes a growing prefix.
 * **Validates: Requirements 1.2, 3.6.**
 *
 * The simulated path is reached with `isMuted` true, so no microphone is asked for.
 */
const printable = fc
  .array(fc.integer({ min: 0x20, max: 0x7e }), { minLength: 1, maxLength: 40 })
  .map((a) => Uint8Array.from(a));

const run = createHearIt({
  mediaDevices: () => undefined,
  isSecureContext: () => true,
  createIO: () => Promise.reject(new Error("no audio in this test")),
  wait: () => Promise.resolve(),
});

describe("runHearIt on the simulated path (Property 11)", () => {
  it("reports a non-decreasing chain of prefixes and hears the message", async () => {
    await fc.assert(
      fc.asyncProperty(printable, async (message) => {
        const progress: HearItProgress[] = [];
        const result = await run({
          message,
          signal: new AbortController().signal,
          onProgress: (p) => progress.push(p),
          isMuted: () => true,
        });
        expect(result.kind).toBe("heard");
        if (result.kind !== "heard") return;
        expect(result.channel).toBe("simulated");
        expect(result.reason).toBe("muted");
        expect(Array.from(result.payload)).toEqual(Array.from(message));
        expect(result.undecodable).toEqual([]);

        const bytes = progress.flatMap((p) => (p.kind === "bytes" ? [p] : []));
        expect(bytes.length).toBeGreaterThan(0);
        let prev: Uint8Array = new Uint8Array(0);
        for (const b of bytes) {
          expect(b.expected).toBe(message.length);
          expect(b.bytes.length).toBeGreaterThanOrEqual(prev.length);
          expect(Array.from(b.bytes)).toEqual(Array.from(message.slice(0, b.bytes.length)));
          prev = b.bytes;
        }
        expect(prev.length).toBe(message.length);
        // Simulated readings never carry a level.
        for (const p of progress) if (p.kind === "level") expect(p.measured).toBe(false);
      }),
      { numRuns: 30 },
    );
  });
});

describe("extendsPrefix", () => {
  it("holds exactly when next is longer and starts with prev", () => {
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 20 }), fc.uint8Array({ maxLength: 20 }), (a, b) => {
        const want = b.length > a.length && Array.from(a).every((x, i) => b[i] === x);
        expect(extendsPrefix(a, b)).toBe(want);
      }),
      { numRuns: 300 },
    );
  });
});

describe("markDamage", () => {
  it("marks exactly the positions that are missing or differ from what was sent", () => {
    fc.assert(
      fc.property(
        fc.uint8Array({ maxLength: 64 }),
        fc.uint8Array({ maxLength: 64 }),
        fc.integer({ min: 0, max: 64 }),
        (sent, read, expected) => {
          const { payload, undecodable } = markDamage(sent, read, expected);
          expect(payload.length).toBe(Math.max(expected, read.length));
          const marked = new Set(undecodable);
          for (let i = 0; i < payload.length; i++) {
            const bad = i >= read.length || i >= sent.length || read[i] !== sent[i];
            expect(marked.has(i)).toBe(bad);
            if (i < read.length) expect(payload[i]).toBe(read[i]);
          }
        },
      ),
      { numRuns: 300 },
    );
  });
});
