import { describe, expect, it } from "vitest";
import type { Habits } from "../ledger/habits";
import { characters, duration, habitSentences } from "./habits-text";

const base: Habits = {
  participant: "a",
  transmissions: 3,
  meanBytes: 31.4,
  meanAirtime: 4,
  collisionsInvolved: 1,
  collisionsCaused: 0,
  readBack: null,
};

describe("habit sentences", () => {
  it("gives counts with units and no ranking words", () => {
    const s = habitSentences("Ana", base, "complete", "minute");
    expect(s).toEqual([
      "Ana sent 3 messages, about 31 characters long and on the line for 4 minutes on average.",
      "1 message ended in a collision; Ana began second in 0.",
    ]);
    expect(s.join(" ")).not.toMatch(/\b(score|rank|best|worst|good|bad|should)\b/i);
  });
  it("adds read-back only when it is recorded, and keeps to three sentences", () => {
    const s = habitSentences("Ben", { ...base, collisionsInvolved: 0, readBack: { read: 2, received: 3 } }, "complete", null);
    expect(s).toHaveLength(3);
    expect(s[1]).toBe("None of them collided.");
    expect(s[2]).toBe("2 of 3 that arrived were read back before the next decision.");
    expect(s[0]).toContain("4 time units");
  });
  it("says plainly when sends are not in the record", () => {
    expect(habitSentences("Ben", undefined, "arrivals-only", "minute")).toEqual(["What Ben sent is not in this record."]);
    expect(habitSentences("Ben", { ...base, transmissions: 0 }, "complete", "minute")[0]).toBe("Ben sent nothing.");
  });
  it("formats characters and durations with singular and plural", () => {
    expect(characters(1)).toBe("1 character");
    expect(characters(30.6)).toBe("31 characters");
    expect(duration(1, "minute")).toBe("1 minute");
    expect(duration(1.25, "second")).toBe("1.3 seconds");
  });
});
