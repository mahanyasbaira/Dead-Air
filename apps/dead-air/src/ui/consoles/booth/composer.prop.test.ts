import fc from "fast-check";
import { describe, it } from "vitest";
import { buildPayload, charactersLeftText, composerBudget } from "./composer";

// Feature: consoles, Property 2: Composer budget respects the 64-byte limit
describe("composer budget (property)", () => {
  it("matches UTF-8 length, clamps remaining, flags over limit, caps payload at 64", () => {
    // **Validates: Requirements 2.2**
    fc.assert(
      fc.property(fc.string({ unit: "binary", maxLength: 120 }), (text) => {
        const bytes = new TextEncoder().encode(text).length;
        const b = composerBudget(text);
        const p = buildPayload(text);
        const decoded = new TextDecoder("utf-8", { fatal: true }).decode(p);
        return (
          b.usedBytes === bytes &&
          b.remainingBytes === Math.max(0, 64 - bytes) &&
          b.overLimit === bytes > 64 &&
          p.length <= 64 &&
          text.startsWith(decoded) &&
          (bytes <= 64 ? p.length === bytes : true)
        );
      }),
      { numRuns: 200 },
    );
  });
});

describe("charactersLeftText", () => {
  // Feature: consoles, Property 10: Characters left never lies
  // **Validates: Requirements 3.2**
  it("says the bytes left while the text fits, and how far over when it does not", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 120, unit: "grapheme" }), (text) => {
        const used = new TextEncoder().encode(text).length;
        const said = charactersLeftText(text);
        if (used > 64) {
          const k = used - 64;
          return said === `Too long by ${k} ${k === 1 ? "character" : "characters"}.` && buildPayload(text).length <= 64;
        }
        const n = 64 - used;
        return said === `About ${n} ${n === 1 ? "character" : "characters"} left.` && buildPayload(text).length === used;
      }),
      { numRuns: 200 },
    );
  });
});
