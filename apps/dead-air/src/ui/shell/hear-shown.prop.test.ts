/**
 * Feature: consoles, Property 17: A failed Hear it shows nothing as readable.
 * Validates: Requirements 1.2, 3.3
 */
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import type { HearItReason, HearItResult } from "../../transport/hear-it-types";
import { toPrintLine } from "../consoles/booth/garbled";
import { hearItShown } from "./hear-shown";

const reason = fc.constantFrom<HearItReason>("self-cancelled", "denied", "unavailable", "insecure", "timeout", "muted");
const channel = fc.constantFrom<"sound" | "simulated">("sound", "simulated");
const bytes = fc.uint8Array({ maxLength: 64 });

describe("hearItShown (Property 17)", () => {
  it("marks every glyph of a failed run unreadable, and keeps every byte", () => {
    fc.assert(
      fc.property(bytes, channel, reason, fc.boolean(), (b, ch, r, reduced) => {
        const line = hearItShown({ kind: "failed", channel: ch, reason: r }, b, reduced);
        expect(line.glyphs.every((g) => g.garbled)).toBe(true);
        expect(line.glyphs.reduce((n, g) => n + g.byteLength, 0)).toBe(b.length);
      }),
      { numRuns: 300, seed: 31517 },
    );
  });

  it("shows a heard result's own marked line, whatever was decoded before", () => {
    fc.assert(
      fc.property(bytes, bytes, fc.array(fc.nat({ max: 70 })), channel, fc.boolean(), (payload, before, undecodable, ch, reduced) => {
        const result: HearItResult = { kind: "heard", channel: ch, payload, undecodable };
        expect(hearItShown(result, before, reduced)).toEqual(toPrintLine(payload, undecodable));
      }),
      { numRuns: 200, seed: 31518 },
    );
  });

  it("before a result shows the bytes so far, or none under reduced motion", () => {
    fc.assert(
      fc.property(bytes, (b) => {
        expect(hearItShown(null, b, false)).toEqual(toPrintLine(b));
        expect(hearItShown(null, b, true).glyphs).toEqual([]);
      }),
      { numRuns: 200, seed: 31519 },
    );
  });

  it("a run that failed after decoding 'Wind' shows four marks, no letters", () => {
    const line = hearItShown({ kind: "failed", channel: "sound", reason: "unavailable" }, new TextEncoder().encode("Wind"), false);
    expect(line.glyphs.map((g) => g.ch).join("")).toBe("\u00B7\u00B7\u00B7\u00B7");
  });
});
