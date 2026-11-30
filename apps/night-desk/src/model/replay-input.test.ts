import { describe, expect, it } from "vitest";
import { inTransitAt, knownAt } from "hindsight";
import { layoutReplay } from "hindsight/replay";
import { applyAction, foldNight } from "./night";
import { callEvents, toLedger, toNames, toParticipants, toReplayScenario } from "./replay-input";
import { narrate } from "./narrate";
import { findNight } from "../nights";
import type { DeskScript, NightLog } from "./types";
import { emptyLog, fixtureScenario, fixtureScript } from "./fixtures";

function played() {
  let log = emptyLog();
  for (const id of ["read", "go", "text"]) {
    const r = applyAction(fixtureScript, log, id);
    if (!r.ok) throw new Error(r.error.message);
    log = r.value;
  }
  const s = foldNight(fixtureScript, log);
  if (!s.ok) throw new Error(s.error.message);
  return { log, state: s.value };
}

describe("toLedger", () => {
  it("shows delivered items as known and a missed call as still in transit", () => {
    const { log } = played();
    const ledger = toLedger(fixtureScript, log);
    expect(knownAt(ledger, "ra", 11).has("i3")).toBe(true);
    expect(knownAt(ledger, "ra", 10).has("i3")).toBe(false);
    expect(inTransitAt(ledger, "ra", 12).has("i2")).toBe(true);
    expect(knownAt(ledger, "ra", 100).has("i2")).toBe(false);
  });

  it("does not mutate the log", () => {
    const { log } = played();
    const copy = JSON.stringify(log);
    toLedger(fixtureScript, log);
    expect(JSON.stringify(log)).toBe(copy);
  });
});

describe("toReplayScenario", () => {
  it("adds one decision event per entry and leaves the input alone", () => {
    const { state } = played();
    const before = JSON.stringify(fixtureScenario);
    const sc = toReplayScenario(fixtureScenario, fixtureScript, state);
    const decisions = sc.events.filter((e) => e.type === "decision");
    expect(decisions.map((d) => [d.id, d.simTime, d.title, d.actor])).toEqual([
      ["d1", 0, "Read the message", "ra"],
      ["d2", 5, "Go to the room", "ra"],
      ["d3", 11, "Reply by text", "ra"],
    ]);
    expect(sc.events).toHaveLength(fixtureScenario.events.length + 3);
    expect(JSON.stringify(fixtureScenario)).toBe(before);
  });

  it("lays out one row per role, with decision ticks on the player's row", () => {
    const { log, state } = played();
    const layout = layoutReplay(toLedger(fixtureScript, log), toReplayScenario(fixtureScenario, fixtureScript, state));
    expect(layout.rows.map((r) => r.participant)).toEqual(["ra", "phone", "chat", "door", "staff"]);
    const ra = layout.rows[0];
    expect(ra.ticks.filter((t) => t.kind === "decision")).toHaveLength(3);
    expect(ra.ticks.some((t) => t.kind === "knowledge" && t.id === "i3")).toBe(true);
  });
});

describe("calls to the staff member, drawn to her lane", () => {
  const night = findNightForCalls();
  it("labels the player's lane 'You (name)'", () => {
    expect(toParticipants(night.scenario)[0]).toMatchObject({ id: "ra", label: "You (Jo Marlowe)", kind: "role" });
    expect(toParticipants(night.scenario).map((p) => p.id)).toEqual(["ra", "phone", "chat", "staff"]);
  });
  it("adds a call from you to the staff lane, received at once, and her answer back at the end of the call", () => {
    const log = playIds(night.script, ["wait", "call-staff"]);
    expect(callEvents(night.script, log)).toEqual([
      { kind: "sent", messageId: "call-1", sender: "ra", recipient: "staff", simTime: 2 },
      { kind: "outcome", messageId: "call-1", outcome: "received", simTime: 2 },
      { kind: "sent", messageId: "answer-1", sender: "staff", recipient: "ra", simTime: 2 },
      { kind: "outcome", messageId: "answer-1", outcome: "received", simTime: 5 },
    ]);
    const ledger = toLedger(night.script, log);
    expect(ledger.events.filter((e) => e.kind === "sent" && e.recipient === "staff")).toHaveLength(1);
    const f = foldNight(night.script, log);
    if (!f.ok) throw new Error(f.error.message);
    expect(toNames(night.scenario, f.value, night.script)).toMatchObject({
      "call-1": "Your call to Ms Alder",
      "answer-1": "Ms Alder's answer",
    });
  });
  it("leaves the narration unchanged: calls are not items", () => {
    const log = playIds(night.script, ["read-text", "call-staff", "reply-chat"]);
    const f = foldNight(night.script, log);
    if (!f.ok) throw new Error(f.error.message);
    const withCalls = narrate(night.scenario, night.script, log, f.value, toLedger(night.script, log));
    expect(withCalls.decisions.join(" ")).not.toMatch(/call-|answer-/);
  });
});

function findNightForCalls() {
  const n = findNight("guided-first-night");
  if (n === undefined) throw new Error("guided-first-night is not registered");
  return n;
}
function playIds(script: DeskScript, ids: string[]): NightLog {
  let log: NightLog = { v: 1, scenarioId: script.id, rev: script.rev, seed: script.seed, entries: [] };
  for (const id of ids) {
    const r = applyAction(script, log, id);
    if (!r.ok) throw new Error(r.error.message);
    log = r.value;
  }
  return log;
}
