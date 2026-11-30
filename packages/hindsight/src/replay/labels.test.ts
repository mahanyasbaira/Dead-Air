import { describe, expect, it } from "vitest";
import { buildParticipantsFixture } from "../engine/fixtures/participants";
import type { Scenario } from "../engine/types";
import { buildLedger } from "../ledger/ledger";
import { spreadBoxes } from "./declutter";
import { labelBox, segmentHitsBox, wrapLabel } from "./labels";
import { layoutWorldlines } from "./worldlines";

const decision = (id: string, actor: string, simTime: number, title: string) => ({
  id, type: "decision" as const, simTime, audience: actor, title, body: "", actor,
});

describe("decision labels", () => {
  it("wraps at 32 characters and keeps every word in order", () => {
    const text = "Read the text and tell Priya you're on your way";
    const lines = wrapLabel(text);
    expect(lines.length).toBe(2);
    expect(lines.every((l) => l.length <= 32)).toBe(true);
    expect(lines.join(" ")).toBe(text);
  });
  it("puts the first role's labels left of its line and the last role's right of its line", () => {
    const scenario: Scenario = {
      ...buildParticipantsFixture(["a", "b"]),
      events: [decision("d1", "a", 2, "Hold the gate"), decision("d2", "b", 4, "Move the crowd back from the stage")],
    };
    const ledger = buildLedger([
      { kind: "sent", messageId: "m", sender: "a", recipient: "b", simTime: 1 },
      { kind: "outcome", messageId: "m", outcome: "received", simTime: 3 },
    ]);
    const l = layoutWorldlines({ ledger, scenario });
    const [a, b] = l.lines;
    const [d1, d2] = l.decisions;
    expect(d1!.side).toBe("left");
    expect(labelBox(d1!.label, d1!.labelX, d1!.labelY, "left").x1).toBeLessThan(a!.x);
    expect(d2!.side).toBe("right");
    expect(labelBox(d2!.label, d2!.labelX, d2!.labelY, "right").x0).toBeGreaterThan(b!.x);
    // The view grows to hold the right-hand label.
    expect(labelBox(d2!.label, d2!.labelX, d2!.labelY, "right").x1).toBeLessThanOrEqual(l.view.width);
  });
  it("finds a segment through a box and misses one beside it", () => {
    const box = { x0: 0, x1: 10, y0: 0, y1: 10 };
    expect(segmentHitsBox(-5, 5, 15, 5, box)).toBe(true);
    expect(segmentHitsBox(-5, -1, 15, -1, box)).toBe(false);
    expect(segmentHitsBox(11, 0, 20, 10, box)).toBe(false);
  });
  it("spreads labels of different heights in order without overlap", () => {
    const ys = spreadBoxes([10, 12, 14], [31, 15, 15], 1, 0, 200);
    expect(ys[1]! - ys[0]!).toBeGreaterThanOrEqual(32);
    expect(ys[2]! - ys[1]!).toBeGreaterThanOrEqual(16);
  });
});
