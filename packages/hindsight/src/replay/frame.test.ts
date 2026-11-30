import { describe, expect, it } from "vitest";
import { buildParticipantsFixture } from "../engine/fixtures/participants";
import { buildLedger } from "../ledger/ledger";
import { axisFrame, figureScale, unitOf } from "./frame";
import { layoutWorldlines } from "./worldlines";

const layout = (end: number) =>
  layoutWorldlines({
    ledger: buildLedger([
      { kind: "sent", messageId: "m", sender: "a", recipient: "b", simTime: 0 },
      { kind: "outcome", messageId: "m", outcome: "received", simTime: end },
    ]),
    scenario: buildParticipantsFixture(["a", "b"]),
  });

describe("axisFrame", () => {
  it("names a shared unit word once and labels ticks with numbers", () => {
    const f = axisFrame(layout(6), (t) => `Minute ${t}`);
    expect(f.title).toBe("Minute");
    expect(f.unit).toBe("minute");
    expect(f.ticks.map((k) => k.text)).toEqual(["0", "1", "2", "3", "4", "5", "6"]);
  });
  it("leaves clock times whole and gives no title", () => {
    const f = axisFrame(layout(14), (t) => `11:${String(10 + t).padStart(2, "0")} pm`);
    expect(f.title).toBeNull();
    expect(f.ticks[0]!.text).toBe("11:10 pm");
  });
  it("fits a long label such as 'sim-minute 12' inside the view box", () => {
    const f = axisFrame(layout(12), (t) => `sim-minute ${t} of 12`);
    for (const k of f.ticks) expect(k.x0).toBeGreaterThanOrEqual(f.minX);
  });
  it("uses whole ticks even for a short record", () => {
    const f = axisFrame(layout(2), String);
    expect(f.ticks.every((k) => Number.isInteger(k.t))).toBe(true);
  });
  it("reads '3 minutes' as the unit minute", () => {
    expect(unitOf(["3 minutes", "4 minutes"])?.word).toBe("minute");
    expect(unitOf(["Minute 3", "Second 4"])).toBeNull();
  });
});

describe("figureScale", () => {
  it("is full scale and scrolls on a phone", () => {
    expect(figureScale(1000, 358, 390)).toEqual({ scale: 1, scrolls: true });
  });
  it("shrinks to fit on a wide screen, never below 0.85", () => {
    expect(figureScale(1000, 900, 1280)).toEqual({ scale: 0.9, scrolls: false });
    expect(figureScale(1000, 700, 1024)).toEqual({ scale: 0.85, scrolls: true });
    expect(figureScale(1000, 1300, 1440)).toEqual({ scale: 1, scrolls: false });
  });
});
