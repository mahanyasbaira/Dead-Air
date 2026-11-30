// Feature: night-desk, Property 15: A night's span is stated in clock time
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { formatClock, formatClockSpan } from "./clock-format";
import { nights } from "../nights";

describe("formatClockSpan", () => {
  it("names both times, says a shared am or pm once, and never says min", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 1439 }), fc.integer({ min: 1, max: 1439 }), (start, length) => {
        const from = formatClock(start);
        const to = formatClock(start + length);
        const span = formatClockSpan(start, start + length);
        const shared = from.slice(-2) === to.slice(-2);
        expect(span).toBe(`${shared ? from.slice(0, -3) : from} to ${to}`);
        expect(span).not.toMatch(/min/);
      }),
      { numRuns: 200 },
    );
  });

  it("gives the guided night as 11:10 to 11:30 pm, and crosses midnight with both suffixes", () => {
    const guided = nights.find((n) => n.script.guided === true)!.script;
    expect(formatClockSpan(guided.startClock, guided.startClock + guided.endsAt)).toBe("11:10 to 11:30 pm");
    expect(formatClockSpan(23 * 60 + 40, 24 * 60 + 20)).toBe("11:40 pm to 12:20 am");
  });
});
