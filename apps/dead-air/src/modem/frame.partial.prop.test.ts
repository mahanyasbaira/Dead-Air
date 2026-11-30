import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { frame, parsePartial, MAX_PAYLOAD, PREAMBLE, SYNC_WORD } from "./frame";
import { demodulate, modulate, samplesPerSymbol } from "./fsk";

/**
 * Feature: consoles, Property 13: A partial decode never runs ahead of the frame.
 * **Validates: Requirements 3.6.**
 */
const HEADER = PREAMBLE.length + SYNC_WORD.length + 1;

describe("parsePartial (Property 13)", () => {
  it("is null before the length byte, then a prefix of the payload with the declared length", () => {
    fc.assert(
      fc.property(
        fc.uint8Array({ minLength: 0, maxLength: MAX_PAYLOAD }),
        fc.nat(),
        (payload, cutSeed) => {
          const framed = frame(payload);
          const cut = cutSeed % (framed.length + 1);
          const read = parsePartial(framed.slice(0, cut));
          if (cut < HEADER) {
            expect(read).toBeNull();
            return;
          }
          expect(read).not.toBeNull();
          if (!read) return;
          expect(read.expected).toBe(payload.length);
          expect(read.bytes.length).toBe(Math.min(payload.length, cut - HEADER));
          expect(Array.from(read.bytes)).toEqual(Array.from(payload.slice(0, read.bytes.length)));
        },
      ),
      { numRuns: 300 },
    );
  });

  it("never reads a header from bytes that do not start with preamble and sync", () => {
    fc.assert(
      fc.property(fc.uint8Array({ minLength: 0, maxLength: 80 }), (bytes) => {
        const looksLikeHeader =
          bytes.length >= HEADER &&
          bytes[0] === PREAMBLE[0] &&
          bytes[1] === PREAMBLE[1] &&
          bytes[2] === SYNC_WORD[0] &&
          bytes[3] === SYNC_WORD[1] &&
          bytes[4] <= MAX_PAYLOAD;
        const read = parsePartial(bytes);
        expect(read !== null).toBe(looksLikeHeader);
        if (read) expect(read.bytes.length).toBeLessThanOrEqual(read.expected);
      }),
      { numRuns: 300 },
    );
  });

  it("reads a growing prefix from clean FSK audio cut at any byte boundary", () => {
    const sr = 48000;
    const byteSamples = samplesPerSymbol(sr) * 8;
    fc.assert(
      fc.property(fc.uint8Array({ minLength: 1, maxLength: 24 }), (payload) => {
        const framed = frame(payload);
        const samples = modulate(framed, sr);
        let last = -1;
        for (let k = HEADER; k <= framed.length; k++) {
          const read = parsePartial(demodulate(samples.subarray(0, k * byteSamples), sr));
          expect(read).not.toBeNull();
          if (!read) return;
          expect(read.bytes.length).toBeGreaterThanOrEqual(last);
          expect(Array.from(read.bytes)).toEqual(Array.from(payload.slice(0, read.bytes.length)));
          last = read.bytes.length;
        }
        expect(last).toBe(payload.length);
      }),
      { numRuns: 25 },
    );
  });
});
