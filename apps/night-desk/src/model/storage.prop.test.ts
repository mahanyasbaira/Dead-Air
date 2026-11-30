import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { fakeStorage } from "../test-storage";
import { played, recordPlayed } from "./storage";

const id = fc.constantFrom("guided-first-night", "leak-ferris-1", "a", "b");
const record = fc.tuple(id, fc.nat(20));

describe("played record", () => {
  // Feature: night-desk, Property 14: The played record keeps the latest run and never throws
  it("Property 14: played returns the last count recorded per night, and a throwing Storage never throws", () => {
    fc.assert(
      fc.property(fc.array(record, { maxLength: 20 }), (calls) => {
        const storage = fakeStorage();
        const expected: Record<string, number> = {};
        for (const [night, missed] of calls) {
          recordPlayed(storage, night, missed);
          expected[night] = missed;
        }
        expect(played(storage)).toEqual(expected);
        const broken = fakeStorage({}, ["getItem", "setItem", "removeItem"]);
        for (const [night, missed] of calls) expect(() => recordPlayed(broken, night, missed)).not.toThrow();
        expect(played(broken)).toEqual({});
      }),
      { numRuns: 200 },
    );
  });
});
