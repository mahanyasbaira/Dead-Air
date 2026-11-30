import { describe, expect, it } from "vitest";
import { applyAction, foldNight } from "./night";
import { lossMoment, narrate } from "./narrate";
import { guidePath } from "./guided-path";
import { findNight } from "../nights";
import { toLedger } from "./replay-input";
import { emptyLog, fixtureScenario, fixtureScript } from "./fixtures";
import type { NightLog, NightState } from "./types";

function play(ids: string[]): { log: NightLog; state: NightState } {
  let log = emptyLog();
  for (const id of ids) {
    const r = applyAction(fixtureScript, log, id);
    if (!r.ok) throw new Error(r.error.message);
    log = r.value;
  }
  const s = foldNight(fixtureScript, log);
  if (!s.ok) throw new Error(s.error.message);
  return { log, state: s.value };
}

describe("narrate", () => {
  it("names a missed call as missed, with its source and time and not its text", () => {
    const { log, state } = play(["read", "go", "text"]);
    const out = narrate(fixtureScenario, fixtureScript, log, state, toLedger(fixtureScript, log));
    expect(out.decisions[2]).toBe(
      'At 11:21 pm you chose "Reply by text"; you had Item i1 and Item i3; missed was a call from Phone, sent at 11:18 pm.',
    );
    expect(out.summary).toContain("You missed a call on the phone at 11:18 pm and a message on the chat at 11:22 pm.");
    expect(JSON.stringify(out)).not.toContain("Body of");
  });

  it("says what had reached the player at the first choice, and nothing before it", () => {
    const { log, state } = play(["read"]);
    const out = narrate(fixtureScenario, fixtureScript, log, state, toLedger(fixtureScript, log));
    expect(out.decisions).toEqual(['At 11:10 pm you chose "Read the message"; you had Item i1.']);
  });

  it("says nothing had reached the player when nothing had", () => {
    const { log, state } = play(["wait"]);
    const late = { ...log, entries: [{ at: 0, actionId: "wait" }] };
    const ledger = toLedger({ ...fixtureScript, items: fixtureScript.items.filter((i) => i.at > 0) }, late);
    const out = narrate(fixtureScenario, fixtureScript, late, state, ledger);
    expect(out.decisions[0]).toBe('At 11:10 pm you chose "Wait"; nothing had reached you yet.');
  });

  // The attention model delivers a queued item at the minute the next choice starts, so a real
  // log never has an item on its way at a choice. This pins the wording with a hand-made
  // entry at minute 10, when the real night's text (sent at 9) had not yet been delivered (11).
  it("says a sent item was still on its way when it reaches the player later", () => {
    const { log, state } = play(["read", "go", "text"]);
    const early = { ...log, entries: [log.entries[0], log.entries[1], { at: 10, actionId: "wait" }] };
    const out = narrate(fixtureScenario, fixtureScript, early, state, toLedger(fixtureScript, log));
    expect(out.decisions[2]).toBe(
      'At 11:20 pm you chose "Wait"; you had Item i1; still on its way was a message from Chat, sent at 11:19 pm; missed was a call from Phone, sent at 11:18 pm.',
    );
  });

  it("states whether the staff member was called", () => {
    const none = play(["read"]);
    expect(narrate(fixtureScenario, fixtureScript, none.log, none.state, toLedger(fixtureScript, none.log)).summary).toContain(
      "You did not phone Staff.",
    );
    const called = play(["read", "call-staff"]);
    expect(
      narrate(fixtureScenario, fixtureScript, called.log, called.state, toLedger(fixtureScript, called.log)).summary,
    ).toContain("You phoned Staff at 11:15 pm.");
  });

  it("does not change its inputs", () => {
    const { log, state } = play(["read", "go", "text"]);
    const before = JSON.stringify([log, state]);
    narrate(fixtureScenario, fixtureScript, log, state, toLedger(fixtureScript, log));
    expect(JSON.stringify([log, state])).toBe(before);
  });
});

describe("lossMoment", () => {
  it("names where you were and what happened to the first missed item", () => {
    const { state } = play(["read", "go", "text"]);
    const m = lossMoment(fixtureScenario, fixtureScript, state);
    expect(m?.itemId).toBe(state.missed[0]?.id);
    expect(m?.sentence).toMatch(/^At 11:18 pm you were away from the desk\. This call rang on the phone and was never answered\.$/);
  });
  it("is null when nothing was missed", () => {
    const { state } = play(["read"]);
    expect(lossMoment(fixtureScenario, fixtureScript, state)).toBeNull();
  });
  it("on the guided night along the guide, opens on Sam's text while you were at 206", () => {
    const night = findNight("guided-first-night")!;
    const log = guidePath(night.script);
    const f = foldNight(night.script, log);
    if (!f.ok) throw new Error(f.error.message);
    const m = lossMoment(night.scenario, night.script, f.value);
    expect(m).toEqual({
      itemId: "i3",
      sentAt: 14,
      at: 18,
      sentence: "At 11:24 pm you were at 206. This message reached the duty phone and was never read.",
    });
    const text = narrate(night.scenario, night.script, log, f.value, toLedger(night.script, log));
    expect(text.summary).toContain("Two of three reached you.");
    expect(text.summary).toContain("You missed a message on the duty phone at 11:24 pm.");
    expect(text.summary).toContain("You did not phone Ms Alder.");
  });
});
